cmake_minimum_required(VERSION 3.22.1)
project(docscan LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# OpenCV lấy từ AAR org.opencv:opencv qua prefab (cùng bản với react-native-vision-camera/app).
# docdetect_v3 chỉ dùng core + imgproc, đều nằm trong libopencv_java4.so.
find_package(OpenCV REQUIRED CONFIG)

set(DOCDETECT_DIR ${CMAKE_CURRENT_SOURCE_DIR}/src/main/cpp/docdetect_v3)

# Biên dịch thẳng mã nguồn docdetect_v3 (không dùng CMakeLists gốc vì nó tìm OpenCV theo COMPONENTS,
# không khớp với gói prefab của Android).
add_library(docscan SHARED
  ${DOCDETECT_DIR}/src/detect.cpp
  ${DOCDETECT_DIR}/src/geometry.cpp
  ${DOCDETECT_DIR}/src/lines.cpp
  ${DOCDETECT_DIR}/src/quads.cpp
  ${DOCDETECT_DIR}/src/scoring.cpp
  src/main/cpp/docscan_jni.cpp
)

target_include_directories(docscan PRIVATE ${DOCDETECT_DIR}/include ${DOCDETECT_DIR}/src)
target_compile_options(docscan PRIVATE -O3 -Wall -fexceptions -frtti)
target_link_libraries(docscan android log OpenCV::opencv_java4)
