# PBL6 – hệ thống hỗ trợ người khiếm thị đọc sách

Dự án bám theo `Kien_truc_he_thong_PBL6_Dieu_chinh_Android_Admin_Web_AI_Server.docx`. Ứng dụng Android đã có đăng ký, xác nhận email, đăng nhập và đăng xuất bằng Supabase Auth; đã có upload PDF/ảnh, thư viện tài liệu và màn đọc với Reading Controller (đọc theo câu/đoạn/trang, công thức, bảng, hình, tóm tắt trang); chưa có quản trị. Spring Boot điều phối xử lý bất đồng bộ qua AI service và lưu Structured Document; AI service xử lý PDF text layer/scan, OCR, layout, công thức, bảng, hình và hình học cơ bản.

## Cấu trúc

| Thư mục | Vai trò |
| --- | --- |
| `android-app` | Ứng dụng React Native + Expo Router + TypeScript cho Android: đăng ký/đăng nhập Supabase Auth, hồ sơ, đọc tài liệu bằng giọng nói. Camera-mode (phát hiện trang, bố cục, OCR, lưu trữ) chạy trên máy qua module native `modules/docscan`; chỉ ảnh cắt hình/biểu đồ/công thức/bảng được gửi lên server để ChatGPT mô tả. |
| `docdetect_v3` | Thư viện C++ phát hiện 4 góc trang giấy (bản gốc). Mã nguồn `core/` được chép nguyên vào `android-app/modules/docscan/android/src/main/cpp/docdetect_v3/`. |
| `spring-boot-backend` | Một server Java 21: REST API Android, MVC/Thymeleaf Admin, security, data và tích hợp dịch vụ. |
| `ai-service` | FastAPI nội bộ (chỉ Spring Boot gọi, bảo vệ bằng `X-Service-Token`): phân tích PDF (PyMuPDF), OCR/layout (PaddleOCR, PP-StructureV3), công thức (PP-FormulaNet + Math Parser/OpenAI), bảng, hình (Vision LLM), hình học cơ bản và tóm tắt trang. |
| `data` | Nơi lưu file ở máy local, chia thư mục con theo loại: `documents` (file PDF gốc tải lên), `pages` (ảnh từng trang), `figures` (hình minh họa), `formulas` (ảnh công thức đã cắt). Nội dung không được commit; đường dẫn gốc đặt bằng `STORAGE_ROOT` (mặc định `../data`, tính từ `spring-boot-backend`). |

Android gọi Supabase Auth để lấy access token, sau đó gửi token đến Spring Boot khi gọi API. Spring Boot giữ khóa database, ghi file vào thư mục `data` và gọi dịch vụ AI. Trình duyệt Admin cũng sẽ giao tiếp với Spring Boot. Các file `package-info.java` và `.gitkeep` ở những module chưa triển khai đánh dấu vị trí dành cho mã ở các giai đoạn sau.

## Chạy bộ khung hiện tại

Yêu cầu: Node.js 22.13 trở lên và Expo Go tương thích Expo SDK 58 để chạy ứng dụng Android; Java 21, Maven 3.9+ và Python 3.11+ cho backend và AI service. Không cần tài khoản database để chạy chế độ `local` của backend.

### Backend

```powershell
cd spring-boot-backend
mvn clean package
mvn spring-boot:run
```

Kiểm tra `http://localhost:8080/health` → `{"status":"UP","service":"spring-boot-backend"}`. Profile mặc định `local` bỏ qua kết nối DB để kiểm tra bộ khung. Khi bật profile `connected`, Spring sẽ cần biến môi trường database và có thể thử kết nối thật.

### AI service

```powershell
cd ai-service
py -3.11 -m venv .venv311
.\.venv311\Scripts\Activate.ps1
python -m pip install -r requirements.txt
# Tuỳ chọn, nặng: OCR/layout/công thức bằng PaddleOCR (cần Python 3.11, tải model lần đầu)
# python -m pip install -r requirements-ocr.txt
# Kiểm tra nội dung văn bản (TextCNN trong model_safe_content/, cần torch):
python -m pip install -r requirements-moderation.txt
$env:STORAGE_ROOT = '..\data'            # phải trùng STORAGE_ROOT của backend
$env:AI_SERVICE_TOKEN = 'cùng giá trị với backend'
$env:OPENAI_API_KEY = '...'              # tuỳ chọn: mô tả hình, đọc công thức, tóm tắt trang (hoặc ghi vào ai-service/.env)
python -m uvicorn app.main:app --reload --port 8000
python -m pytest
```

