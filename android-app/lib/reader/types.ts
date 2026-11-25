/** Structured Document phía Android (khớp StructuredElement/PageContentResponse của Backend). */
export type ElementType = 'title' | 'paragraph' | 'formula' | 'table' | 'figure' | 'geometry';

export type BoundingBox = { x: number; y: number; w: number; h: number };

export type TableContent = {
  rows: number;
  cols: number;
  cells: string[][];
  summary: string | null;
};

export type FigureContent = {
  kind: 'image' | 'chart' | 'geometry' | null;
  description: string | null;
};

export type GeometryContent = {
  shapes: string[];
  relations: string[];
  description: string | null;
};

export type ReaderElement = {
  id: string;
  type: ElementType;
  readingOrder: number;
  text: string | null;
  spokenText: string | null;
  boundingBox: BoundingBox | null;
  confidence: number | null;
  latex: string | null;
  table: TableContent | null;
  figure: FigureContent | null;
  geometry: GeometryContent | null;
  /**
   * Câu đã tách sẵn (camera-mode: luật tách câu tiếng Việt của doclayout/Scan, có xử lý viết tắt, đầu mục,
   * số thập phân). Không có thì bộ đọc tự tách từ spokenText/text.
   */
  sentences?: string[] | null;
};

export type PageStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type PageContent = {
  pageId: string;
  pageNumber: number;
  status: PageStatus;
  errorMessage: string | null;
  summary: string | null;
  elements: ReaderElement[];
};

export type TableReadMode = 'summary' | 'rows' | 'columns';
