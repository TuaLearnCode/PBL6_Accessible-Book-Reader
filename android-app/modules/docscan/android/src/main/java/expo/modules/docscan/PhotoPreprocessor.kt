package expo.modules.docscan

import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.MatOfInt
import org.opencv.core.MatOfPoint2f
import org.opencv.core.Point
import org.opencv.core.Size
import org.opencv.imgcodecs.Imgcodecs
import org.opencv.imgproc.Imgproc
import java.io.File
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Bước chụp của doclayout/Scan (web/worker.js `capture`) chạy native:
 *  1. detect lại docdetect_v3 trên ảnh độ phân giải gốc;
 *  2. đối chiếu với khung Tracker đang theo dõi (`hint`): lệch quá 4% (góc lệch nhiều nhất) thì tin khung theo dõi,
 *     vì nó đã lọc qua nhiều lần detect còn ứng viên sai thường chỉ lệch 1-2 góc;
 *  3. nắn phẳng (warpPerspective, cạnh dài ≤ 2400 px);
 *  4. dựng thẳng trang theo PP-LCNet doc_ori (bước "hướng trang" của runAnalysis);
 *  5. bản "Rõ chữ" (DocEnhance) để xem; OCR luôn đọc bản gốc.
 * Ảnh vào phải đã xoay đúng chiều EXIF (phía JS lo).
 */
object PhotoPreprocessor {
  private const val OUTPUT_MAX_SIDE = 2400
  private const val CAPTURE_AGREE = 0.04
  private const val JPEG_QUALITY = 92
  /**
   * Không có khung Tracker (ảnh từ thư viện, camera hệ thống): chỉ cắt khi vùng tìm được chiếm ít nhất chừng này
   * diện tích ảnh. Ảnh trang phẳng chiếm cả khung (scan, chụp màn hình) không có mép giấy nên docdetect_v3 dễ chọn
   * nhầm một hình/bảng bên trong làm "trang" và cắt mất phần còn lại.
   */
  private const val MIN_PAGE_AREA_WITHOUT_HINT = 0.25
  /** Khung theo dõi chỉ dùng được khi khung phân tích và ảnh chụp cùng tỉ lệ (cùng vùng nhìn). */
  private const val ASPECT_TOLERANCE = 0.03

  data class Result(
    val path: String,
    val enhancedPath: String?,
    val width: Int,
    val height: Int,
    val flattened: Boolean,
    val confidence: Double,
    val rotate: Int,
    val orientationScore: Double,
    val usedHint: Boolean,
  ) {
    fun toMap(): Map<String, Any?> = mapOf(
      "uri" to "file://$path",
      "enhancedUri" to enhancedPath?.let { "file://$it" },
      "width" to width,
      "height" to height,
      "cropped" to flattened,
      "confidence" to confidence,
      "rotate" to rotate,
      "orientationScore" to orientationScore,
      "usedHint" to usedHint,
    )
  }

  private fun maxDist(a: FloatArray, b: FloatArray): Double {
    var m = 0.0
    for (i in 0 until 8 step 2) m = max(m, hypot((a[i] - b[i]).toDouble(), (a[i + 1] - b[i + 1]).toDouble()))
    return m
  }