Kiểm tra `http://localhost:8000/health` → `{"status":"UP","service":"ai-service"}`. Không cài `requirements-ocr.txt` thì PDF có text layer vẫn đọc được đầy đủ, còn trang scan được đánh dấu lỗi kèm lý do. Không có `OPENAI_API_KEY` thì công thức dùng Math Parser nội bộ, hình dùng mô tả tạm và tóm tắt lấy các câu đầu. `LLM_MODEL` (mặc định `gpt-4.1-mini`, cần model có vision) đổi được model OpenAI. File `ai-service/.env` được nạp tự động và đã bị gitignore. Endpoint nội bộ: `POST /v1/pdf/analyze`, `/v1/pages/process`, `/v1/pages/summarize` (PDF) và `/v1/vision/describe` (mô tả ảnh cắt hình/biểu đồ/công thức/bảng từ camera-mode). `POST /v1/moderation/classify` phân loại nội dung văn bản sau OCR/đọc PDF (CLEAN, PROFANITY_VENTING, HATE_SPEECH, SELF_HARM_CRISIS); chưa cài torch hoặc thiếu model thì trả 503 và app bỏ qua bước kiểm tra. Chỉnh bằng biến môi trường `MODERATION_MODEL_DIR`, `MODERATION_MIN_CONFIDENCE` (mặc định 0.8, dưới ngưỡng thì không cảnh báo), `MODERATION_MIN_TOKENS` (mặc định 3, đoạn ngắn hơn coi là an toàn).

### Android

Ứng dụng Android dùng React Native, Expo Router và TypeScript. Màn hình xác thực hỗ trợ đăng ký bằng họ tên/email/mật khẩu mạnh, xác minh email qua deep link, đăng nhập, quên/đặt lại mật khẩu, lưu phiên trong SecureStore và đăng xuất. Biến môi trường của app (Supabase, `EXPO_PUBLIC_API_URL`) xem trong `android-app/.env.example`.

#### Chạy bằng Expo Go trên Android

1. Cài Node.js phiên bản 22.13 trở lên trên máy tính và Expo Go tương thích với Expo SDK 58 trên điện thoại Android.
2. Kết nối máy tính và điện thoại vào cùng một mạng Wi-Fi.
3. Mở terminal tại thư mục gốc của dự án và chạy:

   ```bash
   cd android-app
   npm install
   npx expo start
   ```

4. Đợi terminal hiển thị mã QR. Mở **Expo Go** trên điện thoại Android, chọn **Scan QR code**, rồi quét mã QR trong terminal. Ứng dụng sẽ mở đến màn hình đăng nhập.

#### Xác minh email và quên mật khẩu

Ứng dụng dùng luồng PKCE: link trong email chỉ chứa `code` dùng một lần, app đổi lấy session với Supabase và chỉ đăng nhập khi Supabase xác nhận. Mật khẩu khi đăng ký/đặt lại phải có tối thiểu 8 ký tự gồm chữ thường, chữ hoa, số và ký tự đặc biệt. Cấu hình cần làm trên Supabase:

1. **Authentication → URL Configuration → Redirect URLs**: thêm `pbl6reader://auth/callback` và `pbl6reader://auth/reset-password`. Khi chạy bằng Expo Go thêm `exp://**` (chỉ dùng lúc phát triển; xóa khi phát hành). Nếu thiếu, Supabase sẽ quay về Site URL mặc định (`localhost:3000`) và trình duyệt báo không truy cập được.
2. **Authentication → Sign In / Providers → Email**: bật Confirm email, đặt độ dài mật khẩu tối thiểu 8 và yêu cầu chữ thường, chữ hoa, số, ký tự đặc biệt để server cũng chặn mật khẩu yếu.
3. Mở link trong email trên chính điện thoại đã yêu cầu (PKCE lưu code verifier trên thiết bị). Scheme `pbl6reader://` chỉ hoạt động với bản build thật; Expo Go dùng `exp://`, và nên mở link bằng Chrome.

