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

## 2026-12-29 — Màn đọc: không kiểm tra lại nội dung tài liệu cũ, ảnh trang đúng trang

- **Tên chức năng:** Android app: kiểm tra nội dung trước khi đọc, ảnh trang trên màn đọc, màn xác nhận nguồn
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/moderation/checkedStore.ts`: lưu kết quả kiểm tra nội dung theo mã tài liệu (`content-checks.json` trong bộ nhớ riêng của app); chỉ lưu khi kiểm tra chạy xong.

### CHANGED

- `android-app/hooks/useReader.ts`: tài liệu đã kiểm tra xong ở lần mở trước thì dùng lại kết quả đã lưu, không qua bước kiểm tra lại; mất mạng / quá thời gian thì không lưu để lần sau thử lại; tài liệu đã xử lý xong mở từ Thư viện (`fromLibrary`) không kiểm tra nội dung kể cả lần mở đầu tiên; trả thêm `startPage` (trang sẽ đọc khi bắt đầu).
- `android-app/lib/moderation/contentCheck.ts`: chuyển kiểu `ContentNotice` vào đây (dùng chung cho màn đọc và kho lưu).
- `android-app/app/(tabs)/library.tsx`: mở tài liệu kèm `fromLibrary`; xoá tài liệu trên máy thì xoá luôn kết quả kiểm tra đã lưu.
- `android-app/best_textcnn.pt`: xoá bản sao thừa (app không dùng; ai-service có bản riêng trong `ai-service/model_safe_content/`).
- `android-app/app/source-preview.tsx`: bỏ câu "Ảnh được nhận dạng và lưu ngay trên điện thoại, không gửi lên máy chủ" (không còn đúng: ảnh cắt hình/bảng và chữ đã nhận dạng có gửi lên máy chủ).

### FIX

- `android-app/components/LocalPageView.tsx`: nhận `pageNumber` từ màn đọc; trước đây suy từ phần tử đang đọc nên hiện trang 1 ở màn chờ bắt đầu (đọc tiếp từ trang N) và ở trang không có nội dung.
- `android-app/app/read/[documentId].tsx`: truyền `state.pageNumber` (hoặc `startPage`) cho ảnh trang; thêm nút Về trang chủ ở màn đang kiểm tra nội dung.

## 2026-12-29 — Android app: sửa toàn bộ lỗi expo lint

- **Tên chức năng:** Android app (chất lượng mã, React Compiler lint)
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/hooks/useLatest.ts`: hook ref giữ giá trị mới nhất (cập nhật trong useLayoutEffect), thay cho gán `ref.current` trong lúc render.

### FIX

- `android-app/app/scan.tsx`: dùng `useLatest` cho các ref, `useState` cho phiên quét, `progress.set()` cho shared value; lỗi module DocScan tính một lần khi mở màn; đặt `cameraRunning = false` trong cleanup thay vì trong thân effect; escape dấu ngoặc kép.
- `android-app/app/read/[documentId].tsx`: dùng `useLatest`, kiểm tra nhận dạng giọng nói bằng state khởi tạo thay vì setState trong effect.
- `android-app/app/source-preview.tsx`: tách bước tự nhận dạng (`runRecognition`) khỏi nút bấm (`startRecognition`); khi tự nhận dạng thì bận ngay từ state ban đầu.
- `android-app/app/(tabs)/audio.tsx`: bỏ state `question` + effect, hỏi "có muốn nghe không" bằng cách gọi thẳng `listen`.
- `android-app/app/book/[bookId].tsx`: tải dữ liệu chỉ đặt state khi có kết quả, nút Thử lại riêng; dùng `useLatest` cho hàm dừng khi rời màn.

## 2026-12-29 — Trang Admin: căn giữa trang đăng nhập, hiệu ứng chuyển tab

- **Tên chức năng:** Trang quản trị: sửa trang đăng nhập không nằm giữa màn hình; thêm hiệu ứng chuyển cảnh khi mở các tab menu (theo mẫu "Page side-by-side" và "Tabs sliding" của transitions.dev, dùng View Transitions giữa các trang).
- **Người thực hiện:** TuaLearnCode

### ADD

- `spring-boot-backend/src/main/resources/static/admin/assets/admin-transitions.js`: chọn hướng trượt (forward/backward) theo vị trí tab qua sự kiện `pageswap`/`pagereveal`.

### CHANGED

- `spring-boot-backend/src/main/resources/static/admin/assets/admin.css`: motion tokens (250ms, ease `cubic-bezier(0.22, 1, 0.36, 1)`, trượt 8px, blur 3px); `@view-transition` cho thanh menu đứng yên, nội dung trượt + mờ, vạch chỉ báo tab trượt; hiện dần thẻ/bảng; tôn trọng `prefers-reduced-motion`; bỏ CSS bố cục đăng nhập hai cột không dùng.
- `spring-boot-backend/src/main/resources/templates/admin/fragments.html`: nạp `admin-transitions.js`, thêm `data-nav-index` và vạch chỉ báo cho tab đang mở.

### FIX

- `spring-boot-backend/src/main/resources/templates/admin/login.html`: trang đăng nhập dùng class `login-wrap` không có CSS nên lệch khỏi giữa màn hình; viết lại thẻ đăng nhập căn giữa, khớp với `admin.js` (hiện/ẩn mật khẩu, cảnh báo Caps Lock, báo ô trống); tiêu đề đổi thành "Quản trị ứng dụng hỗ trợ người khiếm thị đọc sách".

## 2026-12-29 — Rà soát luồng chụp ảnh camera

- **Tên chức năng:** Sửa các lỗi tìm được khi rà lại toàn bộ luồng chụp (màn quét → nhận dạng → lưu → đọc): hỏi lại bằng giọng nói khi nghe không rõ, tắt micro khi rời màn quét, dọn ảnh tạm.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/lib/scan/__tests__/pipeline.e2e.test.ts`: thêm ca sách mở chỉ lộ một phần (bắt đúng một trang, không kẹt ở SPREAD)

### FIX

- `android-app/hooks/useVoiceCommand.ts`: nhận kết quả cuối thì kết thúc phiên nghe ngay, để câu hỏi lại ("Chưa nghe rõ…") ở màn quét và câu hỏi "bắt đầu đọc" ở màn đọc không bị bỏ qua
- `android-app/app/scan.tsx`: tắt micro khi rời màn hoặc xuống nền (quay lại thì hỏi lại); nút Back của Android cũng xoá ảnh các trang chưa phân tích; xoá ảnh gốc sau khi nắn; không đọc "đã sẵn sàng" chen vào câu hỏi
- `android-app/lib/camera/pipeline.ts`: xoá ảnh trung gian (xoay EXIF, thu nhỏ) sau khi nắn trang

## 2026-12-29 — Màn chụp trang: sách mở hai trang và chụp liên tục nhiều trang

- **Tên chức năng:** Camera-mode nhận ra sách mở hai trang và hướng dẫn chụp từng trang (trang trái rồi trang phải); chụp liên tục nhiều trang, sau mỗi lần chụp hỏi "Lật trang tiếp, hay bắt đầu phân tích?" (trả lời bằng giọng nói hoặc nút); các trang được nhận dạng và lưu thành một tài liệu nhiều trang trên máy (tài liệu một trang cũ vẫn mở được).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/commands.ts`: hiểu câu trả lời "tiếp" / "phân tích" sau mỗi lần chụp

### CHANGED

- `android-app/app/scan.tsx`: danh sách trang đã chụp, câu hỏi lật trang tiếp (micro + nút), hướng dẫn sách hai trang, nút phân tích / huỷ các trang đã chụp
- `android-app/app/source-preview.tsx`: nhận nhiều trang (tham số `pages`), tiến độ theo từng trang, báo trang bị bỏ qua
- `android-app/components/LocalPageView.tsx`: hiện ảnh và tỷ lệ của trang đang đọc
- `android-app/lib/scan/quality.ts`: thêm `quadPixelAspect` và trạng thái SPREAD
- `android-app/lib/scan/types.ts`: thêm trạng thái SPREAD và trường `side`
- `android-app/lib/scan/session.ts`: chế độ hai trang (`pageCaptured`, `spreadTarget`, `resetSpread`)
- `android-app/lib/scan/voiceGuide.ts`: lời nhắc sách hai trang và "sắp chụp trang bên trái/phải"
- `android-app/lib/scan/thresholds.ts`: thêm `spreadMinAspect`
- `android-app/lib/camera/localLibrary.ts`: tài liệu nhiều trang (`pageImages`, `analyses`, số trang của từng vùng, ảnh cắt theo trang)
- `android-app/lib/camera/visionStore.ts`: khoá vùng theo trang (`visionKey`), mô tả theo từng trang
- `android-app/lib/camera/pipeline.ts`: `processCameraImages` nhận dạng nhiều trang, mô tả lại vùng theo trang
- `android-app/lib/voice/messages.ts`: câu tiến độ "Đang phân tích trang i trên N" và báo trang bị bỏ qua
- `android-app/lib/scan/__tests__/scan.test.ts`: test SPREAD, chế độ hai trang, câu trả lời lật trang / phân tích
- `android-app/lib/scan/__tests__/pipeline.e2e.test.ts`: test e2e sách mở hai trang với engine thật
- `android-app/lib/scan/__tests__/helpers/syntheticPage.ts`: thêm `renderSpread`
- `android-app/lib/camera/__tests__/visionStore.test.ts`: test mô tả nhiều trang

## 2026-12-29 — Màn chụp trang: tiến độ đều, kiểm tra ảnh sau chụp, hướng dẫn rõ hơn, test e2e

