// Cầu nối WebAssembly cho camera-mode: bọc dd3_detect của docdetect_v3 (cùng mã nguồn với bản JNI ở
// ../android/src/main/cpp/docdetect_v3). Trả mảng float thay vì struct để JS khỏi phụ thuộc layout bộ nhớ của
// dd3_result. Dựa trên doclayout/Scan/App/native/scan_api.cpp (thêm `method`, `candidates`).
#include <algorithm>

#include <emscripten/emscripten.h>

#include "docdetect.h"

namespace {
constexpr int kResultSize = 17;
}

extern "C" {

// Số phần tử scan_detect ghi vào `out`:
// [0] found  [1] reason  [2] confidence  [3..10] TL,TR,BR,BL (x, y chuẩn hoá 0..1)
// [11] area  [12] sharpness  [13] ms_total  [14] score  [15] method  [16] candidates
EMSCRIPTEN_KEEPALIVE int scan_result_size(void) { return kResultSize; }

EMSCRIPTEN_KEEPALIVE const char* scan_version(void) { return dd3_version(); }

EMSCRIPTEN_KEEPALIVE int scan_detect(const unsigned char* rgba, int width, int height, float* out) {
    static bool init = false;
    if (!init) {
        dd3_set_num_threads(0);
        init = true;
    }
    std::fill(out, out + kResultSize, 0.0f);
    dd3_params params;
    dd3_default_params(&params);
    dd3_result r{};
    int status = dd3_detect(rgba, width, height, width * 4, DD3_RGBA, &params, &r);
    if (status != 0) return status;
    out[0] = (float)r.found;
    out[1] = (float)r.reason;
    out[2] = r.confidence;
    for (int i = 0; i < 4; ++i) {
        out[3 + i * 2] = r.corners[i].x;
        out[4 + i * 2] = r.corners[i].y;
    }
    out[11] = r.area;
    out[12] = r.sharpness;
    out[13] = r.ms_total;
    out[14] = r.score;
    out[15] = (float)r.method;
    out[16] = (float)r.candidates;
    return 0;
}

}  // extern "C"
