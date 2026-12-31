import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  Client,
  ImportBatch,
  ORDER_STATUSES,
  OrderStatus,
  Product,
  SERVICE_AXIS_LABELS,
  SERVICE_AXIS_LIST,
  ServiceAxis,
  ServiceCatalogItem,
  TallerTab,
  UNLINK_REASON_LABELS,
  UnlinkReason,
  WorkOrder,
} from '../types/models';
import {
  cleanRUT,
  formatCLP,
  formatDateCL,
  getDueUrgency,
  normalizePhone,
} from '../utils/formatters';
import { XlsmImportPlan } from '../utils/xlsmImporter';
import { ClientsTab } from './ClientsTab';
import { ServiceCatalogTab } from './ServiceCatalogTab';
import { ImportExportTab } from './ImportExportTab';
import { BulkDeleteBar, BulkDeletePreview } from './BulkDeleteBar';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { ConfirmModal } from './ConfirmModal';

interface Props {
  activeTab: TallerTab;
  onChangeTab: (tab: TallerTab) => void;
  clients: Client[];
  workOrders: WorkOrder[];
  products: Product[];
  serviceCatalog: ServiceCatalogItem[];
  importBatches: ImportBatch[];
  auditLogs: AuditLogEntry[];
  autoEditClientId: string | null;
  autoOpenNewClient?: boolean;
  onClearAutoEditClient: () => void;
  onClearAutoOpenNewClient?: () => void;
  onNewOrder: () => void;
  onEditOrder: (order: WorkOrder) => void;
  onDeleteOrder: (id: string) => Promise<void>;
  onBulkDeleteOrders: (preview: BulkDeletePreview, reason: string) => Promise<void>;
  onOpenWhatsApp: (order: WorkOrder, template?: 'recepcion' | 'lista' | 'recordatorio') => void;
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
  onSaveServiceItem: (
    item: Omit<ServiceCatalogItem, 'id' | 'ownerId'> & { id?: string }
  ) => Promise<void>;
  onDeleteServiceItem: (id: string) => Promise<void>;
  onCommitIntegralImport: (
    plan: XlsmImportPlan,
    onProgress?: (label: string, current: number, total: number) => void
  ) => Promise<ImportBatch>;
}

const TABS: { id: TallerTab; label: string }[] = [
  { id: 'ordenes', label: 'Órdenes (OT)' },
  { id: 'clientes', label: 'Clientes (CRM)' },
  { id: 'tarifario', label: 'Tarifario y Costos' },
  { id: 'importar', label: 'Importar / Excel' },
];