#### Đăng nhập bằng Google

Nút **Đăng nhập bằng Google** dùng Supabase OAuth (PKCE): app mở trang xác thực Google, sau khi được cấp quyền Supabase đưa người dùng về `pbl6reader://auth/callback?code=...` và app đổi lấy session. Tài khoản được tạo tự động ở lần đăng nhập đầu (trigger `handle_new_auth_user` lấy email và tên từ Google); Access Token của Google chỉ nằm trong luồng Supabase, app và backend không lưu. Không cần build native mới. Cấu hình cần làm:

1. Google Cloud Console → tạo OAuth Client ID loại **Web application**, thêm Authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Supabase → **Authentication → Sign In / Providers → Google**: bật, dán Client ID và Client Secret.
3. Redirect URLs của Supabase phải có `pbl6reader://auth/callback` (như mục trên).

Tạo bản build thật bằng EAS: `npm install -g eas-cli`, `eas login`, rồi `eas build -p android --profile preview` trong thư mục `android-app`.

Nếu điện thoại không kết nối được qua mạng Wi-Fi, thử `npx expo start --tunnel`. Nếu Expo Go báo SDK không tương thích, cài phiên bản Expo Go dành cho SDK 58 từ https://expo.dev/go.

Các cache Gradle cũ vẫn được giữ nguyên trong `android-app/.gradle/` và `android-app/.gradle-home/`.

### Camera-mode: xử lý trên điện thoại, mô tả hình bằng ChatGPT

Luồng thống nhất **phát hiện trang → phân tích bố cục → đọc**, dùng logic của [doclayout/Scan](doclayout/Scan/README.md) (detect, Tracker, nắn phẳng, hướng trang, bố cục, khử bóng + Tesseract, ghép đoạn/tách câu) chạy native trong module `android-app/modules/docscan`, rồi trình bày lại nội dung theo đúng thứ tự xuất hiện và đọc bằng màn đọc hiện có.

```
màn quét   khung camera (RGBA 256 px) → docdetect_v3 → Tracker (One Euro, xác nhận 2 lần, "đứng yên")
           → lời nhắc giọng nói → tự chụp khi đạt + đứng yên
chụp       detect lại trên ảnh gốc, đối chiếu khung Tracker → nắn phẳng (≤ 2400 px)
           → hướng trang PP-LCNet doc_ori (xoay 90/180/270) → bản "Rõ chữ" để xem
phân tích  bố cục PP-DocLayout-M → Tesseract tiếng Việt (khử bóng, đổi cỡ chữ) cả trang → lưới kẻ bảng
           → ảnh cắt hình / biểu đồ / công thức / bảng → Spring Boot → ai-service → OpenAI → mô tả
dựng       gán từng từ vào vùng → ghép đoạn + tách câu (compose.ts của Scan) → sắp thứ tự đọc → lưu trên máy
đọc        hỏi "… đã xử lý xong, bạn có muốn bắt đầu đọc không?" → đọc từng câu, lệnh giọng nói như trước
```

