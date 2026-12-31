import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, MessageCircle, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import {
  Client,
  GARMENT_TYPES,
  ORDER_STATUSES,
  OrderStatus,
  PAYMENT_METHODS,
  PaymentMethod,
  SERVICE_TYPES,
  ServiceCatalogItem,
  StaffMember,
  WorkOrder,
  WorkOrderItem,
} from '../types/models';
import {
  cleanRUT,
  formatCLP,
  formatRUT,
  generateShortId,
  normalizeDateInput,
  normalizeName,
  normalizePhone,
  recalcWorkOrderItems,
  todayISO,
  validateRUT,
} from '../utils/formatters';
import { CurrencyInput } from './CurrencyInput';
import { MultiImageEvidenceField } from './ImageUploaderField';

interface Props {
  open: boolean;
  editingOrder: WorkOrder | null;
  clients: Client[];
  staff: StaffMember[];
  activeProfileId?: string;
  serviceCatalog: ServiceCatalogItem[];
  onClose: () => void;
  onQuickCreateClient: (input: { fullName: string; phoneRaw: string; rut: string }) => Promise<Client>;
  onSaveOrder: (
    payload: Omit<
      WorkOrder,
      | 'id'
      | 'ownerId'
      | 'code'
      | 'totalAmount'
      | 'totalCost'
      | 'balance'
      | 'totalGarments'
      | 'readyGarments'
      | 'hasUnquoted'
    >,
    editingId?: string
  ) => Promise<WorkOrder>;
  onOpenWhatsAppAfterSave?: (order: WorkOrder) => void;
}

function makeEmptyItem(): WorkOrderItem {
  return {
    id: generateShortId('it'),
    garmentType: 'Jeans',
    serviceType: 'Basta',
    quantity: 1,
    description: '',
    unitPrice: 0,
    unitCost: 0,
    isQuotePending: false,
    subtotal: 0,
    costSubtotal: 0,
    isReady: false,
  };
}

