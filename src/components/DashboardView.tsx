import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Camera,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Headphones,
  MessageCircle,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import { DashboardCharts } from './DashboardCharts';
import {
  AppSection,
  Client,
  Course,
  Enrollment,
  ImportBatch,
  ORDER_STATUSES,
  OrderStatus,
  Product,
  Sale,
  SERVICE_TYPES,
  StaffMember,
  SupportTicket,
  TallerTab,
  TicketStatus,
  WorkOrder,
} from '../types/models';
import {
  cleanRUT,
  formatCLP,
  formatDateCL,
  getDueUrgency,
  getImageByKey,
  isCurrentMonth,
} from '../utils/formatters';
import { buildWhatsAppUrl } from '../utils/whatsapp';

interface Props {
  clients: Client[];
  staff: StaffMember[];
  workOrders: WorkOrder[];
  courses: Course[];
  enrollments: Enrollment[];
  products: Product[];
  sales: Sale[];
  importBatches: ImportBatch[];
  supportTickets: SupportTicket[];
  seeding: boolean;
  heroImage: string;
  onSeedDemo: () => void;
  onNavigate: (section: AppSection, tallerTab?: TallerTab) => void;
  onOpenPortal?: () => void;
  onNewOrder: () => void;
  onNewClientShortcut: () => void;
  onEditOrder: (order: WorkOrder) => void;
  onOpenWhatsApp: (order: WorkOrder, template?: 'recepcion' | 'lista' | 'recordatorio') => void;
  onUpdateTicketStatus?: (id: string, status: TicketStatus) => Promise<void>;
  onDeleteTicket?: (id: string) => Promise<void>;
}

const DISMISSED_ALERTS_KEY = 'basta_lu_dismissed_alerts_v1';