- **Tên chức năng:** Camera-mode (chụp trang): thanh tiến độ tự chụp tăng đều theo thời gian đứng yên; kiểm tra ảnh ngay sau khi chụp (tự chụp mà chưa rõ trang thì nói "Ảnh chưa rõ trang, chụp lại nhé" và chụp lại; bấm Chụp ngay thì hỏi "Chụp lại" / "Vẫn dùng ảnh này"); lời nhắc nói rõ chiều xoay và phía cần hạ khi chụp xiên; gợi ý thêm khi lâu không thấy trang; ảnh chụp và khung phân tích của đường VisionCamera cùng tỷ lệ 16:9; test toàn luồng với engine docdetect_v3 thật.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/session.ts`: lõi màn quét (Tracker, đánh giá chất lượng, làm mượt, gợi ý, tiến độ, tự chụp) dùng chung cho màn hình và test
- `android-app/lib/scan/captureCheck.ts`: đánh giá ảnh vừa chụp có rõ trang không
- `android-app/lib/scan/__tests__/pipeline.e2e.test.ts`: test toàn luồng với engine wasm thật (bỏ qua nếu chưa build engine)
- `android-app/lib/scan/__tests__/helpers/syntheticPage.ts`: vẽ ảnh trang tổng hợp cho test e2e

### CHANGED

- `android-app/app/scan.tsx`: dùng `createScanSession`, thanh tiến độ reanimated, kiểm tra ảnh sau chụp, nút Chụp lại / Vẫn dùng ảnh này, photo/frame cùng 16:9
- `android-app/lib/scan/quality.ts`: góc xoay có dấu từ cả 4 cạnh, phía chụp xiên, tràn hai mép đối nhau thành TOO_CLOSE
- `android-app/lib/scan/types.ts`: thêm `rotation` và `hint` vào kết quả đánh giá
- `android-app/lib/scan/voiceGuide.ts`: lời nhắc xoay, chụp xiên theo phía, gợi ý khi lâu không thấy trang
- `android-app/lib/scan/tracker.ts`: thêm `steadyProgress`
- `android-app/lib/scan/stabilizer.ts`: so cả chiều xoay khi giữ trạng thái
- `android-app/lib/scan/thresholds.ts`: thêm `noPageFartherMs`, `noPageManualMs`, `minCaptureConfidence`
- `android-app/lib/camera/pipeline.ts`: thêm `discardPreparedImage` xoá ảnh tạm khi chụp lại
- `android-app/lib/scan/__tests__/scan.test.ts`: test hướng dẫn mới, tiến độ, session, kiểm tra ảnh

### FIX

- Trang chụp xiên kiểu cạnh trái/phải ngắn hơn không còn bị báo nhầm là "trang bị nghiêng".
- Đường VisionCamera dùng được khung Tracker khi nắn trang (trước đây ảnh 4:3 lệch tỷ lệ với khung 16:9 nên bị bỏ).

## 2026-12-29 — Tab Audio lấy sách từ Supabase, màn chương, lịch sử nghe, lệnh giọng nói

- **Tên chức năng:** Nghe sách nói lấy từ bảng `books`/`chapters`; màn danh sách chương có lưu vị trí nghe và nghe tiếp; tự phát chương kế; báo lỗi khi không phát được; tua 15 giây, bài trước/sau, đổi tốc độ; tìm theo tên sách hoặc tác giả (không dấu, không cần đúng hết từ); tìm xong hỏi có muốn nghe, nói "phát"/"bắt đầu"/"tạm dừng"; rời màn thì dừng sách. Cần chạy hai file SQL trong `supabase/` trên Supabase SQL Editor.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/app/book/[bookId].tsx`: màn danh sách chương và điều khiển phát
- `android-app/hooks/useBookPlayer.ts`: phát chương, lưu và khôi phục vị trí, tự sang chương, báo lỗi
- `android-app/components/AudioButton.tsx`: nút dùng chung cho các màn Audio
- `android-app/components/MicPermissionCard.tsx`: thẻ xin quyền micro
- `android-app/lib/audio/library.ts`: đọc sách, chương, đọc/ghi lịch sử nghe từ Supabase
- `android-app/lib/audio/progress.ts`: chọn chương và giây để nghe tiếp, định dạng thời gian
- `android-app/lib/audio/commands.ts`: lệnh phát/tạm dừng và trả lời có/không, so khớp cả câu
- `android-app/lib/audio/__tests__/commands.test.ts`: test lệnh giọng nói
- `android-app/lib/audio/__tests__/progress.test.ts`: test vị trí nghe tiếp
- `supabase/listening_progress.sql`: bảng lịch sử nghe kèm Row Level Security
- `supabase/chapter_titles.sql`: đổi tên 65 chương sang tiếng Việt

### CHANGED

- `android-app/app/(tabs)/audio.tsx`: lấy sách từ Supabase, nút Nói lệnh, hỏi nghe sau khi tìm, bỏ trình phát
- `android-app/lib/audio/catalog.ts`: thay danh sách viết cứng bằng kiểu Book, Chapter
- `android-app/lib/audio/search.ts`: chỉ tìm theo tên sách và tác giả, khớp một phần, sai một ký tự, viết liền
- `android-app/lib/audio/__tests__/search.test.ts`: test theo cách tìm mới
- `android-app/hooks/useVoiceCommand.ts`: thêm `cancel()` để huỷ nghe khi rời màn

### FIX

- Tìm "Phật …" không còn bị cắt mất chữ "Phật" do trùng lệnh "phát" khi bỏ dấu.

## 2026-12-22 — Tab Audio sách (tìm bằng giọng nói) và sửa thanh tab bị che

- **Tên chức năng:** Tab "Audio" nghe sách nói có sẵn; tìm theo tên sách, tác giả, thể loại bằng giọng nói hoặc gõ chữ (không phân biệt dấu), kết quả được đọc thành tiếng: tìm thấy thì nói số sách và tên, không thấy thì báo không tìm thấy. Danh sách sách nằm ở `android-app/lib/audio/catalog.ts` (hiện trống, cần thêm link mp3). Cần build lại ứng dụng (thêm `expo-audio`).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/app/(tabs)/audio.tsx`: màn Audio: tìm bằng giọng nói/chữ, danh sách sách, nút Nghe/Tạm dừng
- `android-app/lib/audio/catalog.ts`: kiểu AudioBook và danh sách AUDIO_BOOKS
- `android-app/lib/audio/search.ts`: chuẩn hoá bỏ dấu, bỏ từ lệnh ("tìm sách của tác giả…"), tìm và xếp hạng, câu thông báo kết quả
- `android-app/lib/audio/__tests__/search.test.ts`: test tìm kiếm, nhiều cách nghe, câu thông báo

### CHANGED

- `android-app/app/(tabs)/_layout.tsx`: thêm tab Audio
- `android-app/package.json`: thêm `expo-audio` và `expo-asset` (phụ thuộc bắt buộc của expo-audio)
- `android-app/package-lock.json`: cập nhật theo `expo-audio`
- `android-app/app.json`: thêm plugin `expo-audio`

### FIX

- `android-app/app/(tabs)/_layout.tsx`: thanh tab dưới bị thanh điều hướng của Android đè lên nên không thấy dù vẫn bấm được; cộng vùng đệm đáy (safe area) vào chiều cao và padding của thanh tab.

## 2026-12-22 — Kiểm tra nội dung văn bản sau nhận diện bằng TextCNN

- **Tên chức năng:** Sau khi nhận diện xong văn bản (ảnh chụp, ảnh thư viện, PDF), app gửi văn bản qua Backend tới ai-service, chạy model TextCNN (`ai-service/model_safe_content`) phân loại 4 lớp. Trước câu hỏi "bắt đầu đọc", app thông báo "Nội dung an toàn" hoặc cảnh báo theo loại nhận diện được (chửi thề, thù ghét, tự hại/khủng hoảng) bằng giọng nói và chữ. Mất mạng, thiếu model hoặc quá 25 giây thì bỏ qua, không chặn việc đọc. Tài liệu dài chỉ kiểm tra 30 trang đầu và nói rõ.
- **Người thực hiện:** TuaLearnCode

### ADD

- `ai-service/app/pipeline/moderation/classifier.py`: nạp TextCNN (tiền xử lý giống notebook), cắt cửa sổ 128 từ, gắn cờ theo ngưỡng tin cậy
- `ai-service/app/pipeline/moderation/__init__.py`: package
- `ai-service/app/api/moderation.py`: endpoint `POST /v1/moderation/classify` (X-Service-Token, 503 khi thiếu torch/model)
- `ai-service/requirements-moderation.txt`: torch cho tính năng kiểm tra nội dung
- `ai-service/tests/test_moderation.py`: test tiền xử lý, cửa sổ, xác thực, 503, model thật, ngưỡng
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ModerationController.java`: `POST /api/v1/moderation/classify`
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/ModerationService.java`: chuyển văn bản sang ai-service, không lưu và không ghi log nội dung
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ModerationRequest.java`: tối đa 200 đoạn, mỗi đoạn 20000 ký tự
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ModerationResponse.java`: danh sách kết quả theo thứ tự đầu vào
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ModerationResult.java`: nhãn, độ tin cậy, cờ vi phạm
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/ModerationServiceTest.java`: test chuyển tiếp, lỗi, xác thực, JSON
- `android-app/lib/moderation/contentCheck.ts`: gom đoạn chữ, chia lô, tổng hợp loại nội dung, câu thông báo
- `android-app/lib/moderation/__tests__/contentCheck.test.ts`: test gom đoạn, tổng hợp, chia lô, giới hạn trang, lỗi

### CHANGED

- `ai-service/app/main.py`: đăng ký router moderation
- `ai-service/app/core/config.py`: thêm `MODERATION_MODEL_DIR`, `MODERATION_MIN_CONFIDENCE`, `MODERATION_MIN_TOKENS`
- `ai-service/app/schemas/structured.py`: thêm ModerationRequest/Result/Response
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/AiClient.java`: thêm `classifyTexts`
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/HttpAiClient.java`: gọi `/v1/moderation/classify`
- `android-app/lib/api.ts`: thêm `classifyTexts` và kiểu `ModerationResult`
- `android-app/hooks/useReader.ts`: kiểm tra nội dung trước câu hỏi bắt đầu đọc; thông báo nằm trong câu hỏi vì micro ngắt giọng đang đọc
- `android-app/app/read/[documentId].tsx`: màn "Đang kiểm tra nội dung" và khung thông báo an toàn/cảnh báo
- `android-app/lib/voice/messages.ts`: thêm câu "Đang kiểm tra nội dung."
- `README.md`: hướng dẫn cài torch, endpoint và biến môi trường mới

### FIX

- Không có lỗi cần sửa. Lưu ý độ chính xác: Macro-F1 0,72 trên tập test của notebook; văn bản ngoài miền mạng xã hội (sách giáo khoa, toán) có thể bị gắn cờ nhầm.

## 2026-12-21 — Sửa lỗi build do expo-doctor báo lệch phiên bản gói

- **Tên chức năng:** Ứng dụng Android: đưa các gói về đúng phiên bản Expo SDK 58 yêu cầu.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/package.json`: nâng `expo`, `expo-router`, `expo-dev-client`, `expo-secure-store`, `expo-status-bar`, `expo-updates`, `react-native`, `react-native-screens`, `react-native-worklets` theo `npx expo install --fix`.
- `android-app/package-lock.json`: cập nhật theo các phiên bản mới.

### FIX

- Build không còn dừng ở bước `expo doctor` (20/20 kiểm tra đạt).

## 2026-11-25 — Camera-mode: detect khung bằng docdetect_v3 biên dịch sang WebAssembly (Emscripten)

