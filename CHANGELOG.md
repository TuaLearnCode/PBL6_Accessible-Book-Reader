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

## [Unreleased]

### Added
- `commitlint.config.js`, `CHANGELOG.md`: cấu hình commitlint theo Conventional Commits và file changelog chung của dự án.

### Changed
- `android-app/package.json`, `android-app/package-lock.json`: nâng Expo SDK 57 lên 58 (expo 58.0.20, react-native 0.88.0, react 19.3.0, expo-router 58) để chạy được với Expo Go SDK 58.
- `README.md`: cập nhật yêu cầu Expo Go sang SDK 58.
- Bỏ Cloudinary, chuyển sang lưu file local: thêm `data/{documents,pages,figures,formulas}`, cấu hình `app.storage.root` (`STORAGE_ROOT`) trong `spring-boot-backend/src/main/resources/application.yml`, bỏ `CLOUDINARY_*` khỏi `.env.example`, cập nhật `.gitignore` và `README.md`.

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
