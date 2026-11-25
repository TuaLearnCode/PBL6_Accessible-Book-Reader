package expo.modules.docscan

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Bản "Rõ chữ" của ảnh tài liệu đã nắn phẳng (port nguyên doclayout/Scan/App/web/enhance.js):
 *  1. Ước lượng nền giấy từng kênh màu trên ảnh thu nhỏ (lọc MAX xoá nét chữ, làm mờ) -> bản đồ nền theo bóng đổ.
 *  2. Chia từng điểm ảnh cho nền tại chỗ: bóng và ám màu biến mất, giấy thành trắng.
 *  3. Tăng nét (unsharp mask) rồi kéo mức: điểm đen theo phân vị tối, gamma > 1 làm chữ đậm.
 * Chỉ để xem (người nhìn kém); OCR luôn đọc bản gốc vì bản này đã tăng nét cho mắt người.
 * Làm trên ảnh 3 kênh BGR liên tục; các kênh xử lý độc lập nên thứ tự kênh không ảnh hưởng.
 */
object DocEnhance {
  private const val SMALL = 320
  private const val DILATE = 3
  private const val BLUR = 8
  private const val MIN_BACKGROUND = 48f
  private const val WHITE = 0.94
  private const val BLACK_PERCENTILE = 0.02
  private const val MAX_BLACK = 110
  private const val GAMMA = 1.25
  private const val SHARPEN = 0.6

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

  /** Ảnh BGR (w x h) -> ảnh BGR mới đã làm rõ chữ. */
  fun enhance(px: ByteArray, w: Int, h: Int): ByteArray {
    // Bước 1: bản đồ nền 3 kênh trên lưới sw x sh.
    val k = min(1.0, SMALL.toDouble() / max(w, h))
    val sw = max(1, (w * k).roundToInt())
    val sh = max(1, (h * k).roundToInt())
    val sum = Array(3) { FloatArray(sw * sh) }
    val cnt = FloatArray(sw * sh)
    val xs = IntArray(w) { min(sw - 1, (it.toLong() * sw / w).toInt()) }
    for (y in 0 until h) {
      val row = min(sh - 1, (y.toLong() * sh / h).toInt()) * sw
      var p = y * w * 3
      for (x in 0 until w) {
        val i = row + xs[x]
        sum[0][i] += (px[p].toInt() and 0xFF).toFloat()
        sum[1][i] += (px[p + 1].toInt() and 0xFF).toFloat()
        sum[2][i] += (px[p + 2].toInt() and 0xFF).toFloat()
        cnt[i] += 1f
        p += 3
      }
    }
    val maps = Array(3) { c ->
      for (j in 0 until sw * sh) sum[c][j] /= if (cnt[j] == 0f) 1f else cnt[j]
      val bg = boxBlur(boxBlur(maxFilter(sum[c], sw, sh, DILATE), sw, sh, BLUR), sw, sh, BLUR)
      for (j in bg.indices) if (bg[j] < MIN_BACKGROUND) bg[j] = MIN_BACKGROUND
      bg
    }

    // Bước 2: chia cho nền (nội suy song tuyến bản đồ nền lên cỡ ảnh).
    val n = w * h
    val norm = IntArray(n * 3)
    val hist = IntArray(256)
    val gainK = 255 / WHITE
    val x0 = IntArray(w)
    val fx = DoubleArray(w)
    for (x in 0 until w) {
      var gx = (x + 0.5) * sw / w - 0.5
      if (gx < 0) gx = 0.0
      val ix = min(sw - 1, floor(gx).toInt())
      x0[x] = ix
      fx[x] = if (ix >= sw - 1) 0.0 else gx - ix
    }
    for (y in 0 until h) {
      var gy = (y + 0.5) * sh / h - 0.5
      if (gy < 0) gy = 0.0
      val iy = min(sh - 1, floor(gy).toInt())
      val fy = if (iy >= sh - 1) 0.0 else gy - iy
      val r0 = iy * sw
      val r1 = min(sh - 1, iy + 1) * sw
      var p = y * w * 3
      for (x in 0 until w) {
        val a = x0[x]
        val a1 = min(sw - 1, a + 1)
        val t = fx[x]
        var lum = 0
        for (c in 0 until 3) {
          val m = maps[c]
          val top = m[r0 + a] + (m[r0 + a1] - m[r0 + a]) * t
          val bot = m[r1 + a] + (m[r1 + a1] - m[r1 + a]) * t
          var v = (px[p + c].toInt() and 0xFF) * gainK / (top + (bot - top) * fy)
          if (v > 255) v = 255.0
          val iv = Math.rint(v).toInt() // như gán vào Uint8ClampedArray (làm tròn về số chẵn gần nhất)
          norm[p + c] = iv
          lum += iv
        }
        hist[(lum / 3.0).roundToInt()]++
        p += 3
      }
    }

    // Điểm đen theo phân vị -> bảng tra kéo mức + gamma.
    val target = n * BLACK_PERCENTILE
    var acc = 0
    var black = 0
    for (i in 0 until 256) {
      acc += hist[i]
      if (acc >= target) { black = i; break }
    }
    if (black > MAX_BLACK) black = MAX_BLACK
    val lut = IntArray(256) { q ->
      val u = (q - black).toDouble() / (255 - black)
      if (u <= 0) 0 else min(255, (u.pow(GAMMA) * 255).roundToInt())
    }

    // Bước 3: unsharp mask (nhân [1 2 1]/4 hai trục) rồi tra bảng.
    val out = ByteArray(n * 3)
    val rowBytes = w * 3
    for (yy in 0 until h) {
      val up = (if (yy > 0) yy - 1 else yy) * rowBytes
      val mid = yy * rowBytes
      val dn = (if (yy < h - 1) yy + 1 else yy) * rowBytes
      for (xx in 0 until w) {
        val l = (if (xx > 0) xx - 1 else xx) * 3
        val ce = xx * 3
        val rr = (if (xx < w - 1) xx + 1 else xx) * 3
        for (ch in 0 until 3) {
          val blur = (norm[up + l + ch] + 2 * norm[up + ce + ch] + norm[up + rr + ch] +
            2 * (norm[mid + l + ch] + 2 * norm[mid + ce + ch] + norm[mid + rr + ch]) +
            norm[dn + l + ch] + 2 * norm[dn + ce + ch] + norm[dn + rr + ch]) / 16.0
          val s = norm[mid + ce + ch]
          val sv = (s + SHARPEN * (s - blur)).roundToInt()
          out[mid + ce + ch] = lut[if (sv < 0) 0 else if (sv > 255) 255 else sv].toByte()
        }
      }
    }
    return out
  }
}