1. **Phát hiện trang** (`app/scan.tsx`, `lib/scan/tracker.ts`): docdetect_v3 (mã C++ chép nguyên ở `modules/docscan/android/src/main/cpp/docdetect_v3/`, NDK + OpenCV 4.12) trên khung 256 px; Tracker port nguyên `web/tracker.js` của Scan lọc khung (hiện sau 2 lần detect khớp, bỏ ứng viên nhảy lệch 1–2 góc, giữ/mờ khi mất dấu) và báo "đứng yên" ≥ 500 ms — điều kiện tự chụp. Lời nhắc giọng nói giữ như trước (gần/xa theo ngưỡng của Scan: diện tích < 18%, chạm mép < 1%). Khung trang vẽ y nguyên `draw()` của Scan (`components/PageOverlay.tsx`, react-native-svg): mỗi khung vẽ bước Tracker một lần nên khung trượt mượt, ngoài trang tối lại, trong trang tô nhẹ, màu vàng chuyển dần sang xanh khi trang đứng yên (sắp tự chụp), mất trang thì mờ dần.
2. **Chụp** (`PhotoPreprocessor.kt`): như `web/worker.js` của Scan — detect lại trên ảnh gốc, lệch khung Tracker quá 4% thì tin khung Tracker; nắn phẳng ≤ 2400 px; dựng thẳng theo PP-LCNet doc_ori (`DocOrientation.kt`, chỉ xoay khi điểm ≥ 0.6); bản "Rõ chữ" (`DocEnhance.kt`, port `web/enhance.js`) chỉ để xem, OCR đọc bản gốc.
3. **Bố cục + chữ** (`PageAnalyzer.kt`): PP-DocLayout-M với tiền/hậu xử lý của Scan (`LayoutDetector.kt`); Tesseract 5 tiếng Việt (`TesseractOcr.kt`, thư viện Tesseract4Android) sau bước khử bóng + đổi cỡ chữ (`OcrPrep.kt`, port `web/ocr-prep.js`) — Scan đo sai ký tự ~1% so với ~57% khi không khử bóng; lưới kẻ bảng (`TableGrid.kt`).
4. **Mô tả bằng ChatGPT**: ảnh cắt của hình, biểu đồ, công thức và bảng (cạnh dài ≤ 1024 px, JPEG) được gửi lên `POST /api/v1/vision/describe` (Spring Boot, cần đăng nhập) → `POST /v1/vision/describe` (ai-service) → OpenAI. Hình/biểu đồ nhận mô tả ≤ 3 câu, công thức nhận LaTeX + câu đọc tiếng Việt, bảng nhận 1–3 câu tổng quan. Ảnh trang gốc không rời điện thoại; ảnh cắt không được lưu trên máy chủ. Mất mạng hoặc lỗi API thì trang vẫn được đọc với mô tả tạm.
5. **Dựng nội dung theo thứ tự** (`lib/camera/structure.ts`, `lib/camera/compose.ts`): từng từ được gán vào vùng bố cục chứa nó (Tesseract hay gộp những thứ cùng hàng thành một dòng); vùng chữ được ghép đoạn, lọc rác OCR và tách câu theo `compose.ts` chép nguyên từ Scan (xử lý viết tắt TP., ThS., đầu mục, số thập phân...); bỏ đầu trang/chân trang/số trang; thứ tự trên → dưới, trang 2 cột đọc hết cột trái; chú thích đọc liền hình/bảng; bảng đọc tổng quan rồi từng hàng; chữ model bố cục bỏ sót vẫn được đọc.
6. **Hiển thị khung bố cục** (`components/PageLayoutView.tsx`, port `PageImage` + `labels.ts` + `ZoomableView` của Scan): ảnh trang đã nắn có khung bố cục màu theo nhãn kèm chip "tên tiếng Việt + điểm" (vùng điểm ≥ 0.4), chụm hai ngón / chạm hai lần để phóng to, nút "Ẩn/Hiện khung bố cục" (lưu trên máy, mặc định hiện). Màn xem trước hiện khung ngay khi phân tích xong (trong lúc mô tả, lưu); màn đọc tài liệu trên máy hiện ảnh trang + khung và tô vàng vùng đang đọc.
7. **Lưu trữ**: ảnh trang + nội dung + vị trí đọc + kết quả phân tích trang + mô tả ChatGPT của từng vùng (`vision` trong `document.json`) nằm trong bộ nhớ riêng của ứng dụng (`camera-docs/<id>/`), đọc lại không cần gọi server. Vùng chưa mô tả được giữ ảnh cắt `crop-<vùng>.jpg` và được mô tả lại ngầm khi mở Thư viện (có mạng, đã đăng nhập), rồi dựng lại trang không cần OCR lại. Nhấn giữ một tài liệu trên máy trong Thư viện để xoá.

