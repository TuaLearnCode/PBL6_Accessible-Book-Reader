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
  | 'TOO_CLOSE'
  /** Sách mở hai trang trong khung (tứ giác nằm ngang): hướng dẫn chụp từng trang. */
  | 'SPREAD';

export type Direction = 'left' | 'right' | 'up' | 'down';

/** Trang cần chụp của sách mở hai trang. */
export type PageSide = 'left' | 'right';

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

/** Chiều trang đang xoay trên màn hình (cũng là chiều cần xoay điện thoại): cw = theo chiều kim đồng hồ. */
export type Rotation = 'cw' | 'ccw';

/** Gợi ý thêm khi lâu không thấy trang: farther = nâng điện thoại ra xa; manual = nhắc thêm nút Chụp ngay. */
export type SearchHint = 'farther' | 'manual';

export type QualityResult = {
  state: ScanState;
  /**
   * OFF_CENTER / CUT_OFF: hướng cần dịch điện thoại.
   * PERSPECTIVE: phía trang đang ở xa camera hơn (cạnh đó trông ngắn hơn) - cần hạ phía đó của điện thoại xuống.
   */
  direction?: Direction;
  /** TILT: chiều cần xoay điện thoại. */
  rotation?: Rotation;
  /** NO_PAGE / BLOCKED kéo dài: gợi ý thêm. */
  hint?: SearchHint;
  /** Đang chụp sách mở hai trang: trang cần chụp lúc này. */
  side?: PageSide;
};

/** Số đo hình học suy ra từ 4 góc trang. */
export type Geometry = {
  /** Diện tích trang / diện tích khung, 0..1. */
  coverage: number;
  /** Độ lệch tâm theo tỷ lệ khung: dx = (cx - W/2) / W, dy = (cy - H/2) / H. */
  offsetX: number;
  offsetY: number;
  /** Góc xoay trong mặt phẳng của trang (độ, trị tuyệt đối của signedTiltDegrees). */
  tiltDeg: number;
  /** Độ méo phối cảnh: lệch tỷ lệ giữa các cạnh đối, 0 = hình chữ nhật. */
  skew: number;
};
