import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { compressImageFile, MAX_IMAGE_INPUT_MB } from '../utils/imageUpload';
import { ImageWithFallback } from './ImageWithFallback';

interface SingleProps {
  label: string;
  value?: string;
  fallbackSrc?: string;
  onChange: (dataUrl: string) => void;
  shape?: 'square' | 'circle' | 'landscape';
  helperText?: string;
  maxWidth?: number;
}

export const ImageUploaderField: React.FC<SingleProps> = ({
  label,
  value,
  fallbackSrc = '',
  onChange,
  shape = 'landscape',
  helperText = `JPG, PNG o WebP · máx. ${MAX_IMAGE_INPUT_MB} MB (optimizada automáticamente)`,
  maxWidth = 640,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const res = await compressImageFile(file, { maxWidth, maxHeight: maxWidth, quality: 0.78 });
      onChange(res.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    } finally {
      setProcessing(false);
    }
  };

  const previewClass =
    shape === 'circle'
      ? 'w-16 h-16 rounded-full'
      : shape === 'square'
      ? 'w-20 h-20 rounded-xl'
      : 'w-28 h-20 rounded-xl';

  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-medium text-[#5B616E]">{label}</span>
      <div className="flex items-center gap-3.5">
        <div
          className={`${previewClass} border border-[#E5E2DC] bg-[#F8F7F4] overflow-hidden shrink-0 flex items-center justify-center`}
        >
          {value || fallbackSrc ? (
            <ImageWithFallback
              src={value || fallbackSrc}
              alt={label}
              className="w-full h-full object-cover"
            />
          ) : (
            <ImagePlus className="w-5 h-5 text-[#5B616E]/60" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors disabled:opacity-60"
            >
              {processing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {value ? 'Cambiar foto' : 'Subir foto'}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2] rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Quitar
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#5B616E] leading-snug">{helperText}</p>
          {error && <p className="text-[11px] text-[#B42318] font-medium">{error}</p>}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSelect}
        className="hidden"
      />
    </div>
  );
};

interface MultiProps {
  label: string;
  photos: string[];
  maxPhotos?: number;
  onChange: (next: string[]) => void;
}

export const MultiImageEvidenceField: React.FC<MultiProps> = ({
  label,
  photos,
  maxPhotos = 4,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setError(null);
    const remaining = maxPhotos - photos.length;
    if (remaining <= 0) {
      setError(`Máximo ${maxPhotos} fotografías de evidencia por orden.`);
      return;
    }
    setProcessing(true);
    try {
      const added: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const res = await compressImageFile(file, { maxWidth: 640, maxHeight: 640, quality: 0.72 });
        added.push(res.dataUrl);
      }
      onChange([...photos, ...added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar imagen.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#5B616E]">
          {label} ({photos.length}/{maxPhotos})
        </span>
        {photos.length < maxPhotos && (
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors disabled:opacity-60"
          >
            {processing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5" />
            )}
            Adjuntar evidencia
          </button>
        )}
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {photos.map((url, idx) => (
            <div
              key={idx}
              className="relative group aspect-square rounded-lg overflow-hidden border border-[#E5E2DC] bg-[#F8F7F4]"
            >
              <img src={url} alt={`Evidencia ${idx + 1}`} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(photos.filter((_, i) => i !== idx))}
                aria-label="Eliminar foto"
                className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/65 text-white hover:bg-[#B42318] transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-[11px] text-[#B42318] font-medium">{error}</p>}
      <p className="text-[11px] text-[#5B616E]">
        JPG, PNG o WebP · máx. {MAX_IMAGE_INPUT_MB} MB c/u. Útil para documentar antes/después del arreglo o mantención.
      </p>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSelect}
        className="hidden"
      />
    </div>
  );
};
