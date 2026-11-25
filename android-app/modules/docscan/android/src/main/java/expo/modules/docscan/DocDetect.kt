package expo.modules.docscan

import org.opencv.core.CvType
import org.opencv.core.Mat

/** Định dạng điểm ảnh, khớp enum dd3_format trong docdetect.h. */
enum class PixelFormat(val code: Int, val channels: Int) {
  GRAY(1, 1),
  BGR(3, 3),
  BGRA(4, 4),
  RGBA(5, 4),
}

/** Kết quả dd3_detect: 4 góc TL, TR, BR, BL chuẩn hoá 0..1 theo ảnh đầu vào. */
data class DetectResult(
  val found: Boolean,
  /** dd3_reason: 0 FOUND, 1 NONE, 2 LOW_CONTRAST. */
  val reason: Int,
  val confidence: Float,
  val corners: FloatArray,
  val area: Float,
  val sharpness: Float,
  val msTotal: Float,
  val score: Float,
  /** dd3_method: 0 LINES, 1 COLOR, 2 BRIGHT, 3 DARK, 4 EDGES. */
  val method: Int,
  val candidates: Int,
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "found" to found,
    "reason" to REASONS.getOrElse(reason) { "none" },
    "confidence" to confidence.toDouble(),
    "corners" to if (found) (0 until 4).map { mapOf("x" to corners[it * 2].toDouble(), "y" to corners[it * 2 + 1].toDouble()) } else null,
    "area" to area.toDouble(),
    "sharpness" to sharpness.toDouble(),
    "ms" to msTotal.toDouble(),
    "score" to score.toDouble(),
    "method" to if (found) METHODS.getOrElse(method) { "lines" } else null,
    "candidates" to candidates,
  )

  companion object {
    private val REASONS = listOf("found", "none", "low_contrast")
    private val METHODS = listOf("lines", "color", "bright", "dark", "edges")
  }
}

/** Gọi thư viện C++ docdetect_v3 (libdocscan.so) qua JNI. */
object DocDetect {
  init {
    // Java binding của OpenCV (org.opencv.*) cần libopencv_java4; libdocscan cũng link vào nó.
    System.loadLibrary("opencv_java4")
    System.loadLibrary("docscan")
    // Mobile: 1-2 luồng như khuyến nghị trong README docdetect_v3.
    nativeSetThreads(2)
  }

  @JvmStatic private external fun nativeResultSize(): Int
  @JvmStatic private external fun nativeVersion(): String
  @JvmStatic private external fun nativeSetThreads(n: Int)
  @JvmStatic private external fun nativeDetect(pixels: ByteArray, width: Int, height: Int, format: Int, out: FloatArray): Int

  /** Gọi để chắc chắn thư viện native đã được nạp (System.loadLibrary trong init). */
  fun ensureLoaded() = Unit

  fun version(): String = nativeVersion()

  fun detect(pixels: ByteArray, width: Int, height: Int, format: PixelFormat): DetectResult {
    require(width >= 8 && height >= 8) { "Ảnh quá nhỏ: ${width}x$height" }
    require(pixels.size >= width * height * format.channels) {
      "Thiếu dữ liệu điểm ảnh: ${pixels.size} < ${width * height * format.channels}"
    }
    val out = FloatArray(nativeResultSize())
    val status = nativeDetect(pixels, width, height, format.code, out)
    if (status != 0) throw IllegalStateException("dd3_detect trả mã lỗi $status")
    return DetectResult(
      found = out[0] > 0.5f,
      reason = out[1].toInt(),
      confidence = out[2],
      corners = out.copyOfRange(3, 11),
      area = out[11],
      sharpness = out[12],
      msTotal = out[13],
      score = out[14],
      method = out[15].toInt(),
      candidates = out[16].toInt(),
    )
  }

  /** Detect trên Mat 8 bit 1/3 kênh (BGR) của OpenCV Java. */
  fun detect(mat: Mat): DetectResult {
    val format = when (mat.type()) {
      CvType.CV_8UC1 -> PixelFormat.GRAY
      CvType.CV_8UC3 -> PixelFormat.BGR
      CvType.CV_8UC4 -> PixelFormat.BGRA
      else -> throw IllegalArgumentException("Không hỗ trợ kiểu Mat ${CvType.typeToString(mat.type())}")
    }
    val continuous = if (mat.isContinuous) mat else mat.clone()
    try {
      val bytes = ByteArray((continuous.total() * continuous.channels()).toInt())
      continuous.get(0, 0, bytes)
      return detect(bytes, continuous.cols(), continuous.rows(), format)
    } finally {
      if (continuous !== mat) continuous.release()
    }
  }
}
