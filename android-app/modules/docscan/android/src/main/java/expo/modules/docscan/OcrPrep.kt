package expo.modules.docscan

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Tiền xử lý ảnh trước khi OCR (Tesseract), port nguyên doclayout/Scan/App/web/ocr-prep.js:
 *  1. Xám hoá (độ chói).
 *  2. Đổi cỡ: chữ quá nhỏ thì phóng to (bicubic), ảnh quá lớn thì thu nhỏ (trung bình vùng) — Tesseract đọc tốt nhất
 *     khi chữ thường cao cỡ 20-30 px.
 *  3. Khử bóng: ước lượng nền giấy trên lưới thô (lọc MAX xoá nét chữ rồi làm mờ), chia từng điểm ảnh cho nền.
 *     Bước quyết định: Tesseract tách ngưỡng toàn cục nên ảnh có bóng đổ làm mất cả mảng chữ (sai ký tự ~57% -> ~1,5%).
 */
object OcrPrep {
  private const val MIN_SHORT = 1200 // cạnh ngắn dưới mức này thì phóng to...
  private const val UP_TO = 1600 // ...tới mức này (nhưng không quá MAX_UP lần)
  private const val MAX_UP = 2.2
  private const val MAX_LONG = 3000 // cạnh dài trên mức này thì thu nhỏ
  private const val CELL = 8 // cạnh ô lưới ước lượng nền (px ảnh sau khi đổi cỡ)
  private const val DILATE = 3 // bán kính lọc MAX (ô): lớn hơn bề dày nét chữ
  private const val BLUR = 6 // bán kính làm mờ nền (ô)
  private const val MIN_BACKGROUND = 40f // nền tối hơn mức này không coi là giấy

  /** Ảnh xám đã sẵn sàng cho Tesseract; scale = rộng mới / rộng cũ (toạ độ OCR chia scale là ra ảnh gốc). */
  class Prepared(val gray: ByteArray, val width: Int, val height: Int, val scale: Double)

  fun chooseScale(w: Int, h: Int): Double {
    val short = min(w, h)
    val long = max(w, h)
    var s = 1.0
    if (short < MIN_SHORT) s = min(MAX_UP, UP_TO.toDouble() / short)
    if (long * s > MAX_LONG) s = MAX_LONG.toDouble() / long
    return s
  }

  /** `bgr`: điểm ảnh BGR 8 bit liên tục (Mat CV_8UC3). */
  fun prepare(bgr: ByteArray, w: Int, h: Int): Prepared {
    var g = toGray(bgr, w, h)
    val s = chooseScale(w, h)
    var nw = w
    var nh = h
    if (abs(s - 1) > 0.02) {
      nw = max(1, (w * s).roundToInt())
      nh = max(1, (h * s).roundToInt())
      g = if (s > 1) resizeUp(g, w, h, nw, nh) else resizeDown(g, w, h, nw, nh)
    }
    flatten(g, nw, nh)
    return Prepared(ByteArray(g.size) { g[it].toByte() }, nw, nh, nw.toDouble() / w)
  }

  /** Giống JS: (r*77 + g*150 + b*29 + 128) >> 8. */
  private fun toGray(bgr: ByteArray, w: Int, h: Int): IntArray {
    val g = IntArray(w * h)
    var p = 0
    for (i in g.indices) {
      val b = bgr[p].toInt() and 0xFF
      val gr = bgr[p + 1].toInt() and 0xFF
      val r = bgr[p + 2].toInt() and 0xFF
      g[i] = (r * 77 + gr * 150 + b * 29 + 128) shr 8
      p += 3
    }
    return g
  }

  private fun cubic(t: Double, out: DoubleArray) {
    val a = -0.75
    val x0 = t + 1
    val x2 = 1 - t
    out[0] = ((a * x0 - 5 * a) * x0 + 8 * a) * x0 - 4 * a
    out[1] = ((a + 2) * t - (a + 3)) * t * t + 1
    out[2] = ((a + 2) * x2 - (a + 3)) * x2 * x2 + 1
    out[3] = 1 - out[0] - out[1] - out[2]
  }

  private class Table(val idx: IntArray, val wt: DoubleArray)

  private fun upTable(src: Int, dst: Int): Table {
    val idx = IntArray(dst * 4)
    val wt = DoubleArray(dst * 4)
    val c = DoubleArray(4)
    val scale = src.toDouble() / dst
    for (i in 0 until dst) {
      val f = (i + 0.5) * scale - 0.5
      val s = floor(f).toInt()
      cubic(f - s, c)
      for (k in 0 until 4) {
        idx[i * 4 + k] = min(src - 1, max(0, s - 1 + k))
        wt[i * 4 + k] = c[k]
      }
    }
    return Table(idx, wt)
  }