- **Tên chức năng:** Màn quét detect khung trang bằng docdetect_v3 (C++) biên dịch sang WebAssembly bằng Emscripten. Hermes không chạy được WebAssembly nên camera (getUserMedia) và engine wasm (Web Worker) chạy trong WebView như doclayout/Scan; Tracker, đánh giá chất lượng, giọng nói, tự chụp và bước nắn phẳng/OCR sau khi chụp giữ nguyên. Engine wasm chưa build, lỗi khi nạp, hoặc camera WebView không mở được thì tự chuyển về VisionCamera + docdetect_v3 qua JNI. Cần cài Emscripten SDK rồi chạy `npm run build:wasm`, sau đó build lại ứng dụng (thêm `react-native-webview`).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/modules/docscan/wasm/scan_api.cpp`: cầu nối Emscripten `scan_detect` / `scan_version` bọc `dd3_detect` (dùng chung mã nguồn docdetect_v3 với bản JNI)
- `android-app/modules/docscan/wasm/build-wasm.ps1`: build OpenCV core + imgproc cho wasm (lần đầu, tự tải mã nguồn 4.10.0) và docdetect_v3 thành `build/docdetect.js` (SINGLE_FILE, SIMD), rồi sinh lại trang camera; lưu UTF-8 có BOM để Windows PowerShell 5.1 đọc đúng
- `android-app/web/scanner/index.html`: khung trang camera trong WebView
- `android-app/web/scanner/page.js`: getUserMedia, vòng detect gửi Worker, chụp nguyên khung (JPEG base64), đèn và lấy nét qua constraints
- `android-app/web/scanner/worker.js`: Web Worker nạp engine wasm, detect và đo độ sáng vùng trang
- `android-app/scripts/build-scanner-web.mjs`: gói trang + engine thành chuỗi HTML (chỉ ASCII)
- `android-app/lib/scan/web/scannerPage.generated.ts`: trang camera đã gói kèm engine wasm (sinh tự động)
- `android-app/components/WasmCameraView.tsx`: WebView camera + detect wasm, API capture / resume / setTorch / focus
- `android-app/vitest.config.mjs`: bỏ qua `.tools/` (test riêng của Emscripten SDK)
- `android-app/metro.config.js`: Metro không quét `.tools/`
- `.easignore`: EAS Build bỏ `android-app/.tools/` (2+ GB) và các phần monorepo không cần cho APK (gói tải lên từ 2,5 GB còn ~70 MB)

### CHANGED

- `android-app/app/scan.tsx`: detect mặc định bằng wasm (WasmCameraView), tách phần xử lý kết quả detect dùng chung cho hai nguồn, tự chuyển về VisionCamera + JNI khi engine wasm hoặc camera WebView lỗi
- `android-app/package.json`: thêm `react-native-webview`, script `build:scanner`, `build:wasm`
- `android-app/package-lock.json`: khoá phiên bản `react-native-webview`
- `android-app/.gitignore`: bỏ qua `.tools/` (Emscripten, OpenCV wasm) và `modules/docscan/wasm/build/`

## 2026-11-25 — Sửa lỗi APK thiếu quyền micro (không hiện hộp thoại "Cho phép")

- **Tên chức năng:** APK build ngày 25/11 không có quyền `RECORD_AUDIO` nên Android từ chối ngay mà không hiện hộp thoại xin quyền micro (app chỉ còn đường "Mở cài đặt"). Nguyên nhân: `expo-image-picker` cấu hình `"microphonePermission": false` sẽ xoá quyền `RECORD_AUDIO` khỏi manifest, đè lên quyền mà `expo-speech-recognition` và `android.permissions` khai báo. Cần build lại ứng dụng.
- **Người thực hiện:** TuaLearnCode

### FIX

- `android-app/app.json`: `expo-image-picker.microphonePermission` đổi từ `false` sang câu mô tả quyền micro, để manifest giữ `android.permission.RECORD_AUDIO`

## 2026-11-25 — Bấm "Nói lệnh" hiện ngay hộp thoại "Cho phép" micro (như camera)

- **Tên chức năng:** Bấm "Nói lệnh" khi chưa có quyền micro thì hiện ngay hộp thoại xin quyền của Android (Cho phép / Không cho phép), giống màn quét xin quyền camera. Không còn tin trạng thái "bị chặn" mà Expo đã lưu (khiến app bắt vào Cài đặt dù Android vẫn hỏi được); chỉ khi Android không hiện hộp thoại mới chuyển sang nút "Mở cài đặt để cấp quyền".
- **Người thực hiện:** TuaLearnCode

### FIX

- `android-app/hooks/useVoiceCommand.ts`: `askAndroid` luôn gọi hộp thoại xin quyền trước, nhận biết quyền bị chặn thật bằng thời gian trả lời; màn "Cần quyền micro" chỉ hiện sau khi người dùng từ chối; bỏ qua sự kiện quay lại app do chính hộp thoại gây ra
- `android-app/lib/voice/messages.ts`: bỏ lời nhắc `micNeeded` không còn dùng

## 2026-11-25 — Xin quyền micro giống xin quyền camera

- **Tên chức năng:** Chưa có quyền micro khi bấm "Nói lệnh" (hoặc lúc hỏi "bắt đầu đọc"): màn đọc chuyển sang màn "Cần quyền micro" như màn "Cần quyền camera" của màn quét — lời giải thích, nút "Cấp quyền micro" (hộp thoại Android) hoặc "Mở cài đặt để cấp quyền" khi đã bị chặn, nút "Dùng nút bấm thay giọng nói", kèm lời nhắc bằng giọng nói. Cấp quyền xong (kể cả bật trong Cài đặt rồi quay lại app) thì tự đóng màn và nghe lệnh ngay.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/hooks/useVoiceCommand.ts`: trạng thái `micNeeded` (ask / blocked), `requestMic`, `dismissMic`, kiểm tra lại quyền khi app trở lại tiền cảnh; bỏ hộp thoại `Alert`
- `android-app/app/read/[documentId].tsx`: màn "Cần quyền micro"
- `android-app/lib/voice/messages.ts`: lời nhắc `micNeeded`, `micBlocked`, `micDenied` theo tên nút mới

## 2026-11-25 — Hộp thoại xin quyền micro khi bấm "Nói lệnh"

- **Tên chức năng:** Bấm "Nói lệnh" là hiện ngay hộp thoại xin quyền micro của Android (sau một câu nhắc ngắn), kể cả khi máy chưa có dịch vụ nhận dạng giọng nói; quyền bị chặn thì hiện hộp thoại của app "Cần quyền micro" với nút "Mở cài đặt".
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/hooks/useVoiceCommand.ts`: xin quyền trước khi kiểm tra dịch vụ nhận dạng; bỏ chờ đọc câu dài trước hộp thoại; từ chối tới mức bị chặn → hộp thoại `Alert` có nút mở Cài đặt
- `android-app/lib/voice/messages.ts`: rút gọn `micAsk`, `micBlocked`

## 2026-11-25 — Sửa lỗi biên dịch backend: thiếu AdminAccountBootstrap

- **Tên chức năng:** Viết lại class tạo tài khoản quản trị (mục "Trang đăng nhập Admin mới") vốn chỉ còn file test, làm `mvn spring-boot:run` báo `cannot find symbol AdminAccountBootstrap`.
- **Người thực hiện:** TuaLearnCode

### FIX

- `spring-boot-backend/src/main/java/com/pbl6/reading/config/AdminAccountBootstrap.java`: chạy khi khởi động profile `connected` nếu có `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD`; tạo `auth.users` (bcrypt `extensions.crypt`) + `auth.identities` hoặc đặt lại mật khẩu, rồi `profiles.role = admin`; lỗi chỉ ghi cảnh báo, không chặn khởi động, không ghi mật khẩu ra log

## 2026-11-25 — Sửa lỗi "Camera is not active" khi đặt đèn ở màn quét

- **Tên chức năng:** Màn quét chỉ đặt chế độ đèn sau khi camera đã chạy; lỗi "Camera is not active" (lệnh tới lúc camera chưa chạy/vừa tắt) không còn bị hiểu nhầm là "điện thoại không bật được đèn".
- **Người thực hiện:** TuaLearnCode

### FIX

- `android-app/app/scan.tsx`: `torchMode` chỉ truyền khi camera đã chạy (`onStarted`/`onStopped`), bỏ qua lỗi "not active"

## 2026-11-25 — Sửa lỗi bundle màn đọc thiếu LocalPageView, đồng bộ phiên bản Expo SDK 58

- **Tên chức năng:** Màn đọc tài liệu chụp hiển thị ảnh trang + khung bố cục, tô vàng vùng đang đọc, phóng to bằng cử chỉ; sửa lỗi Metro "Unable to resolve ../../components/LocalPageView"; cập nhật các gói theo `expo install --fix` để `expo doctor` đạt 20/20.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/components/LocalPageView.tsx`: ảnh trang đã lưu + khung bố cục theo loại, vùng đang đọc tô vàng, bọc `ZoomableView`

### CHANGED

- `android-app/lib/camera/localLibrary.ts`: thêm `localImageUri`
- `android-app/package.json`, `android-app/package-lock.json`: expo 58.0.26, react-native 0.88.1, react-native-safe-area-context 5.11 và các gói expo-* theo SDK
- `android-app/app.json`: thêm config plugin `expo-status-bar` (do `expo install --fix`)

## 2026-11-25 — Sửa lỗi camera-mode khi thử trang 72 "Biểu đồ cột và bảng số liệu"

- **Tên chức năng:** Thử lại toàn bộ luồng camera-mode trên trang sách thật (bố cục 2 cột, hình, biểu đồ, bảng, ô kết luận) và sửa 4 lỗi: tiêu đề chữ to bị cụt, hình cột phải bị đọc trước cột trái, mẩu viền thành đoạn rác, biểu tượng trang trí bị gửi đi mô tả và mất nhãn "Kết luận". Cần build lại ứng dụng.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PageAnalyzer.kt`: nhận dạng lại riêng vùng tiêu đề tài liệu (`regionLines`)
- `android-app/modules/docscan/index.ts`: kiểu `regionLines` trong kết quả phân tích
- `android-app/lib/camera/pipeline.ts`: không gửi biểu tượng trang trí đi mô tả; lưu `regionLines` cùng kết quả phân tích
- `android-app/lib/camera/__tests__/structure.test.ts`: test hồi quy trang 72

### FIX

- `android-app/lib/camera/structure.ts`: dùng kết quả nhận dạng riêng vùng tiêu đề khi đọc được nhiều chữ hơn ("Biểu đồ cột v" → "Biểu đồ cột và bảng số liệu"); xét vắt ngang hai cột theo mép thật của cột trái/phải; bỏ đoạn lẻ dưới 2 chữ/số; hình nhỏ hơn 2% trang là biểu tượng trang trí, chữ bên trong đọc như tiêu đề

## 2026-11-25 — Trang đăng nhập Admin mới + tạo tài khoản quản trị

- **Tên chức năng:** Thiết kế lại trang `/admin/login` (hai cột, hiện/ẩn mật khẩu, cảnh báo Caps Lock, kiểm tra ô trống, chống bấm hai lần; giữ nguyên xác thực Supabase, CSRF, giới hạn sai mật khẩu). Thêm bước tạo/cập nhật tài khoản quản trị trong PostgreSQL (Supabase) khi khởi động bằng biến `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`; tài khoản quản trị được tạo ở lần khởi động đầu có đặt hai biến này.
- **Người thực hiện:** TuaLearnCode

### ADD

- `spring-boot-backend/src/main/java/com/pbl6/reading/config/AdminAccountBootstrap.java`: tạo `auth.users` (bcrypt qua pgcrypto) + `auth.identities` + `profiles.role = admin`, hoặc đặt lại mật khẩu và quyền nếu đã có
- `spring-boot-backend/src/test/java/com/pbl6/reading/config/AdminAccountBootstrapTest.java`: test kiểm tra đầu vào, không đụng database khi thiếu biến

### CHANGED

- `spring-boot-backend/src/main/resources/templates/admin/login.html`: giao diện đăng nhập mới
- `spring-boot-backend/src/main/resources/static/admin/assets/admin.css`: kiểu trang đăng nhập (đáp ứng màn hình nhỏ)
- `spring-boot-backend/src/main/resources/static/admin/assets/admin.js`: hiện/ẩn mật khẩu, Caps Lock, kiểm tra ô trống, trạng thái đang đăng nhập
- `.env.example`: thêm `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`

## 2026-11-25 — Khung trang realtime và khung bố cục y nguyên doclayout/Scan

- **Tên chức năng:** Màn quét vẽ khung trang như Scan (bước Tracker mỗi khung vẽ: trượt mượt, tối ngoài trang, vàng chuyển dần sang xanh khi đứng yên, mờ dần khi mất trang). Khung bố cục PP-DocLayout-M (màu theo nhãn + tên tiếng Việt + điểm) vẽ lên ảnh trang đã nắn ở màn xem trước và màn đọc, phóng to được, bật/tắt được, tô vùng đang đọc. Cần build lại ứng dụng (thêm react-native-svg).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/overlay.ts`: hình học + màu khung trang, port `draw()` / `mix()` của `web/page.js`; `android-app/lib/scan/__tests__/overlay.test.ts`: test overlay và khung bố cục
- `android-app/lib/camera/layoutLabels.ts`: chép `src/layout/labels.ts` của Scan + quy đổi vùng bố cục sang toạ độ chuẩn hoá
- `android-app/lib/camera/displaySettings.ts`: tuỳ chọn hiện/ẩn khung bố cục (lưu trên máy)
- `android-app/components/ZoomableView.tsx`: chép nguyên của Scan (chụm / kéo / chạm hai lần để phóng to)
- `android-app/components/PageLayoutView.tsx`: port `PageImage` của Scan (ảnh trang + khung bố cục + vùng đang đọc)
- `android-app/components/LocalPageView.tsx`: ảnh trang + khung của tài liệu trên máy cho màn đọc

