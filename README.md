# PBL6 – hệ thống hỗ trợ người khiếm thị đọc sách

Dự án bám theo `Kien_truc_he_thong_PBL6_Dieu_chinh_Android_Admin_Web_AI_Server.docx`. Ứng dụng Android đã có đăng ký, xác nhận email, đăng nhập và đăng xuất bằng Supabase Auth; chưa có upload, OCR, quản trị hay chức năng đọc sách. Spring Boot đã có schema/entity, Flyway, xác thực Supabase JWT và API hồ sơ đầu tiên; AI service vẫn ở giai đoạn khởi tạo.

## Cấu trúc

| Thư mục | Vai trò |
| --- | --- |
| `android-app` | Ứng dụng React Native + Expo Router + TypeScript cho Android; có đăng ký/đăng nhập Supabase Auth và màn hình hồ sơ cơ bản. 
| `spring-boot-backend` | Một server Java 21: REST API Android, MVC/Thymeleaf Admin, security, data và tích hợp dịch vụ. |
| `ai-service` | FastAPI: có sẵn chỗ cho PDF, OCR, layout, formula, table, vision và workers. |
| `data` | Nơi lưu file ở máy local, chia thư mục con theo loại: `documents` (file gốc PDF/ảnh tải lên), `pages` (ảnh từng trang), `figures` (hình minh họa), `formulas` (ảnh công thức đã cắt). Nội dung không được commit; đường dẫn gốc đặt bằng `STORAGE_ROOT` (mặc định `../data`, tính từ `spring-boot-backend`). |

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
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Kiểm tra `http://localhost:8000/health` → `{"status":"UP","service":"ai-service"}`. `requirements.txt` chỉ chứa thư viện đủ để chạy khung API; thư viện OCR/PDF sẽ được thêm khi làm chức năng AI.

### Android

Ứng dụng Android dùng React Native, Expo Router và TypeScript. Màn hình xác thực hỗ trợ đăng ký bằng họ tên/email/mật khẩu mạnh, xác minh email qua deep link, đăng nhập, quên/đặt lại mật khẩu, lưu phiên trong SecureStore và đăng xuất. Xem cấu hình Supabase và Spring Boot API trong [README của android-app](android-app/README.md).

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

Tạo bản build thật bằng EAS: `npm install -g eas-cli`, `eas login`, rồi `eas build -p android --profile preview` trong thư mục `android-app`.

Nếu điện thoại không kết nối được qua mạng Wi-Fi, thử `npx expo start --tunnel`. Nếu Expo Go báo SDK không tương thích, cài phiên bản Expo Go dành cho SDK 58 từ https://expo.dev/go.

Mã và cấu hình Android Java trước khi chuyển đổi được lưu ở `android-app/legacy-native/`. Các cache Gradle cũ vẫn được giữ nguyên trong `android-app/.gradle/` và `android-app/.gradle-home/`. Xem thêm [README của android-app](android-app/README.md).

## Cấu hình tài khoản database và dịch vụ ngoài

1. Tạo project Supabase; trong Supabase **Connect** lấy host, port, database và username của kết nối PostgreSQL phù hợp môi trường. Lấy mật khẩu database ở phần cấu hình database của project. Ghi chúng vào biến môi trường `DATABASE_JDBC_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`. JDBC URL phải bắt đầu `jdbc:postgresql://`; thường cần `sslmode=require` khi kết nối Supabase. Ví dụ biến nằm trong [.env.example](.env.example), nhưng file `.env` **không được Maven tự đọc**.
2. Trong Supabase, bật khóa ký JWT bất đối xứng, lấy project URL và địa chỉ JWKS. Ghi vào `SUPABASE_URL`, `SUPABASE_JWKS_URL`. Backend xác minh chữ ký, `iss`, `aud`, thời hạn token và dùng `sub` làm UUID người dùng. Nếu JWKS trả về danh sách khóa rỗng thì project vẫn đang dùng khóa HS256 cũ và cần chuyển sang khóa bất đối xứng.
3. PDF được lưu local trong thư mục `data` (đổi vị trí bằng `STORAGE_ROOT`). Ảnh chụp từ camera được đưa lên Cloudinary: tạo tài khoản Cloudinary và đặt `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (tuỳ chọn `CLOUDINARY_FOLDER`); thiếu cấu hình thì upload ảnh camera bị từ chối với lỗi 502.
4. Mở PowerShell tại `spring-boot-backend`, nạp biến môi trường cho terminal đó rồi chạy profile `connected`:

```powershell
$env:DATABASE_JDBC_URL = 'jdbc:postgresql://YOUR_HOST:5432/postgres?sslmode=require'
$env:DATABASE_USERNAME = 'postgres.YOUR_PROJECT_REF'
$env:DATABASE_PASSWORD = 'YOUR_DATABASE_PASSWORD'
mvn spring-boot:run '-Dspring-boot.run.profiles=connected'
```

Với `connected`, Flyway quản lý migration trong `src/main/resources/db/migration` và JPA dùng `ddl-auto=validate`. Do schema v1.0.1 đã được tạo thủ công trên Supabase, `baseline-on-migrate=true` sẽ ghi nhận database hiện tại ở phiên bản 1 mà không chạy lại `V1__initial_schema.sql`. Các thay đổi schema tiếp theo phải tạo file `V2__...sql`, `V3__...sql` và không sửa migration đã áp dụng. Không đặt mật khẩu trong Java, YAML, APK hoặc Git. Tài khoản database được cấu hình **chỉ ở backend**, không đưa vào Android hoặc Admin Web.

## Xác thực và API hồ sơ

Android đăng nhập bằng Supabase Auth rồi gửi access token trong header `Authorization: Bearer <access_token>` đến Spring Boot. Backend không nhận hoặc lưu mật khẩu. Mỗi request sẽ đối chiếu `sub` của JWT với bảng `profiles`; tài khoản `locked` bị từ chối và quyền được ánh xạ thành `ROLE_USER` hoặc `ROLE_ADMIN` từ cột `role`.

| Method | Endpoint | Quyền | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/me` | User/Admin | Lấy hồ sơ hiện tại |
| `PATCH` | `/api/v1/me` | User/Admin | Cập nhật `fullName`, `readingSpeed` |
| `POST` | `/api/v1/documents` | User/Admin | Upload ảnh JPEG/PNG (`sourceType=camera`) hoặc PDF (`sourceType=pdf`), multipart `file` + `sourceType`, tối đa 20MB; PDF lưu vào `data/documents/{id}/`; ảnh camera được đưa lên Cloudinary, giữ bản sao ở `data/documents/camera-mode/{id}/` và trả `documentId`, `pageId`, `jobId`, `status` |
| `GET` | `/api/v1/documents` | User/Admin | Danh sách tài liệu của chính mình |
| `GET` | `/api/v1/admin/profiles?page=0&size=20` | Admin | Danh sách hồ sơ có phân trang |

API thành công trả về `timestamp` và `data`. API lỗi trả về `timestamp`, HTTP `status`, mã `code`, `message`, `path` và danh sách lỗi trường trong `errors`. `readingSpeed` chỉ nhận giá trị từ `0.50` đến `3.00`; kích thước trang admin từ 1 đến 100.

## Giai đoạn tiếp theo

1. Triển khai FastAPI OCR/layout và cấu trúc document (camera/PDF và upload đã có).
2. Triển khai điều khiển đọc/TTS/voice, đồng bộ vị trí.

Lưu ý: ứng dụng dùng thêm `expo-image-picker` và `expo-document-picker` (native plugin) nên cần build EAS mới, không chỉ `eas update`.

