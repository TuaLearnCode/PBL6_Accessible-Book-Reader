/**
 * Nguồn dữ liệu của màn đọc. Tài liệu PDF đọc từ Backend; tài liệu camera-mode nằm hoàn toàn trên máy
 * (lib/camera/localLibrary) nên mọi thao tác (nội dung, tóm tắt, vị trí đọc) đều xử lý cục bộ.
 */
import {
  getDocument,
  getPage,
  logReadingCommand,
  startReadingSession,
  summarizePage,
  updateReadingPosition,
  type DocumentDetail,
  type ReadingSession,
  type UpdatePositionInput,
} from '../api';
import { getLocalDocument, isLocalDocumentId, updateLocalReading, type LocalDocument } from '../camera/localLibrary';
import { summarizeOffline } from '../camera/structure';
import type { PageContent } from './types';

export type CommandLogEntry = { command: string; recognizedText: string; success: boolean };

export type ReaderSource = {
  getDocument(): Promise<DocumentDetail>;
  getPage(pageNumber: number): Promise<PageContent>;
  summarize(pageNumber: number): Promise<string>;
  startSession(): Promise<ReadingSession>;
  updatePosition(sessionId: string, input: UpdatePositionInput): Promise<unknown>;
  logCommand(sessionId: string, entry: CommandLogEntry): Promise<void>;
};

export function remoteReaderSource(getToken: () => string, documentId: string): ReaderSource {
  return {
    getDocument: () => getDocument(getToken(), documentId),
    getPage: (n) => getPage(getToken(), documentId, n),
    summarize: (n) => summarizePage(getToken(), documentId, n),
    startSession: () => startReadingSession(getToken(), documentId),
    updatePosition: (sessionId, input) => updateReadingPosition(getToken(), sessionId, input),
    logCommand: (sessionId, entry) => logReadingCommand(getToken(), sessionId, entry),
  };
}

function localDetail(doc: LocalDocument): DocumentDetail {
  return {
    id: doc.id,
    title: doc.title,
    sourceType: 'camera',
    status: 'completed',
    pageCount: doc.pages.length,
    pdfKind: null,
    errorMessage: null,
    createdAt: doc.createdAt,
    pages: doc.pages.map((p) => ({ id: p.pageId, pageNumber: p.pageNumber, status: p.status, errorMessage: p.errorMessage })),
  };
}

function toSession(doc: LocalDocument, reading: LocalDocument['reading']): ReadingSession {
  return {
    id: doc.id,
    documentId: doc.id,
    status: reading?.status ?? 'reading',
    readingSeconds: reading?.readingSeconds ?? 0,
    position: reading
      ? {
          pageNumber: reading.pageNumber,
          elementId: reading.elementId,
          sentenceIndex: reading.sentenceIndex,
          speed: reading.speed ?? 1,
        }
      : null,
  };
}

export function localReaderSource(documentId: string): ReaderSource {
  const findPage = async (n: number): Promise<PageContent> => {
    const doc = await getLocalDocument(documentId);
    const page = doc.pages.find((p) => p.pageNumber === n);
    if (!page) throw new Error(`Không có trang ${n}`);
    return page;
  };
  return {
    getDocument: async () => localDetail(await getLocalDocument(documentId)),
    getPage: findPage,
    summarize: async (n) => summarizeOffline(await findPage(n)),
    startSession: async () => {
      const doc = await getLocalDocument(documentId);
      const reading = await updateLocalReading(documentId, (cur) => ({
        status: 'reading',
        pageNumber: cur?.pageNumber ?? null,
        elementId: cur?.elementId ?? null,
        sentenceIndex: cur?.sentenceIndex ?? 0,
        speed: cur?.speed ?? null,
        readingSeconds: cur?.readingSeconds ?? 0,
        lastAccessedAt: new Date().toISOString(),
      }));
      return toSession(doc, reading);
    },
    updatePosition: (_sessionId, input) =>
      updateLocalReading(documentId, (cur) => ({
        status: input.status ?? cur?.status ?? 'reading',
        pageNumber: input.pageNumber ?? cur?.pageNumber ?? null,
        elementId: input.elementId !== undefined ? input.elementId : cur?.elementId ?? null,
        sentenceIndex: input.sentenceIndex ?? cur?.sentenceIndex ?? 0,
        speed: input.speed ?? cur?.speed ?? null,
        readingSeconds: (cur?.readingSeconds ?? 0) + Math.max(0, input.readingSecondsDelta ?? 0),
        lastAccessedAt: new Date().toISOString(),
      })),
    // Lịch sử lệnh giọng nói chỉ dùng để thống kê trên server; tài liệu trên máy không ghi lại.
    logCommand: async () => undefined,
  };
}

export function readerSourceFor(documentId: string, getToken: () => string): ReaderSource {
  return isLocalDocumentId(documentId) ? localReaderSource(documentId) : remoteReaderSource(getToken, documentId);
}
