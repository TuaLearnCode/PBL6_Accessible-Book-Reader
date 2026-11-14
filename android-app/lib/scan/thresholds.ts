/** Ngưỡng đánh giá ảnh. Cần chỉnh thực nghiệm trên thiết bị thật. */
export const THRESHOLDS = {
  /** Độ sáng trung bình tối thiểu (0..255). */
  minBrightness: 70,
  /** Phương sai Laplacian tối thiểu ở ảnh 320px. */
  minSharpness: 60,
  /** Tỷ lệ diện tích trang so với khung: dưới mức này là quá xa. */
  minCoverage: 0.4,
  /** Trên mức này là quá gần, trang có thể bị cắt mất. */
  maxCoverage: 0.92,
  /** Độ lệch tâm tối đa theo từng trục (tỷ lệ khung). */
  maxCenterOffset: 0.12,
  /** Góc nghiêng tối đa của cạnh trên (độ). */
  maxTiltDeg: 10,
  /** Số khung READY liên tiếp để tự chụp. */
  requiredReadyFrames: 6,
  /** Thời gian chờ sau mỗi lần chụp (ms) để không chụp trùng. */
  captureCooldownMs: 4000,
  /** Không đọc lại cùng một lời nhắc trong khoảng này (ms). */
  voiceRepeatMs: 6000,
  /** Khoảng cách tối thiểu giữa hai lời nhắc khác nhau (ms). */
  voiceMinGapMs: 1500,
  /** Chiều rộng ảnh xám dùng để phân tích. */
  analysisWidth: 320,
} as const;
