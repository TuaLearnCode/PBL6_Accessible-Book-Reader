/** Đọc sách, chương và lịch sử nghe từ Supabase. */
import { supabase, supabaseConfigurationError } from '../supabase';
import type { Book, Chapter } from './catalog';
import type { Progress } from './progress';

export async function fetchBooks(): Promise<Book[]> {
  if (supabaseConfigurationError) throw new Error(supabaseConfigurationError);
  const { data, error } = await supabase.from('books').select('id,title,author').order('title');
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchBook(bookId: string): Promise<{ book: Book; chapters: Chapter[] }> {
  if (supabaseConfigurationError) throw new Error(supabaseConfigurationError);
  const [book, chapters] = await Promise.all([
    supabase.from('books').select('id,title,author').eq('id', bookId).single(),
    supabase.from('chapters').select('id,chapter_number,title,audio_url').eq('book_id', bookId).order('chapter_number'),
  ]);
  if (book.error) throw new Error(book.error.message);
  if (chapters.error) throw new Error(chapters.error.message);
  return {
    book: book.data,
    chapters: chapters.data.map((c) => ({ id: c.id, number: c.chapter_number, title: c.title, url: c.audio_url })),
  };
}

// Lịch sử nghe là phần phụ: lỗi (mất mạng, chưa tạo bảng listening_progress) không được chặn việc nghe.

export async function fetchProgress(bookId: string): Promise<Progress[]> {
  const { data, error } = await supabase
    .from('listening_progress')
    .select('chapter_id,position_seconds,completed,updated_at')
    .eq('book_id', bookId);
  if (error) {
    console.warn('[audio] Không đọc được lịch sử nghe:', error.message);
    return [];
  }
  return data.map((r) => ({
    chapterId: r.chapter_id,
    positionSeconds: Number(r.position_seconds),
    completed: r.completed,
    updatedAt: r.updated_at,
  }));
}

/** Mã các sách đã từng nghe, mới nhất trước. */
export async function fetchRecentBookIds(): Promise<string[]> {
  const { data, error } = await supabase
    .from('listening_progress')
    .select('book_id')
    .order('updated_at', { ascending: false });
  if (error) {
    console.warn('[audio] Không đọc được lịch sử nghe:', error.message);
    return [];
  }
  return [...new Set(data.map((r) => r.book_id as string))];
}

export async function saveProgress(bookId: string, progress: Progress): Promise<void> {
  // user_id lấy mặc định auth.uid() trong database.
  const { error } = await supabase.from('listening_progress').upsert(
    {
      book_id: bookId,
      chapter_id: progress.chapterId,
      position_seconds: Math.floor(progress.positionSeconds),
      completed: progress.completed,
      updated_at: progress.updatedAt,
    },
    { onConflict: 'user_id,chapter_id' },
  );
  if (error) console.warn('[audio] Không lưu được lịch sử nghe:', error.message);
}
