import { WorkOrderItem } from '../types/models';
import heroImg from '../assets/images/basta_lu_atelier_clean_1798650023368.jpg';
import cursoBasicoImg from '../assets/images/curso_costura_basica_1798650003297.jpg';
import cursoUpcyclingImg from '../assets/images/curso_upcycling_denim_1798650003114.jpg';
import tiendaTelasImg from '../assets/images/tienda_telas_accesorios_1798650002998.jpg';
import tiendaRecicladaImg from '../assets/images/tienda_ropa_reciclada_1798650003201.jpg';

export const ASSETS = {
  hero: heroImg,
  cursoBasico: cursoBasicoImg,
  cursoUpcycling: cursoUpcyclingImg,
  tiendaTelas: tiendaTelasImg,
  tiendaReciclada: tiendaRecicladaImg,
} as const;

export function getImageByKey(key: string): string {
  switch (key) {
    case 'cursoBasico':
      return ASSETS.cursoBasico;
    case 'cursoUpcycling':
      return ASSETS.cursoUpcycling;
    case 'tiendaTelas':
      return ASSETS.tiendaTelas;
    case 'tiendaReciclada':
      return ASSETS.tiendaReciclada;
    default:
      return ASSETS.hero;
  }
}

export function formatCLP(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(num);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isInvalidSentinelDate(raw: string | undefined | null): boolean {
  if (!raw) return true;
  const cleaned = raw.trim();
  if (!cleaned) return true;
  if (
    cleaned.startsWith('1900-01-00') ||
    cleaned.startsWith('1900-01-01') ||
    cleaned.startsWith('1899-12-30') ||
    cleaned.startsWith('1899-12-31') ||
    cleaned.includes('00/01/1900') ||
    cleaned.includes('01/01/1900') ||
    cleaned === '0'
  ) {
    return true;
  }
  return false;
}

export function normalizeDateInput(raw: string | undefined | null): string {
  if (isInvalidSentinelDate(raw)) return '';
  const cleaned = String(raw).trim();
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    const year = Number(cleaned.slice(0, 4));
    if (year < 2000) return '';
    return cleaned;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = Number(dmy[3]);
    if (year < 2000) return '';
    return `${year}-${month}-${day}`;
  }
  // DD/MM/YY or DD-MM-YY (Excel 2-digit year fallback)
  const dmy2 = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/);
  if (dmy2) {
    const dayNum = Number(dmy2[1]);
    const monthNum = Number(dmy2[2]);
    const year = 2000 + Number(dmy2[3]);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
  }
  return '';
}

export function formatDateCL(iso: string | undefined | null, emptyLabel = 'Por confirmar'): string {
  const normalized = normalizeDateInput(iso);
  if (!normalized) return emptyLabel;
  const [y, m, d] = normalized.split('-');
  return `${d}/${m}/${y}`;
}

export type DueUrgency = 'overdue' | 'today' | 'soon' | 'ok' | 'none';

export function getDueUrgency(dueDate: string, status: string): DueUrgency {
  if (status === 'Entregada' || status === 'Anulada') return 'none';
  const normalized = normalizeDateInput(dueDate);
  if (!normalized) return 'none';
  const today = todayISO();
  if (normalized < today) return 'overdue';
  if (normalized === today) return 'today';
  const [ty, tm, td] = today.split('-').map(Number);
  const [dy, dm, dd] = normalized.split('-').map(Number);
  const diffDays = Math.round(
    (new Date(dy, dm - 1, dd).getTime() - new Date(ty, tm - 1, td).getTime()) /
      (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 2) return 'soon';
  return 'ok';
}

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface NormalizedPhoneResult {
  normalized: string;
  valid: boolean;
  display: string;
  error?: string;
}

/**
 * Normaliza teléfonos chilenos a formato 569XXXXXXXX.
 * Permite códigos internacionales (+XX / 10 a 15 dígitos) con validación visual.
 */
export function normalizePhone(raw: string): NormalizedPhoneResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { normalized: '', valid: false, display: '', error: 'Falta teléfono' };
  }
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { normalized: '', valid: false, display: trimmed, error: 'Solo dígitos' };
  }

  // Chilean mobile formats:
  // 569XXXXXXXX (11 digits)
  if (/^569\d{8}$/.test(digits)) {
    return {
      normalized: digits,
      valid: true,
      display: `+56 9 ${digits.slice(3, 7)} ${digits.slice(7)}`,
    };
  }
  // 9XXXXXXXX (9 digits) -> prepend 56
  if (/^9\d{8}$/.test(digits)) {
    const norm = `56${digits}`;
    return {
      normalized: norm,
      valid: true,
      display: `+56 9 ${digits.slice(1, 5)} ${digits.slice(5)}`,
    };
  }
  // 09XXXXXXXX (10 digits) -> replace leading 0 with 56
  if (/^09\d{8}$/.test(digits)) {
    const norm = `56${digits.slice(1)}`;
    return {
      normalized: norm,
      valid: true,
      display: `+56 9 ${digits.slice(2, 6)} ${digits.slice(6)}`,
    };
  }
  // 8 digits local mobile missing leading 9
  if (/^\d{8}$/.test(digits) && !hasPlus) {
    return {
      normalized: `569${digits}`,
      valid: true,
      display: `+56 9 ${digits.slice(0, 4)} ${digits.slice(4)}`,
    };
  }
  // Other valid international format (e.g. +54..., +1..., +34...)
  if (digits.length >= 10 && digits.length <= 15 && (hasPlus || !digits.startsWith('56'))) {
    return {
      normalized: digits,
      valid: true,
      display: `+${digits}`,
    };
  }

  return {
    normalized: digits,
    valid: false,
    display: trimmed,
    error: 'Formato inválido (usa 569XXXXXXXX o +código internacional)',
  };
}