  /**
   * hint: 8 số chuẩn hoá (TL, TR, BR, BL) của khung Tracker trên khung phân tích có tỉ lệ rộng/cao `hintAspect`.
   */
  fun run(
    inputPath: String,
    outputPath: String,
    enhancedPath: String?,
    hint: FloatArray?,
    hintAspect: Double?,
    orientation: DocOrientation?,
  ): Result {
    DocDetect.ensureLoaded()
    val color = Imgcodecs.imread(inputPath, Imgcodecs.IMREAD_COLOR)
    if (color.empty()) throw IllegalArgumentException("Không đọc được ảnh: $inputPath")
    val mats = ArrayList<Mat>()
    try {
      val w = color.cols()
      val h = color.rows()
      val aspectOk = hintAspect != null && abs(w.toDouble() / h - hintAspect) / hintAspect < ASPECT_TOLERANCE
      val usableHint = if (hint != null && hint.size == 8 && aspectOk) hint else null
      val detected = DocDetect.detect(color)
      val found = when {
        !detected.found -> null
        usableHint == null && detected.area < MIN_PAGE_AREA_WITHOUT_HINT -> null // coi ảnh đã là trang
        else -> detected.corners
      }
      val quad = when {
        found != null && (usableHint == null || maxDist(found, usableHint) < CAPTURE_AGREE) -> found
        usableHint != null -> usableHint
        else -> found
      }

      var page: Mat = color
      if (quad != null) {
        page = warp(color, quad, w, h)
        mats += page
      }
      var rotate = 0
      var oriScore = 0.0
      if (orientation != null) {
        val o = orientation.classify(page)
        oriScore = o.score.toDouble()
        if (o.rotate != 0) {
          rotate = o.rotate
          page = orientation.rotated(page, o.rotate)
          mats += page
        }
      }
      write(outputPath, page)

      var enhancedOut: String? = null
      if (enhancedPath != null) {
        val px = ByteArray((page.total() * 3).toInt())
        val src = if (page.isContinuous) page else page.clone().also { mats += it }
        src.get(0, 0, px)
        val enhanced = Mat(page.rows(), page.cols(), CvType.CV_8UC3)
        mats += enhanced
        enhanced.put(0, 0, DocEnhance.enhance(px, page.cols(), page.rows()))
        write(enhancedPath, enhanced)
        enhancedOut = enhancedPath
      }
      return Result(
        outputPath, enhancedOut, page.cols(), page.rows(), quad != null,
        if (quad === found) detected.confidence.toDouble() else 0.0,
        rotate, oriScore, quad != null && quad === usableHint,
      )
    } finally {
      mats.forEach { it.release() }
      color.release()
    }
  }

  /** Nắn tứ giác (chuẩn hoá) thành ảnh chữ nhật như scan_warp: đích (0,0)-(ow,oh), BORDER_REPLICATE. */
  private fun warp(color: Mat, q: FloatArray, w: Int, h: Int): Mat {
    val px = DoubleArray(8) { i -> q[i] * (if (i % 2 == 0) w else h).toDouble() }
    val top = hypot(px[2] - px[0], px[3] - px[1])
    val bottom = hypot(px[4] - px[6], px[5] - px[7])
    val left = hypot(px[6] - px[0], px[7] - px[1])
    val right = hypot(px[4] - px[2], px[5] - px[3])
    val ow = max(top, bottom)
    val oh = max(left, right)
    val k = min(1.0, OUTPUT_MAX_SIDE / max(ow, oh))
    val outW = max(1, (ow * k).roundToInt())
    val outH = max(1, (oh * k).roundToInt())
    val src = MatOfPoint2f(Point(px[0], px[1]), Point(px[2], px[3]), Point(px[4], px[5]), Point(px[6], px[7]))
    val dst = MatOfPoint2f(
      Point(0.0, 0.0), Point(outW.toDouble(), 0.0), Point(outW.toDouble(), outH.toDouble()), Point(0.0, outH.toDouble()),
    )
    val m = Imgproc.getPerspectiveTransform(src, dst)
    try {
      val out = Mat()
      Imgproc.warpPerspective(
        color, out, m, Size(outW.toDouble(), outH.toDouble()), Imgproc.INTER_LINEAR, Core.BORDER_REPLICATE,
      )
      return out
    } finally {
      src.release()
      dst.release()
      m.release()
    }
  }

  private fun write(path: String, image: Mat) {
    File(path).parentFile?.mkdirs()
    if (!Imgcodecs.imwrite(path, image, MatOfInt(Imgcodecs.IMWRITE_JPEG_QUALITY, JPEG_QUALITY))) {
      throw IllegalStateException("Không ghi được ảnh $path")
    }
  }
}