Model ở `android-app/modules/docscan/android/src/main/assets/ocr/` (`layout.onnx`, `layout.json`, `doc_ori.onnx`, `tessdata/vie.traineddata`), tạo lại bằng `python scripts/prepare_ocr_models.py`.

**Chỗ đặt API ChatGPT**: `ai-service/.env` → `OPENAI_API_KEY=sk-...` (và `LLM_MODEL`, mặc định `gpt-4.1-mini`, cần model có vision). Spring Boot và ai-service dùng chung `AI_SERVICE_TOKEN`. Không đặt key trong `android-app/.env` vì biến `EXPO_PUBLIC_*` bị nhúng vào APK. Chưa có key thì ai-service trả 503 và app dùng mô tả tạm.

Camera-mode cần bản build có module native (`eas build -p android --profile development|preview` hoặc `npx expo run:android`); Expo Go không có module này. Giới hạn đã biết: Tesseract đọc công thức kém (công thức dựa vào ChatGPT); OCR chính xác hơn khi trang rộng ≥ 1350 px nên nên chụp gần, đủ sáng; cần APK lớn hơn và máy yếu sẽ chậm hơn vì PP-DocLayout-M (~23MB); bản nhẹ PP-DocLayout-S (~5MB) dùng được bằng `--layout PP-DocLayout-S`; ngưỡng độ nét `minSharpness` trong `lib/scan/thresholds.ts` cần chỉnh lại trên máy thật.

## Cấu hình tài khoản database và dịch vụ ngoài

