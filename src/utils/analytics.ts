import {
  Course,
  Enrollment,
  ImportBatch,
  Product,
  Sale,
  SERVICE_AXIS_LABELS,
  ServiceAxis,
  UNLINK_REASON_LABELS,
  UnlinkReason,
  WorkOrder,
} from '../types/models';
import { normalizeDateInput } from './formatters';

export interface AxisMetric {
  axis: ServiceAxis;
  label: string;
  shortLabel: string;
  ordersCount: number;
  unitsCount: number;
  totalAmount: number;
}

export interface TemporalPoint {
  period: string;
  label: string;
  orders: number;
  amount: number;
  repairedGarments: number;
  machinesServiced: number;
  reusedProducts: number;
}

export interface ImportStatusMetric {
  totalRecords: number;
  linkedCount: number;
  unlinkedCount: number;
  linkedPct: number;
  reasonBreakdown: { reason: string; label: string; count: number }[];
}

export interface CircularEconomyMetrics {
  repairedGarments: number;
  machinesServiced: number;
  reusedProductsStock: number;
  reusedProductsSold: number;
  preCutRegistered: number;
  hygienizedProducts: number;
  hygienizationPct: number;
  naturalStepsAvg: number;
  coursesCount: number;
  studentsCount: number;
}

export function inferOrderAxis(order: WorkOrder): ServiceAxis {
  if (order.serviceAxis) return order.serviceAxis;
  const text = order.items
    .map((i) => `${i.garmentType} ${i.serviceType} ${i.description}`)
    .join(' ')
    .toLowerCase();
  if (
    text.includes('máquina') ||
    text.includes('maquina') ||
    text.includes('singer') ||
    text.includes('janome') ||
    text.includes('brother') ||
    text.includes('overlock')
  ) {
    return 'maquinas';
  }
  if (text.includes('upcycling') || text.includes('reutiliz') || text.includes('totebag') || text.includes('scrunchie')) {
    return 'reutilizados';
  }
  if (text.includes('curso') || text.includes('capacit')) {
    return 'educacion';
  }
  return 'reparacion';
}

export function computeFourAxesDistribution(
  workOrders: WorkOrder[],
  courses: Course[],
  enrollments: Enrollment[],
  products: Product[],
  sales: Sale[]
): AxisMetric[] {
  const validOrders = workOrders.filter((o) => o.status !== 'Anulada');

  const reparacionOrders = validOrders.filter((o) => inferOrderAxis(o) === 'reparacion');
  const maquinaOrders = validOrders.filter((o) => inferOrderAxis(o) === 'maquinas');
  const reusedOrders = validOrders.filter((o) => inferOrderAxis(o) === 'reutilizados');
  const reusedSales = sales.filter((s) => s.line === 'Ropa Reciclada');

  const educacionAmount = enrollments.reduce((acc, e) => acc + e.amountPaid, 0);
  const educacionUnits = enrollments.length;

  const reparacionAmount = reparacionOrders.reduce((acc, o) => acc + o.totalAmount, 0);
  const reparacionUnits = reparacionOrders.reduce((acc, o) => acc + o.totalGarments, 0);

  const maquinasAmount = maquinaOrders.reduce((acc, o) => acc + o.totalAmount, 0);
  const maquinasUnits = maquinaOrders.reduce((acc, o) => acc + o.totalGarments, 0);

  const reusedAmount =
    reusedOrders.reduce((acc, o) => acc + o.totalAmount, 0) +
    reusedSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const reusedUnits =
    reusedOrders.reduce((acc, o) => acc + o.totalGarments, 0) +
    reusedSales.reduce((acc, s) => acc + s.quantity, 0) +
    products.filter((p) => p.line === 'Ropa Reciclada').reduce((acc, p) => acc + p.stock, 0);

  return [
    {
      axis: 'reparacion',
      label: SERVICE_AXIS_LABELS.reparacion,
      shortLabel: 'Reparación',
      ordersCount: reparacionOrders.length,
      unitsCount: reparacionUnits,
      totalAmount: reparacionAmount,
    },
    {
      axis: 'educacion',
      label: SERVICE_AXIS_LABELS.educacion,
      shortLabel: 'Educación',
      ordersCount: courses.length,
      unitsCount: educacionUnits,
      totalAmount: educacionAmount,
    },
    {
      axis: 'maquinas',
      label: SERVICE_AXIS_LABELS.maquinas,
      shortLabel: 'Máquinas',
      ordersCount: maquinaOrders.length,
      unitsCount: maquinasUnits,
      totalAmount: maquinasAmount,
    },
    {
      axis: 'reutilizados',
      label: SERVICE_AXIS_LABELS.reutilizados,
      shortLabel: 'Reutilizados',
      ordersCount: reusedOrders.length + reusedSales.length,
      unitsCount: reusedUnits,
      totalAmount: reusedAmount,
    },
  ];
}