export const WorkOrderModal: React.FC<Props> = ({
  open,
  editingOrder,
  clients,
  staff,
  activeProfileId,
  serviceCatalog,
  onClose,
  onQuickCreateClient,
  onSaveOrder,
  onOpenWhatsAppAfterSave,
}) => {
  const [clientId, setClientId] = useState('');
  const [clientQuery, setClientQuery] = useState('');
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickRut, setQuickRut] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [phoneConflictClient, setPhoneConflictClient] = useState<Client | null>(null);

  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [entryDate, setEntryDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<OrderStatus>('Recibida');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pendiente');
  const [deposit, setDeposit] = useState(0);
  const [noticeDate, setNoticeDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [evidencePhotos, setEvidencePhotos] = useState<string[]>([]);
  const [items, setItems] = useState<WorkOrderItem[]>([makeEmptyItem()]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // CRITICAL BUG FIX: Depend ONLY on [open, editingOrder?.id] — NEVER on `clients`,
  // otherwise adding a new client resets the form and jumps back to clients[0] ("Tomás").
  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowQuickClient(false);
    setQuickName('');
    setQuickRut('');
    setQuickPhone('');
    setPhoneConflictClient(null);
    if (editingOrder) {
      setClientId(editingOrder.clientId);
      setClientQuery('');
      setAssignedStaffId(editingOrder.assignedStaffId || '');
      setEntryDate(normalizeDateInput(editingOrder.entryDate) || todayISO());
      setDueDate(normalizeDateInput(editingOrder.dueDate));
      setStatus(editingOrder.status);
      setPaymentMethod(editingOrder.paymentMethod);
      setDeposit(editingOrder.deposit || 0);
      setNoticeDate(normalizeDateInput(editingOrder.noticeDate));
      setDeliveryDate(normalizeDateInput(editingOrder.deliveryDate));
      setNotes(editingOrder.notes || '');
      setEvidencePhotos(editingOrder.evidencePhotos || []);
      setItems(editingOrder.items.length > 0 ? editingOrder.items : [makeEmptyItem()]);
    } else {
      // Never auto-select clients[0] (which used to default silently to Tomás Herrera Díaz)
      setClientId('');
      setClientQuery('');
      setAssignedStaffId(activeProfileId || '');
      setEntryDate(todayISO());
      setDueDate('');
      setStatus('Recibida');
      setPaymentMethod('Pendiente');
      setDeposit(0);
      setNoticeDate('');
      setDeliveryDate('');
      setNotes('');
      setEvidencePhotos([]);
      setItems([makeEmptyItem()]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingOrder?.id]);

  const filteredClients = useMemo(() => {
    const q = normalizeName(clientQuery);
    const qRut = cleanRUT(clientQuery);
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.normalizedName.includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (qRut.length >= 3 && cleanRUT(c.rut).includes(qRut)) ||
        (clientQuery.replace(/\D/g, '').length >= 4 &&
          c.phone.includes(clientQuery.replace(/\D/g, '')))
    );
  }, [clients, clientQuery]);

  const selectedClient = clients.find((c) => c.id === clientId);
  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);
  const calc = useMemo(() => recalcWorkOrderItems(items, deposit), [items, deposit]);

  if (!open) return null;

  const updateItem = (idx: number, patch: Partial<WorkOrderItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const applyCatalogItem = (idx: number, srvId: string) => {
    const srv = serviceCatalog.find((s) => s.id === srvId);
    if (!srv) return;
    updateItem(idx, {
      garmentType: srv.garmentDefault || items[idx].garmentType,
      serviceType: srv.category || items[idx].serviceType,
      description: items[idx].description || srv.name,
      unitPrice: srv.price,
      unitCost: srv.estimatedCost,
      isQuotePending: srv.price === 0,
    });
  };

  const handleQuickCreateClient = async (forceCreate = false) => {
    setError(null);
    if (quickName.trim().length < 2) {
      setError('Ingresa el nombre del cliente nuevo.');
      return;
    }
    if (quickRut.trim()) {
      const check = validateRUT(quickRut);
      if (!check.valid) {
        setError(check.error || 'El RUT no es válido.');
        return;
      }
    }
    const normQuickName = normalizeName(quickName);
    const normQuickPhone = normalizePhone(quickPhone);
    const normQuickRut = cleanRUT(quickRut);

    // Check exact name or RUT match first
    const exactMatch = clients.find(
      (c) =>
        c.normalizedName === normQuickName ||
        (normQuickRut.length >= 7 && cleanRUT(c.rut) === normQuickRut)
    );
    if (exactMatch && !forceCreate) {
      setPhoneConflictClient(exactMatch);
      return;
    }

    // Check phone collision — NEVER silently swap names! Ask explicitly.
    const phoneMatch =
      normQuickPhone.valid && !forceCreate
        ? clients.find((c) => c.phone && c.phone === normQuickPhone.normalized)
        : null;
    if (phoneMatch) {
      setPhoneConflictClient(phoneMatch);
      return;
    }

    setSaving(true);
    try {
      const created = await onQuickCreateClient({
        fullName: quickName.trim(),
        phoneRaw: quickPhone.trim(),
        rut: quickRut.trim() ? formatRUT(quickRut) : '',
      });
      setClientId(created.id);
      setShowQuickClient(false);
      setPhoneConflictClient(null);
      setQuickName('');
      setQuickRut('');
      setQuickPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el cliente.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (openWA: boolean) => {
    setError(null);
    const client = clients.find((c) => c.id === clientId);
    if (!client) {
      setError('Selecciona o crea un cliente para esta orden.');
      return;
    }
    if (items.length === 0) {
      setError('Agrega al menos una prenda o trabajo.');
      return;
    }
    const staffMember = staff.find((s) => s.id === assignedStaffId);
    setSaving(true);
    try {
      const saved = await onSaveOrder(
        {
          clientId: client.id,
          clientName: client.fullName,
          clientRut: client.rut || '',
          clientPhone: client.phone,
          assignedStaffId: staffMember?.id || '',
          assignedStaffName: staffMember?.fullName || '',
          assignedStaffRole: staffMember?.role || '',
          evidencePhotos,
          entryDate: entryDate || todayISO(),
          dueDate: normalizeDateInput(dueDate),
          status,
          paymentMethod,
          deposit: Math.max(0, Math.round(Number(deposit) || 0)),
          noticeDate: normalizeDateInput(noticeDate),
          deliveryDate: normalizeDateInput(deliveryDate),
          notes: notes.trim(),
          items: calc.items,
        },
        editingOrder?.id
      );
      onClose();
      if (openWA) {
        onOpenWhatsAppAfterSave?.(saved);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la orden.');
    } finally {
      setSaving(false);
    }
  };

  const isTerminal =
    editingOrder?.status === 'Entregada' || editingOrder?.status === 'Anulada';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2 sm:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl max-h-[92dvh] bg-white border border-[#E5E2DC] rounded-xl overflow-hidden shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E5E2DC] shrink-0">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C1F26]">
              {editingOrder ? `Orden de Trabajo ${editingOrder.code}` : 'Nueva Orden de Trabajo'}
            </h3>
            <p className="text-xs text-[#5B616E] mt-0.5">
              {selectedClient
                ? `Cliente seleccionado: ${selectedClient.fullName}${selectedClient.rut ? ` · RUT ${selectedClient.rut}` : ''}`
                : 'Selecciona un cliente antes de guardar'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#5B616E] hover:bg-[#F0EDE7]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
              {error}
            </div>
          )}

          {isTerminal && (
            <div className="p-3 rounded-lg bg-[#F0EDE7] text-xs text-[#5B616E]">
              Esta orden está en estado final ({editingOrder?.status}). Por integridad contable, solo el administrador verificado puede alterar montos o ítems; las observaciones y fecha de aviso sí pueden actualizarse.
            </div>
          )}

          {/* Cabecera de la OT */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Client searchable selector */}
            <div className="md:col-span-6 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#5B616E]">Cliente *</label>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickClient((v) => !v);
                    setPhoneConflictClient(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1F364D] hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showQuickClient ? 'Cancelar' : 'Crear rápido'}
                </button>
              </div>

              {showQuickClient ? (
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => {
                        setQuickName(e.target.value);
                        setPhoneConflictClient(null);
                      }}
                      placeholder="Nombre completo *"
                      className="px-3 py-1.5 text-sm bg-white border border-[#E5E2DC] rounded-lg sm:col-span-1"
                    />
                    <input
                      type="text"
                      value={quickRut}
                      onChange={(e) => {
                        setQuickRut(formatRUT(e.target.value));
                        setPhoneConflictClient(null);
                      }}
                      placeholder="RUT (12.345.678-9)"
                      maxLength={12}
                      className="px-3 py-1.5 text-sm font-mono-num bg-white border border-[#E5E2DC] rounded-lg"
                    />
                    <input
                      type="text"
                      value={quickPhone}
                      onChange={(e) => {
                        setQuickPhone(e.target.value);
                        setPhoneConflictClient(null);
                      }}
                      placeholder="WhatsApp (569...)"
                      className="px-3 py-1.5 text-sm font-mono-num bg-white border border-[#E5E2DC] rounded-lg"
                    />
                  </div>

                  {phoneConflictClient ? (
                    <div className="p-2.5 rounded-lg bg-[#FFFAEB] border border-[#FEDF89] text-xs text-[#B54708] space-y-2">
                      <p className="flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>
                          Coincidencia detectada con <strong>{phoneConflictClient.code} · {phoneConflictClient.fullName}</strong> ({phoneConflictClient.phone || 'sin teléfono'}). ¿Qué deseas hacer?
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setClientId(phoneConflictClient.id);
                            setShowQuickClient(false);
                            setPhoneConflictClient(null);
                          }}
                          className="px-2.5 py-1 rounded bg-white border border-[#FEDF89] font-medium text-[#B54708]"
                        >
                          Usar a {phoneConflictClient.fullName}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleQuickCreateClient(true)}
                          className="px-2.5 py-1 rounded bg-[#1F364D] text-white font-medium"
                        >
                          Crear a &ldquo;{quickName}&rdquo; igual
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleQuickCreateClient(false)}
                      disabled={saving}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#1F364D] rounded-lg"
                    >
                      {saving ? 'Guardando...' : 'Guardar y seleccionar'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clientQuery}
                      onChange={(e) => setClientQuery(e.target.value)}
                      placeholder="Filtrar cliente por nombre, RUT o teléfono..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg focus:outline-none focus:border-[#1F364D]"
                    />
                  </div>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
                  >
                    <option value="">Selecciona un cliente...</option>
                    {filteredClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.fullName} {c.rut ? `(${c.rut})` : ''} — {c.phone || 'sin teléfono'}
                      </option>
                    ))}
                  </select>
                  {selectedClient && !selectedClient.phoneValid && (
                    <p className="text-[11px] text-[#B42318]">
                      Atención: este cliente tiene teléfono inválido o vacío (WhatsApp deshabilitado).
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">
                Fecha ingreso
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#E5E2DC] rounded-lg"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">
                Fecha compromiso
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#E5E2DC] rounded-lg"
              />
              {!dueDate && (
                <p className="text-[11px] text-[#5B616E] mt-1">Se mostrará como &ldquo;Por confirmar&rdquo;</p>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">Estado OT</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">
                Responsable / Vendedor
              </label>
              <select
                value={assignedStaffId}
                onChange={(e) => setAssignedStaffId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
              >
                <option value="">Sin asignar</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">Forma pago</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">Abono (CLP)</label>
              <CurrencyInput value={deposit} onChange={setDeposit} />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#5B616E] mb-1">Fecha entrega</label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-[#E5E2DC] rounded-lg"
              />
            </div>
          </div>

          {/* Dynamic Items Table */}
          <div className="space-y-3 pt-2 border-t border-[#E5E2DC]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-semibold text-[#1C1F26]">
                  Detalle de prendas y trabajos ({calc.totalGarments})
                </h4>
                <p className="text-xs text-[#5B616E]">
                  Valores en pesos chilenos ($) con separadores de miles automáticos.
                </p>
              </div>
              <button
                type="button"
                disabled={items.length >= 30}
                onClick={() => setItems((prev) => [...prev, makeEmptyItem()])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] whitespace-nowrap disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar prenda / trabajo
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => {
                const lineCalc = calc.items[idx];
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs font-mono-num font-semibold text-[#5B616E]">
                          #{idx + 1}
                        </span>
                        {serviceCatalog.length > 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) applyCatalogItem(idx, e.target.value);
                              e.target.value = '';
                            }}
                            className="px-2.5 py-1 text-xs bg-white border border-[#E5E2DC] rounded-md text-[#1F364D]"
                          >
                            <option value="">Usar tarifario...</option>
                            {serviceCatalog.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({formatCLP(s.price)})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1F26] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.isReady}
                            onChange={(e) => updateItem(idx, { isReady: e.target.checked })}
                            className="rounded border-[#C8C3B8] accent-[#067647]"
                          />
                          Prenda lista
                        </label>
                        <button
                          type="button"
                          disabled={items.length <= 1}
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-[#5B616E] hover:text-[#B42318] disabled:opacity-30"
                          aria-label="Eliminar ítem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
                      <div className="col-span-1 sm:col-span-3">
                        <label className="block text-[11px] text-[#5B616E] mb-1">
                          Prenda / Equipo
                        </label>
                        <select
                          value={item.garmentType}
                          onChange={(e) => updateItem(idx, { garmentType: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                        >
                          {GARMENT_TYPES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-1 sm:col-span-3">
                        <label className="block text-[11px] text-[#5B616E] mb-1">Servicio</label>
                        <select
                          value={item.serviceType}
                          onChange={(e) => updateItem(idx, { serviceType: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                        >
                          {SERVICE_TYPES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-1 sm:col-span-1">
                        <label className="block text-[11px] text-[#5B616E] mb-1">Cant.</label>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(idx, {
                              quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full px-2 py-2 text-xs font-mono-num bg-white border border-[#E5E2DC] rounded-lg"
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label className="block text-[11px] text-[#5B616E] mb-1">
                          Precio unit. ($)
                        </label>
                        <CurrencyInput
                          disabled={item.isQuotePending}
                          value={item.isQuotePending ? 0 : item.unitPrice}
                          onChange={(v) => updateItem(idx, { unitPrice: v })}
                          className="py-2 text-xs"
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label className="block text-[11px] text-[#5B616E] mb-1">
                          Costo est. ($)
                        </label>
                        <CurrencyInput
                          value={item.unitCost}
                          onChange={(v) => updateItem(idx, { unitCost: v })}
                          className="py-2 text-xs"
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-1 flex flex-col justify-end text-right">
                        <span className="text-[11px] text-[#5B616E]">Subtotal</span>
                        <span className="font-mono-num text-xs font-semibold text-[#1C1F26] py-2 whitespace-nowrap">
                          {item.isQuotePending ? 'Cotizar' : formatCLP(lineCalc?.subtotal ?? 0)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="Descripción / detalle técnico (color de hilo, largo en cm, falla de máquina...)"
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#B54708] cursor-pointer whitespace-nowrap shrink-0">
                        <input
                          type="checkbox"
                          checked={item.isQuotePending}
                          onChange={(e) =>
                            updateItem(idx, {
                              isQuotePending: e.target.checked,
                              unitPrice: e.target.checked ? 0 : item.unitPrice,
                            })
                          }
                          className="rounded accent-[#B54708]"
                        />
                        Por cotizar ($0 / Por evaluar)
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Observaciones */}
          <div>
            <label className="block text-xs font-medium text-[#5B616E] mb-1">Observaciones</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Indicaciones especiales, entrega, recordatorios..."
              className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
            />
          </div>

          <MultiImageEvidenceField
            label="Evidencia fotográfica del servicio"
            photos={evidencePhotos}
            maxPhotos={4}
            onChange={setEvidencePhotos}
          />

          {/* Live Automatic Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC]">
            <div>
              <p className="text-[11px] text-[#5B616E]">Prendas listas</p>
              <p className="font-mono-num text-base font-semibold text-[#1C1F26] mt-0.5">
                {calc.readyGarments} / {calc.totalGarments}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Costo estimado</p>
              <p className="font-mono-num text-base font-medium text-[#5B616E] mt-0.5">
                {formatCLP(calc.totalCost)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Margen est.</p>
              <p className="font-mono-num text-base font-medium text-[#067647] mt-0.5">
                {formatCLP(calc.totalAmount - calc.totalCost)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Total OT</p>
              <p className="font-mono-num text-base font-semibold text-[#1C1F26] mt-0.5">
                {formatCLP(calc.totalAmount)}
                {calc.hasUnquoted ? ' +' : ''}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Saldo pendiente</p>
              <p className="font-mono-num text-lg font-semibold text-[#1F364D] mt-0.5">
                {formatCLP(calc.balance)}
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[#E5E2DC] bg-[#F8F7F4] flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#1C1F26] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Guardar OT'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1F364D] bg-white border border-[#1F364D]/30 rounded-lg hover:bg-[#F0EDE7] disabled:opacity-60"
          >
            <MessageCircle className="w-4 h-4" />
            Guardar y WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
};