1. Tạo project Supabase; trong Supabase **Connect** lấy host, port, database và username của kết nối PostgreSQL phù hợp môi trường. Lấy mật khẩu database ở phần cấu hình database của project. Ghi chúng vào biến môi trường `DATABASE_JDBC_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`. JDBC URL phải bắt đầu `jdbc:postgresql://`; thường cần `sslmode=require` khi kết nối Supabase. Ví dụ biến nằm trong [.env.example](.env.example), nhưng file `.env` **không được Maven tự đọc**.
2. Trong Supabase, bật khóa ký JWT bất đối xứng, lấy project URL và địa chỉ JWKS. Ghi vào `SUPABASE_URL`, `SUPABASE_JWKS_URL`. Backend xác minh chữ ký, `iss`, `aud`, thời hạn token và dùng `sub` làm UUID người dùng. Nếu JWKS trả về danh sách khóa rỗng thì project vẫn đang dùng khóa HS256 cũ và cần chuyển sang khóa bất đối xứng.
3. PDF luôn được lưu local trong thư mục `data` (đổi vị trí bằng `STORAGE_ROOT`) vì AI service đọc từ đó; đồng thời được đưa lên Cloudinary để lưu bản sao và render ảnh từng trang (`document_pages.image_url`). Lỗi Cloudinary với PDF (chưa cấu hình, vượt dung lượng gói miễn phí) chỉ được ghi cảnh báo, PDF vẫn được xử lý. Cấu hình Cloudinary bằng `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (tuỳ chọn `CLOUDINARY_FOLDER`). Ảnh chụp camera không còn được tải lên máy chủ (xem mục Camera-mode).
4. Mở PowerShell tại `spring-boot-backend`, nạp biến môi trường cho terminal đó rồi chạy profile `connected`:

```powershell
$env:DATABASE_JDBC_URL = 'jdbc:postgresql://YOUR_HOST:5432/postgres?sslmode=require'
$env:DATABASE_USERNAME = 'postgres.YOUR_PROJECT_REF'
$env:DATABASE_PASSWORD = 'YOUR_DATABASE_PASSWORD'
mvn spring-boot:run '-Dspring-boot.run.profiles=connected'
```

Với `connected`, Flyway quản lý migration trong `src/main/resources/db/migration` và JPA dùng `ddl-auto=validate`. Do schema v1.0.1 đã được tạo thủ công trên Supabase, `baseline-on-migrate=true` sẽ ghi nhận database hiện tại ở phiên bản 1 mà không chạy lại `V1__initial_schema.sql`. `V2__reading_history.sql` thêm cột `reading_sessions.reading_seconds` và chạy tự động khi backend khởi động với profile `connected`. Các thay đổi schema tiếp theo phải tạo file `V3__...sql`, `V4__...sql` và không sửa migration đã áp dụng. Không đặt mật khẩu trong Java, YAML, APK hoặc Git. Tài khoản database được cấu hình **chỉ ở backend**, không đưa vào Android hoặc Admin Web.

## Xác thực và API hồ sơ

Android đăng nhập bằng Supabase Auth rồi gửi access token trong header `Authorization: Bearer <access_token>` đến Spring Boot. Backend không nhận hoặc lưu mật khẩu. Mỗi request sẽ đối chiếu `sub` của JWT với bảng `profiles`; tài khoản `locked` bị từ chối và quyền được ánh xạ thành `ROLE_USER` hoặc `ROLE_ADMIN` từ cột `role`.

| Method | Endpoint | Quyền | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/me` | User/Admin | Lấy hồ sơ hiện tại |
| `PATCH` | `/api/v1/me` | User/Admin | Cập nhật `fullName`, `readingSpeed` |
| `POST` | `/api/v1/documents` | User/Admin | Upload PDF (`sourceType=pdf`), multipart `file` + `sourceType`, tối đa 20MB; lưu vào `data/documents/{id}/`, trả `documentId`, `pageId` (null), `jobId`, `status` rồi được xử lý bất đồng bộ qua AI service. `sourceType=camera` và ảnh JPEG/PNG bị từ chối (400): ảnh chụp được xử lý trên điện thoại |
| `POST` | `/api/v1/vision/describe` | User/Admin | Camera-mode: JSON `{kind: figure\|chart\|formula\|table, imageBase64}` (ảnh cắt JPEG/PNG ≤ 2MB) → `{text, latex, spokenText}` do OpenAI sinh qua AI service. Ảnh không được lưu; lỗi AI service/OpenAI trả 502 |
| `GET` | `/api/v1/documents` | User/Admin | Danh sách tài liệu của chính mình |
| `GET` | `/api/v1/documents/{id}` | Chủ tài liệu | Chi tiết: trạng thái, số trang, loại PDF (`text_layer`/`scan`/`mixed`), trạng thái từng trang; Android poll endpoint này khi đang xử lý |
| `GET` | `/api/v1/documents/{id}/pages/{n}` | Chủ tài liệu | Structured Document của trang: các phần tử theo `readingOrder` (title, paragraph, formula, table, figure, geometry) kèm `spokenText`, `latex`, bảng, mô tả hình và `boundingBox` |
| `POST` | `/api/v1/documents/{id}/pages/{n}/summary` | Chủ tài liệu | Tóm tắt trang (gọi AI lần đầu rồi lưu cache) |
| `GET` | `/api/v1/processing-jobs/{id}` | Chủ tài liệu | Trạng thái job và số trang đã xong/lỗi |
| `POST` | `/api/v1/reading-sessions` | User/Admin | Mở lại phiên đọc gần nhất hoặc tạo mới cho `documentId`, trả vị trí đọc |
| `GET` | `/api/v1/reading-sessions/{id}` | Chủ phiên | Lấy phiên và vị trí đọc |
| `PATCH` | `/api/v1/reading-sessions/{id}/position` | Chủ phiên | Lưu `pageNumber`, `elementId`, `sentenceIndex`, `speed`, `status`, và `readingSecondsDelta` (cộng dồn thời gian đọc) |
| `POST` | `/api/v1/reading-sessions/{id}/commands` | Chủ phiên | Ghi lịch sử lệnh đọc (`command`, `recognizedText`, `success`) |
| `GET` | `/api/v1/reading-sessions/{id}/commands` | Chủ phiên | 50 lệnh gần nhất của phiên |
| `GET` | `/api/v1/reading-history` | User/Admin | Lịch sử đọc: mỗi tài liệu một dòng với trang/câu dừng lại, tổng thời gian đọc, lần đọc gần nhất |
| `GET` | `/api/v1/admin/profiles?page=0&size=20` | Admin | Danh sách người dùng có phân trang, lọc `status`, `role`, `q` (email/tên), kèm số tài liệu |

