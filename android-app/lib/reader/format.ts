/** Định dạng tổng thời gian đọc để hiển thị/đọc to trong lịch sử. */
export function formatReadingTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return 'dưới 1 phút';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}
