// Cầu nối JNI cho docdetect_v3 (thư mục docdetect_v3/ là bản chép nguyên từ docdetect_v3/docdetect_v3/core).
// Giống wasm/scan_api.cpp: trả kết quả qua mảng float để Kotlin không phụ thuộc layout của dd3_result.
#include <jni.h>

#include <algorithm>
#include <exception>

#include <android/log.h>

#include "docdetect.h"

namespace {

// Số phần tử ghi vào `out`:
// [0] found  [1] reason  [2] confidence  [3..10] TL,TR,BR,BL (x, y chuẩn hóa 0..1)
// [11] area  [12] sharpness  [13] ms_total  [14] score  [15] method  [16] candidates
constexpr int kResultSize = 17;

}  // namespace

extern "C" {

JNIEXPORT jint JNICALL Java_expo_modules_docscan_DocDetect_nativeResultSize(JNIEnv*, jclass) {
    return kResultSize;
}

JNIEXPORT jstring JNICALL Java_expo_modules_docscan_DocDetect_nativeVersion(JNIEnv* env, jclass) {
    return env->NewStringUTF(dd3_version());
}

JNIEXPORT void JNICALL Java_expo_modules_docscan_DocDetect_nativeSetThreads(JNIEnv*, jclass, jint n) {
    dd3_set_num_threads(n);
}

/**
 * Detect trên bộ đệm điểm ảnh liên tục (stride = width * số kênh).
 * format: DD3_GRAY = 1, DD3_BGR = 3, DD3_BGRA = 4, DD3_RGBA = 5. Trả status của dd3_detect (0 = chạy được).
 */
JNIEXPORT jint JNICALL Java_expo_modules_docscan_DocDetect_nativeDetect(JNIEnv* env, jclass, jbyteArray pixels,
                                                                       jint width, jint height, jint format,
                                                                       jfloatArray out) {
    if (!pixels || !out || env->GetArrayLength(out) < kResultSize) return -10;
    const int channels = format == DD3_GRAY ? 1 : format == DD3_BGR ? 3 : 4;
    if ((jlong)env->GetArrayLength(pixels) < (jlong)width * height * channels) return -11;

    dd3_params params;
    dd3_default_params(&params);
    dd3_result r{};
    int status;
    auto* data = static_cast<unsigned char*>(env->GetPrimitiveArrayCritical(pixels, nullptr));
    if (!data) return -12;
    try {
        status = dd3_detect(data, width, height, 0, format, &params, &r);
    } catch (const std::exception& e) {
        __android_log_print(ANDROID_LOG_WARN, "docscan", "dd3_detect lỗi: %s", e.what());
        status = -13;
    } catch (...) {
        status = -13;
    }
    env->ReleasePrimitiveArrayCritical(pixels, data, JNI_ABORT);

    float values[kResultSize];
    std::fill(values, values + kResultSize, 0.0f);
    if (status == 0) {
        values[0] = (float)r.found;
        values[1] = (float)r.reason;
        values[2] = r.confidence;
        for (int i = 0; i < 4; ++i) {
            values[3 + i * 2] = r.corners[i].x;
            values[4 + i * 2] = r.corners[i].y;
        }
        values[11] = r.area;
        values[12] = r.sharpness;
        values[13] = r.ms_total;
        values[14] = r.score;
        values[15] = (float)r.method;
        values[16] = (float)r.candidates;
    }
    env->SetFloatArrayRegion(out, 0, kResultSize, values);
    return status;
}

}  // extern "C"
