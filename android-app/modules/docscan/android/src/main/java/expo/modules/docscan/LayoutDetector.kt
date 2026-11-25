package expo.modules.docscan

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import org.json.JSONObject
import org.opencv.core.Mat
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.min

/** Một vùng bố cục; toạ độ pixel trên ảnh trang. */
data class LayoutRegion(val label: String, val score: Float, val x0: Float, val y0: Float, val x1: Float, val y1: Float) {
  val area: Float get() = max(0f, x1 - x0) * max(0f, y1 - y0)

  fun toMap(): Map<String, Any?> = mapOf(
    "label" to label,
    "score" to score.toDouble(),
    "box" to listOf(x0.toDouble(), y0.toDouble(), x1.toDouble(), y1.toDouble()),
  )
}

/**
 * Phân tích bố cục trang bằng PP-DocLayout-M (ONNX, đã gồm NMS trong đồ thị). Tiền xử lý đọc từ
 * assets/ocr/layout.json (resize bicubic không giữ tỉ lệ, RGB, ImageNet, scale_factor) và hậu xử lý theo
 * Layout.postprocess của doclayout/Scan (= DetPostProcess của PaddleX: sàn 0.3, NMS cùng lớp 0.6 / khác lớp 0.98,
 * bỏ "image" gần cả trang, ngưỡng 0.5); thêm bỏ hộp trùng khác lớp và hộp nằm gần trọn trong hình/biểu đồ/bảng
 * để mỗi dòng chữ chỉ thuộc một vùng.
 */
class LayoutDetector(private val env: OrtEnvironment, modelBytes: ByteArray, configJson: String) {
  private companion object {
    const val MIN_SCORE = 0.3f
  }

  private val session: OrtSession
  private val labels: List<String>
  private val targetH: Int
  private val targetW: Int
  private val scale: Float
  private val mean: FloatArray
  private val std: FloatArray
  private val threshold: Float
  private val rgb: Boolean

  init {
    val config = JSONObject(configJson)
    val labelArray = config.getJSONArray("labels")
    labels = List(labelArray.length()) { labelArray.getString(it) }
    val size = config.getJSONArray("targetSize") // [cao, rộng]
    targetH = size.getInt(0)
    targetW = size.getInt(1)
    scale = config.getDouble("scale").toFloat()
    val meanArray = config.getJSONArray("mean")
    mean = FloatArray(3) { meanArray.getDouble(it).toFloat() }
    val stdArray = config.getJSONArray("std")
    std = FloatArray(3) { stdArray.getDouble(it).toFloat() }
    threshold = config.optDouble("threshold", 0.5).toFloat()
    rgb = config.optString("colorOrder", "RGB") == "RGB"
    val options = OrtSession.SessionOptions().apply {
      setIntraOpNumThreads(4)
      setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
    }
    session = env.createSession(modelBytes, options)
  }

  /** `image` là Mat BGR 8 bit của cả trang. */
  fun detect(image: Mat): List<LayoutRegion> {
    val h = image.rows()
    val w = image.cols()
    val resized = Mat()
    Imgproc.resize(image, resized, Size(targetW.toDouble(), targetH.toDouble()), 0.0, 0.0, Imgproc.INTER_CUBIC)
    val pixels = ByteArray(targetW * targetH * 3)
    resized.get(0, 0, pixels)
    resized.release()
    val plane = targetW * targetH
    val input = FloatArray(3 * plane)
    for (i in 0 until plane) {
      for (c in 0 until 3) {
        // Mat là BGR; model cần RGB thì kênh 0 lấy từ B-G-R đảo ngược.
        val src = if (rgb) 2 - c else c
        val v = (pixels[i * 3 + src].toInt() and 0xFF) * scale
        input[c * plane + i] = (v - mean[c]) / std[c]
      }
    }
    val scaleFactor = floatArrayOf(targetH.toFloat() / h, targetW.toFloat() / w)
    val raw = ArrayList<FloatArray>()
    OnnxTensor.createTensor(env, FloatBuffer.wrap(input), longArrayOf(1, 3, targetH.toLong(), targetW.toLong())).use { img ->
      OnnxTensor.createTensor(env, FloatBuffer.wrap(scaleFactor), longArrayOf(1, 2)).use { sf ->
        val inputs = session.inputNames.associateWith { name -> if (name == "scale_factor") sf else img }
        session.run(inputs).use { result ->
          @Suppress("UNCHECKED_CAST")
          val boxes = result[0].value as Array<FloatArray>
          boxes.forEach { raw += it }
        }
      }
    }
    return postprocess(raw, w, h)
  }

