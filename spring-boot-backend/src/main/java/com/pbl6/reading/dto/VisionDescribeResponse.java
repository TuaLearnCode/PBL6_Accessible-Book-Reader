package com.pbl6.reading.dto;

/** Mô tả bằng tiếng Việt do AI sinh: text (mô tả/tổng quan), latex + spokenText với công thức. */
public record VisionDescribeResponse(String text, String latex, String spokenText) {
}