function loadDismissedAlerts(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const DashboardView: React.FC<Props> = ({
  clients,
  staff,
  workOrders,
  courses,
  enrollments,
  products,
  sales,
  importBatches,
  supportTickets,
  seeding,
  heroImage,
  onSeedDemo,
  onNavigate,
  onOpenPortal,
  onNewOrder,
  onNewClientShortcut,
  onEditOrder,
  onOpenWhatsApp,
  onUpdateTicketStatus,
  onDeleteTicket,
}) => {
  const [queryText, setQueryText] = useState('');
  const [itemOrderStatus, setItemOrderStatus] = useState<'Todas' | OrderStatus>('Todas');
  const [itemReadyFilter, setItemReadyFilter] = useState<'Todos' | 'Lista' | 'Pendiente' | 'Cotizar'>('Todos');
  const [itemServiceFilter, setItemServiceFilter] = useState<string>('Todos');
  const [itemStaffFilter, setItemStaffFilter] = useState<string>('Todos');
  const [dismissedKeys, setDismissedKeys] = useState<string[]>(() => loadDismissedAlerts());
  const [showDismissed, setShowDismissed] = useState(false);

  const persistDismissed = (next: string[]) => {
    setDismissedKeys(next);
    try {
      localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const clientMap = useMemo(() => {
    const m: Record<string, Client> = {};
    clients.forEach((c) => {
      m[c.id] = c;
    });
    return m;
  }, [clients]);

  // Service traceability grouped by staff profile
  const staffTraceability = useMemo(() => {
    return staff.map((member) => {
      const memberOrders = workOrders.filter(
        (o) => o.assignedStaffId === member.id && o.status !== 'Anulada'
      );
      const memberSales = sales.filter((s) => s.sellerId === member.id);
      const memberCourses = courses.filter((c) => c.instructorId === member.id);
      const evidenceCount = memberOrders.reduce(
        (acc, o) => acc + (o.evidencePhotos?.length || 0),
        0
      );
      const otTotal = memberOrders.reduce((acc, o) => acc + o.totalAmount, 0);
      const salesTotal = memberSales.reduce((acc, s) => acc + s.totalAmount, 0);
      return {
        member,
        otCount: memberOrders.length,
        otTotal,
        salesCount: memberSales.length,
        salesTotal,
        coursesCount: memberCourses.length,
        evidenceCount,
        totalActivity: memberOrders.length + memberSales.length + memberCourses.length,
      };
    });
  }, [staff, workOrders, sales, courses]);

  const pendingTicketsCount = supportTickets.filter((t) => t.status !== 'Resuelta').length;

  // Flatten EVERY item across all work orders for the Smart Dashboard item-level explorer
  const allItems = useMemo(() => {
    return workOrders.flatMap((order) => {
      const liveClient = clientMap[order.clientId];
      const clientName = liveClient?.fullName || order.clientName;
      const clientRut = liveClient?.rut || order.clientRut || '';
      return order.items.map((item) => ({
        key: `${order.id}_${item.id}`,
        order,
        clientName,
        clientRut,
        item,
        urgency: getDueUrgency(order.dueDate, order.status),
      }));
    });
  }, [workOrders, clientMap]);

  const stats = useMemo(() => {
    const activeOrders = workOrders.filter(
      (o) => o.status !== 'Entregada' && o.status !== 'Anulada'
    );
    const readyGarments = activeOrders.reduce(
      (acc, o) =>
        acc +
        (o.status === 'Lista para retiro'
          ? Math.max(o.readyGarments, o.totalGarments)
          : o.readyGarments),
      0
    );
    const pendingBalanceOrders = activeOrders.reduce(
      (acc, o) => acc + Math.max(0, o.balance),
      0
    );
    const pendingBalanceCourses = enrollments.reduce(
      (acc, e) => acc + Math.max(0, e.totalFee - e.amountPaid),
      0
    );

    const tallerIncomeMonth = workOrders
      .filter((o) => o.status !== 'Anulada' && isCurrentMonth(o.entryDate))
      .reduce((acc, o) => acc + (o.status === 'Entregada' ? o.totalAmount : o.deposit), 0);

    const tallerCostMonth = workOrders
      .filter((o) => o.status !== 'Anulada' && isCurrentMonth(o.entryDate))
      .reduce((acc, o) => acc + o.totalCost, 0);

    const salesIncomeMonth = sales
      .filter((s) => isCurrentMonth(s.saleDate))
      .reduce((acc, s) => acc + s.totalAmount, 0);
    const salesCostMonth = sales
      .filter((s) => isCurrentMonth(s.saleDate))
      .reduce((acc, s) => acc + s.totalCost, 0);

    const coursesIncome = enrollments.reduce((acc, e) => acc + e.amountPaid, 0);
    const coursesSeatsOpen = courses
      .filter((c) => c.status === 'Abierto')
      .reduce((acc, c) => acc + Math.max(0, c.maxSeats - c.enrolledCount), 0);

    const lowStockProducts = products.filter((p) => p.active && p.stock <= 2).length;
    const totalIncomeMonth = tallerIncomeMonth + salesIncomeMonth + coursesIncome;
    const totalCostMonth = tallerCostMonth + salesCostMonth;

    // Status breakdown by garment quantities
    const byStatus: Record<OrderStatus, number> = {
      Recibida: 0,
      'En proceso': 0,
      'Lista para retiro': 0,
      Entregada: 0,
      Anulada: 0,
    };
    let unquotedItemsCount = 0;
    let totalItemsQty = 0;
    allItems.forEach(({ order, item }) => {
      byStatus[order.status] = (byStatus[order.status] || 0) + item.quantity;
      totalItemsQty += item.quantity;
      if (order.status !== 'Anulada' && (item.isQuotePending || item.unitPrice === 0)) {
        unquotedItemsCount += item.quantity;
      }
    });

    const overdue = activeOrders.filter((o) => getDueUrgency(o.dueDate, o.status) === 'overdue');
    const dueToday = activeOrders.filter((o) => getDueUrgency(o.dueDate, o.status) === 'today');
    const dueSoon = activeOrders.filter((o) => getDueUrgency(o.dueDate, o.status) === 'soon');

    return {
      activeOrdersCount: activeOrders.length,
      readyGarments,
      totalReceivable: pendingBalanceOrders + pendingBalanceCourses,
      pendingBalanceOrders,
      tallerIncomeMonth,
      tallerCostMonth,
      salesIncomeMonth,
      salesCostMonth,
      coursesIncome,
      coursesSeatsOpen,
      lowStockProducts,
      totalIncomeMonth,
      totalCostMonth,
      byStatus,
      unquotedItemsCount,
      totalItemsQty,
      overdue,
      dueToday,
      dueSoon,
    };
  }, [workOrders, enrollments, sales, courses, products, allItems]);

  const filteredItems = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const qRut = cleanRUT(queryText);
    return allItems.filter(({ order, clientName, clientRut, item }) => {
      if (itemOrderStatus !== 'Todas' && order.status !== itemOrderStatus) return false;
      if (itemReadyFilter === 'Lista' && !item.isReady) return false;
      if (itemReadyFilter === 'Pendiente' && item.isReady) return false;
      if (itemReadyFilter === 'Cotizar' && !item.isQuotePending && item.unitPrice > 0) return false;
      if (itemServiceFilter !== 'Todos' && item.serviceType !== itemServiceFilter) return false;
      if (itemStaffFilter !== 'Todos' && (order.assignedStaffId || '') !== itemStaffFilter) return false;
      if (!q) return true;
      return (
        order.code.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        (qRut.length >= 3 && cleanRUT(clientRut).includes(qRut)) ||
        item.garmentType.toLowerCase().includes(q) ||
        item.serviceType.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (order.assignedStaffName || '').toLowerCase().includes(q)
      );
    });
  }, [allItems, queryText, itemOrderStatus, itemReadyFilter, itemServiceFilter, itemStaffFilter]);

  const allAlerts = [
    ...stats.overdue.map((order) => ({
      order,
      type: 'overdue' as const,
      label: 'Atrasada',
      alertKey: `${order.id}|overdue|${order.dueDate}`,
    })),
    ...stats.dueToday.map((order) => ({
      order,
      type: 'today' as const,
      label: 'Vence hoy',
      alertKey: `${order.id}|today|${order.dueDate}`,
    })),
    ...stats.dueSoon.map((order) => ({
      order,
      type: 'soon' as const,
      label: 'Próxima',
      alertKey: `${order.id}|soon|${order.dueDate}`,
    })),
  ];

  const dismissedSet = new Set(dismissedKeys);
  const activeAlerts = allAlerts.filter((a) => !dismissedSet.has(a.alertKey));
  const hiddenAlertsCount = allAlerts.length - activeAlerts.length;
  const alertsList = showDismissed ? allAlerts : activeAlerts;

  const dismissAlert = (key: string) => {
    if (!dismissedSet.has(key)) {
      persistDismissed([...dismissedKeys, key].slice(-300));
    }
  };

  const dismissAllVisible = () => {
    const merged = Array.from(new Set([...dismissedKeys, ...allAlerts.map((a) => a.alertKey)]));
    persistDismissed(merged.slice(-300));
    setShowDismissed(false);
  };

  const restoreAlerts = () => {
    const activeSet = new Set(allAlerts.map((a) => a.alertKey));
    persistDismissed(dismissedKeys.filter((k) => !activeSet.has(k)));
    setShowDismissed(false);
  };

  const isEmptyAccount =
    clients.length === 0 &&
    workOrders.length === 0 &&
    courses.length === 0 &&
    products.length === 0;

  const statusBarPalette: Record<OrderStatus, string> = {
    Recibida: 'bg-[#64748B]',
    'En proceso': 'bg-[#B5851B]',
    'Lista para retiro': 'bg-[#067647]',
    Entregada: 'bg-[#1F364D]',
    Anulada: 'bg-[#B42318]',
  };

  return (
    <div className="space-y-7">
      {/* Split Editorial Banner — solid text panel + pure atelier image with ZERO text overlap */}
      <section className="bg-white border border-[#E5E2DC] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-7 lg:col-span-8 p-6 sm:p-8 flex flex-col justify-center gap-4 order-2 md:order-1">
          <div>
            <p className="text-xs font-medium text-[#B5851B] tracking-wide mb-1.5">
              BASTA LU · Cuando la reparación toma sentido
            </p>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-medium text-[#1C1F26] leading-tight">
              Dashboard inteligente
            </h1>
            <p className="text-sm text-[#5B616E] mt-2 max-w-xl leading-relaxed">
              Supervisa cada prenda, orden de trabajo, curso y venta del taller desde un solo lugar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onNewOrder}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nueva OT
            </button>
            <button
              type="button"
              onClick={onNewClientShortcut}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4 text-[#1F364D]" />
              Nuevo cliente
            </button>
            {onOpenPortal && (
              <button
                type="button"
                onClick={onOpenPortal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1F364D] bg-white border border-[#1F364D]/25 rounded-lg hover:bg-[#F0EDE7] transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
                Portal clientes
              </button>
            )}
          </div>
        </div>
        <div className="md:col-span-5 lg:col-span-4 h-44 sm:h-52 md:h-auto min-h-[180px] bg-[#F0EDE7] order-1 md:order-2 overflow-hidden">
          <ImageWithFallback
            src={heroImage}
            alt="Espacio de trabajo del taller BASTA LU"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Accesos directos (Quick Shortcuts) */}
      <section>
        <p className="text-xs font-medium text-[#5B616E] mb-2.5">Accesos directos</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onNewOrder}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <Plus className="w-4 h-4 text-[#1F364D]" />
            <span className="text-xs font-medium text-[#1C1F26]">Nueva OT</span>
          </button>

          <button
            type="button"
            onClick={onNewClientShortcut}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <UserPlus className="w-4 h-4 text-[#1F364D]" />
            <span className="text-xs font-medium text-[#1C1F26]">Nuevo cliente</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('taller', 'importar')}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#067647]" />
            <span className="text-xs font-medium text-[#1C1F26]">Subir .xlsm / CSV</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('cursos')}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <GraduationCap className="w-4 h-4 text-[#B5851B]" />
            <span className="text-xs font-medium text-[#1C1F26]">Cursos y cupos</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tienda')}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <ShoppingBag className="w-4 h-4 text-[#1F364D]" />
            <span className="text-xs font-medium text-[#1C1F26]">Registrar venta</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('equipo')}
            className="flex flex-col items-start gap-2 p-3.5 bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1F364D] hover:bg-[#F8F7F4] transition-colors text-left"
          >
            <Users className="w-4 h-4 text-[#1F364D]" />
            <span className="text-xs font-medium text-[#1C1F26]">Equipo ({staff.length})</span>
          </button>
        </div>
      </section>

      {/* Empty Account Starter Prompt */}
      {isEmptyAccount && (
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#FBF6E9] text-[#B5851B] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Tu taller está listo para comenzar
              </h2>
              <p className="text-sm text-[#5B616E] mt-0.5 max-w-xl">
                Importa tu planilla Excel con macros (.xlsm / .xlsx / .csv) o carga un set de ejemplo para probar los tres frentes y el equipo.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('taller', 'importar')}
              className="px-4 py-2 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
            >
              Importar .xlsm
            </button>
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={seeding}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
            >
              {seeding ? 'Cargando...' : 'Cargar datos de ejemplo'}
            </button>
          </div>
        </div>
      )}

      {/* 4 Core KPIs Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-5">
          <p className="text-xs text-[#5B616E]">OT activas</p>
          <p className="font-mono-num text-3xl font-semibold text-[#1C1F26] mt-2">
            {stats.activeOrdersCount}
          </p>
          <p className="text-xs text-[#5B616E] mt-1.5">
            {stats.overdue.length > 0
              ? `${stats.overdue.length} atrasada(s)`
              : `${stats.unquotedItemsCount} por cotizar`}
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-xl p-5">
          <p className="text-xs text-[#5B616E]">Prendas listas para retiro</p>
          <p className="font-mono-num text-3xl font-semibold text-[#067647] mt-2">
            {stats.readyGarments}
          </p>
          <p className="text-xs text-[#5B616E] mt-1.5">
            De {stats.totalItemsQty} prendas históricas
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-xl p-5">
          <p className="text-xs text-[#5B616E]">Total por cobrar</p>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#1C1F26] mt-2">
            {formatCLP(stats.totalReceivable)}
          </p>
          <p className="text-xs text-[#5B616E] mt-1.5">
            OT: {formatCLP(stats.pendingBalanceOrders)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-xl p-5">
          <p className="text-xs text-[#5B616E]">Ingresos del mes</p>
          <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#1F364D] mt-2">
            {formatCLP(stats.totalIncomeMonth)}
          </p>
          <p className="text-xs text-[#067647] mt-1.5 font-mono-num">
            Margen est. {formatCLP(Math.max(0, stats.totalIncomeMonth - stats.totalCostMonth))}
          </p>
        </div>
      </div>

      {/* Gráficos del Dashboard: 4 ejes, evolución temporal, importación y economía circular */}
      <DashboardCharts
        workOrders={workOrders}
        courses={courses}
        enrollments={enrollments}
        products={products}
        sales={sales}
        importBatches={importBatches}
      />

      {/* Interactive Status Breakdown (Estado de cada ítem) */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Estado de prendas y trabajos
            </h2>
            <p className="text-xs text-[#5B616E]">
              Haz clic en un estado para filtrar la tabla de consultas abajo.
            </p>
          </div>
          {itemOrderStatus !== 'Todas' && (
            <button
              type="button"
              onClick={() => setItemOrderStatus('Todas')}
              className="text-xs font-medium text-[#1F364D] hover:underline"
            >
              Ver todos los estados
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ORDER_STATUSES.map((st) => {
            const count = stats.byStatus[st] || 0;
            const pct = stats.totalItemsQty > 0 ? Math.round((count / stats.totalItemsQty) * 100) : 0;
            const selected = itemOrderStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setItemOrderStatus(selected ? 'Todas' : st)}
                className={`p-3.5 rounded-lg border text-left transition-colors ${
                  selected
                    ? 'border-[#1F364D] bg-[#F8F7F4]'
                    : 'border-[#E5E2DC] hover:bg-[#F8F7F4]'
                }`}
              >
                <div className="flex items-baseline justify-between mb-2">
                  <span className="font-mono-num text-2xl font-semibold text-[#1C1F26]">
                    {count}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#5B616E]">{pct}%</span>
                </div>
                <p className="text-xs font-medium text-[#1C1F26] mb-2 truncate">{st}</p>
                <div className="w-full h-1.5 bg-[#F0EDE7] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${statusBarPalette[st]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Smart Search & Item-by-Item Explorer (Buscador y Consultas) */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Buscador y consultas por ítem ({filteredItems.length})
              </h2>
              <p className="text-xs text-[#5B616E]">
                Revisa el estado individual de cada prenda, servicio, responsable y valor en pesos chilenos.
              </p>
            </div>
            {(queryText || itemOrderStatus !== 'Todas' || itemReadyFilter !== 'Todos' || itemServiceFilter !== 'Todos' || itemStaffFilter !== 'Todos') && (
              <button
                type="button"
                onClick={() => {
                  setQueryText('');
                  setItemOrderStatus('Todas');
                  setItemReadyFilter('Todos');
                  setItemServiceFilter('Todos');
                  setItemStaffFilter('Todos');
                }}
                className="text-xs font-medium text-[#B42318] hover:underline"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="relative lg:col-span-4">
              <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Buscar OT, cliente, RUT, prenda o detalle..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg focus:outline-none focus:border-[#1F364D]"
              />
            </div>

            <select
              value={itemOrderStatus}
              onChange={(e) => setItemOrderStatus(e.target.value as 'Todas' | OrderStatus)}
              className="lg:col-span-2 px-2.5 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
            >
              <option value="Todas">Estado OT: Todos</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            <select
              value={itemReadyFilter}
              onChange={(e) => setItemReadyFilter(e.target.value as 'Todos' | 'Lista' | 'Pendiente' | 'Cotizar')}
              className="lg:col-span-2 px-2.5 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
            >
              <option value="Todos">Prenda: Todas</option>
              <option value="Lista">Solo listas</option>
              <option value="Pendiente">Pendientes</option>
              <option value="Cotizar">Por cotizar</option>
            </select>

            <select
              value={itemServiceFilter}
              onChange={(e) => setItemServiceFilter(e.target.value)}
              className="lg:col-span-2 px-2.5 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
            >
              <option value="Todos">Servicio: Todos</option>
              {SERVICE_TYPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={itemStaffFilter}
              onChange={(e) => setItemStaffFilter(e.target.value)}
              className="lg:col-span-2 px-2.5 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
            >
              <option value="Todos">Responsable: Todos</option>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>{m.fullName}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-2.5 px-4">OT / Cliente</th>
                <th className="py-2.5 px-4">Prenda y Servicio</th>
                <th className="py-2.5 px-4 hidden md:table-cell">Responsable</th>
                <th className="py-2.5 px-4">Estado prenda</th>
                <th className="py-2.5 px-4 text-right">Valor</th>
                <th className="py-2.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[#5B616E]">
                    No se encontraron ítems para esta consulta.
                  </td>
                </tr>
              ) : (
                filteredItems.slice(0, 25).map(({ key, order, clientName, clientRut, item }) => (
                  <tr key={key} className="hover:bg-[#F8F7F4]/60">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="text-xs font-medium text-[#1C1F26]">
                        <span className="font-mono-num text-[#1F364D] font-semibold mr-1.5">
                          {order.code}
                        </span>
                        {clientName}
                      </p>
                      <p className="text-[11px] font-mono-num text-[#5B616E]">
                        {clientRut || order.status} · {order.dueDate ? formatDateCL(order.dueDate) : 'Por confirmar'}
                      </p>
                    </td>
                    <td className="py-2.5 px-4">
                      <p className="text-xs font-medium text-[#1C1F26]">
                        {item.quantity}x {item.garmentType} · {item.serviceType}
                      </p>
                      {item.description && (
                        <p className="text-[11px] text-[#5B616E] truncate max-w-[180px] sm:max-w-[260px]">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 hidden md:table-cell text-xs text-[#5B616E] whitespace-nowrap">
                      {order.assignedStaffName || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      {item.isQuotePending ? (
                        <span className="font-medium text-[#B54708]">Por cotizar</span>
                      ) : item.isReady ? (
                        <span className="font-medium text-[#067647]">Lista</span>
                      ) : (
                        <span className="text-[#5B616E]">En taller ({order.status})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-xs font-medium whitespace-nowrap">
                      {item.isQuotePending ? 'Por cotizar' : formatCLP(item.subtotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(order, item.isReady ? 'lista' : 'recordatorio')}
                          className="p-1.5 rounded-md text-[#1F364D] hover:bg-[#F0EDE7]"
                          title="Avisar por WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditOrder(order)}
                          className="px-2.5 py-1 text-[11px] font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-md hover:bg-[#F0EDE7]"
                        >
                          Abrir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Delivery Alerts — dismissible notifications to avoid clutter */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-4 h-4 text-[#1F364D]" />
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Alertas de entrega
            </h2>
            <span className="text-xs text-[#5B616E] tabular-nums">
              ({activeAlerts.length} activa{activeAlerts.length === 1 ? '' : 's'})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hiddenAlertsCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDismissed((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#5B616E] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:text-[#1C1F26]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showDismissed ? 'Solo activas' : `Ver ${hiddenAlertsCount} vista${hiddenAlertsCount === 1 ? '' : 's'}`}
                </button>
                <button
                  type="button"
                  onClick={restoreAlerts}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1F364D] hover:underline"
                  title="Restaurar alertas ocultas"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
              </>
            )}
            {activeAlerts.length > 0 && (
              <button
                type="button"
                onClick={dismissAllVisible}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#067647]" />
                Limpiar vistas
              </button>
            )}
          </div>
        </div>

        {alertsList.length === 0 ? (
          <div className="px-6 py-8 text-center flex flex-col items-center">
            <CheckCircle2 className="w-6 h-6 text-[#067647] mb-2" strokeWidth={1.6} />
            <p className="text-sm font-medium text-[#1C1F26]">
              {hiddenAlertsCount > 0 ? 'Bandeja de alertas limpia' : 'Fechas al día'}
            </p>
            <p className="text-xs text-[#5B616E] mt-0.5">
              {hiddenAlertsCount > 0
                ? `Has marcado ${hiddenAlertsCount} notificación(es) como vista(s).`
                : 'No hay órdenes atrasadas ni venciendo hoy.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E2DC]">
            {alertsList.map(({ order, type, label, alertKey }) => {
              const liveName = clientMap[order.clientId]?.fullName || order.clientName;
              const isDismissed = dismissedSet.has(alertKey);
              const colorClass =
                type === 'overdue'
                  ? 'text-[#B42318] bg-[#FEF3F2]'
                  : type === 'today'
                  ? 'text-[#B54708] bg-[#FFFAEB]'
                  : 'text-[#1F364D] bg-[#F0EDE7]';
              return (
                <div
                  key={alertKey}
                  className={`px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isDismissed ? 'bg-[#F8F7F4]/80 opacity-75' : 'hover:bg-[#F8F7F4]/70'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <AlertCircle
                      className={`w-4 h-4 mt-0.5 sm:mt-0 shrink-0 ${
                        type === 'overdue' ? 'text-[#B42318]' : type === 'today' ? 'text-[#B54708]' : 'text-[#1F364D]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <span className="font-mono-num font-semibold text-[#1C1F26]">{order.code}</span>
                        <span className="text-[#5B616E]" aria-hidden="true">·</span>
                        <span className="font-medium text-[#1C1F26] truncate">{liveName}</span>
                        <span className="text-[#5B616E]" aria-hidden="true">·</span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded ${colorClass}`}>
                          {label} ({formatDateCL(order.dueDate)})
                        </span>
                      </div>
                      <p className="text-xs text-[#5B616E] mt-0.5 tabular-nums">
                        {order.status} · {order.readyGarments}/{order.totalGarments} listas · Saldo {formatCLP(Math.max(0, order.balance))}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWhatsApp(order, order.status === 'Lista para retiro' ? 'lista' : 'recordatorio')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Avisar
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditOrder(order)}
                      className="px-3 py-1.5 text-xs font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                    >
                      Abrir OT
                    </button>
                    {!isDismissed && (
                      <button
                        type="button"
                        onClick={() => dismissAlert(alertKey)}
                        title="Marcar como vista / quitar alerta"
                        aria-label="Quitar notificación"
                        className="p-1.5 rounded-lg text-[#5B616E] hover:text-[#1C1F26] hover:bg-[#F0EDE7] transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Escalated Support Tickets from Portal Chatbot */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Headphones className="w-4 h-4 text-[#1F364D]" />
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Consultas derivadas del asistente
            </h2>
            <span className={`text-xs font-medium px-2 py-0.5 rounded ${pendingTicketsCount > 0 ? 'bg-[#FEF3F2] text-[#B42318]' : 'bg-[#ECFDF3] text-[#067647]'}`}>
              {pendingTicketsCount} pendiente{pendingTicketsCount === 1 ? '' : 's'}
            </span>
          </div>
          <span className="text-[11px] text-[#5B616E]">Sincronizado en tiempo real</span>
        </div>
        {supportTickets.length === 0 ? (
          <div className="px-6 py-6 text-center text-xs text-[#5B616E]">
            No hay consultas derivadas del chatbot del portal de clientes.
          </div>
        ) : (
          <div className="divide-y divide-[#F0EDE7]">
            {supportTickets.slice(0, 12).map((t) => {
              const wa = t.clientPhone
                ? buildWhatsAppUrl(
                    t.clientPhone,
                    `Hola ${t.clientName}, te escribimos desde BASTA LU por tu consulta${t.otCode ? ` sobre ${t.otCode}` : ''}: "${t.question}".`
                  )
                : { valid: false, url: null };
              return (
                <div key={t.id} className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[#1C1F26]">{t.clientName}</span>
                      {t.otCode && <span className="font-mono-num text-[#1F364D] font-medium">{t.otCode}</span>}
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          t.status === 'Resuelta'
                            ? 'bg-[#ECFDF3] text-[#067647]'
                            : t.status === 'En atención'
                            ? 'bg-[#FFFAEB] text-[#B54708]'
                            : 'bg-[#FEF3F2] text-[#B42318]'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#5B616E] leading-relaxed">{t.question}</p>
                    <p className="text-[10px] text-[#8C92A0] font-mono-num">
                      {t.clientPhone || 'Sin WhatsApp'} · {new Date(t.createdAtISO).toLocaleString('es-CL')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {wa.valid && wa.url && (
                      <a
                        href={wa.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#067647] bg-[#ECFDF3] border border-[#ABEFC6] rounded-lg"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Responder
                      </a>
                    )}
                    {onUpdateTicketStatus && t.status !== 'Resuelta' && (
                      <button
                        type="button"
                        onClick={() => void onUpdateTicketStatus(t.id, t.status === 'Pendiente' ? 'En atención' : 'Resuelta')}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                      >
                        {t.status === 'Pendiente' ? 'Atender' : 'Resolver'}
                      </button>
                    )}
                    {onDeleteTicket && (
                      <button
                        type="button"
                        onClick={() => void onDeleteTicket(t.id)}
                        className="p-1.5 text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2] rounded-lg"
                        title="Eliminar notificación"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Service Traceability by Profile */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Trazabilidad de servicios por perfil
            </h2>
            <p className="text-xs text-[#5B616E]">
              Órdenes, ventas, cursos y evidencias fotográficas vinculadas a cada integrante del equipo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('equipo')}
            className="text-xs font-medium text-[#1F364D] hover:underline"
          >
            Gestionar equipo
          </button>
        </div>
        {staffTraceability.length === 0 ? (
          <div className="px-6 py-6 text-center text-xs text-[#5B616E]">
            Agrega perfiles en Equipo (vendedor, profesor, técnico o mantenimiento) para ver su trazabilidad aquí.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 sm:p-5">
            {staffTraceability.map(({ member, otCount, otTotal, salesCount, salesTotal, coursesCount, evidenceCount }) => (
              <div key={member.id} className="p-3.5 rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/60 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  {member.photoUrl ? (
                    <img
                      src={member.photoUrl}
                      alt={member.fullName}
                      className="w-10 h-10 rounded-full object-cover border border-[#E5E2DC] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#1F364D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {member.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1C1F26] truncate">{member.fullName}</p>
                    <p className="text-[11px] text-[#5B616E] truncate">{member.role} · {member.code}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center border-t border-[#E5E2DC] pt-2.5 text-[11px] tabular-nums">
                  <div>
                    <span className="block font-mono-num font-semibold text-[#1C1F26]">{otCount}</span>
                    <span className="text-[#5B616E]">OT</span>
                  </div>
                  <div>
                    <span className="block font-mono-num font-semibold text-[#1C1F26]">{salesCount}</span>
                    <span className="text-[#5B616E]">Ventas</span>
                  </div>
                  <div>
                    <span className="block font-mono-num font-semibold text-[#1C1F26]">{coursesCount}</span>
                    <span className="text-[#5B616E]">Cursos</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#5B616E] pt-1">
                  <span className="font-mono-num">Gestión: {formatCLP(otTotal + salesTotal)}</span>
                  <span className="inline-flex items-center gap-1 text-[#067647] font-medium">
                    <Camera className="w-3 h-3" />
                    {evidenceCount} foto{evidenceCount === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Catalog Photos Strip */}
      {products.length > 0 && (
        <section className="bg-white border border-[#E5E2DC] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Productos destacados en catálogo
              </h2>
              <p className="text-xs text-[#5B616E]">
                Fotografías actualizadas en tiempo real desde la tienda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tienda')}
              className="text-xs font-medium text-[#1F364D] hover:underline"
            >
              Ver tienda
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {products.slice(0, 4).map((p) => (
              <div key={p.id} className="rounded-lg border border-[#E5E2DC] overflow-hidden bg-[#F8F7F4]">
                <div className="aspect-[4/3] overflow-hidden">
                  <ImageWithFallback
                    src={p.photoUrl || getImageByKey(p.imageKey)}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={p.name}
                  />
                </div>
                <div className="p-2">
                  <p className="text-xs font-medium text-[#1C1F26] truncate">{p.name}</p>
                  <p className="text-[11px] font-mono-num text-[#1F364D] font-semibold">{formatCLP(p.price)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3 Fronts Operational Overview */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-[#5B616E]">Frente 01</span>
              <Scissors className="w-4 h-4 text-[#1F364D]" strokeWidth={1.6} />
            </div>
            <h3 className="font-display text-xl font-medium text-[#1C1F26]">Taller y Reparación</h3>
            <p className="text-xs text-[#5B616E] mt-1">{clients.length} clientes · {workOrders.length} órdenes</p>
            <div className="mt-4 pt-3 border-t border-[#F0EDE7] space-y-1 text-xs tabular-nums">
              <div className="flex justify-between"><span className="text-[#5B616E]">Ingresos mes</span><span className="font-mono-num font-medium">{formatCLP(stats.tallerIncomeMonth)}</span></div>
              <div className="flex justify-between"><span className="text-[#5B616E]">Costo est. insumos</span><span className="font-mono-num text-[#5B616E]">{formatCLP(stats.tallerCostMonth)}</span></div>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('taller', 'ordenes')} className="inline-flex items-center justify-between text-sm font-medium text-[#1F364D] hover:underline underline-offset-4">
            Ir a órdenes y clientes <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-[#5B616E]">Frente 02</span>
              <GraduationCap className="w-4 h-4 text-[#1F364D]" strokeWidth={1.6} />
            </div>
            <h3 className="font-display text-xl font-medium text-[#1C1F26]">Cursos de Costura</h3>
            <p className="text-xs text-[#5B616E] mt-1">{courses.length} curso(s) · {stats.coursesSeatsOpen} cupo(s) libres</p>
            <div className="mt-4 pt-3 border-t border-[#F0EDE7] space-y-1 text-xs tabular-nums">
              <div className="flex justify-between"><span className="text-[#5B616E]">Recaudado</span><span className="font-mono-num font-medium">{formatCLP(stats.coursesIncome)}</span></div>
              <div className="flex justify-between"><span className="text-[#5B616E]">Inscripciones</span><span className="font-mono-num text-[#5B616E]">{enrollments.length}</span></div>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('cursos')} className="inline-flex items-center justify-between text-sm font-medium text-[#1F364D] hover:underline underline-offset-4">
            Gestionar cursos <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-[#5B616E]">Frente 03</span>
              <ShoppingBag className="w-4 h-4 text-[#1F364D]" strokeWidth={1.6} />
            </div>
            <h3 className="font-display text-xl font-medium text-[#1C1F26]">Telas, Accesorios y Reciclaje</h3>
            <p className="text-xs text-[#5B616E] mt-1">{products.length} producto(s) · {stats.lowStockProducts} stock bajo</p>
            <div className="mt-4 pt-3 border-t border-[#F0EDE7] space-y-1 text-xs tabular-nums">
              <div className="flex justify-between"><span className="text-[#5B616E]">Ventas mes</span><span className="font-mono-num font-medium">{formatCLP(stats.salesIncomeMonth)}</span></div>
              <div className="flex justify-between"><span className="text-[#5B616E]">Costo mercadería</span><span className="font-mono-num text-[#5B616E]">{formatCLP(stats.salesCostMonth)}</span></div>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('tienda')} className="inline-flex items-center justify-between text-sm font-medium text-[#1F364D] hover:underline underline-offset-4">
            Abrir tienda e inventario <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