export function computeImportStatusMetrics(
  workOrders: WorkOrder[],
  importBatches: ImportBatch[]
): ImportStatusMetric {
  // Combine live orders link state with latest audit batches
  const unlinkedOrders = workOrders.filter((o) => !o.clientId || Boolean(o.unlinkedReason));
  const linkedOrders = workOrders.filter((o) => Boolean(o.clientId) && !o.unlinkedReason);

  const reasonMap: Record<string, number> = {};
  unlinkedOrders.forEach((o) => {
    const r = o.unlinkedReason || 'celda_vacia';
    reasonMap[r] = (reasonMap[r] || 0) + 1;
  });

  // Also include historical batch-level issues if there are import batches
  if (importBatches.length > 0 && unlinkedOrders.length === 0) {
    importBatches.forEach((b) => {
      Object.entries(b.reasonCounts || {}).forEach(([k, v]) => {
        reasonMap[k] = (reasonMap[k] || 0) + Number(v || 0);
      });
    });
  }

  const totalFromBatches = importBatches.reduce((acc, b) => acc + b.totalRows, 0);
  const linkedFromBatches = importBatches.reduce((acc, b) => acc + b.linkedCount, 0);
  const unlinkedFromBatches = importBatches.reduce((acc, b) => acc + b.unlinkedCount, 0);

  const useBatches = importBatches.length > 0;
  const linkedCount = useBatches ? linkedFromBatches : linkedOrders.length;
  const unlinkedCount = useBatches ? unlinkedFromBatches : unlinkedOrders.length;
  const totalRecords = useBatches ? totalFromBatches : linkedOrders.length + unlinkedOrders.length;
  const linkedPct = totalRecords > 0 ? Math.round((linkedCount / totalRecords) * 100) : 100;

  const reasonBreakdown = Object.entries(reasonMap)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => ({
      reason,
      label: UNLINK_REASON_LABELS[reason as UnlinkReason] || reason,
      count,
    }));

  return {
    totalRecords,
    linkedCount,
    unlinkedCount,
    linkedPct,
    reasonBreakdown,
  };
}

function getISOWeekKey(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

const MONTH_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function computeTemporalEvolution(
  workOrders: WorkOrder[],
  sales: Sale[],
  granularity: 'monthly' | 'weekly'
): TemporalPoint[] {
  const buckets = new Map<string, TemporalPoint>();

  const ensureBucket = (isoDate: string): TemporalPoint | null => {
    const norm = normalizeDateInput(isoDate);
    if (!norm) return null;
    const key = granularity === 'monthly' ? norm.slice(0, 7) : getISOWeekKey(norm);
    let existing = buckets.get(key);
    if (!existing) {
      let label = key;
      if (granularity === 'monthly') {
        const [y, m] = key.split('-');
        label = `${MONTH_SHORT[(Number(m) || 1) - 1]} ${y.slice(2)}`;
      }
      existing = {
        period: key,
        label,
        orders: 0,
        amount: 0,
        repairedGarments: 0,
        machinesServiced: 0,
        reusedProducts: 0,
      };
      buckets.set(key, existing);
    }
    return existing;
  };

  workOrders
    .filter((o) => o.status !== 'Anulada')
    .forEach((o) => {
      const b = ensureBucket(o.entryDate);
      if (!b) return;
      b.orders += 1;
      b.amount += o.totalAmount;
      const axis = inferOrderAxis(o);
      if (axis === 'maquinas') b.machinesServiced += o.totalGarments;
      else if (axis === 'reutilizados') b.reusedProducts += o.totalGarments;
      else b.repairedGarments += o.totalGarments;
    });

  sales.forEach((s) => {
    const b = ensureBucket(s.saleDate);
    if (!b) return;
    b.amount += s.totalAmount;
    if (s.line === 'Ropa Reciclada') {
      b.reusedProducts += s.quantity;
    }
  });

  return Array.from(buckets.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .slice(granularity === 'monthly' ? -12 : -10);
}

export function computeCircularEconomyMetrics(
  workOrders: WorkOrder[],
  products: Product[],
  sales: Sale[],
  courses: Course[],
  enrollments: Enrollment[]
): CircularEconomyMetrics {
  const validOrders = workOrders.filter((o) => o.status !== 'Anulada');
  const repairedGarments = validOrders
    .filter((o) => inferOrderAxis(o) === 'reparacion')
    .reduce((acc, o) => acc + o.totalGarments, 0);
  const machinesServiced = validOrders
    .filter((o) => inferOrderAxis(o) === 'maquinas')
    .reduce((acc, o) => acc + o.totalGarments, 0);

  const reusedList = products.filter((p) => p.line === 'Ropa Reciclada');
  const reusedProductsStock = reusedList.reduce((acc, p) => acc + p.stock, 0);
  const reusedProductsSold = sales
    .filter((s) => s.line === 'Ropa Reciclada')
    .reduce((acc, s) => acc + s.quantity, 0);

  const preCutRegistered = reusedList.filter(
    (p) => Boolean(p.cutDate) || p.hygienization?.preCutDone
  ).length;

  let hygienizedProducts = 0;
  let totalSteps = 0;
  reusedList.forEach((p) => {
    const h = p.hygienization;
    if (!h) return;
    const steps = [
      h.preCutDone,
      h.focalizedClean,
      h.neutralSoap,
      h.whiteVinegar,
      h.naturalHerbs,
      h.sunDried,
      h.steamIroned,
    ].filter(Boolean).length;
    totalSteps += steps;
    if (h.focalizedClean && (h.neutralSoap || h.whiteVinegar || h.sunDried || h.steamIroned)) {
      hygienizedProducts += 1;
    }
  });

  return {
    repairedGarments,
    machinesServiced,
    reusedProductsStock,
    reusedProductsSold,
    preCutRegistered,
    hygienizedProducts,
    hygienizationPct: reusedList.length > 0 ? Math.round((hygienizedProducts / reusedList.length) * 100) : 0,
    naturalStepsAvg: reusedList.length > 0 ? Number((totalSteps / reusedList.length).toFixed(1)) : 0,
    coursesCount: courses.length,
    studentsCount: enrollments.length,
  };
}
