# Build docdetect_v3 + OpenCV (core, imgproc) thành WebAssembly cho camera-mode, rồi sinh lại trang quét.
# Dùng (từ android-app/):   .\modules\docscan\wasm\build-wasm.ps1      hoặc   npm run build:wasm
#
# Cần:
#   - Emscripten SDK: tham số -Emsdk, biến môi trường EMSDK, hoặc android-app/.tools/emsdk
#       git clone https://github.com/emscripten-core/emsdk .tools/emsdk
#       .tools/emsdk/emsdk install latest; .tools/emsdk/emsdk activate latest
#   - CMake và Ninja trong PATH (chỉ cần cho lần build OpenCV đầu tiên).
#   - Mã nguồn OpenCV 4.10.0: tham số -OpenCvSrc hoặc android-app/.tools/src/opencv-4.10.0 (thiếu thì tự tải).
#
# Kết quả: modules/docscan/wasm/build/docdetect.js (wasm nhúng sẵn, SINGLE_FILE, chạy trong Web Worker)
#          + docdetect.node.js (để thử bằng Node) + lib/scan/web/scannerPage.generated.ts.
# Dựa trên doclayout/Scan/App/native/build-wasm.ps1; mã nguồn C++ lấy chung với bản JNI để hai đường cho cùng kết quả.
param(
    [string]$Emsdk = $(if ($env:EMSDK) { $env:EMSDK } else { "" }),
    [string]$OpenCvSrc = "",
    [switch]$NoSimd
)
$ErrorActionPreference = "Stop"

$app = (Resolve-Path "$PSScriptRoot/../../..").Path
$tools = "$app/.tools"
if (-not $Emsdk) { $Emsdk = "$tools/emsdk" }
if (-not $OpenCvSrc) { $OpenCvSrc = "$tools/src/opencv-4.10.0" }
$opencvBuild = "$tools/build/opencv-wasm"
$opencv = "$tools/opencv-wasm"
$dd3 = "$app/modules/docscan/android/src/main/cpp/docdetect_v3"
$out = "$PSScriptRoot/build"

if (-not (Test-Path "$Emsdk/emsdk_env.ps1")) {
    throw "Thiếu Emscripten SDK ở $Emsdk. Cài theo hướng dẫn đầu file này hoặc truyền -Emsdk <đường dẫn>."
}

# Mã nguồn OpenCV: tải bản 4.10.0 nếu chưa có (chỉ cần cho lần build OpenCV đầu tiên).
if (-not (Test-Path "$opencv/include/opencv4/opencv2/core.hpp") -and -not (Test-Path "$OpenCvSrc/CMakeLists.txt")) {
    $zip = "$tools/src/opencv-4.10.0.zip"
    New-Item -ItemType Directory -Force "$tools/src" | Out-Null
    Write-Host "Tải mã nguồn OpenCV 4.10.0..."
    # curl.exe (có sẵn từ Windows 10) nhanh hơn nhiều so với Invoke-WebRequest của PowerShell 5.1.
    curl.exe -L --fail -sS -o $zip "https://github.com/opencv/opencv/archive/refs/tags/4.10.0.zip"
    if ($LASTEXITCODE -ne 0) { throw "Tải mã nguồn OpenCV thất bại." }
    Expand-Archive $zip -DestinationPath "$tools/src" -Force
    Remove-Item $zip
    if (-not (Test-Path "$OpenCvSrc/CMakeLists.txt")) { throw "Không thấy mã nguồn OpenCV ở $OpenCvSrc sau khi tải." }
}

# Từ đây gọi công cụ ngoài (ghi thông báo ra stderr): kiểm tra lỗi bằng $LASTEXITCODE, không bằng Stop.
$ErrorActionPreference = "Continue"
$env:EMSDK_QUIET = "1"
& "$Emsdk/emsdk_env.ps1" | Out-Null
if (-not (Get-Command em++ -ErrorAction SilentlyContinue)) { throw "emsdk_env.ps1 không đưa em++ vào PATH (đã chạy 'emsdk activate latest' chưa?)." }

$simd = if ($NoSimd) { "" } else { "-msimd128" }