### CHANGED

- `android-app/components/PageOverlay.tsx`: vẽ bằng react-native-svg theo vòng requestAnimationFrame, bước Tracker mỗi khung vẽ
- `android-app/app/scan.tsx`: chỉ vòng vẽ bước Tracker; tự chụp đọc trạng thái "đứng yên" từ vòng vẽ
- `android-app/app/source-preview.tsx`: hiện ảnh trang đã nắn + khung bố cục khi phân tích xong
- `android-app/app/read/[documentId].tsx`: hiện ảnh trang + khung bố cục, tô vùng đang đọc (tài liệu trên máy)
- `android-app/lib/camera/pipeline.ts`: thêm `onAnalyzed` báo bố cục ngay sau bước phân tích
- `android-app/lib/camera/localLibrary.ts`: thêm `localPageImageUri`
- `android-app/app/_layout.tsx`: bọc `GestureHandlerRootView` (cần cho phóng to ảnh)
- `android-app/package.json`, `android-app/package-lock.json`: thêm `react-native-svg` 15.16.0 (cùng bản với Scan)
- `README.md`: mục hiển thị khung trang và khung bố cục

## 2026-11-25 — Xin quyền micro khi bấm "Nói lệnh"

- **Tên chức năng:** Bấm "Nói lệnh" lần đầu: app báo bằng giọng nói rồi hiện hộp thoại xin quyền micro của Android; quyền đã bị chặn vĩnh viễn thì báo và mở Cài đặt của ứng dụng. Khai báo `RECORD_AUDIO` trong manifest. Cần build lại ứng dụng.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/hooks/useVoiceCommand.ts`: kiểm tra quyền micro trước khi nghe (đã cấp / hỏi được / bị chặn → mở Cài đặt)
- `android-app/lib/voice/recognizer.ts`: thêm `permissionStatus()` (granted / ask / blocked)
- `android-app/lib/voice/messages.ts`: lời nhắc `micAsk`, `micBlocked`; `micDenied` hướng dẫn bấm lại
- `android-app/app.json`: thêm quyền `android.permission.RECORD_AUDIO`
- `android-app/lib/voice/__tests__/voice.test.ts`: test trạng thái quyền micro

## 2026-11-25 — Lưu mô tả ChatGPT của hình/biểu đồ/công thức/bảng trên máy

- **Tên chức năng:** Mô tả ChatGPT của từng vùng được lưu cùng tài liệu camera-mode trên máy (kèm kết quả phân tích trang); vùng chưa mô tả được (mất mạng, lỗi API, chưa đăng nhập) giữ ảnh cắt và được tự mô tả lại khi mở Thư viện, trang được dựng lại không cần OCR lại.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/camera/visionStore.ts`: quy tắc lưu mô tả theo vùng (described/pending), ghép mô tả vào trang, ghi kết quả mô tả lại
- `android-app/lib/camera/__tests__/visionStore.test.ts`: test lưu, mô tả lại và dựng lại trang

### CHANGED

- `android-app/lib/camera/localLibrary.ts`: `document.json` thêm `analysis` (bố cục, dòng chữ, lưới bảng) và `vision` (mô tả ChatGPT từng vùng); lưu ảnh cắt `crop-<vùng>.jpg` của vùng chưa mô tả; `mutateLocalDocument` ghi tuần tự theo tài liệu
- `android-app/lib/camera/pipeline.ts`: lưu mô tả và kết quả phân tích khi tạo tài liệu; `describePendingRegions` mô tả lại vùng còn thiếu và dựng lại trang
- `android-app/app/(tabs)/library.tsx`: mở Thư viện thì mô tả lại ngầm các tài liệu còn vùng chưa mô tả
- `README.md`: mục lưu trữ camera-mode

## 2026-11-25 — Sửa lỗi camera-mode phát hiện khi thử trang sách thật (ảnh từ thư viện)

- **Tên chức năng:** Thử dây chuyền với trang "Biến đổi khí hậu và xu hướng nhiệt độ toàn cầu" (tr. 85): sửa cắt nhầm trang, thứ tự đọc cột phải, dòng bị tách đôi, rác trong mô tả tạm và ô bảng.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/lib/camera/__tests__/layout.test.ts`: thêm test hồi quy từ trang thật

### FIX

- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PhotoPreprocessor.kt`: không có khung Tracker (ảnh thư viện, camera hệ thống) thì chỉ cắt khi vùng tìm được ≥ 25% ảnh — trước đó docdetect_v3 chọn ảnh minh hoạ (9% trang) làm "trang" và cắt mất toàn bộ chữ
- `android-app/lib/camera/structure.ts`: khối chỉ coi là "vắt qua giữa trang" khi lố mỗi bên ≥ 10% (hình cột phải sát đường giữa từng bị đọc trước cột trái); từ lọt khỏi khung bố cục nhập vào vùng chữ của cùng dòng (tiêu đề, chú thích, đoạn Kết luận từng bị tách đôi); mô tả tạm của hình và ô bảng chỉ dùng chữ tin cậy ≥ 60, bỏ mẩu viền như "(", "|"

## 2026-11-25 — Áp dụng dây chuyền detect + bố cục + OCR của doclayout/Scan, thống nhất luồng camera-mode

