/** Các câu phản hồi bằng giọng nói cho trạng thái hệ thống (người khiếm thị không dựa vào màn hình). */
export const MSG = {
  listening: 'Mời nói lệnh.',
  notUnderstood: 'Chưa hiểu lệnh. Hãy bấm Nói lệnh và nói lại, hoặc nói đọc tiếp để tiếp tục.',
  noSpeech: 'Không nghe thấy giọng nói. Hãy thử lại.',
  micDenied: 'Chưa có quyền micro nên chưa dùng được lệnh giọng nói. Hãy bấm nút Cấp quyền micro và chọn Cho phép.',
  micBlocked: 'Quyền micro đang bị tắt. Hãy bấm nút Mở cài đặt để cấp quyền, vào mục Quyền, chọn Micrô và bật Cho phép.',
  unavailable: 'Thiết bị chưa hỗ trợ nhận dạng giọng nói.',
  recognitionNetwork: 'Nhận dạng giọng nói cần kết nối mạng. Hãy kiểm tra mạng và thử lại.',
  recognitionBusy: 'Bộ nhận dạng giọng nói đang bận. Hãy thử lại sau giây lát.',
  recognitionFailed: 'Không nhận dạng được giọng nói. Hãy thử lại.',
  uploading: 'Đang tải tài liệu lên.',
  uploadFailed: 'Tải tài liệu lên không thành công. Hãy thử lại.',
  preparing: 'Đang cắt và làm rõ trang.',
  analyzingPage: 'Đang phân tích bố cục và nhận dạng chữ trên trang. Vui lòng chờ.',
  describing: 'Đang mô tả hình, bảng và công thức.',
  saving: 'Đang lưu tài liệu.',
  undescribed: 'Chưa mô tả được một số hình vì không kết nối được máy chủ. Trang vẫn được đọc.',
  recognizeFailed: 'Không nhận dạng được trang này. Hãy chụp lại.',
  analyzing: 'Đang phân tích tài liệu.',
  checkingContent: 'Đang kiểm tra nội dung.',
  processed: 'Đã hoàn thành xử lý.',
  processingFailed: 'Không xử lý được tài liệu.',
  paused: 'Đã tạm dừng.',
  startDeclined: 'Khi sẵn sàng, hãy bấm Bắt đầu đọc, hoặc bấm Nói lệnh rồi nói bắt đầu.',
  startNotHeard: 'Chưa nghe rõ. Hãy nói bắt đầu để đọc.',
  recognizerMissing:
    'Máy chưa có dịch vụ nhận dạng giọng nói của Google nên chưa dùng được lệnh giọng nói. Bạn vẫn dùng được các nút trên màn hình.',
} as const;

/** Tiến độ nhận dạng tài liệu nhiều trang (một trang thì không cần số trang). */
export function analyzingPageOf(index: number, total: number): string {
  return total > 1 ? `Đang phân tích trang ${index} trên ${total}. Vui lòng chờ.` : MSG.analyzingPage;
}

/** Số trang bị bỏ qua vì không nhận ra nội dung. */
export function skippedPages(count: number): string {
  return `Có ${count} trang không nhận ra nội dung nên đã bỏ qua.`;
}

export function readingPage(pageNumber: number): string {
  return `Đang đọc trang ${pageNumber}.`;
}

export const HELP_TEXT =
  'Bạn có thể nói: bắt đầu đọc, đọc tiếp, dừng, đọc lại, đọc lại câu, đọc đoạn trước, ' +
  'đọc trang tiếp theo, đọc trang trước, đọc lại tại trang số mấy, đọc lại tại đoạn số mấy, ' +
  'đọc công thức, mô tả hình, đọc bảng theo hàng, đọc bảng theo cột, mô tả tổng quát bảng, tóm tắt trang, ' +
  'nhanh hơn, chậm hơn, về trang chủ.';

/** Chuyển mã lỗi của SpeechRecognizer thành câu nói; null nghĩa là không cần thông báo (người dùng tự huỷ). */
export function speechErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'no-speech':
    case 'speech-timeout':
    case 'nomatch':
      return MSG.noSpeech;
    case 'not-allowed':
      return MSG.micDenied;
    case 'service-not-allowed':
    case 'language-not-supported':
      return MSG.unavailable;
    case 'network':
      return MSG.recognitionNetwork;
    case 'busy':
    case 'too-many-requests':
      return MSG.recognitionBusy;
    default:
      return MSG.recognitionFailed;
  }
}
