import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  GARMENT_TYPES,
  SERVICE_TYPES,
  ServiceCatalogItem,
} from '../types/models';
import { formatCLP } from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { CurrencyInput } from './CurrencyInput';

interface Props {
  items: ServiceCatalogItem[];
  onSaveItem: (
    item: Omit<ServiceCatalogItem, 'id' | 'ownerId'> & { id?: string }
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
}

export const ServiceCatalogTab: React.FC<Props> = ({
  items,
  onSaveItem,
  onDeleteItem,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCatalogItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Basta');
  const [garmentDefault, setGarmentDefault] = useState<string>('Jeans');
  const [price, setPrice] = useState(0);
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServiceCatalogItem | null>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCategory('Basta');
    setGarmentDefault('Jeans');
    setPrice(0);
    setEstimatedCost(0);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (it: ServiceCatalogItem) => {
    setEditing(it);
    setName(it.name);
    setCategory(it.category);
    setGarmentDefault(it.garmentDefault);
    setPrice(it.price);
    setEstimatedCost(it.estimatedCost);
    setNotes(it.notes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSaveItem({
        id: editing?.id,
        name: name.trim(),
        category,
        garmentDefault,
        price: Math.max(0, Math.round(Number(price) || 0)),
        estimatedCost: Math.max(0, Math.round(Number(estimatedCost) || 0)),
        notes: notes.trim(),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-[#5B616E]">
          Valores y costos de referencia para agilizar la creación de órdenes y medir tu margen real por servicio.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nuevo servicio
        </button>
      </div>

      <div className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-4">Servicio</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4 hidden md:table-cell">Prenda base</th>
                <th className="py-3 px-4 text-right">Precio CLP</th>
                <th className="py-3 px-4 text-right">Costo est.</th>
                <th className="py-3 px-4 text-right">Margen</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7] text-sm">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#5B616E]">
                    Agrega tus servicios frecuentes con su precio y costo de insumos para autocompletar las OT.
                  </td>
                </tr>
              ) : (
                items.map((it) => {
                  const margin = it.price - it.estimatedCost;
                  const pct = it.price > 0 ? Math.round((margin / it.price) * 100) : 0;
                  return (
                    <tr key={it.id} className="hover:bg-[#F8F7F4]/60">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1C1F26]">{it.name}</p>
                        {it.notes && (
                          <p className="text-xs text-[#5B616E] truncate max-w-[260px]">
                            {it.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5B616E] whitespace-nowrap">
                        {it.category}
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-xs text-[#5B616E] whitespace-nowrap">
                        {it.garmentDefault}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-medium text-[#1C1F26] whitespace-nowrap">
                        {it.price === 0 ? 'Por cotizar' : formatCLP(it.price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#5B616E] whitespace-nowrap">
                        {formatCLP(it.estimatedCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#067647] whitespace-nowrap">
                        {it.price === 0 ? '—' : `${formatCLP(margin)} (${pct}%)`}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(it)}
                            className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                            aria-label="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(it)}
                            className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                            aria-label="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editing ? 'Editar servicio' : 'Nuevo servicio del tarifario'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Nombre del servicio *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Basta jeans original"
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    {SERVICE_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Prenda base
                  </label>
                  <select
                    value={garmentDefault}
                    onChange={(e) => setGarmentDefault(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    {GARMENT_TYPES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Precio venta ($)
                  </label>
                  <CurrencyInput value={price} onChange={setPrice} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Costo estimado ($)
                  </label>
                  <CurrencyInput value={estimatedCost} onChange={setEstimatedCost} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Notas</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Materiales incluidos, tiempo estimado..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar servicio"
        description={`¿Deseas quitar "${deleteTarget?.name}" del tarifario? Las órdenes ya guardadas no se modificarán.`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteItem(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
