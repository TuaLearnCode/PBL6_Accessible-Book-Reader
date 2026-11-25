package expo.modules.docscan

import ai.onnxruntime.OrtEnvironment
import android.content.Context
import android.util.Base64
import org.opencv.core.Mat
import org.opencv.core.MatOfByte
import org.opencv.core.MatOfInt
import org.opencv.core.Rect
import org.opencv.core.Size
import org.opencv.imgcodecs.Imgcodecs
import org.opencv.imgproc.Imgproc
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Dây chuyền sau khi chụp của doclayout/Scan chạy native trên máy:
 *   chụp → (PhotoPreprocessor) nắn phẳng + hướng trang (PP-LCNet doc_ori) + bản "Rõ chữ"
 *        → (analyze) bố cục PP-DocLayout-M + Tesseract tiếng Việt cả trang + lưới bảng + ảnh cắt cần mô tả.
 * Việc ghép thành nội dung đọc theo thứ tự (đoạn, câu, hình, bảng...) nằm ở JS (lib/camera/structure.ts, compose.ts).
 */
class PageAnalyzer(private val context: Context) {
  companion object {
    /** Các vùng gửi ảnh cắt lên server để mô tả. */
    private val CROP_LABELS = setOf("image", "figure", "chart", "formula", "table")
    private const val CROP_MAX_SIDE = 1024
    private const val CROP_JPEG_QUALITY = 85
    /** Nới vùng cắt mỗi phía (tỷ lệ cạnh) để không cụt mép hình/công thức. */
    private const val CROP_PAD = 0.02
  }

  private val ocr = TesseractOcr(context)
  private var layout: LayoutDetector? = null
  private var orientation: DocOrientation? = null

  private fun asset(path: String): ByteArray =
    try {
      context.assets.open(path).use { it.readBytes() }
    } catch (e: Exception) {
      throw IllegalStateException("Thiếu model '$path'. Chạy: python scripts/prepare_ocr_models.py rồi build lại.", e)
    }

  @Synchronized
  fun load() {
    DocDetect.ensureLoaded()
    val env = OrtEnvironment.getEnvironment()
    if (orientation == null) orientation = DocOrientation(env, asset("ocr/doc_ori.onnx"))
    if (layout == null) {
      layout = LayoutDetector(env, asset("ocr/layout.onnx"), String(asset("ocr/layout.json"), Charsets.UTF_8))
    }
    ocr.load()
  }

  /** Bước chụp: nắn phẳng (đối chiếu khung Tracker), dựng thẳng, bản "Rõ chữ". */
  fun preprocess(
    inputPath: String,
    outputPath: String,
    enhancedPath: String?,
    hint: FloatArray?,
    hintAspect: Double?,
  ): PhotoPreprocessor.Result {
    val ori = synchronized(this) {
      DocDetect.ensureLoaded()
      if (orientation == null) orientation = DocOrientation(OrtEnvironment.getEnvironment(), asset("ocr/doc_ori.onnx"))
      orientation
    }
    return PhotoPreprocessor.run(inputPath, outputPath, enhancedPath, hint, hintAspect, ori)
  }

  @Synchronized
  fun analyze(path: String): Map<String, Any?> {
    load()
    val started = System.nanoTime()
    val image = Imgcodecs.imread(path, Imgcodecs.IMREAD_COLOR)
    if (image.empty()) throw IllegalArgumentException("Không đọc được ảnh: $path")
    try {
      val regions = layout!!.detect(image)
      val layoutMs = (System.nanoTime() - started) / 1_000_000.0
      val ocrStarted = System.nanoTime()
      val bgr = ByteArray((image.total() * 3).toInt())
      image.get(0, 0, bgr)
      val (lines, ocrSize) = ocr.recognize(bgr, image.cols(), image.rows())
      val ocrMs = (System.nanoTime() - ocrStarted) / 1_000_000.0
      val tables = ArrayList<Map<String, Any?>>()
      val crops = ArrayList<Map<String, Any?>>()
      regions.forEachIndexed { index, r ->
        if (r.label == "table") {
          val grid = TableGrid.find(image, r.x0.toInt(), r.y0.toInt(), r.x1.roundToInt(), r.y1.roundToInt())
          tables += mapOf("regionIndex" to index, "grid" to grid?.toMap())
        }
        if (r.label in CROP_LABELS) {
          cropJpeg(image, r)?.let { crops += mapOf("regionIndex" to index, "label" to r.label, "jpegBase64" to it) }
        }
      }
      return mapOf(
        "width" to image.cols(),
        "height" to image.rows(),
        "regions" to regions.map { it.toMap() },
        "lines" to lines.map { it.toMap() },
        "ocrSize" to ocrSize.toList(),
        "tables" to tables,
        "crops" to crops,
        "layoutMs" to layoutMs,
        "ocrMs" to ocrMs,
        "ms" to (System.nanoTime() - started) / 1_000_000.0,
      )
    } finally {
      image.release()
    }
  }

  /** Cắt vùng (nới nhẹ), thu nhỏ cạnh dài ≤ 1024 và mã hoá JPEG base64. */
  private fun cropJpeg(image: Mat, r: LayoutRegion): String? {
    val padX = (r.x1 - r.x0) * CROP_PAD
    val padY = (r.y1 - r.y0) * CROP_PAD
    val x0 = max(0, (r.x0 - padX).toInt())
    val y0 = max(0, (r.y0 - padY).toInt())
    val x1 = min(image.cols(), (r.x1 + padX).roundToInt())
    val y1 = min(image.rows(), (r.y1 + padY).roundToInt())
    if (x1 - x0 < 8 || y1 - y0 < 8) return null
    val crop = Mat(image, Rect(x0, y0, x1 - x0, y1 - y0))
    val scaled = Mat()
    val buffer = MatOfByte()
    try {
      val scale = min(1.0, CROP_MAX_SIDE.toDouble() / max(crop.cols(), crop.rows()))
      if (scale < 1) {
        Imgproc.resize(crop, scaled, Size(crop.cols() * scale, crop.rows() * scale), 0.0, 0.0, Imgproc.INTER_AREA)
      } else {
        crop.copyTo(scaled)
      }
      if (!Imgcodecs.imencode(".jpg", scaled, buffer, MatOfInt(Imgcodecs.IMWRITE_JPEG_QUALITY, CROP_JPEG_QUALITY))) {
        return null
      }
      return Base64.encodeToString(buffer.toArray(), Base64.NO_WRAP)
    } finally {
      crop.release()
      scaled.release()
      buffer.release()
    }
  }
}
