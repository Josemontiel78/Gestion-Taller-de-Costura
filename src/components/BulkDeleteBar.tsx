import React, { useState } from 'react';
import { AlertTriangle, CheckSquare, Eye, Trash2, X } from 'lucide-react';
import { AuditEntityType } from '../types/models';

export interface BulkDeletePreview {
  mode: 'selected' | 'filtered' | 'all';
  targetCount: number;
  dependentCount: number;
  dependentLabel: string;
  filterSummary: string;
  ids: string[];
  dependentIds?: string[];
}

interface Props {
  entityLabel: string;
  entityType: AuditEntityType;
  totalCount: number;
  visibleCount: number;
  selectedCount: number;
  onSelectAllVisible: () => void;
  onClearSelection: () => void;
  buildPreview: (mode: 'selected' | 'filtered' | 'all') => BulkDeletePreview;
  onExecute: (preview: BulkDeletePreview, reason: string) => Promise<void>;
}

export const BulkDeleteBar: React.FC<Props> = ({
  entityLabel,
  totalCount,
  visibleCount,
  selectedCount,
  onSelectAllVisible,
  onClearSelection,
  buildPreview,
  onExecute,
}) => {
  const [preview, setPreview] = useState<BulkDeletePreview | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [reason, setReason] = useState('');
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openDryRun = (mode: 'selected' | 'filtered' | 'all') => {
    setError(null);
    setConfirmText('');
    setReason('');
    setPreview(buildPreview(mode));
  };

  const handleConfirm = async () => {
    if (!preview) return;
    if (preview.mode === 'all' && confirmText.trim().toUpperCase() !== 'ELIMINAR') {
      setError('Escribe ELIMINAR para confirmar el borrado total.');
      return;
    }
    setExecuting(true);
    setError(null);
    try {
      await onExecute(preview, reason.trim() || `Eliminación por lotes (${preview.mode})`);
      setPreview(null);
      onClearSelection();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el borrado por lotes.');
    } finally {
      setExecuting(false);
    }
  };

  if (totalCount === 0) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={selectedCount === visibleCount && visibleCount > 0 ? onClearSelection : onSelectAllVisible}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E2DC] font-medium text-[#1C1F26] hover:bg-[#F0EDE7]"
          >
            <CheckSquare className="w-3.5 h-3.5 text-[#1F364D]" />
            {selectedCount === visibleCount && visibleCount > 0
              ? 'Deseleccionar'
              : `Seleccionar visibles (${visibleCount})`}
          </button>
          {selectedCount > 0 && (
            <span className="font-medium text-[#1F364D]">
              {selectedCount} {entityLabel} seleccionado(s)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 && (
            <button
              type="button"
              onClick={() => openDryRun('selected')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] font-medium text-[#B42318] hover:bg-[#FEE4E2]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Eliminar seleccionados ({selectedCount})
            </button>
          )}
          {visibleCount > 0 && visibleCount < totalCount && (
            <button
              type="button"
              onClick={() => openDryRun('filtered')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E2DC] font-medium text-[#5B616E] hover:text-[#B42318]"
            >
              <Eye className="w-3.5 h-3.5" />
              Borrar filtrados ({visibleCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => openDryRun('all')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E2DC] font-medium text-[#5B616E] hover:text-[#B42318]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Borrar todas ({totalCount})
          </button>
        </div>
      </div>

      {/* Dry-run Preview & Confirmation Modal */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/45 backdrop-blur-[2px] p-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC]">
              <div className="flex items-center gap-2 text-[#B42318]">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="font-display text-base font-semibold text-[#1C1F26]">
                  Vista previa de borrado por lotes
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="p-1 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] space-y-1.5 text-[#7A271A]">
                <p>
                  Registros a eliminar:{' '}
                  <strong className="font-mono-num text-sm">{preview.targetCount}</strong> {entityLabel}
                </p>
                {preview.dependentCount > 0 && (
                  <p>
                    Dependencias afectadas (integridad referencial):{' '}
                    <strong className="font-mono-num">{preview.dependentCount}</strong>{' '}
                    {preview.dependentLabel}
                  </p>
                )}
                <p className="text-[11px] opacity-90">Criterio: {preview.filterSummary}</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                  Motivo (se registrará en el log de auditoría)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ej: Limpieza de lote de prueba / reimportación .xlsm"
                  className="w-full px-3 py-2 text-xs border border-[#E5E2DC] rounded-lg"
                />
              </div>

              {preview.mode === 'all' && (
                <div>
                  <label className="block text-[11px] font-medium text-[#B42318] mb-1">
                    Confirmación obligatoria: escribe <strong>ELIMINAR</strong>
                  </label>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="ELIMINAR"
                    className="w-full px-3 py-2 text-xs border border-[#FECDCA] rounded-lg font-mono"
                  />
                </div>
              )}

              {error && (
                <p className="p-2.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318]">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="px-4 py-2 text-xs font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    executing ||
                    preview.targetCount === 0 ||
                    (preview.mode === 'all' && confirmText.trim().toUpperCase() !== 'ELIMINAR')
                  }
                  onClick={handleConfirm}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#B42318] rounded-lg hover:bg-[#912018] disabled:opacity-50"
                >
                  {executing ? 'Eliminando...' : `Confirmar borrado (${preview.targetCount})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
