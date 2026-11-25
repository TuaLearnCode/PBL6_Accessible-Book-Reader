package expo.modules.docscan

import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array

/**
 * Camera-mode trên máy theo dây chuyền của doclayout/Scan: phát hiện trang (docdetect_v3 C++), nắn phẳng + hướng
 * trang (PP-LCNet doc_ori) + bản "Rõ chữ", bố cục (PP-DocLayout-M, ONNX Runtime), nhận dạng chữ tiếng Việt
 * (Tesseract). Chỉ ảnh cắt của hình/biểu đồ/công thức/bảng được JS gửi lên server để mô tả.
 */
class DocScanModule : Module() {
  private val analyzer by lazy {
    PageAnalyzer(appContext.reactContext ?: throw Exceptions.ReactContextLost())
  }

  override fun definition() = ModuleDefinition {
    Name("DocScan")

    // Nạp libopencv_java4 + libdocscan trước mọi lời gọi org.opencv.* (Imgcodecs, Imgproc...).
    OnCreate {
      DocDetect.ensureLoaded()
    }

    Function("version") {
      DocDetect.version()
    }

    // Chạy đồng bộ trên luồng JS cho từng khung camera đã thu nhỏ (cạnh dài ~256 px).
    Function("detectRgba") { pixels: Uint8Array, width: Int, height: Int ->
      val bytes = ByteArray(width * height * 4)
      if (pixels.byteLength < bytes.size) {
        throw IllegalArgumentException("Thiếu dữ liệu RGBA: ${pixels.byteLength} < ${bytes.size}")
      }
      pixels.read(bytes, 0, bytes.size)
      DocDetect.detect(bytes, width, height, PixelFormat.RGBA).toMap()
    }

    // Bước chụp: hint = 8 số (TL, TR, BR, BL chuẩn hoá) của khung Tracker trên khung phân tích tỉ lệ hintAspect.
    AsyncFunction("preprocessPhoto") {
      inputUri: String, outputUri: String, enhancedUri: String?, hint: List<Double>?, hintAspect: Double? ->
      analyzer.preprocess(
        toPath(inputUri), toPath(outputUri), enhancedUri?.let { toPath(it) },
        hint?.map { it.toFloat() }?.toFloatArray(), hintAspect,
      ).toMap()
    }

    // Bố cục + Tesseract + lưới bảng + ảnh cắt cần mô tả (xem PageAnalyzer).
    AsyncFunction("analyzePage") { uri: String ->
      analyzer.analyze(toPath(uri))
    }

    AsyncFunction("warmUp") {
      analyzer.load()
    }
  }

  private fun toPath(uri: String): String =
    if (uri.startsWith("file:")) Uri.parse(uri).path ?: uri.removePrefix("file://") else uri
}
