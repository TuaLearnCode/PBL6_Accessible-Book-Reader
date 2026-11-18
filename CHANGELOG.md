# Changelog

Mọi thay đổi đáng chú ý của dự án được ghi lại trong file này.

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/) và các commit tuân theo
[Conventional Commits](https://www.conventionalcommits.org/) (xem [commitlint.config.js](commitlint.config.js)).

## Quy tắc commit

Cấu trúc: `<type>(<scope>): <subject>`

| Type | Ý nghĩa |
| --- | --- |
| `feat` | Tính năng mới |
| `fix` | Sửa lỗi |
| `docs` | Thay đổi tài liệu |
| `style` | Formatting, không thay đổi logic |
| `refactor` | Refactor code |
| `test` | Thêm/sửa test |
| `chore` | Cập nhật build, config, dependencies |
| `perf` | Cải thiện hiệu suất |
| `ci` | Thay đổi CI/CD |
| `revert` | Revert commit trước |
| `build` | Thay đổi build system |

Ràng buộc: type viết thường; subject không rỗng và không kết thúc bằng dấu chấm; header tối đa 100 ký tự.

Ví dụ: `feat(android-app): thêm màn hình đăng nhập`, `fix(spring-boot-backend): sửa lỗi xác thực JWT`.

## Quy tắc ghi changelog (mặc định)

Mỗi lần hoàn thành một chức năng hoặc nhóm thay đổi, thêm một mục mới theo ngày, đặt ngay phía trên mục theo ngày gần nhất (mới nhất ở trên, sau phần `[Unreleased]`), theo đúng mẫu:

```
## YYYY-MM-DD — <Tên ngắn của thay đổi>

- **Tên chức năng:** <chức năng/nền tảng được làm>
- **Người thực hiện:** <họ tên người làm>

### ADD

- `<đường dẫn file đầy đủ từ thư mục gốc>`: <mô tả ngắn>

### CHANGED

- `<đường dẫn file>`: <mô tả ngắn>

### FIX

- <lỗi đã khắc phục hoặc hành vi được bảo đảm>
```

- Mỗi file một gạch đầu dòng, ghi đường dẫn đầy đủ (ví dụ `android-app/lib/api.ts`), không gộp nhiều file vào một dòng.
- Giữ đúng ba phần `ADD`, `CHANGED`, `FIX` viết hoa; phần không có nội dung có thể bỏ.
- Không ghi các dòng `Added/Changed` rời rạc; `[Unreleased]` chỉ là tiêu đề giữ chỗ, mọi thay đổi đều đặt trong mục theo ngày bên dưới.

## [Unreleased]

## 2026-11-15 — Port thuật toán docdetect (native) sang camera của app

- **Tên chức năng:** Nhận diện trang giấy trong Camera Mode theo thuật toán `native/docdetect`: đoạn thẳng, đường dài, tứ giác, chấm điểm độ phủ biên x tương phản
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/docdetect/core.ts`: lõi thuần JS port từ `native/docdetect` (gộp đoạn thành đường, sinh tứ giác từ cặp cạnh đối, chấm điểm từng cạnh, chọn ứng viên tốt nhất)
- `android-app/lib/scan/docdetect/params.ts`: tham số mặc định của thuật toán (hạ `contrastFull` còn 8 và `minScore` còn 0.22 so với native để chịu được nền sáng)
- `android-app/lib/scan/__tests__/docdetect.test.ts`: test lõi bằng cảnh dựng bằng JS

### CHANGED

- `android-app/lib/scan/detectPage.ts`: viết lại `findPageQuad` thành `detectPage` (đóng hình thái, Sobel, Canny, đoạn thẳng từ đường viền, ứng viên vùng Otsu sáng/tối/khoảng cách nền) rồi gọi lõi; giữ `findPageQuad`, `measureGray`, `cropToQuad`, `analyzeGray`
- `android-app/lib/scan/geometry.ts`: chỉ còn `boxCorners`, bỏ các hàm chọn ứng viên cũ
- `android-app/lib/scan/__tests__/geometry.test.ts`: bỏ test của các hàm đã xoá
- `android-app/lib/scan/selfTest.ts`: thêm kiểm tra chạy `detectPage` trên trang giả và đo thời gian

## 2026-11-14 — Sửa nhận diện trang giấy (nền sáng, trang sát khung)

- **Tên chức năng:** Phát hiện 4 góc trang giấy trong Camera Mode (F11)
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/geometry.ts`: hàm hình học thuần (sắp xếp góc, 4 góc từ hình chữ nhật xoay, điểm bám cạnh của viền, chọn ứng viên tốt nhất)
- `android-app/lib/scan/__tests__/geometry.test.ts`: test cho geometry

### CHANGED

- `android-app/lib/scan/detectPage.ts`: viết lại `findPageQuad`: kết hợp tách Otsu và Canny với ngưỡng theo độ sáng ảnh, lấy 4 góc từ bao lồi với dung sai tăng dần (có dự phòng hình chữ nhật xoay), chọn ứng viên có viền bám cạnh thật
- `android-app/app/scan.tsx`: lỗi phân tích khung hình hiện trên màn hình và ghi `console.warn` thay vì bị nuốt

### FIX

- Không nhận diện được trang giấy trên nền sáng/tương phản thấp (Canny cố định 50/150 bỏ sót cạnh) và khi trang sát mép khung hoặc bị cong (viền không khép kín, xấp xỉ đa giác dung sai cố định)

## 2026-11-14 — Camera Mode: ổn định kết quả, overlay polygon và bảng thông số

- **Tên chức năng:** Hoàn thiện F11–F12 theo đặc tả thuật toán: làm mượt EMA + hysteresis, tách tilt và méo phối cảnh, đo sáng/nét trong vùng trang, overlay polygon 4 góc, bảng thông số realtime. Cần EAS build mới vì thêm `react-native-svg`.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/stabilizer.ts`: EMA cho 4 góc/độ sáng/độ nét, giữ trang vài khung khi mất, hysteresis trạng thái
- `android-app/components/PageOverlay.tsx`: vẽ polygon và 4 góc trang lên preview bằng react-native-svg
- `android-app/components/MetricsPanel.tsx`: bảng coverage, brightness, blur, tilt, skew, center offset, FPS xử lý
- `android-app/lib/scan/__tests__/stabilizer.test.ts`: test EMA, hysteresis, skew và phân biệt TILT với PERSPECTIVE

### CHANGED

- `android-app/lib/scan/types.ts`: thêm trạng thái `PERSPECTIVE` và kiểu `Geometry`
- `android-app/lib/scan/thresholds.ts`: thêm ngưỡng méo, hệ số EMA, số khung hysteresis, chu kỳ phân tích 80 ms và cập nhật UI 120 ms
- `android-app/lib/scan/quality.ts`: thêm `perspectiveSkew`, `computeGeometry`, kiểm tra PERSPECTIVE sau TILT
- `android-app/lib/scan/detectPage.ts`: đo độ sáng và độ nét trong vùng trang (`cropToQuad`) thay vì toàn khung
- `android-app/lib/scan/voiceGuide.ts`: thêm lời nhắc "giữ điện thoại song song với trang giấy"
- `android-app/app/scan.tsx`: dùng stabilizer, vẽ overlay, hiển thị bảng thông số, phân tích khoảng 12 lần/giây và cập nhật UI tối đa khoảng 8 lần/giây
- `android-app/package.json`: thêm react-native-svg

## 2026-11-14 — Camera Mode: phát hiện trang, hướng dẫn giọng nói, tự chụp và upload Cloudinary

- **Tên chức năng:** Chụp tài liệu bằng camera (F10–F16): mở camera, phát hiện trang, đánh giá ảnh, hướng dẫn bằng giọng nói, tự chụp, tiền xử lý và upload kèm Cloudinary. Cần EAS build mới vì thêm native module (VisionCamera, fast-opencv).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/app/scan.tsx`: màn hình Camera Mode (xin quyền, preview, phân tích khung hình, lời nhắc, tự chụp, nút chụp thủ công, dự phòng camera hệ thống)
- `android-app/hooks/useCameraSession.ts`: quyền camera và bật/tắt camera theo màn hình đang hiển thị và trạng thái nền/tiền cảnh
- `android-app/lib/scan/types.ts`: kiểu Quad, ScanState (READY, NO_PAGE, TOO_DARK, BLUR, TILT, OFF_CENTER, TOO_FAR, TOO_CLOSE)
- `android-app/lib/scan/thresholds.ts`: ngưỡng đánh giá ảnh, tự chụp và chống lặp lời nhắc
- `android-app/lib/scan/frame.ts`: lấy mẫu mặt phẳng Y của khung YUV thành ảnh xám nhỏ đã xoay thẳng
- `android-app/lib/scan/detectPage.ts`: OpenCV tìm 4 góc trang (blur, Canny, contour) và đo độ sáng, độ nét
- `android-app/lib/scan/quality.ts`: đánh giá tỷ lệ trang, độ lệch tâm, độ nghiêng, độ sáng, độ nét
- `android-app/lib/scan/voiceGuide.ts`: chuyển trạng thái thành lời nhắc tiếng Việt, chống lặp liên tục
- `android-app/lib/scan/speech.ts`: đọc lời nhắc bằng expo-speech (vi-VN)
- `android-app/lib/scan/autoCapture.ts`: máy trạng thái đếm N khung READY liên tiếp, chống chụp trùng
- `android-app/lib/scan/preprocess.ts`: cắt trang, sửa phối cảnh, tăng tương phản khi ảnh nhạt, nén dưới 20MB
- `android-app/lib/scan/__tests__/scan.test.ts`: test cho quality, autoCapture, voiceGuide, downsampleGray
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/FileStorage.java`: giao diện kho lưu trữ ảnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/CloudinaryFileStorage.java`: upload và xoá ảnh trên Cloudinary
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/StoredFile.java`: kết quả lưu (url, publicId)
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/StorageException.java`: lỗi dịch vụ lưu trữ
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentPageRepository.java`: repository trang tài liệu
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ProcessingJobRepository.java`: repository job xử lý
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/CameraUploadResponse.java`: phản hồi documentId, pageId, jobId, status
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentServiceCameraTest.java`: test kiểm tra tệp upload camera

### CHANGED

- `android-app/package.json`: thêm react-native-vision-camera, react-native-vision-camera-worklets, react-native-nitro-modules, react-native-nitro-image, react-native-fast-opencv, expo-speech, expo-image-manipulator, expo-dev-client, vitest và script `test`
- `android-app/app.json`: khai báo quyền `android.permission.CAMERA`
- `android-app/app/(tabs)/index.tsx`: nút "Chụp ảnh" mở màn hình `/scan` thay cho camera hệ thống
- `android-app/lib/api.ts`: `uploadDocument` có thể trả `CameraUploadResult` (documentId, pageId, jobId, status)
- `spring-boot-backend/pom.xml`: thêm cloudinary-http45
- `spring-boot-backend/src/main/resources/application-connected.yml`: thêm cấu hình `app.cloudinary.*` đọc từ biến môi trường
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentService.java`: thêm `uploadCamera` (Cloudinary + bản sao local trong `data/documents/camera-mode/`, tạo Document, DocumentPage số 1 và ProcessingJob `ocr` trạng thái queued trong một transaction)
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/DocumentController.java`: nguồn `camera` trả `CameraUploadResponse`, nguồn `pdf` giữ nguyên
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/GlobalExceptionHandler.java`: lỗi lưu trữ trả 502 `STORAGE_ERROR`
- `.env.example`: thêm CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER
- `README.md`: cập nhật mô tả API upload và cấu hình Cloudinary

## 2026-11-14 — Hồ sơ người dùng, tốc độ đọc mặc định và chọn nguồn đọc

- **Tên chức năng:** Xem/cập nhật hồ sơ, tốc độ đọc mặc định, màn hình chính chọn nguồn đọc (chụp ảnh, PDF) và upload tài liệu
- **Người thực hiện:** Huỳnh Trương Thảo Duyên

### ADD

- `android-app/app/(tabs)/_layout.tsx`: thêm thanh tab "Trang chủ" và "Hồ sơ" cỡ chữ lớn, có nhãn accessibility; chuyển về đăng nhập khi không có session.
- `android-app/app/(tabs)/index.tsx`: thêm màn hình chính với ba nguồn đọc "Chụp ảnh", "Chọn file PDF", "Chọn ảnh từ thư viện", hiển thị tốc độ đọc hiện tại và thông báo lỗi.
- `android-app/app/(tabs)/profile.tsx`: thêm màn xem hồ sơ cá nhân (họ tên, email, tốc độ đọc mặc định, vai trò, trạng thái), nút "Chỉnh sửa hồ sơ", "Thử tải lại" và "Đăng xuất".
- `android-app/app/edit-profile.tsx`: thêm màn cập nhật họ tên và tốc độ đọc mặc định 0.50–3.00 (bước 0.25 bằng nút −/+), lưu qua `PATCH /api/v1/me`.
- `android-app/app/source-preview.tsx`: thêm màn xem trước ảnh/PDF đã chọn, tải lên backend, hiển thị lỗi và cho phép thử lại hoặc chọn lại.
- `android-app/contexts/ProfileContext.tsx`: thêm context dùng chung hồ sơ người dùng, tải theo `userId` và xóa khi đăng xuất.
- `android-app/lib/pickers.ts`: thêm `takePhoto`, `pickImage`, `pickPdf` (xin quyền camera, giới hạn 20MB) và `formatSize`.
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/DocumentController.java`: thêm `POST /api/v1/documents` (multipart `file`, `sourceType`) và `GET /api/v1/documents`.
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentService.java`: thêm nghiệp vụ upload (kiểm tra MIME, chữ ký tệp, khớp nguồn camera/pdf), lưu file vào `data/documents/{id}/` và liệt kê tài liệu của chủ sở hữu.
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentRepository.java`: thêm truy vấn tài liệu theo chủ sở hữu.
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/DocumentResponse.java`: thêm response tài liệu.
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/InvalidUploadException.java`: thêm lỗi tệp tải lên không hợp lệ.

### CHANGED

- `android-app/app/home.tsx`: xóa, thay bằng `app/(tabs)/index.tsx` và `app/(tabs)/profile.tsx`.
- `android-app/app/_layout.tsx`: bọc thêm `ProfileProvider` bên trong `AuthProvider`.
- `android-app/components/AuthScreen.tsx`, `android-app/app/auth/callback.tsx`, `android-app/app/auth/reset-password.tsx`, `android-app/app/verify-email.tsx`: chuyển hướng sau đăng nhập từ `/home` sang `/(tabs)`.
- `android-app/lib/api.ts`: thêm `updateMyProfile`, `uploadDocument`, kiểu `DocumentSummary`; gom gọi API vào hàm `request` dùng chung (timeout, thông báo lỗi từ backend).
- `android-app/app.json`: đăng ký plugin `expo-image-picker` (nội dung xin quyền camera/thư viện bằng tiếng Việt) và `expo-document-picker`; cần build EAS mới.
- `android-app/package.json`, `android-app/package-lock.json`: thêm `expo-image-picker`, `expo-document-picker`.
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/GlobalExceptionHandler.java`: thêm xử lý tệp sai loại (400), thiếu tham số (400) và vượt dung lượng (413).
- `spring-boot-backend/src/main/resources/application.yml`: giới hạn multipart 20MB cho tệp và 21MB cho request.
- `README.md`: thêm `POST/GET /api/v1/documents` vào bảng API, cập nhật bước tiếp theo và ghi chú cần build EAS mới.

### FIX

- Tệp tải lên được đối chiếu loại MIME với nội dung thực tế (JPEG/PNG/PDF), tên file lưu cố định theo UUID và kiểm tra đường dẫn nằm trong thư mục lưu trữ, tránh path traversal.
- Người dùng từ chối quyền camera nhận thông báo tiếng Việt thay vì lỗi im lặng; tệp lớn hơn 20MB bị chặn ngay trên ứng dụng.
- Các nút, giá trị tốc độ đọc và lỗi có nhãn accessibility và vùng thông báo trực tiếp để dùng được với trình đọc màn hình.

## 2026-11-01 — Xác minh email, quên mật khẩu và mật khẩu mạnh

- **Tên chức năng:** Xác minh email (PKCE), quên/đặt lại mật khẩu và quy tắc mật khẩu mạnh trên Android
- **Người thực hiện:** Huỳnh Trương Thảo Duyên

### ADD

- `android-app/lib/auth-callback.ts`: tạo callback URL (`pbl6reader://auth/callback`) và kiểm tra định dạng mã `code`.
- `android-app/app/auth/callback.tsx`: đổi `code` lấy session bằng `exchangeCodeForSession`, chỉ coi là thành công khi Supabase xác nhận.
- `android-app/app/verify-email.tsx`: màn "Kiểm tra email", gửi lại email có thời gian chờ 60 giây.
- `android-app/app/forgot-password.tsx`: gửi email đặt lại mật khẩu, thông báo trung tính không lộ email có tồn tại hay không.
- `android-app/app/auth/reset-password.tsx`: xác nhận `code`, đặt mật khẩu mới và đăng xuất các phiên khác.
- `android-app/lib/password.ts`: quy tắc mật khẩu mạnh (tối thiểu 8 ký tự, có chữ thường, chữ hoa, số và ký tự đặc biệt) cho đăng ký và đặt lại mật khẩu.
- `android-app/eas.json`: cấu hình EAS Build (`development`, `preview` tạo APK, `production`) để có bản build dùng được scheme `pbl6reader://`.

### CHANGED

- `android-app/lib/supabase.ts`: dùng `flowType: 'pkce'`, link trong email chỉ mang mã dùng một lần thay vì token.
- `android-app/components/AuthScreen.tsx`: đăng ký gửi kèm `emailRedirectTo`, chuyển sang `/verify-email` khi chưa có session hoặc gặp `email_not_confirmed`, kiểm tra mật khẩu mạnh khi đăng ký (đăng nhập không đổi để tài khoản cũ vẫn vào được), thêm liên kết "Quên mật khẩu?".
- `android-app/lib/auth-errors.ts`: thêm thông báo cho `otp_expired`, `flow_state_not_found`, `flow_state_expired`, `same_password`; cập nhật `weak_password` theo quy tắc mới.
- `android-app/app.json`: thêm `extra.eas.projectId` và cấu hình router.

### FIX

- `android-app/components/AuthScreen.tsx`: đăng ký bằng email đã tồn tại (Supabase trả user giả có `identities` rỗng khi bật chống dò email) nay hiện lỗi "Email này đã được đăng ký." thay vì màn "Kiểm tra email".

## 2026-10-28 — Commitlint, Expo SDK 58 và lưu file local

- **Tên chức năng:** Thiết lập quy ước commit, nâng Expo SDK và chuyển lưu trữ file sang thư mục local
- **Người thực hiện:** Huỳnh Trương Thảo Duyên

### ADD

- `commitlint.config.js`: cấu hình commitlint theo Conventional Commits.
- `CHANGELOG.md`: file changelog chung của dự án.
- `data/{documents,pages,figures,formulas}`: thư mục lưu file local thay cho Cloudinary.

### CHANGED

- `android-app/package.json`, `android-app/package-lock.json`: nâng Expo SDK 57 lên 58 (expo 58.0.20, react-native 0.88.0, react 19.3.0, expo-router 58) để chạy được với Expo Go SDK 58.
- `README.md`: cập nhật yêu cầu Expo Go sang SDK 58 và hướng dẫn lưu file local.
- `spring-boot-backend/src/main/resources/application.yml`: thêm cấu hình `app.storage.root` (`STORAGE_ROOT`).
- `.env.example`: bỏ các biến `CLOUDINARY_*`.
- `.gitignore`: cập nhật để bỏ qua dữ liệu trong `data`.

## 2026-10-21 — Đăng ký và đăng nhập End User

- **Tên chức năng:** Xác thực tài khoản End User trên Android
- **Người thực hiện:** Huỳnh Trương Thảo Duyên

### ADD

- `android-app/lib/supabase.ts`: khởi tạo Supabase client bằng Project URL/publishable key, lưu session trong Expo SecureStore và bật tự làm mới token.
- `android-app/contexts/AuthContext.tsx`: phục hồi session khi mở ứng dụng, theo dõi thay đổi đăng nhập và quản lý refresh token theo trạng thái foreground/background.
- `android-app/components/AuthScreen.tsx`: thêm biểu mẫu đăng nhập/đăng ký, validation email, mật khẩu, xác nhận mật khẩu, trạng thái tải và lỗi tiếng Việt hỗ trợ accessibility.
- `android-app/app/register.tsx`: thêm route đăng ký End User.
- `android-app/app/home.tsx`: thêm màn hình sau đăng nhập, tải hồ sơ từ `/api/v1/me` bằng Bearer token và đăng xuất.
- `android-app/lib/api.ts`: thêm client gọi Spring Boot có timeout và xử lý lỗi API.
- `android-app/lib/auth-errors.ts`: ánh xạ mã lỗi Supabase Auth sang thông báo tiếng Việt.
- `android-app/.env.example`: thêm mẫu Project URL, publishable key và Spring Boot API URL dành cho Expo.

### CHANGED

- `android-app/app/index.tsx`: thay màn hình minh họa bằng đăng nhập Supabase thực tế.
- `android-app/app/_layout.tsx`: bọc router bằng `AuthProvider` để dùng session trên toàn ứng dụng.
- `android-app/package.json`, `android-app/package-lock.json`: thêm `@supabase/supabase-js`, `react-native-url-polyfill` và `expo-secure-store`.
- `android-app/app.json`: đăng ký config plugin `expo-secure-store`.
- `android-app/README.md`, `README.md`: cập nhật cấu hình, cách chạy và trạng thái chức năng xác thực.

### FIX

- Session được phục hồi sau khi mở lại ứng dụng và tự làm mới khi ứng dụng hoạt động.
- Không ghi mật khẩu, database password hoặc Supabase secret/service role key vào mã nguồn hay bộ nhớ ứng dụng.
- Tài khoản mới luôn nhận role mặc định `user` thông qua trigger `handle_new_auth_user` đã có trong schema.

## 2026-10-21 — Schema, Supabase JWT, phân quyền và chuẩn hóa API

- **Tên chức năng:** Nền tảng dữ liệu và bảo mật cho API v1
- **Người thực hiện:** Huỳnh Trương Thảo Duyên

### ADD

- `spring-boot-backend/src/main/resources/db/migration/V1__initial_schema.sql`: thêm migration Flyway từ schema PBL6/SRS v1.0.1, gồm 8 PostgreSQL enum, 12 bảng, khóa ngoại, check constraint, index, trigger đảm bảo dữ liệu chéo bảng, trigger đồng bộ `profiles` từ `auth.users`, RLS và quyền đọc cho Supabase client.
- `spring-boot-backend/src/main/java/com/pbl6/reading/entity/enums/*.java`: thêm enum Java tương ứng với các enum PostgreSQL (`AppRole`, `AccountStatus`, `DocumentSource`, `DocumentStatus`, `PageStatus`, `ElementType`, `ReadingStatus`, `JobStatus`).
- `spring-boot-backend/src/main/java/com/pbl6/reading/entity/*.java`: thêm 12 JPA entity (`Profile`, `Document`, `DocumentPage`, `DocumentElement`, `Formula`, `Figure`, `DocumentTable`, `ReadingSession`, `ReadingPosition`, `VoiceCommandLog`, `ProcessingJob`, `SystemLog`), gồm quan hệ, kiểu JSONB, named enum, UUID và timestamp.
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ProfileRepository.java`: thêm truy cập dữ liệu hồ sơ phục vụ xác thực và API.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/SupabaseJwtConfig.java`: thêm bộ giải mã JWT ES256/RS256 qua Supabase JWKS, xác minh issuer, audience, thời hạn và chữ ký.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/SupabaseJwtAuthenticationConverter.java`: ánh xạ `sub` sang hồ sơ, từ chối tài khoản thiếu/khóa và tạo `ROLE_USER`/`ROLE_ADMIN` từ database.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/RestAuthenticationEntryPoint.java`: chuẩn hóa lỗi 401 dạng JSON.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/RestAccessDeniedHandler.java`: chuẩn hóa lỗi 403 dạng JSON.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/LocalSecurityConfig.java`: giữ chế độ local không cần database/JWT và chỉ công khai health check.
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/*.java`: thêm response envelope, error model, field error, pagination, profile response và request cập nhật hồ sơ có validation.
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/ProfileService.java`: thêm nghiệp vụ đọc/cập nhật hồ sơ và danh sách hồ sơ phân trang.
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ProfileController.java`: thêm `GET/PATCH /api/v1/me`.
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/AdminProfileController.java`: thêm `GET /api/v1/admin/profiles` dành cho admin.
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/ResourceNotFoundException.java`: thêm lỗi không tìm thấy tài nguyên.
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/GlobalExceptionHandler.java`: chuẩn hóa lỗi validation, JSON, quyền truy cập, xung đột dữ liệu, 404 và lỗi hệ thống.
- `spring-boot-backend/src/test/java/com/pbl6/reading/security/SupabaseJwtAuthenticationConverterTest.java`: kiểm thử ánh xạ quyền admin và chặn tài khoản khóa.
- `spring-boot-backend/src/test/java/com/pbl6/reading/dto/UpdateProfileRequestTest.java`: kiểm thử request rỗng, giới hạn tốc độ đọc và dữ liệu hợp lệ.

### CHANGED

- `spring-boot-backend/pom.xml`: thêm OAuth2 Resource Server, Flyway PostgreSQL và Lombok.
- `spring-boot-backend/src/main/resources/application-connected.yml`: bật Flyway baseline cho schema đã có, đổi Hibernate sang `validate`, cấu hình UTC và Supabase JWT.
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/SecurityConfig.java`: chuyển sang API stateless, bật Bearer JWT và phân quyền URL theo USER/ADMIN.
- `.env.example`: thêm `SUPABASE_JWT_AUDIENCE`.
- `README.md`: cập nhật migration, xác thực, hợp đồng API và bước tiếp theo.

### FIX

- Tài khoản `locked` không còn có thể truy cập API dù JWT vẫn còn hạn.
- Quyền admin được lấy lại từ database trên mỗi request, tránh tiếp tục dùng quyền cũ sau khi role/status thay đổi.
- Các lỗi 400/401/403/404/409/500 có cùng cấu trúc phản hồi và không trả stack trace cho client.
