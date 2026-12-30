import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitMerge,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { Client, WorkOrder } from '../types/models';
import {
  cleanRUT,
  formatDateCL,
  formatRUT,
  normalizeName,
  normalizePhone,
  todayISO,
  validateRUT,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { BulkDeleteBar, BulkDeletePreview } from './BulkDeleteBar';

interface Props {
  clients: Client[];
  workOrders: WorkOrder[];
  autoEditClientId?: string | null;
  autoOpenNew?: boolean;
  onClearAutoEdit?: () => void;
  onClearAutoOpenNew?: () => void;
  onCreateClient: (input: {
    rut: string;
    fullName: string;
    phoneRaw: string;
    email: string;
    notes: string;
    createdAtDate: string;
  }) => Promise<void>;
  onUpdateClient: (
    id: string,
    input: {
      rut: string;
      fullName: string;
      phoneRaw: string;
      email: string;
      notes: string;
      createdAtDate: string;
    }
  ) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
  onBulkDeleteClients: (preview: BulkDeletePreview, reason: string) => Promise<void>;
  onMergeClients: (source: Client, target: Client) => Promise<void>;
}

export const ClientsTab: React.FC<Props> = ({
  clients,
  workOrders,
  autoEditClientId,
  autoOpenNew,
  onClearAutoEdit,
  onClearAutoOpenNew,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onBulkDeleteClients,
  onMergeClients,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [rut, setRut] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneRaw, setPhoneRaw] = useState('');
  const [email, setEmail] = useState('');
  const [createdAtDate, setCreatedAtDate] = useState(todayISO());
  const [notes, setNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [mergeSource, setMergeSource] = useState<Client | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setRut('');
    setFullName('');
    setPhoneRaw('');
    setEmail('');
    setCreatedAtDate(todayISO());
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditing(client);
    setRut(client.rut || '');
    setFullName(client.fullName);
    setPhoneRaw(client.phoneRaw || client.phone);
    setEmail(client.email);
    setCreatedAtDate(client.createdAtDate || todayISO());
    setNotes(client.notes);
    setFormError(null);
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (autoEditClientId) {
      const target = clients.find((c) => c.id === autoEditClientId);
      if (target) {
        openEdit(target);
      }
      onClearAutoEdit?.();
    }
  }, [autoEditClientId, clients, onClearAutoEdit]);

  React.useEffect(() => {
    if (autoOpenNew) {
      openCreate();
      onClearAutoOpenNew?.();
    }
  }, [autoOpenNew, onClearAutoOpenNew]);

  const orderCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    workOrders.forEach((o) => {
      map[o.clientId] = (map[o.clientId] || 0) + 1;
    });
    return map;
  }, [workOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    const qDigits = q.replace(/\D/g, '');
    const qRut = cleanRUT(q);
    return clients.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        (c.rut || '').toLowerCase().includes(q) ||
        (qRut.length >= 3 && cleanRUT(c.rut).includes(qRut)) ||
        c.fullName.toLowerCase().includes(q) ||
        c.normalizedName.includes(normalizeName(q)) ||
        (qDigits.length >= 4 && c.phone.includes(qDigits)) ||
        c.email.toLowerCase().includes(q)
    );
  }, [clients, search]);

  const phonePreview = normalizePhone(phoneRaw);
  const rutCheck = validateRUT(rut);

  // Anti-duplicate detection in real time (RUT, name, phone)
  const duplicateMatches = useMemo(() => {
    if (editing) return [];
    const nName = normalizeName(fullName);
    const digits = phonePreview.normalized;
    const rutClean = cleanRUT(rut);
    if (nName.length < 3 && digits.length < 8 && rutClean.length < 7) return [];
    return clients.filter((c) => {
      const rutHit = rutClean.length >= 7 && cleanRUT(c.rut) === rutClean;
      const nameHit =
        nName.length >= 3 &&
        (c.normalizedName === nName ||
          c.normalizedName.includes(nName) ||
          nName.includes(c.normalizedName));
      const phoneHit =
        digits.length >= 8 &&
        c.phone &&
        (c.phone === digits || c.phone.endsWith(digits.slice(-8)));
      return rutHit || nameHit || phoneHit;
    });
  }, [clients, fullName, phonePreview.normalized, rut, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Ingresa el nombre completo (mínimo 2 caracteres).');
      return;
    }
    if (rut.trim() && !rutCheck.valid) {
      setFormError(rutCheck.error || 'El RUT ingresado no es válido.');
      return;
    }
    if (!editing) {
      const exactDup = clients.find(
        (d) =>
          (cleanRUT(rut).length >= 7 && cleanRUT(d.rut) === cleanRUT(rut)) ||
          d.normalizedName === normalizeName(fullName)
      );
      if (exactDup) {
        setFormError(
          `Ya existe un cliente con el mismo RUT o nombre (${exactDup.code} · ${exactDup.fullName}). Edita el registro existente.`
        );
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        rut: rut.trim() ? rutCheck.formatted : '',
        fullName: fullName.trim(),
        phoneRaw: phoneRaw.trim(),
        email: email.trim(),
        createdAtDate: createdAtDate || todayISO(),
        notes: notes.trim(),
      };
      if (editing) {
        await onUpdateClient(editing.id, payload);
      } else {
        await onCreateClient(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setDeleteError(null);
    try {
      await onDeleteClient(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(parseFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergeSource || !mergeTargetId) return;
    const target = clients.find((c) => c.id === mergeTargetId);
    if (!target) return;
    setSaving(true);
    setDeleteError(null);
    try {
      await onMergeClients(mergeSource, target);
      setConfirmMergeOpen(false);
      setMergeSource(null);
      setMergeTargetId('');
    } catch (err) {
      setDeleteError(parseFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const deleteOrderCount = deleteTarget ? orderCountMap[deleteTarget.id] || 0 : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nombre, RUT, teléfono o ID..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo cliente
        </button>
      </div>

      <BulkDeleteBar
        entityLabel="cliente(s)"
        entityType="clients"
        totalCount={clients.length}
        visibleCount={filtered.length}
        selectedCount={selectedIds.length}
        onSelectAllVisible={() => setSelectedIds(filtered.map((c) => c.id))}
        onClearSelection={() => setSelectedIds([])}
        buildPreview={(mode) => {
          const targets =
            mode === 'all'
              ? clients
              : mode === 'filtered'
              ? filtered
              : clients.filter((c) => selectedIds.includes(c.id));
          const targetIds = targets.map((c) => c.id);
          const targetSet = new Set(targetIds);
          const depOrders = workOrders.filter((o) => targetSet.has(o.clientId)).map((o) => o.id);
          return {
            mode,
            targetCount: targetIds.length,
            dependentCount: depOrders.length,
            dependentLabel: 'orden(es) de trabajo asociadas',
            filterSummary:
              mode === 'all'
                ? 'Todos los clientes'
                : mode === 'filtered'
                ? `Filtro actual: "${search || 'todos'}"`
                : `${targetIds.length} seleccionado(s) manualmente`,
            ids: targetIds,
            dependentIds: depOrders,
          };
        }}
        onExecute={onBulkDeleteClients}
      />

      {/* Table */}
      <div className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-3 w-9">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.length === filtered.length}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filtered.map((c) => c.id) : [])
                    }
                    aria-label="Seleccionar todos los clientes visibles"
                    className="rounded border-[#C8C3B8]"
                  />
                </th>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">RUT</th>
                <th className="py-3 px-4">WhatsApp</th>
                <th className="py-3 px-4 hidden md:table-cell">Correo</th>
                <th className="py-3 px-4 hidden lg:table-cell">Alta</th>
                <th className="py-3 px-4 text-right">Total OT</th>
                <th className="py-3 px-4 text-right sticky right-0 bg-[#F8F7F4] shadow-[-1px_0_0_#E5E2DC]">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#5B616E]">
                    {clients.length === 0
                      ? 'Aún no hay clientes registrados. Crea el primero o importa tu planilla.'
                      : 'No se encontraron clientes con ese criterio.'}
                  </td>
                </tr>
              ) : (
                filtered.map((client) => {
                  const totalOt = orderCountMap[client.id] || 0;
                  const checked = selectedIds.includes(client.id);
                  return (
                    <tr
                      key={client.id}
                      className={`hover:bg-[#F8F7F4]/60 transition-colors ${checked ? 'bg-[#F8F7F4]' : ''}`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, client.id]
                                : prev.filter((id) => id !== client.id)
                            )
                          }
                          aria-label={`Seleccionar ${client.fullName}`}
                          className="rounded border-[#C8C3B8]"
                        />
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs font-medium text-[#1F364D] whitespace-nowrap">
                        {client.code}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1C1F26]">{client.fullName}</p>
                        {client.notes && (
                          <p className="text-xs text-[#5B616E] truncate max-w-[160px] sm:max-w-[240px]">
                            {client.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-[#5B616E] whitespace-nowrap">
                        {client.rut ? formatRUT(client.rut) : '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {client.phoneValid && client.phone ? (
                          <span className="font-mono-num text-xs text-[#1C1F26]">
                            {client.phone}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEdit(client)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#B42318] hover:underline"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            Corregir teléfono
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-xs text-[#5B616E]">
                        {client.email || '—'}
                      </td>
                      <td className="py-3 px-4 hidden lg:table-cell text-xs text-[#5B616E] tabular-nums whitespace-nowrap">
                        {formatDateCL(client.createdAtDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-medium text-[#1C1F26]">
                        {totalOt}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap sticky right-0 bg-white shadow-[-1px_0_0_#F0EDE7]">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(client)}
                            title="Editar cliente"
                            className="p-1.5 rounded-md text-[#5B616E] hover:text-[#1C1F26] hover:bg-[#F0EDE7] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {clients.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setMergeSource(client);
                                setMergeTargetId('');
                              }}
                              title="Fusionar duplicado"
                              className="p-1.5 rounded-md text-[#5B616E] hover:text-[#1F364D] hover:bg-[#F0EDE7] transition-colors"
                            >
                              <GitMerge className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(client);
                            }}
                            title="Eliminar cliente"
                            className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors"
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

      {/* Create / Edit Modal with Chilean RUT & Anti-Duplicate Detection */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editing ? `Editar ${editing.code}` : 'Nuevo cliente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    placeholder="Ej: José Montiel"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    RUT chileno (opcional)
                  </label>
                  <input
                    type="text"
                    value={rut}
                    onChange={(e) => setRut(formatRUT(e.target.value))}
                    placeholder="12.345.678-9"
                    maxLength={12}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                  />
                  {rut.trim() !== '' && (
                    <p
                      className={`mt-1 flex items-center gap-1 text-[11px] ${
                        rutCheck.valid ? 'text-[#067647]' : 'text-[#B42318]'
                      }`}
                    >
                      {rutCheck.valid ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          RUT válido
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3" />
                          {rutCheck.error}
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  WhatsApp (normalización automática a 569XXXXXXXX o +código internacional)
                </label>
                <input
                  type="text"
                  value={phoneRaw}
                  onChange={(e) => setPhoneRaw(e.target.value)}
                  placeholder="Ej: 9 8451 2203 o +56984512203"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                />
                {phoneRaw.trim() !== '' && (
                  <p
                    className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                      phonePreview.valid ? 'text-[#067647]' : 'text-[#B42318]'
                    }`}
                  >
                    {phonePreview.valid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Se guardará como{' '}
                        <span className="font-mono-num font-medium">{phonePreview.normalized}</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        {phonePreview.error}
                      </>
                    )}
                  </p>
                )}
              </div>

              {/* Anti-Duplicate Alert */}
              {!editing && duplicateMatches.length > 0 && (
                <div className="p-3.5 rounded-lg bg-[#FFFAEB] border border-[#FEDF89] text-xs text-[#B54708] space-y-2">
                  <p className="font-medium">
                    Posibles coincidencias encontradas (por nombre, RUT o teléfono):
                  </p>
                  <div className="space-y-1">
                    {duplicateMatches.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2">
                        <span>
                          <span className="font-mono-num font-semibold">{m.code}</span> · {m.fullName}
                          {m.rut ? ` · ${m.rut}` : ''} ({m.phone || 'sin teléfono'})
                        </span>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="underline font-medium whitespace-nowrap"
                        >
                          Usar existente
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="cliente@correo.cl"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Fecha alta
                  </label>
                  <input
                    type="date"
                    value={createdAtDate}
                    onChange={(e) => setCreatedAtDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Notas</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Preferencias de entrega, horario, observaciones..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Merge Selector Modal */}
      {mergeSource && !confirmMergeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 shadow-lg space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
              Fusionar {mergeSource.fullName}
            </h3>
            <p className="text-sm text-[#5B616E]">
              Todas las órdenes de <span className="font-medium text-[#1C1F26]">{mergeSource.code}</span> pasarán al cliente destino y este registro duplicado se eliminará.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#5B616E] mb-1">
                Cliente que se conservará
              </label>
              <select
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
              >
                <option value="">Selecciona cliente destino...</option>
                {clients
                  .filter((c) => c.id !== mergeSource.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.fullName} {c.rut ? `(${c.rut})` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMergeSource(null)}
                className="px-4 py-2 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!mergeTargetId}
                onClick={() => setConfirmMergeOpen(true)}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-50"
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmMergeOpen}
        title="Confirmar fusión de clientes"
        description={`¿Autorizas fusionar "${mergeSource?.fullName}" en el cliente seleccionado? Esta acción reasignará sus órdenes y eliminará el registro duplicado.`}
        confirmLabel="Autorizar y fusionar"
        destructive
        loading={saving}
        onConfirm={handleConfirmMerge}
        onCancel={() => {
          setConfirmMergeOpen(false);
          setMergeSource(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Eliminar ${deleteTarget?.code ?? ''}`}
        description={
          deleteOrderCount > 0
            ? `Este cliente tiene ${deleteOrderCount} orden(es) de trabajo asociadas. Si confirmas, se eliminará el cliente junto con sus ${deleteOrderCount} orden(es) para evitar registros huérfanos.`
            : `¿Autorizas eliminar definitivamente a "${deleteTarget?.fullName}"?`
        }
        error={deleteError}
        confirmLabel={deleteOrderCount > 0 ? 'Eliminar cliente y OT' : 'Autorizar eliminación'}
        destructive
        loading={saving}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteError(null);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