export function recalcWorkOrderItems(items: WorkOrderItem[], deposit: number) {
  const cleanItems = items.map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPrice = item.isQuotePending ? 0 : Math.max(0, Math.round(Number(item.unitPrice) || 0));
    const unitCost = Math.max(0, Math.round(Number(item.unitCost) || 0));
    return {
      ...item,
      quantity: qty,
      unitPrice,
      unitCost,
      subtotal: qty * unitPrice,
      costSubtotal: qty * unitCost,
    };
  });
  const totalAmount = cleanItems.reduce((acc, i) => acc + i.subtotal, 0);
  const totalCost = cleanItems.reduce((acc, i) => acc + i.costSubtotal, 0);
  const safeDeposit = Math.max(0, Math.round(Number(deposit) || 0));
  const balance = totalAmount - safeDeposit;
  const totalGarments = cleanItems.reduce((acc, i) => acc + i.quantity, 0);
  const readyGarments = cleanItems
    .filter((i) => i.isReady)
    .reduce((acc, i) => acc + i.quantity, 0);
  const hasUnquoted = cleanItems.some((i) => i.isQuotePending || i.unitPrice === 0);

  return {
    items: cleanItems,
    totalAmount,
    totalCost,
    balance,
    totalGarments,
    readyGarments,
    hasUnquoted,
  };
}

export function formatCode(prefix: string, num: number): string {
  return `${prefix}-${String(Math.max(1, Math.floor(num))).padStart(4, '0')}`;
}

export function generateShortId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isCurrentMonth(isoDate: string): boolean {
  const normalized = normalizeDateInput(isoDate);
  if (!normalized) return false;
  return normalized.slice(0, 7) === todayISO().slice(0, 7);
}

/**
 * Formatea un RUT chileno con separadores de miles y guión (ej: 123456789 -> 12.345.678-9).
 */
export function formatRUT(raw: string | undefined | null): string {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^0-9K]/g, '');
  if (!clean) return '';
  if (clean.length === 1) return clean;
  const body = clean.slice(0, -1).replace(/^0+(?=\d)/, '');
  const dv = clean.slice(-1);
  const withDots = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${withDots}-${dv}`;
}

export function cleanRUT(raw: string | undefined | null): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^0-9K]/g, '');
}

/**
 * Valida un RUT chileno con algoritmo Módulo 11.
 * Si está vacío retorna true (campo opcional).
 */
export function validateRUT(raw: string | undefined | null): { valid: boolean; formatted: string; error?: string } {
  const clean = cleanRUT(raw);
  if (!clean) return { valid: true, formatted: '' };
  if (clean.length < 7 || clean.length > 9) {
    return { valid: false, formatted: formatRUT(clean), error: 'RUT incompleto (ej: 12.345.678-9)' };
  }
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  if (!/^\d+$/.test(body)) {
    return { valid: false, formatted: formatRUT(clean), error: 'Cuerpo del RUT inválido' };
  }
  let sum = 0;
  let mul = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const mod = 11 - (sum % 11);
  const expectedDv = mod === 11 ? '0' : mod === 10 ? 'K' : String(mod);
  const formatted = formatRUT(clean);
  if (dv !== expectedDv) {
    return { valid: false, formatted, error: `Dígito verificador inválido (debería ser -${expectedDv})` };
  }
  return { valid: true, formatted };
}

/**
 * Formatea un número entero con separador de miles chileno (punto) sin símbolo moneda.
 */
export function formatNumberCL(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(num);
}

