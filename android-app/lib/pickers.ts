import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { DocumentSource } from './api';

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export type PickedSource = {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  sourceType: DocumentSource;
};

export type PickResult =
  | { status: 'picked'; source: PickedSource }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

function checkSize(size: number | null | undefined): string | null {
  if (size != null && size > MAX_UPLOAD_BYTES) {
    return 'Tệp vượt quá dung lượng tối đa 20MB.';
  }
  return null;
}

function fromImageAsset(asset: ImagePicker.ImagePickerAsset): PickResult {
  const mimeType = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  const extension = mimeType === 'image/png' ? 'png' : 'jpg';
  const size = asset.fileSize ?? null;
  const sizeError = checkSize(size);
  if (sizeError) return { status: 'error', message: sizeError };
  return {
    status: 'picked',
    source: {
      uri: asset.uri,
      name: asset.fileName || `anh-${Date.now()}.${extension}`,
      mimeType,
      size,
      sourceType: 'camera',
    },
  };
}

export async function takePhoto(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return { status: 'error', message: 'Ứng dụng cần quyền camera để chụp ảnh. Hãy cấp quyền trong Cài đặt.' };
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (result.canceled || result.assets.length === 0) return { status: 'cancelled' };
  return fromImageAsset(result.assets[0]);
}

export async function pickImage(): Promise<PickResult> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (result.canceled || result.assets.length === 0) return { status: 'cancelled' };
  return fromImageAsset(result.assets[0]);
}

export async function pickPdf(): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) return { status: 'cancelled' };
  const asset = result.assets[0];
  const size = asset.size ?? null;
  const sizeError = checkSize(size);
  if (sizeError) return { status: 'error', message: sizeError };
  return {
    status: 'picked',
    source: {
      uri: asset.uri,
      name: asset.name || `tai-lieu-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      size,
      sourceType: 'pdf',
    },
  };
}

export function formatSize(size: number | null): string {
  if (size == null) return 'Không rõ dung lượng';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
