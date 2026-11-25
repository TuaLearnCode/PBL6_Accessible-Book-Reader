package expo.modules.docscan

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import org.opencv.core.Core
import org.opencv.core.Mat
import org.opencv.core.Rect
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc
import java.nio.FloatBuffer
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Hướng trang bằng PP-LCNet_x1_0_doc_ori (port Layout.orientation* của doclayout/Scan/App/web/layout.js):
 * cạnh ngắn về 256 (bilinear), cắt giữa 224x224, RGB chuẩn hoá ImageNet. Nhãn = góc ảnh đang bị xoay theo chiều
 * kim đồng hồ (0/90/180/270) -> xoay thêm (360 - nhãn) theo chiều kim đồng hồ để dựng thẳng; chỉ xoay khi điểm ≥ 0.6
 * (ảnh mờ dễ đoán sai).
 */
class DocOrientation(private val env: OrtEnvironment, modelBytes: ByteArray) {
  companion object {
    private const val SIDE = 224
    private const val SHORT = 256
    private const val MIN_SCORE = 0.6f
    private val ANGLES = intArrayOf(0, 90, 180, 270)
    private val MEAN = floatArrayOf(0.485f, 0.456f, 0.406f)
    private val STD = floatArrayOf(0.229f, 0.224f, 0.225f)
  }

  /** angle: góc ảnh đang bị xoay; rotate: số độ cần xoay thêm theo chiều kim đồng hồ (0 nếu không chắc). */
  data class Result(val angle: Int, val score: Float, val rotate: Int)

  private val session: OrtSession = env.createSession(
    modelBytes,
    OrtSession.SessionOptions().apply { setIntraOpNumThreads(2) },
  )

  /** `image`: Mat BGR 8 bit. */
  fun classify(image: Mat): Result {
    val p = SHORT.toDouble() / min(image.cols(), image.rows())
    val rw = (image.cols() * p).roundToInt()
    val rh = (image.rows() * p).roundToInt()
    val resized = Mat()
    Imgproc.resize(image, resized, Size(rw.toDouble(), rh.toDouble()), 0.0, 0.0, Imgproc.INTER_LINEAR)
    val crop = Mat(resized, Rect((rw - SIDE) / 2, (rh - SIDE) / 2, SIDE, SIDE))
    val pixels = ByteArray(SIDE * SIDE * 3)
    val continuous = crop.clone()
    continuous.get(0, 0, pixels)
    continuous.release()
    crop.release()
    resized.release()
    val plane = SIDE * SIDE
    val input = FloatArray(3 * plane)
    for (i in 0 until plane) {
      for (c in 0 until 3) {
        val v = (pixels[i * 3 + (2 - c)].toInt() and 0xFF) / 255f // BGR -> RGB
        input[c * plane + i] = (v - MEAN[c]) / STD[c]
      }
    }
    val scores = OnnxTensor.createTensor(env, FloatBuffer.wrap(input), longArrayOf(1, 3, SIDE.toLong(), SIDE.toLong())).use { t ->
      session.run(mapOf(session.inputNames.first() to t)).use { r ->
        @Suppress("UNCHECKED_CAST")
        (r[0].value as Array<FloatArray>)[0]
      }
    }
    var best = 0
    for (i in 1 until 4) if (scores[i] > scores[best]) best = i
    val angle = ANGLES[best]
    val score = scores[best]
    return Result(angle, score, if (score >= MIN_SCORE) (360 - angle) % 360 else 0)
  }

  /** Mat mới = `image` xoay theo chiều kim đồng hồ 0/90/180/270 độ (không đổi `image`). */
  fun rotated(image: Mat, degrees: Int): Mat {
    val code = when (((degrees % 360) + 360) % 360) {
      90 -> Core.ROTATE_90_CLOCKWISE
      180 -> Core.ROTATE_180
      270 -> Core.ROTATE_90_COUNTERCLOCKWISE
      else -> return image.clone()
    }
    val out = Mat()
    Core.rotate(image, out, code)
    return out
  }
}
