import { MedicalImg } from '@models/ms-clasificator/MedicalImage/MedicalImg';

/** Tipos que el navegador no muestra en `<img>`: se ofrecen para descargar (ADR-014, DD-009). */
const NOT_PREVIEWABLE = new Set(['image/tiff', 'application/dicom']);

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'application/dicom': 'dcm',
};

/** ¿Se puede mostrar en `<img>`? Sin `contentType` se intenta y, si falla, se ofrece la descarga. */
export function isPreviewable(img: Pick<MedicalImg, 'contentType'>): boolean {
  return !NOT_PREVIEWABLE.has((img.contentType ?? '').toLowerCase());
}

/** Nombre del archivo descargado: tipo de imagen, id y extensión según el `contentType`. */
export function downloadFileName(img: Pick<MedicalImg, 'id' | 'contentType' | 'imageKey' | 'medicalImageTypeName'>): string {
  const type = (img.contentType ?? '').toLowerCase();
  const fromKey = img.imageKey?.includes('.') ? img.imageKey.split('.').pop() : undefined;
  const ext = EXTENSIONS[type] ?? fromKey ?? 'bin';
  const base = (img.medicalImageTypeName ?? 'imagen-medica')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'imagen-medica';
  return `${base}-${img.id ?? 'sin-id'}.${ext}`;
}

/** Guarda el blob en el equipo con un enlace temporal y libera la URL enseguida. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url));
}
