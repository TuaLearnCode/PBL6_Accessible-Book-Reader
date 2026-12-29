/**
 * Kết quả kiểm tra nội dung đã có của từng tài liệu (cả tài liệu trên máy lẫn trên Backend), lưu trong bộ nhớ riêng
 * của ứng dụng (Paths.document/content-checks.json). Mở lại tài liệu cũ thì dùng kết quả này, không kiểm tra lại.
 * Chỉ lưu kết quả của lần kiểm tra chạy xong (không lưu khi mất mạng / quá thời gian, để lần sau thử lại).
 */
import { File, Paths } from 'expo-file-system';
import type { ContentNotice } from './contentCheck';

type Entry = { notice: ContentNotice | null; checkedAt: string };
type Store = Record<string, Entry>;

const STORE_FILE = 'content-checks.json';

function storeFile(): File {
  return new File(Paths.document, STORE_FILE);
}

async function readStore(): Promise<Store> {
  try {
    const file = storeFile();
    if (!file.exists) return {};
    const value: unknown = JSON.parse(await file.text());
    return value && typeof value === 'object' ? (value as Store) : {};
  } catch {
    return {}; // tệp hỏng: coi như chưa kiểm tra tài liệu nào
  }
}

/** Ghi tuần tự để hai lần ghi gần nhau không đè mất nhau. */
let queue: Promise<unknown> = Promise.resolve();

function mutate(change: (store: Store) => void): Promise<void> {
  const next = queue.then(async () => {
    const store = await readStore();
    change(store);
    const file = storeFile();
    if (!file.exists) file.create({ intermediates: true });
    await file.write(JSON.stringify(store));
  });
  queue = next.catch(() => undefined);
  return next;
}

/** Kết quả đã lưu của tài liệu; `undefined` = chưa từng kiểm tra xong. `notice` null = không có chữ để kiểm tra. */
export async function getContentCheck(documentId: string): Promise<{ notice: ContentNotice | null } | undefined> {
  await queue;
  const entry = (await readStore())[documentId];
  return entry ? { notice: entry.notice ?? null } : undefined;
}

export function saveContentCheck(documentId: string, notice: ContentNotice | null): Promise<void> {
  return mutate((store) => {
    store[documentId] = { notice, checkedAt: new Date().toISOString() };
  });
}

/** Xoá tài liệu khỏi thư viện thì bỏ luôn kết quả kiểm tra của nó. */
export function forgetContentCheck(documentId: string): Promise<void> {
  return mutate((store) => {
    delete store[documentId];
  });
}
