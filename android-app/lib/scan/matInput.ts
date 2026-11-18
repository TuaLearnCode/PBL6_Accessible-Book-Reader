import { DataTypes, Mat } from 'react-native-fast-opencv';

/** Đường nạp ảnh xám vào Mat đang dùng được: 'typed' (nhanh) hoặc 'array' (dự phòng, chậm hơn). */
export let matInputMode: 'typed' | 'array' = 'typed';

/**
 * Tạo Mat xám 1 kênh từ dữ liệu uint8. Ưu tiên `createFromBuffer`; nếu native ném lỗi khi
 * đọc typed array (đã gặp trên Hermes: "Value is undefined, expected an Object") thì chuyển
 * hẳn sang `Mat.create` với mảng số và nhớ lựa chọn để các khung sau không thử lại.
 */
export function grayMatFromBytes(data: Uint8Array, width: number, height: number): Mat {
  if (matInputMode === 'typed') {
    try {
      return Mat.createFromBuffer('uint8', height, width, 1, data);
    } catch {
      matInputMode = 'array';
    }
  }
  return Mat.create(height, width, DataTypes.CV_8U, Array.from(data));
}
