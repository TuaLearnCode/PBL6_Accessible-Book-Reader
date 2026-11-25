package expo.modules.docscan

import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.Rect
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc
import kotlin.math.max

/** Vị trí đường kẻ của một bảng (pixel trên ảnh trang): ranh giới hàng theo y, ranh giới cột theo x. */
data class TableLines(val rows: List<Int>, val cols: List<Int>) {
  fun toMap(): Map<String, Any?> = mapOf("rows" to rows, "cols" to cols)
}

/**
 * Tìm lưới kẻ của bảng, port phần tìm đường kẻ của GridTableEngine phía server
 * (ai-service/app/pipeline/table/table_pipeline.py): ngưỡng thích nghi → mở hình thái theo chiều ngang/dọc
 * → cộng theo hàng/cột → gom đỉnh liên tiếp thành vị trí đường kẻ. Nội dung ô lấy từ OCR cả trang (phía JS).
 */
object TableGrid {
  /** Nới vùng tìm mỗi phía: hộp của model bố cục thường ôm sát nên đường viền ngoài cùng nằm ngay ngoài hộp. */
  private const val PAD_RATIO = 0.02
  private const val MIN_PAD = 6

  fun find(page: Mat, x0: Int, y0: Int, x1: Int, y1: Int): TableLines? {
    val padX = max(MIN_PAD, ((x1 - x0) * PAD_RATIO).toInt())
    val padY = max(MIN_PAD, ((y1 - y0) * PAD_RATIO).toInt())
    val left = (x0 - padX).coerceIn(0, page.cols() - 1)
    val top = (y0 - padY).coerceIn(0, page.rows() - 1)
    val w = ((x1 + padX).coerceIn(left + 1, page.cols()) - left)
    val h = ((y1 + padY).coerceIn(top + 1, page.rows()) - top)
    if (w < 20 || h < 20) return null
    val crop = Mat(page, Rect(left, top, w, h))
    val gray = Mat()
    val inverted = Mat()
    val bw = Mat()
    val horiz = Mat()
    val vert = Mat()
    try {
      Imgproc.cvtColor(crop, gray, Imgproc.COLOR_BGR2GRAY)
      Core.bitwise_not(gray, inverted)
      Imgproc.adaptiveThreshold(inverted, bw, 255.0, Imgproc.ADAPTIVE_THRESH_MEAN_C, Imgproc.THRESH_BINARY, 15, -2.0)
      val hKernel = Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(max(20, w / 15).toDouble(), 1.0))
      val vKernel = Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(1.0, max(20, h / 15).toDouble()))
      Imgproc.morphologyEx(bw, horiz, Imgproc.MORPH_OPEN, hKernel)
      Imgproc.morphologyEx(bw, vert, Imgproc.MORPH_OPEN, vKernel)
      hKernel.release()
      vKernel.release()
      val ys = linePositions(projection(horiz, byRow = true), w)
      val xs = linePositions(projection(vert, byRow = false), h)
      if (ys.size < 2 || xs.size < 2) return null
      return TableLines(ys.map { it + top }, xs.map { it + left })
    } finally {
      crop.release()
      gray.release()
      inverted.release()
      bw.release()
      horiz.release()
      vert.release()
    }
  }

  /** Tổng giá trị điểm ảnh theo từng hàng (byRow) hoặc từng cột. */
  private fun projection(mask: Mat, byRow: Boolean): IntArray {
    val sums = Mat()
    try {
      Core.reduce(mask, sums, if (byRow) 1 else 0, Core.REDUCE_SUM, CvType.CV_32S)
      val out = IntArray((sums.total()).toInt())
      sums.get(0, 0, out)
      return out
    } finally {
      sums.release()
    }
  }

  /** Gom các vị trí có tổng > nửa chiều dài đường kẻ thành đường kẻ (như _line_positions của server). */
  private fun linePositions(profile: IntArray, length: Int): List<Int> {
    val thr = 0.5 * length * 255
    val groups = ArrayList<MutableList<Int>>()
    profile.forEachIndexed { i, v ->
      if (v > thr) {
        val last = groups.lastOrNull()
        if (last != null && i - last.last() <= 3) last += i else groups += mutableListOf(i)
      }
    }
    return groups.map { it.sum() / it.size }
  }
}