- **Tên chức năng:** Camera-mode dùng logic của `doclayout/Scan` chạy native: detect docdetect_v3 + Tracker (One Euro, "đứng yên" để tự chụp), chụp đối chiếu khung Tracker + nắn ≤ 2400 px + hướng trang PP-LCNet + bản "Rõ chữ", bố cục PP-DocLayout-M với hậu xử lý của Scan, Tesseract tiếng Việt sau bước khử bóng (thay PaddleOCR — đọc đủ dấu tiếng Việt), ghép đoạn/tách câu của Scan; thống nhất luồng detect → bố cục → đọc. Cần build lại ứng dụng.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/scan/tracker.ts`: port `web/tracker.js` của Scan; `android-app/lib/scan/__tests__/tracker.test.ts`: chép bộ test gốc
- `android-app/lib/camera/compose.ts`: chép nguyên `src/reading/compose.ts` của Scan (lọc rác OCR, ghép đoạn, tách câu tiếng Việt); `android-app/lib/camera/__tests__/compose.test.ts`, `fixtures/*.ocr.json`: chép bộ test và dữ liệu OCR thật
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/TesseractOcr.kt`: Tesseract 5 tiếng Việt (Tesseract4Android), trả khối/đoạn/dòng/từ như TSV
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/OcrPrep.kt`: port `web/ocr-prep.js` (xám hoá, đổi cỡ chữ, khử bóng)
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocOrientation.kt`: hướng trang PP-LCNet doc_ori
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocEnhance.kt`: port `web/enhance.js` (bản "Rõ chữ")
- `android-app/modules/docscan/android/src/main/assets/ocr/doc_ori.onnx`, `tessdata/vie.traineddata`: model hướng trang và dữ liệu Tesseract (cùng file với Scan)

### CHANGED

- `android-app/app/scan.tsx`: Tracker lọc khung, tự chụp khi đạt + đứng yên, gửi khung Tracker khi chụp, xem trước bản "Rõ chữ"
- `android-app/lib/scan/thresholds.ts`: khung detect 256 px, gần/xa theo ngưỡng của Scan (18% / mép 1%), nhịp phân tích 40 ms, 2 lần xác nhận khi đã đứng yên
- `android-app/lib/scan/stabilizer.ts`, `android-app/lib/scan/__tests__/stabilizer.test.ts`: chỉ còn làm mượt độ sáng/độ nét và chống nhấp nháy trạng thái (khung do Tracker lo)
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PhotoPreprocessor.kt`: bước chụp của Scan (detect lại, đối chiếu khung Tracker, nắn ≤ 2400 px, dựng thẳng, bản "Rõ chữ")
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PageAnalyzer.kt`: bố cục + Tesseract + lưới bảng + ảnh cắt; giữ cả model hướng trang
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/LayoutDetector.kt`: hậu xử lý theo `Layout.postprocess` của Scan (sàn 0.3 → NMS → bỏ image cả trang → ngưỡng 0.5)
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocScanModule.kt`, `android-app/modules/docscan/index.ts`: API `preprocessPhoto` nhận khung Tracker + bản "Rõ chữ"; `analyzePage` trả dòng Tesseract
- `android-app/modules/docscan/android/build.gradle`, `android-app/app.json`: thêm Tesseract4Android (JitPack)
- `android-app/lib/camera/structure.ts`: gán từng từ vào vùng bố cục, ghép đoạn/tách câu bằng compose.ts, bảng theo từ, giữ ký hiệu trong công thức/bảng
- `android-app/lib/camera/pipeline.ts`: ảnh chụp giữ độ phân giải cao (≤ 4096 px) cho OCR, truyền khung Tracker, bản "Rõ chữ"
- `android-app/lib/reader/types.ts`, `android-app/lib/reader/elementSpeech.ts`, `android-app/lib/reader/sentenceSplitter.ts`: element mang sẵn các câu đã tách
- `android-app/app/source-preview.tsx`: hiển thị bản "Rõ chữ"
- `android-app/lib/camera/__tests__/layout.test.ts`, `structure.test.ts`: theo dữ liệu dạng Tesseract
- `android-app/scripts/prepare_ocr_models.py`: tạo bố cục + tải model hướng trang và dữ liệu Tesseract (bỏ PaddleOCR)
- `README.md`: luồng camera-mode thống nhất

### FIX

- Bỏ PaddleOCR (`PaddleOcr.kt`, `det.onnx`, `rec.onnx`, `dict.txt`): không đọc được các nguyên âm tiếng Việt ạ, ả, ố, ộ, ờ…

## 2026-11-25 — Chuyển model phân tích bố cục sang PP-DocLayout-M

- **Tên chức năng:** Camera-mode dùng PP-DocLayout-M (~23MB, ảnh vào 640x640) thay PP-DocLayout-S để nhận vùng hình/biểu đồ/bảng/công thức chính xác hơn; sửa lỗi bảng mất hàng/cột cuối khi hộp bảng ôm sát đường viền. Cần build lại ứng dụng.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/modules/docscan/android/src/main/assets/ocr/layout.onnx`, `layout.json`: PP-DocLayout-M
- `android-app/scripts/prepare_ocr_models.py`: mặc định `--layout PP-DocLayout-M`
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/LayoutDetector.kt`, `PageAnalyzer.kt`, `DocScanModule.kt`, `android-app/modules/docscan/index.ts`, `android-app/lib/camera/pipeline.ts`: chú thích theo model mới
- `README.md`: model bố cục mới, cách đổi về bản nhẹ PP-DocLayout-S

### FIX

- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/TableGrid.kt`: nới vùng tìm đường kẻ 2% (tối thiểu 6px) mỗi phía để không mất hàng/cột ngoài cùng khi hộp bảng ôm sát viền

## 2026-11-24 — Phân tích bố cục trang, đọc và mô tả bảng, mô tả hình/biểu đồ/công thức bằng ChatGPT

- **Tên chức năng:** Camera-mode: phát hiện trang → phân tích bố cục (PP-DocLayout-S trên máy) → trình bày lại nội dung theo đúng thứ tự xuất hiện; bảng tách ô + OCR trên máy, đọc tổng quan rồi từng hàng; hình, biểu đồ, công thức, bảng gửi ảnh cắt lên server để OpenAI mô tả (API key ở `ai-service/.env`); lỗi mạng/API vẫn đọc với mô tả tạm. Cần bản build native mới.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/LayoutDetector.kt`: PP-DocLayout-S (ONNX) + hậu xử lý kiểu PaddleX (ngưỡng, NMS cùng/khác lớp, bỏ hộp trùng và hộp nằm trong hình/biểu đồ/bảng)
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/TableGrid.kt`: tìm đường kẻ bảng (port GridTableEngine của server)
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PageAnalyzer.kt`: bố cục + OCR + lưới bảng + ảnh cắt JPEG cần mô tả
- `android-app/modules/docscan/android/src/main/assets/ocr/layout.onnx`, `layout.json`: model bố cục và cấu hình tiền xử lý/nhãn
- `android-app/lib/camera/__tests__/layout.test.ts`: thứ tự đọc trang trộn, chú thích, bảng, mô tả tạm khi mất mạng
- `ai-service/app/api/vision.py`: `POST /v1/vision/describe` (figure, chart, formula, table)
- `ai-service/app/pipeline/vision/region_describer.py`: lời nhắc OpenAI cho từng loại vùng, công thức → LaTeX + câu đọc
- `ai-service/tests/test_vision.py`: test endpoint mô tả ảnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/VisionController.java`: `POST /api/v1/vision/describe` cho app (JWT)
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/VisionService.java`: chuyển ảnh cắt sang AI service, không lưu ảnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/VisionKind.java`, `VisionDescribeRequest.java`, `VisionDescribeResponse.java`: DTO
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/VisionServiceTest.java`: test service, validation, hợp đồng JSON

### CHANGED

- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocScanModule.kt`, `android-app/modules/docscan/index.ts`: `analyzePage` thay `recognize`, warmUp nạp cả model bố cục
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PaddleOcr.kt`: nhận dạng trên Mat để dùng chung với PageAnalyzer
- `android-app/scripts/prepare_ocr_models.py`: thêm `--layout` (mặc định PP-DocLayout-S), xuất `layout.json`
- `android-app/lib/camera/structure.ts`: `buildStructuredPage` (ánh xạ nhãn như PP-StructureV3, gán dòng vào vùng, bảng từ lưới hoặc từ vị trí chữ, chú thích đọc liền hình/bảng, bỏ số trang, khối vắt qua giữa trang không bị coi là cột), tóm tắt offline có bảng/hình
- `android-app/lib/camera/pipeline.ts`: phân tích trang → mô tả song song (tối đa 3) → dựng nội dung theo thứ tự → lưu
- `android-app/lib/camera/localLibrary.ts`: lưu thêm số vùng và số vùng chưa mô tả được
- `android-app/lib/api.ts`: `describeImage`
- `android-app/app/source-preview.tsx`: truyền token, lời nhắc giai đoạn phân tích bố cục / mô tả, báo khi chưa mô tả được
- `android-app/lib/voice/messages.ts`: lời nhắc giai đoạn mới
- `android-app/lib/reader/elementSpeech.ts`: biểu đồ đọc tiền tố "Biểu đồ."
- `android-app/lib/reader/__tests__/reader.test.ts`: theo tiền tố biểu đồ
- `ai-service/app/core/llm.py`: `image_block` nhận mime (JPEG)
- `ai-service/app/schemas/structured.py`: `VisionDescribeRequest`/`VisionDescribeResponse`
- `ai-service/app/main.py`: đăng ký router vision
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/AiClient.java`, `HttpAiClient.java`: `describeImage`
- `README.md`, `.env.example`: luồng camera-mode mới, chỗ đặt `OPENAI_API_KEY`, endpoint mới

### FIX

- Ảnh chụp có hình/biểu đồ/bảng không còn bị bỏ qua hoặc đọc thành các mảnh chữ rời rạc; nút "Mô tả hình", "Bảng theo hàng/cột", "Đọc công thức" hoạt động với trang chụp.

## 2026-11-24 — Hướng dẫn bằng giọng nói khi chụp, hỏi trước khi đọc, Nói lệnh dừng ngay

- **Tên chức năng:** Màn quét báo "Hệ thống đã sẵn sàng", nhắc đủ tình huống (mờ → chạm để lấy nét, tối → bật đèn, trang bị cắt, camera bị che), báo "Đã chụp ảnh xong" rồi tự nhận dạng; mỗi lần mở tài liệu hỏi "… đã xử lý xong, bạn có muốn bắt đầu đọc không?" và nghe "bắt đầu"; bấm Nói lệnh dừng đọc ngay; lệnh nói cho mọi nút trên màn đọc; tốc độ đọc tối đa 2.50x.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/reader/__tests__/voiceCommands.test.ts`: lệnh nói cho từng nút trên màn đọc, cách nói khác, trả lời có/không

### CHANGED

- `android-app/app/scan.tsx`: báo sẵn sàng khi camera chạy, đọc hướng dẫn khi thiếu quyền camera, chạm màn hình để lấy nét (tự lấy nét khi ảnh mờ), nút Bật/Tắt đèn, báo "Đã chụp ảnh xong" và chuyển sang tự nhận dạng
- `android-app/app/source-preview.tsx`: tham số autoProcess tự nhận dạng ảnh vừa chụp, lời nhắc tiến trình xếp hàng sau câu đang đọc
- `android-app/lib/scan/types.ts`, `android-app/lib/scan/quality.ts`, `android-app/lib/scan/thresholds.ts`: thêm trạng thái BLOCKED (camera bị che) và CUT_OFF (trang tràn mép, kèm hướng)
- `android-app/lib/scan/voiceGuide.ts`: lời nhắc mới cho mờ, thiếu sáng, trang bị cắt, camera bị che, sắp chụp
- `android-app/lib/scan/__tests__/scan.test.ts`: test CUT_OFF, BLOCKED và lời nhắc
- `android-app/hooks/useReader.ts`: trạng thái chờ bắt đầu (awaitingStart), begin(), câu hỏi theo loại tài liệu, lệnh về trang chủ
- `android-app/hooks/useVoiceCommand.ts`: dừng đọc ngay khi bấm Nói lệnh (trước bước kiểm tra quyền), listen(prompt) dùng cho câu hỏi, onNoResult để hỏi lại
- `android-app/app/read/[documentId].tsx`: màn chờ bắt đầu (câu hỏi, nút Bắt đầu đọc), tự nghe câu trả lời và hỏi lại một lần, cảnh báo khi máy không có nhận dạng giọng nói
- `android-app/lib/reader/voiceCommands.ts`: lệnh về trang chủ, thêm cách nói (trang kế tiếp, qua trang, lùi trang, câu/đoạn kế, mô tả ảnh), parseConfirmation/pickConfirmation
- `android-app/lib/voice/messages.ts`: "Mời nói lệnh.", câu chưa hiểu lệnh, câu chờ bắt đầu, cảnh báo thiếu dịch vụ nhận dạng, trợ giúp có thêm lệnh mới
- `android-app/app/edit-profile.tsx`: tốc độ đọc tối đa 2.50x (dùng MIN_RATE/MAX_RATE của bộ đọc)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/UpdateProfileRequest.java`: tốc độ đọc tối đa 2.50
- `spring-boot-backend/src/test/java/com/pbl6/reading/dto/UpdateProfileRequestTest.java`: theo giới hạn mới

### FIX

- Chọn tốc độ 2.75x–3.00x trong hồ sơ không còn bị bộ đọc lặng lẽ hạ về 2.50x.

## 2026-11-24 — Dọn code không còn dùng sau khi chuyển camera-mode lên điện thoại

- **Tên chức năng:** Rà toàn dự án, gỡ file/code/dependency chỉ phục vụ luồng camera cũ (upload ảnh lên server).
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/package.json`: bỏ react-native-svg (chỉ PageOverlay bản cũ dùng, overlay hiện vẽ bằng View)
- `android-app/lib/pickers.ts`: bỏ giới hạn 20MB cho ảnh (ảnh không còn upload, pipeline tự thu nhỏ); giới hạn chỉ áp dụng cho PDF
- `android-app/lib/camera/localLibrary.ts`: bỏ localImageUri không dùng
- `android-app/modules/docscan/index.ts`, `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocScanModule.kt`: bỏ hàm detectFile không dùng
- `android-app/modules/docscan/android/build.gradle`, `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PaddleOcr.kt`: sửa chú thích theo model PP-OCRv6_small
- `android-app/components/PageOverlay.tsx`: bỏ chú thích nhắc tới SVG
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/GlobalExceptionHandler.java`: bỏ handler StorageException → 502 (chỉ upload ảnh camera dùng; PDF tự xử lý lỗi Cloudinary)
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/CloudinaryFileStorage.java`: thông báo lỗi theo tệp PDF
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminDocumentService.java`: ghi chú thư mục camera-mode chỉ còn dọn cho tài liệu cũ
- `ai-service/requirements.txt`: bỏ python-multipart (không còn endpoint nhận file)
- `README.md`: cập nhật mục Cấu trúc, bỏ tham chiếu tới `android-app/legacy-native/` và `android-app/README.md` không tồn tại
- `.env.example`: CLOUDINARY_FOLDER mẫu đổi về `pbl6/pages`

### FIX

- Xoá package rỗng không dùng: `ai-service/app/pipeline/preprocessing/`, `ai-service/app/workers/`

## 2026-11-24 — Tái cấu trúc camera-mode chạy hoàn toàn trên điện thoại

- **Tên chức năng:** Camera-mode offline: phát hiện trang bằng docdetect_v3 (C++ nguyên bản qua NDK/JNI), cắt + nắn trang, PaddleOCR PP-OCRv6_small (ONNX Runtime), dựng nội dung và lưu tài liệu ngay trên máy; Backend và AI service chỉ còn xử lý PDF. Cần bản build native mới (EAS/`expo run:android`).
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/modules/docscan/expo-module.config.json`: khai báo Expo local module DocScan (Android)
- `android-app/modules/docscan/index.ts`: API JS của module (detectRgba, detectFile, preprocessPhoto, recognize, warmUp)
- `android-app/modules/docscan/android/build.gradle`: build NDK (CMake, prefab OpenCV 4.12.0) và ONNX Runtime Android
- `android-app/modules/docscan/android/CMakeLists.txt`: biên dịch mã nguồn docdetect_v3 + cầu nối JNI thành libdocscan.so
- `android-app/modules/docscan/android/src/main/cpp/docdetect_v3/`: bản chép nguyên (không sửa) của `docdetect_v3/docdetect_v3/core`
- `android-app/modules/docscan/android/src/main/cpp/docscan_jni.cpp`: gọi dd3_detect, trả kết quả dạng mảng float
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocScanModule.kt`: định nghĩa module Expo
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/DocDetect.kt`: wrapper JNI cho docdetect_v3
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PhotoPreprocessor.kt`: tìm trang, sửa phối cảnh, khử nhiễu, tăng tương phản ảnh chụp
- `android-app/modules/docscan/android/src/main/java/expo/modules/docscan/PaddleOcr.kt`: PaddleOCR (DB + CTC) trên ONNX Runtime
- `android-app/modules/docscan/android/src/main/assets/ocr/`: model PP-OCRv6_small det/rec (ONNX) và bảng ký tự
- `android-app/scripts/prepare_ocr_models.py`: tải model PaddleOCR chính thức và chuyển sang ONNX
- `android-app/lib/camera/pipeline.ts`: luồng chuẩn hoá ảnh → cắt trang → OCR → lưu
- `android-app/lib/camera/structure.ts`: gom dòng OCR thành tiêu đề/đoạn/công thức, thứ tự đọc, tóm tắt offline (port từ ai-service)
- `android-app/lib/camera/mathReader.ts`: đọc công thức thành tiếng Việt (port RuleMathReader)
- `android-app/lib/camera/localLibrary.ts`: kho tài liệu camera trên máy (ảnh, nội dung, vị trí đọc)
- `android-app/lib/camera/__tests__/structure.test.ts`: test đối chiếu kết quả với code Python của ai-service
- `android-app/lib/reader/sources.ts`: nguồn dữ liệu màn đọc (Backend cho PDF, trên máy cho camera)
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentServiceUploadValidationTest.java`: Backend từ chối ảnh/camera, chỉ nhận PDF hợp lệ

### CHANGED

- `android-app/app/scan.tsx`: phát hiện trang bằng docdetect_v3 native trên khung RGBA, cắt trang ngay sau khi chụp, nạp sẵn model OCR
- `android-app/app/source-preview.tsx`: ảnh chụp/ảnh thư viện được nhận dạng trên máy ("Nhận dạng và đọc"), PDF vẫn tải lên
- `android-app/app/(tabs)/library.tsx`: gộp tài liệu trên máy với tài liệu PDF từ máy chủ, nhấn giữ để xoá tài liệu trên máy
- `android-app/hooks/useReader.ts`: đọc qua ReaderSource, tài liệu `local-...` lưu vị trí/thời gian đọc trên máy
- `android-app/lib/scan/frame.ts`: lấy mẫu YUV thành ảnh RGBA (docdetect_v3 cần màu), đo độ sáng trong vùng trang
- `android-app/lib/scan/thresholds.ts`: ngưỡng độ nét theo sharpness của docdetect_v3, kích thước khung phân tích
- `android-app/lib/scan/__tests__/scan.test.ts`: test cho downsampleRgba và pageBrightness
- `android-app/lib/api.ts`: uploadDocument → uploadPdf (chỉ PDF)
- `android-app/lib/voice/messages.ts`: thêm lời nhắc đang cắt trang / đang nhận dạng / nhận dạng lỗi
- `android-app/package.json`: bỏ react-native-fast-opencv
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/DocumentController.java`: chỉ nhận PDF
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentService.java`: bỏ uploadCamera, kiểm tra chữ ký PDF
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentProcessingService.java`: chỉ xử lý PDF, tài liệu ảnh cũ báo lỗi rõ ràng
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/AiClient.java`: bỏ processImagePage
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/HttpAiClient.java`: bỏ gọi /v1/pages/process-image
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/UploadResponse.java`: đổi tên từ CameraUploadResponse (JSON không đổi)
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/CloudinaryFileStorage.java`: cập nhật cảnh báo cấu hình
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentServicePdfUploadTest.java`: theo constructor mới
- `ai-service/app/api/pages.py`: bỏ endpoint /v1/pages/process-image
- `ai-service/app/pipeline/orchestrator.py`: bỏ process_image_page, đổi _from_image → elements_from_image (dùng cho PDF scan)
- `ai-service/app/pipeline/pdf/renderer.py`: bỏ decode_image
- `ai-service/tests/test_api.py`, `ai-service/tests/test_pipeline.py`: theo API mới
- `README.md`, `.env.example`: mô tả camera-mode offline, Backend chỉ nhận PDF

### FIX

- Bỏ bản port TypeScript của docdetect v2 (thay LSD bằng Canny, tham số lệch bản gốc): `android-app/lib/scan/detectPage.ts`, `lib/scan/docdetect/`, `lib/scan/matInput.ts`, `lib/scan/selfTest.ts`, `lib/scan/geometry.ts`, `lib/scan/preprocess.ts` và test tương ứng; app dùng đúng thuật toán docdetect_v3.

## 2026-11-18 — Sửa lỗi "Cannot find native module ExpoSpeechRecognition"

- **Tên chức năng:** Nút Nói lệnh trên bản build cũ chưa có module nhận dạng giọng nói: app báo bằng giọng nói thay vì màn hình lỗi đỏ. Muốn dùng lệnh giọng nói vẫn cần EAS build mới.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `android-app/lib/voice/recognizer.ts`: kiểm tra native module bằng requireOptionalNativeModule trước khi nạp expo-speech-recognition

### FIX

- Bấm Nói lệnh trên bản build chưa có module native không còn gây lỗi nghiêm trọng (Metro không cho try/catch bắt lỗi require); app đọc "Thiết bị chưa hỗ trợ nhận dạng giọng nói".

## 2026-11-18 — Sửa lỗi 403 trang đăng nhập Admin khi chạy qua ngrok

- **Tên chức năng:** Web Admin chạy sau ngrok/reverse proxy: chuyển hướng giữ https và lỗi CSRF không còn hiện trang lỗi 403 trắng. Cần khởi động lại backend.
- **Người thực hiện:** TuaLearnCode

### CHANGED

- `spring-boot-backend/src/main/resources/application.yml`: thêm server.forward-headers-strategy=framework để tôn trọng X-Forwarded-Proto/Host của ngrok
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/AdminWebSecurityConfig.java`: lỗi CSRF (thiếu/sai token) chuyển về /admin/login?expired thay vì 403
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminLoginController.java`: nhận tham số expired để hiển thị thông báo phiên hết hạn
- `spring-boot-backend/src/main/resources/templates/admin/login.html`: thêm thông báo "Phiên làm việc đã hết hạn hoặc không hợp lệ"
- `spring-boot-backend/src/test/java/com/pbl6/reading/security/AdminWebSecurityTest.java`: cập nhật test đăng nhập/đăng xuất thiếu CSRF theo hành vi chuyển hướng mới

### FIX

- Chuyển hướng `/admin` → `/admin/login` trước đây trả `http://` khi chạy qua ngrok (https), làm cookie phiên Secure bị trình duyệt bỏ và form đăng nhập bị 403.

## 2026-11-18 — Đăng nhập Google và hoàn thiện tiền xử lý ảnh camera

- **Tên chức năng:** Đăng nhập qua Google (Supabase OAuth PKCE, tạo tài khoản nếu chưa có) và bổ sung bước Denoise, Threshold cho tiền xử lý ảnh sau khi chụp theo danh sách chức năng. Cần bật provider Google trong Supabase (xem README). Không cần EAS build mới.
- **Người thực hiện:** TuaLearnCode

### ADD

- `android-app/lib/google-auth.ts`: bắt đầu đăng nhập Google qua Supabase OAuth (PKCE), mở trình duyệt hệ thống, quay về auth/callback

### CHANGED

- `android-app/components/AuthScreen.tsx`: thêm nút "Đăng nhập bằng Google" ở màn đăng nhập và đăng ký
- `android-app/app/auth/callback.tsx`: đổi chữ hiển thị thành xác thực tài khoản chung (dùng cho cả email và Google)
- `android-app/lib/scan/preprocess.ts`: thêm lọc nhiễu bilateral sau perspective correction; nhị phân hoá thích nghi chỉ khi ảnh vẫn rất thiếu tương phản
- `README.md`: thêm hướng dẫn cấu hình đăng nhập Google

## 2026-11-18 — Xử lý PDF, AI/CV, Structured Document và Reading Controller

- **Tên chức năng:** Phân hệ PDF (PyMuPDF, text layer hoặc scan), AI/CV (OCR, layout, công thức, bảng, hình, hình học), Structured Document và Reading Controller trên Android; Backend điều phối bất đồng bộ qua AI service. Lịch sử đọc (thời gian, vị trí cuối, lịch sử lệnh), lưu PDF/ảnh trang lên Cloudinary và system_logs. Cần chạy migration V2 khi khởi động backend. Phân hệ Admin (người dùng, tài liệu, theo dõi AI, nhật ký hệ thống) gồm REST API và web Thymeleaf tại /admin (đăng nhập bằng tài khoản Supabase, cần SUPABASE_ANON_KEY). Phân hệ giọng nói (SpeechRecognizer, lệnh tiếng Việt, phản hồi trạng thái bằng giọng nói); cần EAS build mới vì thêm expo-speech-recognition. Adapter PaddleOCR/PP-StructureV3/PP-FormulaNet chưa chạy thử với model thật.
- **Người thực hiện:** TuaLearnCode

### ADD

- `ai-service/requirements-ocr.txt`: thư viện OCR/layout nặng (paddlepaddle, paddleocr[doc-parser]) cài riêng, cần Python 3.11
- `ai-service/app/core/__init__.py`: package cấu hình và tiện ích dùng chung
- `ai-service/app/core/config.py`: đọc cấu hình từ biến môi trường và ai-service/.env (AI_SERVICE_TOKEN, STORAGE_ROOT, OPENAI_API_KEY, LLM_MODEL, RENDER_DPI)
- `ai-service/app/core/auth.py`: kiểm tra header X-Service-Token cho gọi service-to-service từ Spring Boot
- `ai-service/app/core/llm.py`: gọi OpenAI API (Chat Completions, có vision); mọi lỗi hoặc từ chối trả None để pipeline tự fallback
- `ai-service/app/schemas/structured.py`: hợp đồng Structured Document bằng Pydantic (Page, Element, Table, Figure, Geometry) với JSON camelCase
- `ai-service/app/pipeline/interfaces.py`: Protocol cho OCR, Layout, Formula, Table, Vision, MathReader để thay model không đụng orchestrator
- `ai-service/app/pipeline/ordering.py`: sắp xếp thứ tự đọc hỗ trợ trang một và hai cột
- `ai-service/app/pipeline/orchestrator.py`: điều phối xử lý một trang: text layer trích trực tiếp, trang scan/ảnh qua OCR + layout, từng vùng sang pipeline riêng; lỗi một trang không làm hỏng cả tài liệu
- `ai-service/app/pipeline/engines.py`: khởi tạo engine mặc định, thiếu thư viện hoặc API key thì bỏ qua engine đó
- `ai-service/app/pipeline/pdf/analyzer.py`: PyMuPDF phân loại PDF text_layer, scan hoặc mixed theo từng trang
- `ai-service/app/pipeline/pdf/text_extractor.py`: trích text, tiêu đề, công thức, bảng và hình trực tiếp từ text layer
- `ai-service/app/pipeline/pdf/renderer.py`: render trang hoặc vùng PDF thành ảnh để OCR/crop
- `ai-service/app/pipeline/ocr/paddle_ocr.py`: adapter PaddleOCR 3.x (chữ, bbox, confidence), import lười
- `ai-service/app/pipeline/layout/structure_v3.py`: adapter PP-StructureV3 phân loại vùng và reading order, import lười
- `ai-service/app/pipeline/formula/formulanet.py`: adapter PP-FormulaNet chuyển ảnh công thức thành LaTeX, import lười
- `ai-service/app/pipeline/formula/math_parser.py`: Math Parser rule-based chuyển LaTeX/ký hiệu Unicode sang cách đọc tiếng Việt
- `ai-service/app/pipeline/formula/llm_reader.py`: đọc công thức tự nhiên bằng OpenAI, fallback về Math Parser
- `ai-service/app/pipeline/table/table_pipeline.py`: chuẩn hoá bảng, mô tả tổng quát, parse HTML bảng và nhận dạng ô bằng lưới đường kẻ + OCR
- `ai-service/app/pipeline/vision/vision_llm.py`: mô tả hình và biểu đồ bằng Vision LLM (OpenAI), có placeholder khi chưa cấu hình
- `ai-service/app/pipeline/geometry/__init__.py`: package hình học
- `ai-service/app/pipeline/geometry/basic.py`: nhận diện hình cơ bản bằng OpenCV, chỉ khẳng định quan hệ khi đủ độ tin cậy
- `ai-service/app/pipeline/summarizer.py`: tóm tắt trang bằng OpenAI, fallback lấy các câu đầu
- `ai-service/app/api/pdf.py`: POST /v1/pdf/analyze, chỉ đọc file trong STORAGE_ROOT (chặn path traversal)
- `ai-service/app/api/pages.py`: POST /v1/pages/process, /v1/pages/process-image và /v1/pages/summarize
- `ai-service/tests/__init__.py`: package test
- `ai-service/tests/conftest.py`: fixture PDF có text layer và PDF scan
- `ai-service/tests/test_math_parser.py`: test Math Parser
- `ai-service/tests/test_pipeline.py`: test analyzer, orchestrator với engine giả, thứ tự đọc hai cột, bảng, schema camelCase
- `ai-service/tests/test_api.py`: test endpoint: token, analyze/process, path traversal, trang vượt phạm vi, tóm tắt fallback
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/PdfAnalysis.java`: DTO kết quả phân tích PDF từ AI service
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredPage.java`: DTO trang Structured Document
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredElement.java`: DTO phần tử (title, paragraph, formula, table, figure, geometry) có readingOrder và bounding box
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredBox.java`: DTO khung bao chuẩn hoá 0..1
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredTable.java`: DTO bảng (hàng, cột, ô, mô tả)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredFigure.java`: DTO hình/biểu đồ và mô tả
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/structured/StructuredGeometry.java`: DTO hình học (hình, quan hệ, mô tả)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ElementResponse.java`: phần tử trả cho Android
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/PageContentResponse.java`: nội dung một trang gồm danh sách phần tử theo thứ tự đọc và tóm tắt đã cache
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/PageSummaryResponse.java`: trạng thái từng trang trong chi tiết tài liệu
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/DocumentDetailResponse.java`: chi tiết tài liệu (trạng thái, số trang, loại PDF, các trang)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/JobResponse.java`: trạng thái job và tiến độ số trang hoàn thành/lỗi
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/SummaryResponse.java`: tóm tắt trang
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/CreateReadingSessionRequest.java`: yêu cầu mở phiên đọc
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/UpdatePositionRequest.java`: cập nhật vị trí đọc (trang, phần tử, câu, tốc độ, trạng thái) có validate
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ReadingSessionResponse.java`: phiên đọc kèm vị trí
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/AiClient.java`: interface gọi AI service; thêm health()
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/HttpAiClient.java`: RestClient gọi FastAPI kèm X-Service-Token và timeout; health() gọi GET /health của AI service
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/ai/AiServiceException.java`: lỗi khi gọi AI service
- `spring-boot-backend/src/main/java/com/pbl6/reading/config/AsyncConfig.java`: bật @Async với executor nhỏ để giới hạn số tài liệu xử lý song song
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentUploadedEvent.java`: sự kiện phát sau khi upload commit
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentProcessingService.java`: xử lý bất đồng bộ từng trang qua AI service, trạng thái completed/partial/failed; mỗi lần xử lý có requestId ghi vào job và system_logs
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/StructuredDocumentWriter.java`: ghi Structured Document vào DB (page, elements, formula, figure, table) và đánh lại readingOrder liên tục
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentContentService.java`: đọc chi tiết tài liệu, trang, job và tóm tắt trang, luôn kiểm tra chủ sở hữu
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/ReadingSessionService.java`: mở lại hoặc tạo Reading Session, lưu và khôi phục vị trí đọc
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ProcessingJobController.java`: GET /api/v1/processing-jobs/{id}
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ReadingSessionController.java`: POST /api/v1/reading-sessions, GET /{id}, PATCH /{id}/position
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentElementRepository.java`: truy vấn phần tử theo trang và xoá theo trang
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/FormulaRepository.java`: repository công thức
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/FigureRepository.java`: repository hình
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentTableRepository.java`: repository bảng
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ReadingSessionRepository.java`: repository phiên đọc; tổng thời gian đọc và lần đọc gần nhất của người dùng
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ReadingPositionRepository.java`: repository vị trí đọc
- `spring-boot-backend/src/test/resources/contract/page.json`: JSON trang mẫu do chính ai-service sinh, dùng làm test hợp đồng
- `spring-boot-backend/src/test/resources/contract/analysis.json`: JSON phân tích PDF mẫu do ai-service sinh
- `spring-boot-backend/src/test/java/com/pbl6/reading/integration/ai/AiContractTest.java`: test Backend đọc được JSON của ai-service
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/StructuredDocumentWriterTest.java`: test ghi Structured Document
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentProcessingServiceTest.java`: test trạng thái partial/failed khi AI lỗi; kiểm tra requestId
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/ReadingAndContentAccessTest.java`: test quyền sở hữu và cập nhật vị trí đọc
- `android-app/lib/reader/types.ts`: kiểu dữ liệu Structured Document phía Android
- `android-app/lib/reader/sentenceSplitter.ts`: tách câu ngắn để TTS đọc từng câu, giữ số thập phân
- `android-app/lib/reader/elementSpeech.ts`: chuyển từng loại phần tử thành các đoạn đọc; bảng đọc theo hàng, cột hoặc tổng quát
- `android-app/lib/reader/ReadingController.ts`: Reading Controller: đọc/tạm dừng, câu/đoạn/trang, đọc lại, công thức, hình, bảng, tóm tắt trang, tốc độ, khôi phục vị trí; thêm repeatSentence; đọc công thức/hình lọc theo loại element trên cả trang; thêm goToElement, goToSentence, pause im lặng, thông báo "Đã tạm dừng" và "Đang đọc trang N"
- `android-app/lib/reader/voiceCommands.ts`: phân tích lệnh tiếng Việt (có/không dấu) thành thao tác điều khiển; chưa gắn micro; thêm lệnh đọc lại câu; thêm "đọc lại tại trang/đoạn/câu số N", "đọc lại từ đầu", trợ giúp và pickCommand chọn cách nghe hiểu được
- `android-app/lib/reader/chunkSpeaker.ts`: TTS tiếng Việt expo-speech cho Reading Controller
- `android-app/lib/reader/__tests__/reader.test.ts`: test bộ tách câu, đọc bảng, Reading Controller và lệnh tiếng Việt; thêm test lọc công thức và đọc lại câu; cập nhật câu báo trang
- `android-app/hooks/useReader.ts`: polling trạng thái tài liệu, mở Reading Session, tự đọc từ vị trí đã lưu và lưu vị trí có throttle; cộng dồn thời gian đọc và ghi lịch sử lệnh; phản hồi bằng giọng nói (đang phân tích, đã hoàn thành xử lý, lỗi), lệnh giọng nói và trợ giúp
- `android-app/app/read/[documentId].tsx`: màn xử lý/đọc tài liệu với nút lớn, nhãn truy cập và ô gõ lệnh; thêm nút Đọc lại câu; thêm nút Nói lệnh (micro) và hiển thị câu đã nghe
- `android-app/app/(tabs)/library.tsx`: tab Thư viện liệt kê tài liệu đã tải lên; hiển thị lịch sử đọc (thời gian, trang dừng)
- `spring-boot-backend/src/main/resources/db/migration/V2__reading_history.sql`: migration thêm cột reading_seconds (tổng thời gian đọc) cho reading_sessions
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ReadingHistoryItem.java`: một tài liệu đã đọc: vị trí cuối, tổng thời gian đọc, lần đọc gần nhất
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/LogCommandRequest.java`: yêu cầu ghi lịch sử lệnh đọc
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/CommandLogResponse.java`: một dòng lịch sử lệnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/VoiceCommandLogRepository.java`: repository lịch sử lệnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/SystemLogRepository.java`: repository nhật ký hệ thống; lọc động theo mức, loại sự kiện, thời điểm, từ khóa
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ReadingHistoryController.java`: GET /api/v1/reading-history
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/storage/CloudinaryUrls.java`: dựng URL ảnh từng trang PDF do Cloudinary render
- `spring-boot-backend/src/test/java/com/pbl6/reading/integration/storage/CloudinaryUrlsTest.java`: test dựng URL ảnh trang
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentServicePdfUploadTest.java`: test upload PDF: lưu local, lên Cloudinary, và chịu lỗi Cloudinary
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/ReadingHistoryTest.java`: test lịch sử đọc và log lệnh
- `android-app/lib/reader/format.ts`: định dạng tổng thời gian đọc
- `android-app/lib/reader/__tests__/format.test.ts`: test định dạng thời gian đọc
- `android-app/lib/voice/messages.ts`: câu phản hồi bằng giọng nói (đang phân tích, đã hoàn thành xử lý, đang đọc trang N…), hướng dẫn lệnh và ánh xạ lỗi SpeechRecognizer
- `android-app/lib/voice/announcer.ts`: đọc thông báo hệ thống (xếp hàng, ngắt ngay, hoặc đọc xong mới tiếp tục)
- `android-app/lib/voice/recognizer.ts`: bọc SpeechRecognizer của Android (expo-speech-recognition, vi-VN), nạp native module an toàn để bản build cũ không bị crash
- `android-app/lib/voice/__tests__/voice.test.ts`: test các lệnh chính, đọc lại tại vị trí, phản hồi giọng nói và bộ nhận dạng
- `android-app/hooks/useVoiceCommand.ts`: nói → SpeechRecognizer → text: dừng giọng đọc, xin quyền micro, nghe lệnh, báo lỗi bằng giọng nói
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminUserResponse.java`: một dòng trong danh sách người dùng của Admin (kèm số tài liệu)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminUserDetailResponse.java`: chi tiết tài khoản và mức độ sử dụng (số tài liệu, phiên đọc, thời gian đọc, lần đọc gần nhất)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/UpdateAccountStatusRequest.java`: yêu cầu khóa/kích hoạt tài khoản kèm lý do
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminDocumentResponse.java`: tài liệu trong danh sách Admin (chủ sở hữu, trạng thái xử lý)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminDocumentDetailResponse.java`: chi tiết tài liệu kèm trạng thái từng trang và các job
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminJobResponse.java`: một request xử lý AI (trạng thái, số lần thử, thời gian, lỗi, requestId)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AdminLogResponse.java`: một dòng nhật ký hệ thống
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/AiStatsResponse.java`: thống kê xử lý AI (tài liệu/job/trang thành công-thất bại, thời gian trung bình và lớn nhất, job bị treo)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/SystemStatusResponse.java`: tình trạng hệ thống: AI service UP/DOWN, tài liệu đang xử lý, job treo, lỗi 24 giờ qua
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/ConflictException.java`: thao tác không thực hiện được do trạng thái dữ liệu (HTTP 409)
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/SystemLogWriter.java`: ghi nhật ký hệ thống (system_logs) cho thao tác Admin
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminSpecs.java`: bộ lọc tuỳ chọn cho danh sách Admin, escape ký tự đặc biệt của LIKE
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminUserService.java`: danh sách/lọc người dùng, chi tiết, khóa hoặc kích hoạt lại (không tự khóa mình, không khóa quản trị viên cuối cùng), lịch sử đọc của người dùng
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminDocumentService.java`: danh sách/chi tiết tài liệu và xóa dữ liệu (DB cascade, Cloudinary, thư mục local); chặn xóa tài liệu đang xử lý, cho phép xóa tài liệu bị treo quá 30 phút
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminMonitoringService.java`: thống kê xử lý AI, danh sách job, xem nhật ký và tình trạng hệ thống
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/AdminDocumentController.java`: GET /api/v1/admin/documents, GET /{id}, DELETE /{id}
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/AdminMonitoringController.java`: GET /api/v1/admin/ai/stats, /ai/jobs, /logs, /system/status
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/AdminUserServiceTest.java`: test khóa/kích hoạt, chặn tự khóa và khóa admin cuối cùng, ghi log
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/AdminDocumentServiceTest.java`: test xóa tài liệu (file, log, chặn khi đang xử lý, cho phép khi bị treo)
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/AdminMonitoringServiceTest.java`: test thống kê AI và tình trạng hệ thống khi AI service lỗi
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/AdminSpecsTest.java`: test escape từ khóa tìm kiếm
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/JpaQueryValidationTest.java`: kiểm tra mọi @Query, tên phương thức truy vấn và Specification biên dịch được với Hibernate mà không cần database
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/AdminPrincipal.java`: quản trị viên đã đăng nhập web (id, email) lưu trong session
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/AdminWebSecurityConfig.java`: chuỗi bảo mật riêng cho /admin/**: session + CSRF, chuyển về trang đăng nhập, CSP chặt, chống nhúng khung
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/AdminSessionRevalidationFilter.java`: kiểm tra lại tài khoản ở mỗi request, hủy session ngay khi admin bị khóa/hạ quyền/xóa
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/LoginThrottle.java`: giới hạn 5 lần đăng nhập sai trong 10 phút theo IP
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/supabase/SupabaseAuthClient.java`: interface đăng nhập email/mật khẩu qua Supabase Auth
- `spring-boot-backend/src/main/java/com/pbl6/reading/integration/supabase/HttpSupabaseAuthClient.java`: gọi Supabase Auth (password grant, khóa anon công khai) với timeout
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminLoginException.java`: đăng nhập web Admin thất bại, kèm câu hiển thị
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/AdminLoginService.java`: xác thực qua Supabase rồi kiểm tra access token bằng bộ giải mã JWT và quyền của API; chỉ ROLE_ADMIN đang hoạt động được vào
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminFormat.java`: định dạng hiển thị (giờ Việt Nam, thời lượng, nhãn tiếng Việt, huy hiệu trạng thái)
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/PageNav.java`: liên kết phân trang giữ nguyên bộ lọc, mã hóa an toàn
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminWebAdvice.java`: trang lỗi 400/404/500 và dữ liệu chung (admin) cho web Admin
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminLoginController.java`: GET/POST /admin/login: đăng nhập session, chống session fixation, ghi nhật ký đăng nhập thành công/thất bại
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminDashboardController.java`: GET /admin: tình trạng hệ thống, thống kê AI, job và log lỗi gần nhất
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminUserWebController.java`: /admin/users: danh sách có lọc, chi tiết, khóa/kích hoạt lại, lịch sử đọc
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminDocumentWebController.java`: /admin/documents: danh sách có lọc, chi tiết xử lý, xóa tài liệu
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/web/AdminMonitoringWebController.java`: /admin/ai/jobs và /admin/logs với bộ lọc
- `spring-boot-backend/src/main/resources/templates/admin/fragments.html`: khung chung: head, thanh điều hướng, thông báo, phân trang
- `spring-boot-backend/src/main/resources/templates/admin/login.html`: trang đăng nhập
- `spring-boot-backend/src/main/resources/templates/admin/dashboard.html`: trang tổng quan
- `spring-boot-backend/src/main/resources/templates/admin/users.html`: danh sách người dùng
- `spring-boot-backend/src/main/resources/templates/admin/user-detail.html`: chi tiết người dùng, khóa/kích hoạt lại, lịch sử đọc, tài liệu
- `spring-boot-backend/src/main/resources/templates/admin/documents.html`: danh sách tài liệu
- `spring-boot-backend/src/main/resources/templates/admin/document-detail.html`: chi tiết tài liệu, trạng thái từng trang, job, xóa
- `spring-boot-backend/src/main/resources/templates/admin/jobs.html`: danh sách job xử lý AI
- `spring-boot-backend/src/main/resources/templates/admin/logs.html`: nhật ký hệ thống
- `spring-boot-backend/src/main/resources/templates/admin/error.html`: trang lỗi
- `spring-boot-backend/src/main/resources/static/admin/assets/admin.css`: giao diện (tương phản cao, responsive, không dùng CDN)
- `spring-boot-backend/src/main/resources/static/admin/assets/admin.js`: hộp xác nhận cho thao tác khóa/xóa (file riêng vì CSP chặn JS nội tuyến)
- `spring-boot-backend/src/test/java/com/pbl6/reading/controller/web/AdminFormatTest.java`: test định dạng hiển thị
- `spring-boot-backend/src/test/java/com/pbl6/reading/controller/web/PageNavTest.java`: test liên kết phân trang
- `spring-boot-backend/src/test/java/com/pbl6/reading/controller/web/AdminWebPagesTest.java`: dựng thật mọi template với service giả: nội dung, bộ lọc, phân trang, chống XSS, trang 400/404, thao tác khóa/xóa
- `spring-boot-backend/src/test/java/com/pbl6/reading/security/AdminWebSecurityTest.java`: chuỗi bảo mật thật: chuyển hướng, CSRF, đăng nhập/đăng xuất, thu hồi session khi admin bị khóa, giới hạn đăng nhập
- `spring-boot-backend/src/test/java/com/pbl6/reading/security/LoginThrottleTest.java`: test giới hạn đăng nhập
- `spring-boot-backend/src/test/java/com/pbl6/reading/security/AdminSessionRevalidationFilterTest.java`: test hủy session khi admin bị khóa/hạ quyền
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/AdminLoginServiceTest.java`: test đăng nhập: admin, user thường, tài khoản khóa, sai mật khẩu, lỗi Supabase, thiếu khóa anon

### CHANGED

- `.gitignore`: bỏ qua mọi thư mục .venv* (gồm .venv311)
- `ai-service/requirements.txt`: thêm python-multipart, pydantic, pymupdf, opencv-python-headless, numpy, openai, python-dotenv, httpx, pytest
- `ai-service/app/main.py`: đăng ký router pdf và pages
- `spring-boot-backend/src/main/resources/application-connected.yml`: thêm app.ai.base-url, token, read-timeout-ms; thêm security.supabase.anon-key (SUPABASE_ANON_KEY) cho đăng nhập web Admin
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentService.java`: upload PDF tạo job pdf_parse; cả PDF và camera phát DocumentUploadedEvent; upload PDF trả CameraUploadResponse; PDF được lưu thêm lên Cloudinary (best-effort, lỗi thì dùng bản local)
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/CameraUploadResponse.java`: pageId có thể null với PDF
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/DocumentController.java`: thêm GET /{id}, GET /{id}/pages/{n}, POST /{id}/pages/{n}/summary
- `spring-boot-backend/src/main/java/com/pbl6/reading/exception/GlobalExceptionHandler.java`: AiServiceException trả 502 AI_SERVICE_ERROR; ConflictException trả 409 CONFLICT
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentRepository.java`: thêm findByIdAndOwnerId; lọc động, đếm theo chủ sở hữu và theo trạng thái
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/DocumentPageRepository.java`: thêm truy vấn trang theo tài liệu và đếm theo trạng thái; thống kê trang theo trạng thái và thời gian xử lý trung bình
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ProcessingJobRepository.java`: thêm findByIdAndDocumentOwnerId; lọc động, thống kê job, đếm job bị treo
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentServiceCameraTest.java`: cập nhật constructor DocumentService
- `android-app/lib/api.ts`: UploadResult (pageId nullable), thêm listDocuments, getDocument, getPage, summarizePage, startReadingSession, updateReadingPosition; thêm getReadingHistory, logReadingCommand, readingSecondsDelta
- `android-app/app/source-preview.tsx`: upload xong chuyển thẳng sang màn đọc thay vì quay về trang chủ
- `android-app/app/(tabs)/_layout.tsx`: thêm tab Thư viện
- `spring-boot-backend/src/main/java/com/pbl6/reading/entity/ReadingSession.java`: thêm readingSeconds
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/UpdatePositionRequest.java`: thêm readingSecondsDelta
- `spring-boot-backend/src/main/java/com/pbl6/reading/dto/ReadingSessionResponse.java`: thêm readingSeconds
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ReadingSessionRepository.java`: thêm truy vấn phiên đọc gần nhất của người dùng
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/ReadingSessionService.java`: cộng dồn thời gian đọc, lịch sử đọc, ghi và đọc lịch sử lệnh
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/ReadingSessionController.java`: thêm POST/GET /{id}/commands
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/DocumentProcessingService.java`: AI service đọc PDF theo đường dẫn local cố định, gán ảnh trang PDF (Cloudinary), ghi system_logs khi xử lý xong
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/DocumentProcessingServiceTest.java`: cập nhật theo constructor mới, kiểm tra system_logs và đường dẫn PDF
- `spring-boot-backend/src/test/java/com/pbl6/reading/service/ReadingAndContentAccessTest.java`: cập nhật theo constructor mới, kiểm tra cộng dồn thời gian đọc
- `.env.example`: thêm AI_READ_TIMEOUT_MS, OPENAI_API_KEY, LLM_MODEL; thêm SUPABASE_ANON_KEY, SESSION_COOKIE_SECURE
- `README.md`: mô tả phân hệ, API mới, chạy ai-service, Cloudinary và migration V2; mục Web quản trị (đăng nhập, cấu hình, bảo mật)
- `android-app/package.json`: thêm expo-speech-recognition (cần EAS build mới)
- `android-app/package-lock.json`: cập nhật theo expo-speech-recognition
- `android-app/app.json`: thêm plugin expo-speech-recognition (quyền micro, dịch vụ nhận dạng của Google)
- `android-app/lib/scan/voiceGuide.ts`: lời nhắc camera theo yêu cầu: "Không phát hiện trang sách", "Di chuyển điện thoại sang phải/trái/lên/xuống"
- `android-app/app/source-preview.tsx`: đọc "Đang tải tài liệu lên" và báo lỗi tải lên bằng giọng nói
- `spring-boot-backend/src/main/java/com/pbl6/reading/controller/api/AdminProfileController.java`: danh sách người dùng có bộ lọc (status, role, q); thêm GET /{id}, PATCH /{id}/status, GET /{id}/reading-history, GET /{id}/documents
- `spring-boot-backend/src/main/java/com/pbl6/reading/service/ProfileService.java`: bỏ findAll (Admin dùng AdminUserService có bộ lọc)
- `spring-boot-backend/src/main/java/com/pbl6/reading/repository/ProfileRepository.java`: hỗ trợ lọc động và đếm theo trạng thái/vai trò
- `spring-boot-backend/src/main/java/com/pbl6/reading/security/SecurityConfig.java`: chuỗi API đặt @Order(2) để chuỗi web Admin (/admin/**) khớp trước
- `spring-boot-backend/src/main/resources/application.yml`: cấu hình session cho web Admin (hết hạn 30 phút, HttpOnly, SameSite=Lax, SESSION_COOKIE_SECURE)

### FIX

- Backend không còn bỏ rơi job `ocr` của ảnh camera: job nay được xử lý bất đồng bộ qua AI service.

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