  private fun resizeUp(g: IntArray, w: Int, h: Int, nw: Int, nh: Int): IntArray {
    val tx = upTable(w, nw)
    val ty = upTable(h, nh)
    val mid = DoubleArray(h * nw)
    for (y in 0 until h) {
      val row = y * w
      for (x in 0 until nw) {
        val b = x * 4
        mid[y * nw + x] = g[row + tx.idx[b]] * tx.wt[b] + g[row + tx.idx[b + 1]] * tx.wt[b + 1] +
          g[row + tx.idx[b + 2]] * tx.wt[b + 2] + g[row + tx.idx[b + 3]] * tx.wt[b + 3]
      }
    }
    val out = IntArray(nw * nh)
    for (y in 0 until nh) {
      val c = y * 4
      val r0 = ty.idx[c] * nw
      val r1 = ty.idx[c + 1] * nw
      val r2 = ty.idx[c + 2] * nw
      val r3 = ty.idx[c + 3] * nw
      for (x in 0 until nw) {
        val v = mid[r0 + x] * ty.wt[c] + mid[r1 + x] * ty.wt[c + 1] + mid[r2 + x] * ty.wt[c + 2] + mid[r3 + x] * ty.wt[c + 3]
        out[y * nw + x] = if (v < 0) 0 else if (v > 255) 255 else (v + 0.5).toInt()
      }
    }
    return out
  }

  private fun resizeDown(g: IntArray, w: Int, h: Int, nw: Int, nh: Int): IntArray {
    val sum = DoubleArray(nw * nh)
    val cnt = DoubleArray(nw * nh)
    val xs = IntArray(w) { min(nw - 1, (it.toLong() * nw / w).toInt()) }
    for (y in 0 until h) {
      val row = min(nh - 1, (y.toLong() * nh / h).toInt()) * nw
      for (x in 0 until w) {
        sum[row + xs[x]] += g[y * w + x].toDouble()
        cnt[row + xs[x]] += 1.0
      }
    }
    return IntArray(nw * nh) { (sum[it] / (if (cnt[it] == 0.0) 1.0 else cnt[it]) + 0.5).toInt() }
  }

  private fun maxFilter(src: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    val tmp = FloatArray(w * h)
    val out = FloatArray(w * h)
    for (y in 0 until h) for (x in 0 until w) {
      var m = 0f
      for (k in max(0, x - r)..min(w - 1, x + r)) if (src[y * w + k] > m) m = src[y * w + k]
      tmp[y * w + x] = m
    }
    for (y in 0 until h) for (x in 0 until w) {
      var m = 0f
      for (k in max(0, y - r)..min(h - 1, y + r)) if (tmp[k * w + x] > m) m = tmp[k * w + x]
      out[y * w + x] = m
    }
    return out
  }

  private fun boxBlur(src: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    val tmp = FloatArray(w * h)
    val out = FloatArray(w * h)
    for (y in 0 until h) for (x in 0 until w) {
      var s = 0f
      var n = 0
      for (k in max(0, x - r)..min(w - 1, x + r)) { s += src[y * w + k]; n++ }
      tmp[y * w + x] = s / n
    }
    for (y in 0 until h) for (x in 0 until w) {
      var s = 0f
      var n = 0
      for (k in max(0, y - r)..min(h - 1, y + r)) { s += tmp[k * w + x]; n++ }
      out[y * w + x] = s / n
    }
    return out
  }

  /** Chia ảnh xám cho nền giấy ước lượng (tại chỗ): giấy -> trắng, bóng đổ biến mất. */
  private fun flatten(g: IntArray, w: Int, h: Int) {
    val gw = max(1, ceil(w.toDouble() / CELL).toInt())
    val gh = max(1, ceil(h.toDouble() / CELL).toInt())
    // Mỗi ô lấy điểm sáng nhất (giấy), không lấy trung bình: ô phủ chữ vẫn ra màu giấy.
    val grid = FloatArray(gw * gh)
    for (y in 0 until h) {
      val gr = (y / CELL) * gw
      for (x in 0 until w) {
        val v = g[y * w + x].toFloat()
        val i = gr + x / CELL
        if (v > grid[i]) grid[i] = v
      }
    }
    val bg = boxBlur(boxBlur(maxFilter(grid, gw, gh, DILATE), gw, gh, BLUR), gw, gh, BLUR)
    for (j in bg.indices) if (bg[j] < MIN_BACKGROUND) bg[j] = MIN_BACKGROUND
    for (y in 0 until h) {
      val fy = (y + 0.5) / CELL - 0.5
      val y0 = max(0, min(gh - 1, floor(fy).toInt()))
      val y1 = min(gh - 1, y0 + 1)
      val ty = max(0.0, min(1.0, fy - y0))
      for (x in 0 until w) {
        val fx = (x + 0.5) / CELL - 0.5
        val x0 = max(0, min(gw - 1, floor(fx).toInt()))
        val x1 = min(gw - 1, x0 + 1)
        val tx = max(0.0, min(1.0, fx - x0))
        val top = bg[y0 * gw + x0] * (1 - tx) + bg[y0 * gw + x1] * tx
        val bot = bg[y1 * gw + x0] * (1 - tx) + bg[y1 * gw + x1] * tx
        val b = top * (1 - ty) + bot * ty
        val out = g[y * w + x] * 255.0 / b
        g[y * w + x] = if (out > 255) 255 else (out + 0.5).toInt()
      }
    }
  }

}
