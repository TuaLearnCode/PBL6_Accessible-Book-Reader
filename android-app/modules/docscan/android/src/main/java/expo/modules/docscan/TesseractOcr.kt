package expo.modules.docscan

import android.content.Context
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File

/** Một từ nhận dạng được; toạ độ pixel ảnh vào. */
data class OcrWord(val text: String, val conf: Float, val box: DoubleArray)

/** Một dòng chữ kèm số thứ tự khối / đoạn / dòng của Tesseract (như TSV). */
class OcrTextLine(val block: Int, val par: Int, val line: Int, val box: DoubleArray, val words: MutableList<OcrWord>) {
  fun toMap(): Map<String, Any?> = mapOf(
    "block" to block,
    "par" to par,
    "line" to line,
    "box" to box.toList(),
    "words" to words.map { mapOf("text" to it.text, "conf" to it.conf.toDouble(), "box" to it.box.toList()) },
  )
}

/**
 * Nhận dạng chữ tiếng Việt bằng Tesseract 5 (LSTM, vie tessdata_fast) như doclayout/Scan: tiền xử lý OcrPrep
 * (xám hoá, đổi cỡ, khử bóng) → Tesseract tự phân tích bố cục (PSM_AUTO: khối → đoạn → dòng, đọc đúng thứ tự cột)
 * → danh sách dòng có toạ độ và độ tin cậy, cùng cấu trúc với kết quả TSV mà web/ocr-parse.js đọc.
 */
class TesseractOcr(private val context: Context) {
  companion object {
    private const val LANG = "vie"
    private const val ASSET = "ocr/tessdata/vie.traineddata"
  }

  private var api: TessBaseAPI? = null

  @Synchronized
  fun load() {
    if (api != null) return
    // Tesseract đọc dữ liệu từ thư mục thật: <dataPath>/tessdata/vie.traineddata.
    val dataDir = File(context.filesDir, "tesseract")
    val target = File(dataDir, "tessdata/$LANG.traineddata")
    // Chép lại khi chưa có hoặc khác cỡ (bản app mới đổi dữ liệu); asset nén thì không biết cỡ -> chỉ chép khi chưa có.
    val size = try { context.assets.openFd(ASSET).use { it.length } } catch (_: Exception) { -1L }
    if (!target.exists() || (size >= 0 && target.length() != size)) {
      target.parentFile?.mkdirs()
      context.assets.open(ASSET).use { input -> target.outputStream().use { input.copyTo(it) } }
    }
    val instance = TessBaseAPI()
    if (!instance.init(dataDir.absolutePath, LANG, TessBaseAPI.OEM_LSTM_ONLY)) {
      instance.recycle()
      throw IllegalStateException("Không khởi tạo được Tesseract ($LANG)")
    }
    instance.pageSegMode = TessBaseAPI.PageSegMode.PSM_AUTO
    // Ảnh đã đổi cỡ về cỡ chữ quét 300 dpi; tránh Tesseract tự đoán (như SetSourceResolution(300) của bản web).
    instance.setVariable("user_defined_dpi", "300")
    api = instance
  }

  /** `bgr`: điểm ảnh BGR liên tục của ảnh trang đã nắn phẳng, dựng thẳng. */
  @Synchronized
  fun recognize(bgr: ByteArray, width: Int, height: Int): Pair<List<OcrTextLine>, IntArray> {
    load()
    val tess = api!!
    val prep = OcrPrep.prepare(bgr, width, height)
    val k = 1.0 / prep.scale
    val lines = ArrayList<OcrTextLine>()
    try {
      tess.setImage(prep.gray, prep.width, prep.height, 1, prep.width)
      tess.getUTF8Text() // chạy nhận dạng
      val it = tess.resultIterator ?: return lines to intArrayOf(prep.width, prep.height)
      try {
        it.begin()
        var block = 0
        var par = 0
        var line = 0
        var current: OcrTextLine? = null
        do {
          if (it.isAtBeginningOf(TessBaseAPI.PageIteratorLevel.RIL_BLOCK)) { block++; par = 0; line = 0 }
          if (it.isAtBeginningOf(TessBaseAPI.PageIteratorLevel.RIL_PARA)) { par++; line = 0 }
          if (it.isAtBeginningOf(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE)) line++
          val text = it.getUTF8Text(TessBaseAPI.PageIteratorLevel.RIL_WORD)?.trim().orEmpty()
          if (text.isEmpty()) continue
          val r = it.getBoundingBox(TessBaseAPI.PageIteratorLevel.RIL_WORD) // [trái, trên, phải, dưới]
          val box = doubleArrayOf(r[0] * k, r[1] * k, r[2] * k, r[3] * k)
          val word = OcrWord(text, it.confidence(TessBaseAPI.PageIteratorLevel.RIL_WORD), box)
          val cur = current
          if (cur == null || cur.block != block || cur.par != par || cur.line != line) {
            current = OcrTextLine(block, par, line, box.copyOf(), mutableListOf(word))
            lines += current!!
          } else {
            cur.box[0] = minOf(cur.box[0], box[0])
            cur.box[1] = minOf(cur.box[1], box[1])
            cur.box[2] = maxOf(cur.box[2], box[2])
            cur.box[3] = maxOf(cur.box[3], box[3])
            cur.words += word
          }
        } while (it.next(TessBaseAPI.PageIteratorLevel.RIL_WORD))
      } finally {
        it.delete()
      }
    } finally {
      tess.clear()
    }
    return lines to intArrayOf(prep.width, prep.height)
  }
}