  private fun postprocess(raw: List<FloatArray>, w: Int, h: Int): List<LayoutRegion> {
    // 1. Sàn điểm 0.3 (như POST.minScore của doclayout/Scan): NMS trên sàn này rồi mới lọc ngưỡng ở bước 4
    //    cho cùng kết quả với PaddleX lọc ngưỡng trước (hộp ≥ ngưỡng chỉ bị hộp điểm cao hơn loại).
    val boxes = raw.filter { it.size >= 6 && it[0] > -1 && it[0] < labels.size && it[1] > MIN_SCORE }
      .sortedByDescending { it[1] }
    // 2. NMS: cùng lớp IoU 0.6, khác lớp 0.98 (như layout_nms của PaddleX).
    val kept = ArrayList<FloatArray>()
    for (b in boxes) {
      if (kept.all { k -> iou(b, k) < if (b[0] == k[0]) 0.6f else 0.98f }) kept += b
    }
    // 3. Bỏ "image" gần như cả trang (ảnh nền chứ không phải hình minh hoạ).
    val imageIndex = labels.indexOf("image").toFloat()
    val areaThres = if (w > h) 0.82f else 0.93f
    val filtered = kept.filterNot { b ->
      b[0] == imageIndex &&
        (min(w.toFloat(), b[4]) - max(0f, b[2])) * (min(h.toFloat(), b[5]) - max(0f, b[3])) > areaThres * w * h
    }.ifEmpty { kept }
    // 4. Ngưỡng điểm (layout.json, 0.5 như PaddleX).
    val confident = filtered.filter { it[1] >= threshold }
    // 5. Hộp khác lớp gần trùng nhau (vd. figure_title và text cùng một dòng): giữ hộp điểm cao.
    val dedup = ArrayList<FloatArray>()
    for (b in confident) if (dedup.none { k -> iou(b, k) > 0.8f }) dedup += b
    // 6. Bỏ hộp nằm gần trọn trong hình/biểu đồ/bảng: chữ trong đó thuộc về vùng lớn.
    val containers = setOf("image", "chart", "table").map { labels.indexOf(it).toFloat() }.toSet()
    val result = dedup.filterNot { b ->
      dedup.any { k -> k !== b && k[0] in containers && k[0] != b[0] && contained(b, k) }
    }
    return result.map { b ->
      LayoutRegion(
        labels.getOrElse(b[0].toInt()) { "text" }, b[1],
        b[2].coerceIn(0f, w.toFloat()), b[3].coerceIn(0f, h.toFloat()),
        b[4].coerceIn(0f, w.toFloat()), b[5].coerceIn(0f, h.toFloat()),
      )
    }
  }

  private fun iou(a: FloatArray, b: FloatArray): Float {
    val iw = max(0f, min(a[4], b[4]) - max(a[2], b[2]) + 1)
    val ih = max(0f, min(a[5], b[5]) - max(a[3], b[3]) + 1)
    val inter = iw * ih
    val areaA = (a[4] - a[2] + 1) * (a[5] - a[3] + 1)
    val areaB = (b[4] - b[2] + 1) * (b[5] - b[3] + 1)
    return inter / (areaA + areaB - inter)
  }

  /** `a` nằm trong `b` ít nhất 90% diện tích. */
  private fun contained(a: FloatArray, b: FloatArray): Boolean {
    val area = (a[4] - a[2]) * (a[5] - a[3])
    if (area <= 0) return false
    val iw = max(0f, min(a[4], b[4]) - max(a[2], b[2]))
    val ih = max(0f, min(a[5], b[5]) - max(a[3], b[3]))
    return iw * ih / area >= 0.9f
  }
}
