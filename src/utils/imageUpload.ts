export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_INPUT_MB = 5;

export interface CompressedImageResult {
  dataUrl: string;
  sizeKB: number;
  width: number;
  height: number;
  mimeType: string;
}

/**
 * Validates (JPG, PNG, WebP, max 5 MB) and compresses an uploaded image file
 * using an HTML canvas so it fits cleanly inside Firestore document limits
 * without needing a separate Storage bucket.
 */
export async function compressImageFile(
  file: File,
  opts?: { maxWidth?: number; maxHeight?: number; quality?: number }
): Promise<CompressedImageResult> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    throw new Error('Formato no permitido. Sube una imagen JPG, PNG o WebP.');
  }
  if (file.size > MAX_IMAGE_INPUT_MB * 1024 * 1024) {
    throw new Error(`La imagen supera el máximo de ${MAX_IMAGE_INPUT_MB} MB.`);
  }

  const maxW = opts?.maxWidth ?? 640;
  const maxH = opts?.maxHeight ?? 640;
  const quality = opts?.quality ?? 0.76;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;
    if (targetW > maxW || targetH > maxH) {
      const ratio = Math.min(maxW / targetW, maxH / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo procesar la imagen en este navegador.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP when supported and smaller, fallback to JPEG
    let mimeType = 'image/webp';
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      mimeType = 'image/jpeg';
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    // If still too large (> 180 KB chars), re-compress more aggressively
    if (dataUrl.length > 180_000) {
      mimeType = 'image/jpeg';
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }

    return {
      dataUrl,
      sizeKB: Math.round((dataUrl.length * 3) / 4 / 1024),
      width: targetW,
      height: targetH,
      mimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function isValidImageSrc(src: string | undefined | null): boolean {
  if (!src) return false;
  return (
    src.startsWith('data:image/jpeg;base64,') ||
    src.startsWith('data:image/png;base64,') ||
    src.startsWith('data:image/webp;base64,') ||
    src.startsWith('https://') ||
    src.startsWith('http://') ||
    src.startsWith('/')
  );
}