### Quản trị viên (Admin)

Chỉ `ROLE_ADMIN` (cột `profiles.role = 'admin'`) gọi được `/api/v1/admin/**` và vào được web quản trị `/admin` (xem bên dưới); phạm vi được giữ ở mức vận hành. Để tạo admin đầu tiên, sửa trực tiếp trong database: `update public.profiles set role = 'admin' where email = '...';`.

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `GET` | `/api/v1/admin/profiles/{id}` | Thông tin tài khoản, số tài liệu, số phiên đọc, tổng thời gian đọc, lần đọc gần nhất |
| `PATCH` | `/api/v1/admin/profiles/{id}/status` | Khóa (`locked`) hoặc kích hoạt lại (`active`) kèm `reason`; có hiệu lực ngay ở request kế tiếp. Không tự khóa mình, không khóa quản trị viên cuối cùng (409); được ghi vào nhật ký |
| `GET` | `/api/v1/admin/profiles/{id}/reading-history` | Lịch sử đọc của người dùng |
| `GET` | `/api/v1/admin/profiles/{id}/documents` | Tài liệu của người dùng |
| `GET` | `/api/v1/admin/documents` | Danh sách tài liệu (lọc `status`, `ownerId`, `q`) kèm trạng thái xử lý |
| `GET` | `/api/v1/admin/documents/{id}` | Chi tiết: trạng thái từng trang và các job xử lý |
| `DELETE` | `/api/v1/admin/documents/{id}` | Xóa tài liệu và toàn bộ dữ liệu liên quan (DB, Cloudinary, thư mục local); 409 nếu đang xử lý (trừ khi bị treo quá 30 phút); được ghi vào nhật ký |
| `GET` | `/api/v1/admin/ai/stats?days=7` | Số tài liệu/job/trang thành công-thất bại, tỉ lệ thành công, thời gian xử lý trung bình/lớn nhất, job bị treo |
| `GET` | `/api/v1/admin/ai/jobs` | Request xử lý AI: trạng thái (lọc `status`, `documentId`), số lần thử, thời gian, lỗi, `requestId` |
| `GET` | `/api/v1/admin/logs` | Nhật ký hệ thống (lọc `level`, `eventType`, `since`, `q`): kết quả xử lý tài liệu, thao tác Admin |
| `GET` | `/api/v1/admin/system/status` | AI service UP/DOWN, tài liệu đang xử lý, job treo, số job lỗi và log lỗi/cảnh báo trong 24 giờ qua |

Tài khoản bị khóa nhận 401 ở mọi API (kể cả khi access token Supabase còn hạn) vì backend kiểm tra `profiles.status` ở mỗi request.

#### Web quản trị (Thymeleaf)

Mở `http://localhost:8080/admin` (backend chạy profile `connected`). Giao diện render phía server, tiếng Việt, không dùng CDN hay JS nội tuyến:

| Trang | Đường dẫn | Chức năng |
| --- | --- | --- |
| Tổng quan | `/admin` | AI service UP/DOWN, người dùng, tài liệu đang xử lý, job treo, lỗi 24 giờ; thống kê xử lý AI theo 1/7/30/90 ngày; job và log lỗi gần nhất |
| Người dùng | `/admin/users`, `/admin/users/{id}` | Tìm/lọc, xem tài khoản và mức sử dụng, khóa hoặc kích hoạt lại (kèm lý do), lịch sử đọc, tài liệu của người dùng |
| Tài liệu | `/admin/documents`, `/admin/documents/{id}` | Tìm/lọc, trạng thái từng trang và job, xóa tài liệu cùng dữ liệu liên quan |
| Xử lý AI | `/admin/ai/jobs` | Request xử lý: trạng thái, số lần thử, thời gian, lỗi, `requestId` |
| Nhật ký | `/admin/logs` | `system_logs` lọc theo mức, loại sự kiện, thời gian, từ khóa |