# 1. OpenCV tĩnh cho wasm (chỉ core + imgproc, một luồng). Chỉ build lần đầu.
if (-not (Test-Path "$opencv/include/opencv4/opencv2/core.hpp")) {
    if (-not (Get-Command ninja -ErrorAction SilentlyContinue)) { throw "Cần Ninja trong PATH để build OpenCV (vd. pip install ninja)." }
    emcmake cmake -S $OpenCvSrc -B $opencvBuild -G Ninja `
        -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$opencv" `
        -DBUILD_LIST="core,imgproc" -DBUILD_SHARED_LIBS=OFF -DENABLE_PIC=OFF `
        -DCPU_BASELINE="" -DCPU_DISPATCH="" -DCV_ENABLE_INTRINSICS="$(if ($NoSimd) {'OFF'} else {'ON'})" `
        -DCMAKE_C_FLAGS="$simd" -DCMAKE_CXX_FLAGS="$simd" `
        -DWITH_PTHREADS_PF=OFF -DOPENCV_DISABLE_THREAD_SUPPORT=ON `
        -DBUILD_TESTS=OFF -DBUILD_PERF_TESTS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_DOCS=OFF -DBUILD_PACKAGE=OFF `
        -DBUILD_opencv_apps=OFF -DBUILD_opencv_js=OFF -DBUILD_JAVA=OFF -DBUILD_opencv_python3=OFF `
        -DWITH_IPP=OFF -DWITH_ITT=OFF -DWITH_OPENCL=OFF -DWITH_EIGEN=OFF -DWITH_LAPACK=OFF -DWITH_ADE=OFF `
        -DWITH_PROTOBUF=OFF -DWITH_TBB=OFF -DWITH_OPENMP=OFF -DWITH_FFMPEG=OFF -DWITH_GSTREAMER=OFF `
        -DWITH_JPEG=OFF -DWITH_PNG=OFF -DWITH_TIFF=OFF -DWITH_WEBP=OFF -DWITH_OPENJPEG=OFF -DWITH_JASPER=OFF `
        -DWITH_OPENEXR=OFF -DWITH_IMGCODEC_HDR=OFF -DWITH_QUIRC=OFF -DWITH_VTK=OFF -DWITH_GTK=OFF `
        -DBUILD_ZLIB=ON -DCV_TRACE=OFF -DOPENCV_GENERATE_PKGCONFIG=OFF -DBUILD_WASM_INTRIN_TESTS=OFF
    if ($LASTEXITCODE -ne 0) { throw "Cấu hình OpenCV wasm thất bại." }
    cmake --build $opencvBuild --parallel
    if ($LASTEXITCODE -ne 0) { throw "Build OpenCV wasm thất bại." }
    cmake --install $opencvBuild
    if ($LASTEXITCODE -ne 0) { throw "Cài OpenCV wasm thất bại." }
}

$libs = @('libopencv_imgproc', 'libopencv_core', 'libzlib') | ForEach-Object {
    $name = $_
    $lib = Get-ChildItem -LiteralPath $opencv -Recurse -Filter "$name*.a" | Select-Object -First 1
    if (-not $lib) { throw "Không tìm thấy $name trong $opencv." }
    $lib.FullName
}

# 2. docdetect_v3 (giữ nguyên mã nguồn) + cầu nối scan_api.cpp -> một file JS có wasm bên trong.
New-Item -ItemType Directory -Force "$out/obj" | Out-Null
$sources = @('detect', 'geometry', 'lines', 'quads', 'scoring' | ForEach-Object { "$dd3/src/$_.cpp" }) + "$PSScriptRoot/scan_api.cpp"
$flags = @('-std=c++17', '-O3', '-DNDEBUG', "-I$dd3/include", "-I$dd3/src", "-I$opencv/include/opencv4")
if ($simd) { $flags += $simd }
$objects = foreach ($src in $sources) {
    $obj = "$out/obj/$([IO.Path]::GetFileNameWithoutExtension($src)).o"
    em++ @flags -c $src -o $obj
    if ($LASTEXITCODE -ne 0) { throw "Biên dịch $src thất bại." }
    $obj
}

$link = @($objects) + $libs + @('-O3', '-sMODULARIZE=1', '-sEXPORT_NAME=createDocDetect', '-sALLOW_MEMORY_GROWTH=1',
    '-sINITIAL_MEMORY=33554432', '-sFILESYSTEM=0',
    '-sEXPORTED_FUNCTIONS=_malloc,_free,_scan_detect,_scan_result_size,_scan_version',
    '-sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF32,UTF8ToString')
if ($simd) { $link += $simd }
# Wasm nhúng dạng base64 (BINARY_ENCODE=0) để file chỉ chứa ASCII, nhúng an toàn vào chuỗi JS của trang.
em++ @link -sSINGLE_FILE=1 -sSINGLE_FILE_BINARY_ENCODE=0 -sENVIRONMENT=worker -o "$out/docdetect.js"
if ($LASTEXITCODE -ne 0) { throw "Link docdetect.js thất bại." }
em++ @link -sSINGLE_FILE=1 -sSINGLE_FILE_BINARY_ENCODE=0 -sENVIRONMENT=node -o "$out/docdetect.node.js"
if ($LASTEXITCODE -ne 0) { throw "Link docdetect.node.js thất bại." }
Write-Host "Built $out/docdetect.js ($([math]::Round((Get-Item "$out/docdetect.js").Length / 1MB, 2)) MB)"

# 3. Gói lại trang camera (lib/scan/web/scannerPage.generated.ts).
node "$app/scripts/build-scanner-web.mjs"
if ($LASTEXITCODE -ne 0) { throw "Sinh trang camera thất bại." }
