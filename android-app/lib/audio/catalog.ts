/** Kiểu dữ liệu sách nói, lấy từ hai bảng `books` và `chapters` trên Supabase (xem library.ts). */
export type Book = {
  id: string;
  title: string;
  author: string | null;
};

export type Chapter = {
  id: string;
  number: number;
  title: string;
  /** Link mp3 trực tiếp. */
  url: string;
};
