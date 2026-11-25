/** Toạ độ chuẩn hoá 0..1 theo khung hình đã xoay thẳng đứng (gốc ở góc trên trái). */
export type Point = { x: number; y: number };

/** Bốn góc trang theo thứ tự: trên-trái, trên-phải, dưới-phải, dưới-trái. */
export type Quad = [Point, Point, Point, Point];

export type ScanState =
  | 'READY'
  | 'NO_PAGE'
  /** Khung gần như phẳng (camera bị che, hướng vào tường): docdetect_v3 báo low_contrast. */
  | 'BLOCKED'
  /** Một phần trang nằm ngoài khung hình. */
  | 'CUT_OFF'
  | 'TOO_DARK'
  | 'BLUR'
  | 'TILT'
  | 'PERSPECTIVE'
  | 'OFF_CENTER'
  | 'TOO_FAR'
  | 'TOO_CLOSE';

export type Direction = 'left' | 'right' | 'up' | 'down';

/** Số đo thô lấy từ một khung hình. */
export type FrameMetrics = {
  quad: Quad | null;
  /** Độ sáng trung bình 0..255. */
  brightness: number;
  /** Phương sai Laplacian: càng lớn càng nét. */
  sharpness: number;
  /** Khung gần như phẳng, không thể có trang (docdetect_v3 reason = low_contrast). */
  blocked?: boolean;
};

export type QualityResult = {
  state: ScanState;
  /** Hướng cần dịch điện thoại khi state là OFF_CENTER hoặc CUT_OFF. */
  direction?: Direction;
};

/** Số đo hình học suy ra từ 4 góc trang. */
export type Geometry = {
  /** Diện tích trang / diện tích khung, 0..1. */
  coverage: number;
  /** Độ lệch tâm theo tỷ lệ khung: dx = (cx - W/2) / W, dy = (cy - H/2) / H. */
  offsetX: number;
  offsetY: number;
  /** Góc xoay của cạnh trên/dưới so với phương ngang (độ). */
  tiltDeg: number;
  /** Độ méo phối cảnh: lệch tỷ lệ giữa các cạnh đối, 0 = hình chữ nhật. */
  skew: number;
};
