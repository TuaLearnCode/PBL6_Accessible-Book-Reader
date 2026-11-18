/**
 * Tham số của thuật toán docdetect (port từ native/docdetect). Đơn vị pixel tính trên ảnh làm việc
 * có cạnh dài = workSide. Giá trị mặc định lấy nguyên từ dd_default_params().
 */
export type DocParams = {
  workSide: number;
  lowContrastStd: number;
  closeKernel: number;
  closeIterations: number;
  /** Đoạn thẳng ngắn nhất, theo cạnh dài. */
  minSegment: number;
  /** rad: gộp đoạn cùng hướng. */
  mergeAngle: number;
  /** px: gộp đoạn cùng đường. */
  mergeDist: number;
  /** Độ dài phủ tối thiểu của một đường, theo cạnh dài. */
  minLineCover: number;
  maxLines: number;
  /** rad: hai cạnh đối coi là song song. */
  parallelTol: number;
  minCornerAngleSin: number;
  /** Theo cạnh dài. */
  minSideSeparation: number;
  minAreaRatio: number;
  /** Góc được nằm ngoài ảnh tối đa chừng này (theo kích thước ảnh). */
  cornerMargin: number;
  prescoreKeep: number;
  sampleStep: number;
  sideTrim: number;
  edgeWindow: number;
  contrastOffset: number;
  contrastFull: number;
  borderCredit: number;
  borderTouchPx: number;
  minScore: number;
  confidenceFull: number;
};

export const DEFAULT_PARAMS: DocParams = {
  workSide: 256,
  lowContrastStd: 8,
  closeKernel: 3,
  closeIterations: 2,
  minSegment: 0.02,
  mergeAngle: 0.07,
  mergeDist: 2,
  minLineCover: 0.07,
  maxLines: 24,
  parallelTol: 0.55,
  minCornerAngleSin: 0.77,
  minSideSeparation: 0.08,
  minAreaRatio: 0.04,
  cornerMargin: 0.05,
  prescoreKeep: 30,
  sampleStep: 2,
  sideTrim: 0.06,
  edgeWindow: 2,
  contrastOffset: 3,
  // Native dùng 22; hạ xuống 8 sau khi quét trên cảnh tổng hợp: giấy trên nền sáng có tương phản thấp.
  contrastFull: 8,
  borderCredit: 0.45,
  borderTouchPx: 3,
  // Native dùng 0.30; 0.22 cho 92% đúng trên nền sáng mà không tăng báo nhầm trên khung không có trang.
  minScore: 0.22,
  confidenceFull: 0.8,
};