**Cấu hình đăng nhập:** đặt `SUPABASE_ANON_KEY` (khóa anon/publishable công khai: Supabase → Project Settings → API) để backend xác thực email/mật khẩu qua Supabase Auth; tài khoản phải có `profiles.role = 'admin'`. Khi chạy HTTPS đặt thêm `SESSION_COOKIE_SECURE=true`.

**Bảo mật:** đăng nhập bằng session (hết hạn sau 30 phút không hoạt động, cookie HttpOnly + SameSite=Lax), mọi form có token CSRF, mật khẩu chỉ được backend chuyển tiếp tới Supabase để xác thực, không lưu và không ghi log, access token Supabase được kiểm tra bằng đúng bộ giải mã JWT của API. Mỗi request kiểm tra lại tài khoản nên admin bị khóa hoặc hạ quyền sẽ mất phiên ngay. Đăng nhập sai quá 5 lần trong 10 phút theo IP bị chặn tạm thời (bộ đếm trong bộ nhớ, đặt lại khi khởi động lại). Nội dung hiển thị luôn được escape, trang gửi `Content-Security-Policy` và `X-Frame-Options: DENY`; đăng nhập và thao tác khóa/xóa được ghi vào nhật ký.

API thành công trả về `timestamp` và `data`. API lỗi trả về `timestamp`, HTTP `status`, mã `code`, `message`, `path` và danh sách lỗi trường trong `errors`. `readingSpeed` chỉ nhận giá trị từ `0.50` đến `3.00`; kích thước trang admin từ 1 đến 100.

## Điều khiển bằng giọng nói

Màn đọc có nút **Nói lệnh**: app dừng giọng đọc, nói "Đang nghe lệnh", rồi dùng SpeechRecognizer của Android (tiếng Việt, cần Google Speech Services và kết nối mạng) để chuyển giọng nói thành chữ, xác định lệnh và thực hiện. Mỗi lệnh (gõ hoặc nói) được ghi vào lịch sử lệnh của phiên.

| Lệnh nói | Hành động |
| --- | --- |
| "Bắt đầu đọc", "Đọc tiếp" | Đọc / tiếp tục từ vị trí đang dừng |
| "Dừng" | Tạm dừng, giữ nguyên vị trí |
| "Đọc lại", "Đọc lại câu" | Đọc lại đoạn / câu hiện tại |
| "Đọc lại tại trang 5", "Đọc lại tại đoạn 3", "Đọc lại tại câu 2", "Đọc lại từ đầu" | Nhảy tới vị trí rồi đọc |
| "Đọc đoạn trước", "Đọc đoạn tiếp", "Câu trước", "Câu tiếp" | Điều hướng trong trang |
| "Đọc trang tiếp theo", "Đọc trang trước" | Chuyển trang |
| "Đọc công thức", "Mô tả hình" | Chỉ đọc các phần tử công thức / hình trên trang |
| "Đọc bảng theo hàng", "Đọc bảng theo cột" | Đọc bảng |
| "Tóm tắt trang", "Nhanh hơn", "Chậm hơn", "Trợ giúp" | Tóm tắt, đổi tốc độ, nghe danh sách lệnh |

Phản hồi bằng giọng nói cho các trạng thái quan trọng: "Không phát hiện trang sách", "Di chuyển điện thoại sang phải/trái/lên/xuống" (camera), "Đang nhận dạng chữ trên trang" (camera), "Đang tải tài liệu lên", "Đang phân tích tài liệu", "Đã hoàn thành xử lý", "Đang đọc trang N", "Đã tạm dừng", và các lỗi (không có quyền micro, không nghe thấy gì, không hiểu lệnh). Phần nhận dạng giọng nói cần bản build EAS mới; bản build cũ vẫn chạy nhưng nút Nói lệnh sẽ báo thiết bị chưa hỗ trợ.

## Giai đoạn tiếp theo

1. Chạy thử PaddleOCR/PP-StructureV3/PP-FormulaNet với model thật và tinh chỉnh adapter, ngưỡng hình học.
2. Admin Web.

Lưu ý: ứng dụng dùng thêm `expo-image-picker`, `expo-document-picker` và `expo-speech-recognition` (native plugin) nên cần build EAS mới, không chỉ `eas update`.

