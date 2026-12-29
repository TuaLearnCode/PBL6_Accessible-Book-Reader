import { THRESHOLDS } from './thresholds';

/** Phần kết quả DocScan.preprocessPhoto cần để đánh giá ảnh vừa chụp. */
export type CapturedPageInfo = { cropped: boolean; confidence: number; usedHint: boolean };

/**
 * Kiểm tra ảnh vừa chụp ngay trên màn quét: 'unclear' khi không tìm thấy trang để nắn, hoặc khung tìm lại trên ảnh
 * chụp có độ tin cậy thấp. Khi dùng khung Tracker (`usedHint`) native báo confidence = 0 nên không xét confidence:
 * khung đó đã được xác nhận qua nhiều lần detect.
 */
export function checkCapturedPage(result: CapturedPageInfo): 'ok' | 'unclear' {
  if (!result.cropped) return 'unclear';
  if (!result.usedHint && result.confidence < THRESHOLDS.minCaptureConfidence) return 'unclear';
  return 'ok';
}