export const TallerView: React.FC<Props> = ({
  activeTab,
  onChangeTab,
  clients,
  workOrders,
  products,
  serviceCatalog,
  importBatches,
  auditLogs,
  autoEditClientId,
  autoOpenNewClient,
  onClearAutoEditClient,
  onClearAutoOpenNewClient,
  onNewOrder,
  onEditOrder,
  onDeleteOrder,
  onBulkDeleteOrders,
  onOpenWhatsApp,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onBulkDeleteClients,
  onMergeClients,
  onSaveServiceItem,
  onDeleteServiceItem,
  onCommitIntegralImport,
}) => {
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | OrderStatus>('Todas');
  const [axisFilter, setAxisFilter] = useState<'Todos' | ServiceAxis | 'sin_asociar'>('Todos');
  const [batchFilter, setBatchFilter] = useState<string>('Todos');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<WorkOrder | null>(null);
  const [deleteOrderLoading, setDeleteOrderLoading] = useState(false);
  const [deleteOrderError, setDeleteOrderError] = useState<string | null>(null);
  const [previewPhotosOrder, setPreviewPhotosOrder] = useState<WorkOrder | null>(null);

  const clientMap = useMemo(() => {
    const map: Record<string, Client> = {};
    clients.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [clients]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const qRut = cleanRUT(orderSearch);
    return workOrders.filter((o) => {
      if (statusFilter !== 'Todas' && o.status !== statusFilter) return false;
      if (axisFilter === 'sin_asociar' && o.clientId && !o.unlinkedReason) return false;
      if (
        axisFilter !== 'Todos' &&
        axisFilter !== 'sin_asociar' &&
        (o.serviceAxis || 'reparacion') !== axisFilter
      ) {
        return false;
      }
      if (batchFilter !== 'Todos' && (o.importBatchId || '') !== batchFilter) return false;
      if (!q) return true;
      const liveClient = clientMap[o.clientId];
      const name = (liveClient?.fullName || o.clientName || '').toLowerCase();
      const rutClean = cleanRUT(liveClient?.rut || o.clientRut || '');
      return (
        o.code.toLowerCase().includes(q) ||
        name.includes(q) ||
        (qRut.length >= 2 && rutClean.includes(qRut)) ||
        (o.assignedStaffName || '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        o.items.some(
          (i) =>
            i.garmentType.toLowerCase().includes(q) ||
            i.serviceType.toLowerCase().includes(q)
        )
      );
    });
  }, [workOrders, orderSearch, statusFilter, axisFilter, batchFilter, clientMap]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5B616E] mb-1">
            Frente 01 · Arreglos, upcycling y reparación de máquinas
          </p>
          <h1 className="font-display text-3xl font-medium text-[#1C1F26]">
            Taller y Reparación
          </h1>
        </div>
        {activeTab === 'ordenes' && (
          <button
            type="button"
            onClick={onNewOrder}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nueva OT
          </button>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg overflow-x-auto w-full sm:w-fit">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-white text-[#1C1F26] shadow-xs'
                : 'text-[#5B616E] hover:text-[#1C1F26]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'ordenes' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Buscar por N° OT, cliente, RUT, responsable o servicio..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'Todas' | OrderStatus)}
                className="px-3 py-2 text-xs font-medium bg-white border border-[#E5E2DC] rounded-lg text-[#1C1F26]"
              >
                <option value="Todas">Estado: Todos ({workOrders.length})</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st} ({workOrders.filter((o) => o.status === st).length})
                  </option>
                ))}
              </select>

              <select
                value={axisFilter}
                onChange={(e) => setAxisFilter(e.target.value as 'Todos' | ServiceAxis | 'sin_asociar')}
                className="px-3 py-2 text-xs font-medium bg-white border border-[#E5E2DC] rounded-lg text-[#1C1F26]"
              >
                <option value="Todos">Eje: Todos</option>
                {SERVICE_AXIS_LIST.map((ax) => (
                  <option key={ax} value={ax}>{SERVICE_AXIS_LABELS[ax]}</option>
                ))}
                <option value="sin_asociar">Solo sin cliente asociado</option>
              </select>

              {importBatches.length > 0 && (
                <select
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-white border border-[#E5E2DC] rounded-lg text-[#1C1F26]"
                >
                  <option value="Todos">Lote: Todos</option>
                  {importBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.fileName} ({b.ordersCreated})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <BulkDeleteBar
            entityLabel="orden(es)"
            entityType="workOrders"
            totalCount={workOrders.length}
            visibleCount={filteredOrders.length}
            selectedCount={selectedOrderIds.length}
            onSelectAllVisible={() => setSelectedOrderIds(filteredOrders.map((o) => o.id))}
            onClearSelection={() => setSelectedOrderIds([])}
            buildPreview={(mode) => {
              const targets =
                mode === 'all'
                  ? workOrders
                  : mode === 'filtered'
                  ? filteredOrders
                  : workOrders.filter((o) => selectedOrderIds.includes(o.id));
              return {
                mode,
                targetCount: targets.length,
                dependentCount: targets.reduce((acc, o) => acc + o.items.length, 0),
                dependentLabel: 'ítem(s)/prendas incluidas',
                filterSummary:
                  mode === 'all'
                    ? 'Todas las órdenes de trabajo'
                    : mode === 'filtered'
                    ? `Filtro: estado=${statusFilter}, eje=${axisFilter}, lote=${batchFilter}`
                    : `${targets.length} orden(es) seleccionada(s)`,
                ids: targets.map((o) => o.id),
              };
            }}
            onExecute={onBulkDeleteOrders}
          />

          <div className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                    <th className="py-3 px-3 w-9">
                      <input
                        type="checkbox"
                        checked={filteredOrders.length > 0 && selectedOrderIds.length === filteredOrders.length}
                        onChange={(e) =>
                          setSelectedOrderIds(e.target.checked ? filteredOrders.map((o) => o.id) : [])
                        }
                        aria-label="Seleccionar todas las órdenes visibles"
                        className="rounded border-[#C8C3B8]"
                      />
                    </th>
                    <th className="py-3 px-4">N° OT</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4 hidden md:table-cell">Compromiso</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right hidden sm:table-cell">Prendas</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Saldo</th>
                    <th className="py-3 px-4 text-right sticky right-0 bg-[#F8F7F4] shadow-[-1px_0_0_#E5E2DC]">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE7]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-[#5B616E]">
                        {workOrders.length === 0
                          ? 'Aún no hay órdenes de trabajo. Crea la primera o importa tu planilla.'
                          : 'No hay órdenes que coincidan con tu búsqueda.'}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const urgency = getDueUrgency(order.dueDate, order.status);
                      const liveClient = clientMap[order.clientId];
                      const isUnlinked = !order.clientId || Boolean(order.unlinkedReason);
                      const displayName = liveClient?.fullName || order.clientName || 'Sin cliente asociado';
                      const displayRut = liveClient?.rut || order.clientRut || '';
                      const phoneVal = normalizePhone(
                        liveClient?.phone || order.clientPhone || ''
                      );
                      const checked = selectedOrderIds.includes(order.id);
                      const statusColor =
                        order.status === 'Lista para retiro'
                          ? 'text-[#067647]'
                          : order.status === 'Entregada'
                          ? 'text-[#5B616E]'
                          : order.status === 'Anulada'
                          ? 'text-[#B42318]'
                          : 'text-[#1F364D]';
                      return (
                        <tr
                          key={order.id}
                          className={`hover:bg-[#F8F7F4]/60 transition-colors ${checked ? 'bg-[#F8F7F4]' : ''}`}
                        >
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedOrderIds((prev) =>
                                  e.target.checked
                                    ? [...prev, order.id]
                                    : prev.filter((id) => id !== order.id)
                                )
                              }
                              aria-label={`Seleccionar ${order.code}`}
                              className="rounded border-[#C8C3B8]"
                            />
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#1F364D] whitespace-nowrap">
                            {order.code}
                          </td>
                          <td className="py-3 px-4">
                            <p className={`font-medium ${isUnlinked ? 'text-[#B42318]' : 'text-[#1C1F26]'}`}>
                              {displayName}
                            </p>
                            {isUnlinked && order.unlinkedReason && (
                              <p className="text-[11px] text-[#B42318]">
                                Motivo: {UNLINK_REASON_LABELS[order.unlinkedReason as UnlinkReason] || order.unlinkedReason}
                              </p>
                            )}
                            <p className="text-[11px] text-[#5B616E]">
                              {displayRut && (
                                <span className="font-mono-num mr-2">{displayRut}</span>
                              )}
                              Ingreso {formatDateCL(order.entryDate)}
                              {order.assignedStaffName && (
                                <span className="ml-2 text-[#1F364D]">
                                  · {order.assignedStaffName}
                                </span>
                              )}
                              {order.evidencePhotos && order.evidencePhotos.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPhotosOrder(order)}
                                  className="ml-2 inline-flex items-center gap-0.5 text-[#067647] font-medium hover:underline"
                                  title="Ver fotos de evidencia"
                                >
                                  <Camera className="w-3 h-3" />
                                  {order.evidencePhotos.length}
                                </button>
                              )}
                              {!isUnlinked && !phoneVal.valid && (
                                <span className="ml-2 text-[#B42318] font-medium inline-flex items-center gap-0.5">
                                  <AlertCircle className="w-3 h-3" />
                                  Corregir tel.
                                </span>
                              )}
                            </p>
                          </td>
                          <td className="py-3 px-4 hidden md:table-cell text-xs whitespace-nowrap tabular-nums">
                            {order.dueDate ? (
                              <span
                                className={
                                  urgency === 'overdue'
                                    ? 'text-[#B42318] font-medium'
                                    : urgency === 'today'
                                    ? 'text-[#B54708] font-medium'
                                    : 'text-[#5B616E]'
                                }
                              >
                                {formatDateCL(order.dueDate)}
                                {urgency === 'overdue' && ' · Atrasada'}
                                {urgency === 'today' && ' · Hoy'}
                              </span>
                            ) : (
                              <span className="text-[#5B616E]">Por confirmar</span>
                            )}
                          </td>
                          <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${statusColor}`}>
                            {order.status}
                          </td>
                          <td className="py-3 px-4 text-right hidden sm:table-cell font-mono-num text-xs text-[#5B616E] whitespace-nowrap">
                            {order.readyGarments}/{order.totalGarments}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="font-mono-num text-xs font-medium text-[#1C1F26]">
                              {order.hasUnquoted && order.totalAmount === 0
                                ? 'Por cotizar'
                                : formatCLP(order.totalAmount)}
                            </span>
                            {order.hasUnquoted && order.totalAmount > 0 && (
                              <span className="block text-[10px] text-[#B54708]">+ por cotizar</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-[#1F364D] whitespace-nowrap">
                            {formatCLP(Math.max(0, order.balance))}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap sticky right-0 bg-white shadow-[-1px_0_0_#F0EDE7]">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWhatsApp(
                                    order,
                                    order.status === 'Lista para retiro' ? 'lista' : 'recepcion'
                                  )
                                }
                                title="Enviar WhatsApp"
                                className={`p-1.5 rounded-md transition-colors ${
                                  phoneVal.valid
                                    ? 'text-[#1F364D] hover:bg-[#F0EDE7]'
                                    : 'text-[#B42318] hover:bg-[#FEF3F2]'
                                }`}
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditOrder(order)}
                                title="Editar OT"
                                className="p-1.5 rounded-md text-[#5B616E] hover:text-[#1C1F26] hover:bg-[#F0EDE7]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteOrderError(null);
                                  setDeleteOrderTarget(order);
                                }}
                                title="Eliminar OT"
                                className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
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
        </div>
      )}

      {activeTab === 'clientes' && (
        <ClientsTab
          clients={clients}
          workOrders={workOrders}
          autoEditClientId={autoEditClientId}
          autoOpenNew={autoOpenNewClient}
          onClearAutoEdit={onClearAutoEditClient}
          onClearAutoOpenNew={onClearAutoOpenNewClient}
          onCreateClient={onCreateClient}
          onUpdateClient={onUpdateClient}
          onDeleteClient={onDeleteClient}
          onBulkDeleteClients={onBulkDeleteClients}
          onMergeClients={onMergeClients}
        />
      )}

      {activeTab === 'tarifario' && (
        <ServiceCatalogTab
          items={serviceCatalog}
          onSaveItem={onSaveServiceItem}
          onDeleteItem={onDeleteServiceItem}
        />
      )}

      {activeTab === 'importar' && (
        <ImportExportTab
          clients={clients}
          workOrders={workOrders}
          products={products}
          importBatches={importBatches}
          auditLogs={auditLogs}
          onCommitIntegralImport={onCommitIntegralImport}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteOrderTarget)}
        title={`Eliminar ${deleteOrderTarget?.code ?? ''}`}
        description={`¿Autorizas eliminar la orden de trabajo de "${
          deleteOrderTarget
            ? clientMap[deleteOrderTarget.clientId]?.fullName || deleteOrderTarget.clientName
            : ''
        }"? Esta acción no se puede deshacer.`}
        error={deleteOrderError}
        confirmLabel="Eliminar OT"
        destructive
        loading={deleteOrderLoading}
        onConfirm={async () => {
          if (!deleteOrderTarget) return;
          setDeleteOrderLoading(true);
          setDeleteOrderError(null);
          try {
            await onDeleteOrder(deleteOrderTarget.id);
            setDeleteOrderTarget(null);
          } catch (err) {
            setDeleteOrderError(parseFriendlyFirestoreError(err));
          } finally {
            setDeleteOrderLoading(false);
          }
        }}
        onCancel={() => {
          setDeleteOrderError(null);
          setDeleteOrderTarget(null);
        }}
      />

      {previewPhotosOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl overflow-hidden shadow-xl max-h-[90dvh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E2DC]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                  Evidencia fotográfica · {previewPhotosOrder.code}
                </h3>
                <p className="text-xs text-[#5B616E]">
                  {previewPhotosOrder.clientName}
                  {previewPhotosOrder.assignedStaffName ? ` · ${previewPhotosOrder.assignedStaffName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotosOrder(null)}
                className="p-1.5 rounded-lg text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(previewPhotosOrder.evidencePhotos || []).map((url, idx) => (
                <div key={idx} className="rounded-lg overflow-hidden border border-[#E5E2DC] bg-[#F8F7F4]">
                  <img src={url} alt={`Evidencia ${idx + 1}`} className="w-full h-56 object-cover" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
