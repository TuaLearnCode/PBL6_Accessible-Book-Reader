/** Ngưỡng đánh giá ảnh. Cần chỉnh thực nghiệm trên thiết bị thật. */
export const THRESHOLDS = {
  /** Độ sáng trung bình tối thiểu (0..255). */
  minBrightness: 70,
  /**
   * Độ nét tối thiểu = `sharpness` của docdetect_v3 (phương sai Laplacian trên ảnh làm việc cạnh dài
   * 256 px). Ảnh tổng hợp: nét ~900-1100, nhoè vừa ~300, nhoè nặng (chữ không đọc được) ~100.
   */
  minSharpness: 150,
  /** Tỷ lệ diện tích trang so với khung: dưới mức này là quá xa (gợi ý "closer" của doclayout/Scan). */
  minCoverage: 0.18,
  /** Trên mức này là quá gần, trang có thể bị cắt mất. */
  maxCoverage: 0.92,
  /** Góc trang cách mép khung dưới mức này coi như trang bị cắt (gợi ý "farther" của doclayout/Scan: 0.01). */
  edgeMargin: 0.01,
  /** Độ lệch tâm tối đa theo từng trục (tỷ lệ khung). */
  maxCenterOffset: 0.12,
  /** Góc nghiêng tối đa của cạnh trên (độ). */
  maxTiltDeg: 10,
  /**
   * Tỷ lệ rộng/cao (theo pixel) của tứ giác từ mức này trở lên coi là sách mở hai trang: trang đơn thường dọc
   * (~0,7), hai trang cạnh nhau nằm ngang (~1,4).
   */
  spreadMinAspect: 1.15,
  /** Độ méo phối cảnh tối đa (lệch tỷ lệ cạnh đối). */
  maxSkew: 0.18,
  /** Hệ số EMA làm mượt (0..1, càng lớn càng bám nhanh). */
  emaAlpha: 0.4,
  /** Số khung liên tiếp một trạng thái mới phải giữ để được chấp nhận (hysteresis). */
  stateHoldFrames: 3,
  /**
   * Số lần phân tích liên tiếp ở trạng thái READY và Tracker báo "đứng yên" (detect nằm gần một mốc ≥ 500 ms) để tự
   * chụp. Tracker đã đòi đứng yên nên chỉ cần thêm 2 lần xác nhận.
   */
  requiredReadyFrames: 2,
  /** Thời gian chờ sau mỗi lần chụp (ms) để không chụp trùng. */
  captureCooldownMs: 4000,
  /** Không đọc lại cùng một lời nhắc trong khoảng này (ms). */
  voiceRepeatMs: 6000,
  /** Khoảng cách tối thiểu giữa hai lời nhắc khác nhau (ms). */
  voiceMinGapMs: 1500,
  /** Cạnh dài khung RGBA gửi detect (DETECT_SIDE của doclayout/Scan; docdetect_v3 xử lý ở 256 px). */
  analysisLongSide: 256,
  /**
   * Khoảng cách tối thiểu giữa hai lần phân tích (ms), ~25 lần/giây. doclayout/Scan detect mỗi khung camera mới khi
   * rảnh; ở đây giới hạn để luồng JS không nghẽn. Tracker lọc theo thời gian thực nên không phụ thuộc nhịp detect.
   */
  analysisIntervalMs: 40,
  /** Khoảng cách tối thiểu giữa hai lần cập nhật UI (ms), ~8 lần/giây. */
  uiIntervalMs: 120,
  /** Không thấy trang liên tục quá mức này (ms): gợi ý nâng điện thoại ra xa. */
  noPageFartherMs: 6000,
  /** Không thấy trang liên tục quá mức này (ms): nhắc thêm nút Chụp ngay. */
  noPageManualMs: 20000,
  /**
   * Độ tin cậy tối thiểu (0..1) của khung tìm lại trên ảnh vừa chụp khi không dùng khung Tracker. docdetect_v3 cho
   * độ tin cậy = 1 khi điểm ≥ 0,80; trang tổng hợp rõ mép (test e2e) đạt 1.
   */
  minCaptureConfidence: 0.5,
} as const;
