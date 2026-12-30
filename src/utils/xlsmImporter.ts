import * as XLSX from 'xlsx';
import {
  Client,
  Course,
  HygienizationLog,
  ImportIssue,
  ImportSheetSummary,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductLine,
  ServiceAxis,
  TextileOriginSource,
  UnlinkReason,
  WorkOrder,
  WorkOrderItem,
} from '../types/models';
import {
  cleanRUT,
  formatRUT,
  generateShortId,
  normalizeDateInput,
  normalizeName,
  normalizePhone,
  todayISO,
} from './formatters';

export type SheetDetectedType = ImportSheetSummary['detectedType'];

export interface ParsedClientCandidate {
  tempId: string;
  sourceCode: string;
  rut: string;
  fullName: string;
  normalizedName: string;
  phoneRaw: string;
  phone: string;
  phoneValid: boolean;
  email: string;
  createdAtDate: string;
  notes: string;
  sheetName: string;
  rowNumber: number;
}

export interface ParsedOrderCandidate {
  sourceOtCode: string;
  clientId: string;
  clientName: string;
  clientRut: string;
  clientPhone: string;
  clientTempId?: string;
  assignedStaffName?: string;
  unlinkedReason: UnlinkReason | '';
  serviceAxis: ServiceAxis;
  machineInfo: string;
  entryDate: string;
  dueDate: string;
  noticeDate: string;
  deliveryDate: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  deposit: number;
  notes: string;
  sourceSheet: string;
  sourceRow: number;
  items: WorkOrderItem[];
}

export interface ParsedCourseCandidate {
  sourceCode: string;
  title: string;
  description: string;
  schedule: string;
  sessions: number;
  maxSeats: number;
  price: number;
  materialCost: number;
  instructorName: string;
  sheetName: string;
  rowNumber: number;
}

export interface ParsedProductCandidate {
  sku: string;
  name: string;
  line: ProductLine;
  category: string;
  description: string;
  stock: number;
  unit: string;
  cost: number;
  price: number;
  sizeOrMeasure: string;
  originSource: TextileOriginSource;
  cutDate: string;
  hygienization?: HygienizationLog;
  sheetName: string;
  rowNumber: number;
}

export interface SheetColumnOverrides {
  clientName?: number;
  clientLastName?: number;
  clientCode?: number;
  otCode?: number;
  rut?: number;
  phone?: number;
  email?: number;
  entryDate?: number;
  dueDate?: number;
  status?: number;
  paymentMethod?: number;
  deposit?: number;
  garment?: number;
  service?: number;
  qty?: number;
  desc?: number;
  price?: number;
  cost?: number;
  brand?: number;
}

export interface XlsmParseOverrides {
  sheetTypes?: Record<string, SheetDetectedType>;
  columns?: Record<string, SheetColumnOverrides>;
}

export interface SheetDiagnostic {
  sheetName: string;
  detectedType: SheetDetectedType;
  headerRow: number;
  headers: string[];
  sampleRows: string[][];
  mergesExpanded: number;
  totalRows: number;
  skippedRows: number;
  linkedRows: number;
  unlinkedRows: number;
  mappedColumns: Partial<Record<keyof SheetColumnOverrides, number>>;
}

export interface XlsmImportPlan {
  batchId: string;
  fileName: string;
  analyzedAtISO: string;
  totalRows: number;
  skippedTemplateRows: number;
  linkedCount: number;
  unlinkedCount: number;
  reasonCounts: Record<string, number>;
  sheetSummaries: ImportSheetSummary[];
  sheetDiagnostics: SheetDiagnostic[];
  issues: ImportIssue[];
  newClients: ParsedClientCandidate[];
  orders: ParsedOrderCandidate[];
  courses: ParsedCourseCandidate[];
  products: ParsedProductCandidate[];
}

// --- Normalization helpers ---
function normText(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normOtKey(raw: string): string {
  const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  const m = s.match(/(\d+)/);
  if (m && (s.includes('OT') || s.includes('ORD') || /^\d{1,6}$/.test(s))) {
    return `OT-${m[1].padStart(4, '0')}`;
  }
  return s;
}

function normCodeKey(raw: string): string {
  const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  const m = s.match(/CLI[-_ ]?(\d+)/);
  if (m) return `CLI-${m[1].padStart(4, '0')}`;
  return s;
}

function parseExcelDate(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (/^\d{4,5}(\.\d+)?$/.test(val)) {
    const serial = Number(val);
    if (serial <= 1) return '';
    const parsed = XLSX.SSF.parse_date_code(serial);
    if (parsed && parsed.y >= 2000 && parsed.y <= 2100) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
    return '';
  }
  return normalizeDateInput(val);
}

function parseClpNumber(raw: unknown): number {
  const s = String(raw ?? '').trim();
  if (!s || /#(VALUE|N\/A|REF|DIV|NAME)/i.test(s)) return 0;
  // Handle Chilean thousands separator (e.g. $14.500 or 14.500,00)
  const cleaned = s.replace(/\$/g, '').replace(/\s/g, '');
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;
  if (hasDot && hasComma) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    normalized = parts[parts.length - 1].length === 3 ? cleaned.replace(/\./g, '') : cleaned;
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  }
  normalized = normalized.replace(/[^\d.-]/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

function isPlaceholderClientName(raw: string): boolean {
  const n = normText(raw);
  if (!n) return false;
  return (
    n === 'cliente importado' ||
    n === 'sin cliente' ||
    n === 'sin cliente asignado' ||
    n === 'falta cliente' ||
    n === 'falta nombre' ||
    n === 'sin nombre' ||
    n === 'cliente' ||
    n === 's n' ||
    n === 'n a' ||
    n === 'na' ||
    n === 'ninguno' ||
    n === 'pendiente' ||
    n === 'no aplica' ||
    n === 'anonimo' ||
    n === 'varios' ||
    n === '0'
  );
}

function isFormulaNoiseToken(raw: string): boolean {
  const t = raw.trim();
  if (!t) return true;
  if (/#(VALUE|N\/A|REF|DIV|NAME|NUM)/i.test(t)) return true;
  const n = normText(t);
  return (
    !n ||
    n === 'falta cliente' ||
    n === 'sin cliente' ||
    n === 'sin telefono' ||
    n === 'falta telefono' ||
    n === 'pendiente' ||
    n === 'no aplica' ||
    n === 'n a' ||
    n === '0' ||
    n === 'false' ||
    n === 'verdadero' ||
    n === 'falso'
  );
}

function isLikelyPersonName(raw: string): boolean {
  const clean = raw.trim();
  if (!clean || clean.length < 2) return false;
  if (isPlaceholderClientName(clean)) return false;
  if (/#(VALUE|N\/A|REF|DIV|NAME|NUM)/i.test(clean)) return false;
  // Reject pure numbers, currencies, phone numbers, dates, booleans
  if (/^[\d.,\s$+\-/:()%]+$/.test(clean)) return false;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(clean)) return false;
  const n = normText(clean);
  if (!n || n.length < 2) return false;
  if (!/[a-z]/.test(n)) return false;
  const nonPersonTokens = new Set([
    'si', 'no', 'yes', 'true', 'false', 'ok', 'listo', 'lista', 'pendiente',
    'pagado', 'pagada', 'abono', 'efectivo', 'transferencia', 'tarjeta',
    'debito', 'credito', 'recibida', 'recibido', 'en proceso', 'entregada',
    'entregado', 'anulada', 'anulado', 'basta', 'ajuste', 'cierre',
    'zurcido', 'parche', 'confeccion', 'upcycling', 'reparacion', 'otro',
    'total', 'subtotal', 'resumen', 'general', 'todos', 'todas',
  ]);
  if (nonPersonTokens.has(n)) return false;
  return true;
}

function isExcelDateFormat(cell: XLSX.CellObject): boolean {
  if (cell.t !== 'n') return false;
  const serial = Number(cell.v);
  if (!Number.isFinite(serial) || serial < 36526 || serial > 73415) return false; // 2000..2100
  const fmt = String(cell.z ?? '').toLowerCase();
  const hasDateFmt =
    fmt &&
    /[dmy]/.test(fmt.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '')) &&
    !/[0#]/.test(fmt.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/[dmyhMs/:\-.,\s]/g, ''));
  if (hasDateFmt) return true;
  if (cell.w && /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(cell.w.trim())) return true;
  return false;
}

function excelSerialToISO(serial: number): string {
  const parsed = XLSX.SSF.parse_date_code(serial);
  if (parsed && parsed.y >= 2000 && parsed.y <= 2100) {
    return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  return '';
}

function isTruthyFlag(raw: string): boolean {
  const n = normText(raw);
  return ['si', 'yes', 'true', '1', 'x', 'ok', 'listo', 'hecho', 'aplicado', 'realizado'].includes(n);
}

// --- 1. Expand merged cells safely into a 2D string grid ---
function sheetToExpandedMatrix(ws: XLSX.WorkSheet): {
  matrix: string[][];
  mergesExpanded: number;
} {
  const ref = ws['!ref'];
  if (!ref) return { matrix: [], mergesExpanded: 0 };
  const range = XLSX.utils.decode_range(ref);
  const maxRows = Math.min(range.e.r - range.s.r + 1, 2500);
  const maxCols = Math.min(range.e.c - range.s.c + 1, 60);

  const matrix: string[][] = Array.from({ length: maxRows }, () =>
    Array.from({ length: maxCols }, () => '')
  );

  for (let r = 0; r < maxRows; r++) {
    for (let c = 0; c < maxCols; c++) {
      const addr = XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c });
      const cell = ws[addr];
      if (!cell) continue;
      if (cell.t === 'e') {
        matrix[r][c] = '';
        continue;
      }
      // Convert Excel numeric dates directly from serial to exact ISO (avoids US m/d/yy ambiguity)
      if (cell.t === 'n' && isExcelDateFormat(cell)) {
        const iso = excelSerialToISO(Number(cell.v));
        matrix[r][c] = iso;
        continue;
      }
      if (cell.t === 'd' && cell.v instanceof Date) {
        const d = cell.v;
        if (d.getFullYear() >= 2000 && d.getFullYear() <= 2100) {
          matrix[r][c] = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;
        }
        continue;
      }
      const val = cell.w !== undefined && cell.w !== '' ? cell.w : cell.v;
      matrix[r][c] = String(val ?? '').trim();
    }
  }

  let mergesExpanded = 0;
  const merges = ws['!merges'] || [];
  for (const m of merges) {
    const startR = m.s.r - range.s.r;
    const endR = Math.min(m.e.r - range.s.r, maxRows - 1);
    const startC = m.s.c - range.s.c;
    const endC = Math.min(m.e.c - range.s.c, maxCols - 1);
    if (startR < 0 || startC < 0 || startR >= maxRows || startC >= maxCols) continue;
    const topLeft = matrix[startR][startC];
    if (!topLeft) continue;
    for (let r = startR; r <= endR; r++) {
      for (let c = startC; c <= endC; c++) {
        if (r === startR && c === startC) continue;
        if (!matrix[r][c]) {
          matrix[r][c] = topLeft;
          mergesExpanded++;
        }
      }
    }
  }

  return { matrix, mergesExpanded };
}

// --- 2. Auto-detect real header row (handles title banners / empty top rows) ---
const HEADER_KEYWORDS = [
  'cliente', 'nombre', 'rut', 'run', 'telefono', 'whatsapp', 'fono', 'celular', 'correo', 'email',
  'ot', 'orden', 'nro', 'numero', 'codigo', 'id', 'folio',
  'prenda', 'equipo', 'maquina', 'servicio', 'trabajo', 'arreglo', 'detalle', 'descripcion',
  'cantidad', 'cant', 'precio', 'valor', 'subtotal', 'total', 'costo', 'abono', 'saldo',
  'fecha', 'ingreso', 'compromiso', 'entrega', 'estado', 'pago', 'observacion', 'notas',
  'curso', 'taller', 'horario', 'cupo', 'sesion', 'profesor', 'docente',
  'producto', 'sku', 'stock', 'origen', 'corte', 'higieniz', 'vinagre', 'jabon',
];

function detectHeaderRow(matrix: string[][]): number {
  let bestIdx = 0;
  let bestScore = -1;
  const scanLimit = Math.min(matrix.length, 20);
  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r];
    let nonEmpty = 0;
    let kwHits = 0;
    for (const cell of row) {
      const t = normText(cell);
      if (!t) continue;
      nonEmpty++;
      if (t.length <= 40 && HEADER_KEYWORDS.some((kw) => t.includes(kw))) {
        kwHits++;
      }
    }
    const score = kwHits * 3 + Math.min(nonEmpty, 12) * 0.4;
    if (nonEmpty >= 2 && score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }
  return bestIdx;
}

// --- 3. Smart column picking with word-boundary safety & negative exclusions ---
interface AliasRule {
  aliases: string[];
  exclude?: string[];
}

function matchesAliasWordSafe(headerNorm: string, aliasNorm: string): boolean {
  if (!headerNorm || !aliasNorm) return false;
  if (headerNorm === aliasNorm) return true;
  // Short aliases (<= 4 chars, e.g. "ot", "rut", "run", "cel", "id", "nro") MUST match whole token/word!
  if (aliasNorm.length <= 4) {
    const escaped = aliasNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(headerNorm);
  }
  return headerNorm.includes(aliasNorm);
}

function findColumnIndex(headers: string[], rule: AliasRule): number {
  const normHeaders = headers.map((h) => normText(h));
  const excluded = (rule.exclude || []).map((ex) => normText(ex));
  const isExcluded = (h: string) => excluded.some((ex) => matchesAliasWordSafe(h, ex));
  // Pass 1: exact match
  for (const alias of rule.aliases) {
    const a = normText(alias);
    const idx = normHeaders.findIndex((h) => h === a && !isExcluded(h));
    if (idx !== -1) return idx;
  }
  // Pass 2: word-safe match
  for (const alias of rule.aliases) {
    const a = normText(alias);
    if (a.length < 2) continue;
    const idx = normHeaders.findIndex((h) => matchesAliasWordSafe(h, a) && !isExcluded(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

const CLIENT_NAME_RULE: AliasRule = {
  aliases: [
    'nombre cliente',
    'cliente nombre',
    'nombre completo',
    'nombre y apellido',
    'razon social',
    'cliente',
    'titular',
    'contacto',
    'persona',
    'mandante',
    'alumna',
    'alumno',
    'solicitante',
    'dueno',
    'propietario',
    'full name',
    'client',
    'nombre',
  ],
  exclude: [
    'producto', 'curso', 'taller', 'prenda', 'servicio', 'trabajo',
    'maquina', 'equipo', 'vendedor', 'profesor', 'docente', 'responsable',
    'tecnico', 'costurera', 'encargado', 'archivo', 'hoja', 'color', 'tela',
    'apellido', 'id', 'codigo', 'cod', 'rut', 'run', 'fono', 'telefono', 'correo',
  ],
};

const CLIENT_LASTNAME_RULE: AliasRule = {
  aliases: ['apellidos', 'apellido', 'apellido paterno', 'last name'],
  exclude: ['vendedor', 'profesor', 'tecnico', 'docente'],
};

const CLIENT_CODE_RULE: AliasRule = {
  aliases: ['id cliente', 'cod cliente', 'codigo cliente', 'cli id', 'nro cliente', 'numero cliente', 'id cli'],
};

const OT_CODE_RULE: AliasRule = {
  aliases: [
    'n ot', 'no ot', 'nro ot', 'numero ot', 'folio ot', 'codigo ot', 'cod ot', 'id ot',
    'orden de trabajo', 'n orden', 'nro orden', 'numero orden', 'id orden',
    'orden', 'folio', 'ot', 'ticket',
  ],
  exclude: [
    'fecha', 'estado', 'total', 'subtotal', 'costo', 'nota', 'notas', 'tipo',
    'cliente', 'precio', 'valor', 'cantidad', 'cant', 'monto', 'pago', 'abono', 'saldo',
  ],
};

const RUT_RULE: AliasRule = {
  aliases: ['rut cliente', 'run cliente', 'rut', 'run', 'dni', 'identificacion'],
  exclude: ['vendedor', 'profesor', 'tecnico', 'equipo', 'bruto'],
};

const PHONE_RULE: AliasRule = {
  aliases: ['whatsapp 569xxxxxxxx', 'telefono normalizado', 'whatsapp', 'telefono cliente', 'telefono', 'celular', 'cel', 'fono', 'movil', 'phone', 'tel', 'wsp'],
  exclude: ['vendedor', 'profesor', 'tecnico', 'empresa', 'texto', 'url', 'estado', 'vista previa', 'recepcion', 'trabajo listo', 'recordatorio', 'orden lista', 'mensaje', 'link'],
};

const EMAIL_RULE: AliasRule = {
  aliases: ['correo electronico', 'correo cliente', 'correo', 'email', 'e mail', 'mail'],
};

const GARMENT_RULE: AliasRule = {
  aliases: ['prenda equipo', 'tipo prenda', 'prenda', 'equipo', 'categoria'],
  exclude: ['n prendas', 'no prendas', 'nro prendas', 'numero prendas', 'cant prendas', 'cantidad prendas', 'total prendas', 'prendas listas', 'estado prenda', 'n° prendas'],
};

const SERVICE_RULE: AliasRule = {
  aliases: ['trabajo', 'servicio', 'arreglo', 'reparacion', 'accion'],
  exclude: ['whatsapp', 'texto', 'url', 'vista previa', 'estado', 'tipo servicio', 'link'],
};

const SERVICE_AXIS_RULE: AliasRule = {
  aliases: ['tipo servicio', 'eje', 'linea servicio', 'area'],
};

const STAFF_RULE: AliasRule = {
  aliases: ['responsable', 'tecnico', 'costurera', 'asignado', 'vendedor', 'profesor', 'encargado'],
};

const DESC_RULE: AliasRule = {
  aliases: ['detalle observaciones', 'detalle tecnico', 'detalle consolidado', 'descripcion', 'detalle', 'falla', 'diagnostico'],
  exclude: ['whatsapp', 'url', 'vista previa', 'texto'],
};

function hasWord(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(?:^|\\s)${w}(?:$|\\s)`).test(text));
}

function classifySheet(sheetName: string, headers: string[]): SheetDetectedType {
  const sn = normText(sheetName);
  const hs = headers.map((h) => normText(h)).join(' | ');

  // Skip clear non-transactional / dashboard / menu / reference sheets
  if (
    hasWord(sn, [
      'inicio', 'menu', 'portada', 'dashboard', 'panel', 'indicadores',
      'graficos', 'grafico', 'kpi', 'kpis', 'config', 'configuracion',
      'parametros', 'instrucciones', 'ayuda', 'listas', 'tarifas', 'tarifario',
      'precios', 'catalogo', 'resumen',
    ])
  ) {
    return 'desconocida';
  }

  if (
    sn.includes('client') ||
    hasWord(sn, ['crm', 'contactos', 'contacto', 'maestro', 'alumnas', 'alumnos', 'directorio'])
  ) {
    return 'clientes';
  }
  if (sn.includes('curso') || sn.includes('capacit') || sn.includes('clase') || sn.includes('educac')) {
    return 'cursos';
  }
  if (sn.includes('maquin') || sn.includes('serv tec') || sn.includes('tecnic')) {
    return 'maquinas';
  }
  if (
    sn.includes('product') ||
    sn.includes('tienda') ||
    sn.includes('invent') ||
    sn.includes('reutiliz') ||
    sn.includes('recicla') ||
    hasWord(sn, ['stock', 'telas', 'tela', 'insumos', 'bodega'])
  ) {
    return 'productos';
  }
  if (sn.includes('prenda') || sn.includes('detalle') || hasWord(sn, ['item', 'items', 'lineas'])) {
    return 'prendas';
  }
  if (
    sn.includes('orden') ||
    hasWord(sn, ['ot', 'ots', 'trabajo', 'trabajos', 'reparacion', 'reparaciones', 'arreglos', 'pedidos', 'pedido', 'taller', 'registro', 'ingresos'])
  ) {
    return 'ordenes';
  }

  // Fallback by header composition
  const hasOt = findColumnIndex(headers, OT_CODE_RULE) !== -1;
  const hasGarment = /\b(prenda|servicio|arreglo|basta|cierre)\b/.test(hs);
  const hasMachine = /\b(maquina|modelo|marca|serie)\b/.test(hs);
  const hasCourse = /\b(curso|horario|cupo|cupos|sesion|sesiones)\b/.test(hs);
  const hasProduct = /\b(sku|stock|producto|tela|reutiliz)\b/.test(hs);
  const hasClient = findColumnIndex(headers, CLIENT_NAME_RULE) !== -1;

  if (hasCourse) return 'cursos';
  if (hasProduct && !hasOt) return 'productos';
  if (hasMachine && hasOt) return 'maquinas';
  if (hasOt && hasGarment) return 'prendas';
  if (hasOt) return 'ordenes';
  if (hasClient) return 'clientes';
  return 'desconocida';
}

function classifyServiceAxis(
  sheetType: SheetDetectedType,
  garment: string,
  service: string,
  desc: string
): ServiceAxis {
  const blob = normText(`${garment} ${service} ${desc}`);
  if (
    sheetType === 'maquinas' ||
    blob.includes('maquina') ||
    blob.includes('singer') ||
    blob.includes('brother') ||
    blob.includes('janome') ||
    blob.includes('overlock') ||
    blob.includes('bobina') ||
    blob.includes('tension') ||
    blob.includes('mantencion')
  ) {
    return 'maquinas';
  }
  if (
    sheetType === 'cursos' ||
    blob.includes('curso') ||
    blob.includes('capacitacion') ||
    blob.includes('clase') ||
    blob.includes('taller educativo')
  ) {
    return 'educacion';
  }
  if (
    sheetType === 'productos' ||
    blob.includes('scrunchie') ||
    blob.includes('totebag') ||
    blob.includes('tote bag') ||
    blob.includes('bolsa reutilizable') ||
    blob.includes('reutiliz') ||
    blob.includes('reciclad') ||
    blob.includes('upcycling')
  ) {
    return 'reutilizados';
  }
  return 'reparacion';
}

function parseOrderStatus(raw: string): OrderStatus {
  const n = normText(raw);
  if (n.includes('anul')) return 'Anulada';
  if (n.includes('entreg') || n.includes('retirad') || n.includes('cerrad') || n.includes('complet')) {
    return 'Entregada';
  }
  if (n.includes('lista') || n.includes('terminad') || n.includes('finaliz')) {
    return 'Lista para retiro';
  }
  if (n.includes('proces') || n.includes('taller') || n.includes('curso')) {
    return 'En proceso';
  }
  return 'Recibida';
}

function parsePaymentMethod(raw: string): PaymentMethod {
  const n = normText(raw);
  if (n.includes('efect') || n.includes('cash')) return 'Efectivo';
  if (n.includes('transf') || n.includes('depo')) return 'Transferencia';
  if (n.includes('tarj') || n.includes('debito') || n.includes('credito') || n.includes('redcompra')) {
    return 'Tarjeta';
  }
  return 'Pendiente';
}

function parseOriginSource(raw: string): TextileOriginSource {
  const n = normText(raw);
  if (n.includes('feria')) return 'feria';
  if (n.includes('americ') || n.includes('fardo') || n.includes('vintage')) return 'ropa_americana';
  if (n.includes('donac')) return 'donacion';
  if (n.includes('descart') || n.includes('retazo') || n.includes('taller')) return 'descarte_taller';
  return 'nuevo';
}

interface ParsedSheetTable {
  sheetName: string;
  detectedType: SheetDetectedType;
  headerRowIdx: number;
  headers: string[];
  rows: { rowNumber: number; cells: string[] }[];
  mergesExpanded: number;
}

interface ClientIdentity {
  id: string; // existing Firestore clientId or ''
  tempId?: string; // new client tempId
  code: string;
  fullName: string;
  normalizedName: string;
  rutClean: string;
  rutFormatted: string;
  phone: string;
  email: string;
}

/**
 * Integral multi-sheet .xlsm / .xlsx / .xls / .csv parser and auditor for BASTA LU.
 * - Expands merged cells across headers and grouped rows.
 * - Detects real header row automatically (skipping title banners/empty rows).
 * - Cross-links ALL sheets by OT code, client code, RUT, phone, email, and normalized name.
 * - NEVER forces "Cliente importado" — leaves unresolved orders unlinked and records exact reason.
 */
export function parseIntegralWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  existingClients: Client[],
  existingOrders: WorkOrder[],
  existingProducts: Product[] = [],
  overrides: XlsmParseOverrides = {}
): XlsmImportPlan {
  const batchId = generateShortId('imp');
  const wb = XLSX.read(buffer, { type: 'array', bookVBA: false, cellDates: false });

  const tables: ParsedSheetTable[] = [];
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const { matrix, mergesExpanded } = sheetToExpandedMatrix(ws);
    if (matrix.length === 0) continue;
    const headerRowIdx = detectHeaderRow(matrix);
    const headers = matrix[headerRowIdx].map((h, i) => h || `Col_${i + 1}`);
    const rows: { rowNumber: number; cells: string[] }[] = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const cells = matrix[r];
      const hasAnyContent = cells.some((c) => c && c.trim() !== '');
      if (!hasAnyContent) continue;
      rows.push({ rowNumber: r + 1, cells });
    }
    const autoType = classifySheet(sheetName, headers);
    const detectedType = overrides.sheetTypes?.[sheetName] ?? autoType;
    tables.push({
      sheetName,
      detectedType,
      headerRowIdx: headerRowIdx + 1,
      headers,
      rows,
      mergesExpanded,
    });
  }

  const sheetDiagnosticsMap = new Map<string, SheetDiagnostic>();
  const resolveCol = (
    tbl: ParsedSheetTable,
    key: keyof SheetColumnOverrides,
    rule: AliasRule
  ): number => {
    const ov = overrides.columns?.[tbl.sheetName]?.[key];
    if (typeof ov === 'number' && ov >= -1 && ov < tbl.headers.length) return ov;
    return findColumnIndex(tbl.headers, rule);
  };
  const joinFullName = (cells: string[], idxName: number, idxLastName: number): string => {
    const first = idxName >= 0 && idxName < cells.length ? String(cells[idxName] ?? '').trim() : '';
    const last =
      idxLastName >= 0 && idxLastName !== idxName && idxLastName < cells.length
        ? String(cells[idxLastName] ?? '').trim()
        : '';
    return [first, last].filter(Boolean).join(' ').trim();
  };

  // --- Phase 1: Build master Client Identity registry (existing CRM + client sheets) ---
  const identities: ClientIdentity[] = [];
  const byId = new Map<string, ClientIdentity>();
  const byCode = new Map<string, ClientIdentity[]>();
  const byRut = new Map<string, ClientIdentity[]>();
  const byPhone = new Map<string, ClientIdentity[]>();
  const byEmail = new Map<string, ClientIdentity[]>();
  const byName = new Map<string, ClientIdentity[]>();

  const pushMap = (map: Map<string, ClientIdentity[]>, key: string, item: ClientIdentity) => {
    if (!key) return;
    const list = map.get(key) || [];
    if (!list.some((x) => x.fullName === item.fullName && x.rutClean === item.rutClean && x.id === item.id)) {
      list.push(item);
      map.set(key, list);
    }
  };

  const registerIdentity = (item: ClientIdentity) => {
    identities.push(item);
    if (item.id) byId.set(item.id, item);
    if (item.code) pushMap(byCode, normCodeKey(item.code), item);
    if (item.rutClean.length >= 7) pushMap(byRut, item.rutClean, item);
    if (item.phone.length >= 8) {
      pushMap(byPhone, item.phone, item);
      pushMap(byPhone, item.phone.slice(-8), item);
    }
    if (item.email) pushMap(byEmail, item.email.toLowerCase(), item);
    if (item.normalizedName.length >= 2) pushMap(byName, item.normalizedName, item);
  };

  existingClients.forEach((c) => {
    registerIdentity({
      id: c.id,
      code: c.code,
      fullName: c.fullName,
      normalizedName: c.normalizedName || normalizeName(c.fullName),
      rutClean: cleanRUT(c.rut || ''),
      rutFormatted: formatRUT(c.rut || ''),
      phone: c.phone || '',
      email: (c.email || '').toLowerCase(),
    });
  });

  // Keep workbook OT->Client identities SEPARATE from existing Firestore orders so prior imports NEVER cause false duplicates!
  const workbookOtToIdentity = new Map<string, ClientIdentity[]>();
  const crmOtToIdentity = new Map<string, ClientIdentity[]>();
  existingOrders.forEach((o) => {
    if (!o.clientId || !o.clientName) return;
    const existing = byId.get(o.clientId);
    if (existing && o.code) {
      pushMap(crmOtToIdentity, normOtKey(o.code), existing);
    }
  });

  const newClients: ParsedClientCandidate[] = [];

  const getCell = (cells: string[], idx: number): string =>
    idx >= 0 && idx < cells.length ? String(cells[idx] ?? '').trim() : '';

  const findOrCreateIdentity = (input: {
    sourceCode: string;
    rut: string;
    fullName: string;
    phoneRaw: string;
    email: string;
    createdAtDate: string;
    notes: string;
    sheetName: string;
    rowNumber: number;
  }): ClientIdentity | null => {
    const cleanName = input.fullName.trim();
    if (!isLikelyPersonName(cleanName)) return null;
    const normN = normalizeName(cleanName);
    const rutC = cleanRUT(input.rut);
    const normP = normalizePhone(input.phoneRaw);
    const emailL = input.email.trim().toLowerCase();

    // Check existing identity
    const match =
      (rutC.length >= 7 ? byRut.get(rutC)?.[0] : undefined) ||
      (input.sourceCode ? byCode.get(normCodeKey(input.sourceCode))?.[0] : undefined) ||
      byName.get(normN)?.[0] ||
      (normP.valid && normP.normalized ? byPhone.get(normP.normalized.slice(-8))?.[0] : undefined) ||
      (emailL ? byEmail.get(emailL)?.[0] : undefined);

    if (match) return match;

    const tempId = generateShortId('newcli');
    const cand: ParsedClientCandidate = {
      tempId,
      sourceCode: input.sourceCode,
      rut: formatRUT(input.rut),
      fullName: cleanName,
      normalizedName: normN,
      phoneRaw: input.phoneRaw,
      phone: normP.valid ? normP.normalized : normP.normalized || '',
      phoneValid: normP.valid,
      email: emailL,
      createdAtDate: input.createdAtDate || todayISO(),
      notes: input.notes,
      sheetName: input.sheetName,
      rowNumber: input.rowNumber,
    };
    newClients.push(cand);

    const ident: ClientIdentity = {
      id: '',
      tempId,
      code: input.sourceCode,
      fullName: cand.fullName,
      normalizedName: cand.normalizedName,
      rutClean: rutC,
      rutFormatted: cand.rut,
      phone: cand.phone,
      email: cand.email,
    };
    registerIdentity(ident);
    return ident;
  };

  // --- Phase 2: Ingest explicit 'clientes' sheets first, and pre-index OT -> Client hints across ALL sheets ---
  const sheetSummaries: ImportSheetSummary[] = [];
  const issues: ImportIssue[] = [];
  const reasonCounts: Record<string, number> = {};
  let totalRows = 0;
  let skippedTemplateRows = 0;
  let linkedCount = 0;
  let unlinkedCount = 0;

  const recordIssue = (issue: ImportIssue) => {
    reasonCounts[issue.reason] = (reasonCounts[issue.reason] || 0) + 1;
    if (issues.length < 100) {
      issues.push(issue);
    }
  };

  const clientSheetMap = new Map<string, ImportSheetSummary>();

  for (const tbl of tables.filter((t) => t.detectedType === 'clientes')) {
    const idxName = resolveCol(tbl, 'clientName', CLIENT_NAME_RULE);
    const idxLastName = resolveCol(tbl, 'clientLastName', CLIENT_LASTNAME_RULE);
    const idxCode = resolveCol(tbl, 'clientCode', CLIENT_CODE_RULE);
    const idxRut = resolveCol(tbl, 'rut', RUT_RULE);
    const idxPhone = resolveCol(tbl, 'phone', PHONE_RULE);
    const idxEmail = resolveCol(tbl, 'email', EMAIL_RULE);
    const idxDate = resolveCol(tbl, 'entryDate', { aliases: ['fecha alta', 'fecha registro', 'fecha'] });
    const idxNotes = findColumnIndex(tbl.headers, { aliases: ['notas', 'observaciones', 'comentarios'] });

    let linked = 0;
    let unlinked = 0;
    for (const row of tbl.rows) {
      totalRows++;
      const rawName = joinFullName(row.cells, idxName, idxLastName);
      const rawCode = getCell(row.cells, idxCode);
      const rawRut = getCell(row.cells, idxRut);
      const rawPhone = getCell(row.cells, idxPhone);
      const rawEmail = getCell(row.cells, idxEmail);
      const ident = findOrCreateIdentity({
        sourceCode: rawCode,
        rut: rawRut,
        fullName: rawName,
        phoneRaw: rawPhone,
        email: rawEmail,
        createdAtDate: parseExcelDate(getCell(row.cells, idxDate)) || todayISO(),
        notes: getCell(row.cells, idxNotes),
        sheetName: tbl.sheetName,
        rowNumber: row.rowNumber,
      });
      if (ident) {
        linked++;
        linkedCount++;
      } else {
        unlinked++;
        unlinkedCount++;
        const reason: UnlinkReason =
          idxName === -1
            ? 'columna_ausente'
            : isPlaceholderClientName(rawName)
            ? 'valor_generico_omitido'
            : 'celda_vacia';
        recordIssue({
          sheetName: tbl.sheetName,
          rowNumber: row.rowNumber,
          otCode: '',
          reason,
          detail:
            reason === 'columna_ausente'
              ? 'No se detectó columna de nombre de cliente en esta hoja.'
              : reason === 'valor_generico_omitido'
              ? `Se omitió valor genérico "${rawName}".`
              : rawName
              ? `Valor "${rawName}" no corresponde a un nombre de cliente válido.`
              : 'La fila no tiene nombre de cliente.',
          rawSnippet: row.cells.filter(Boolean).slice(0, 4).join(' | ').slice(0, 120),
        });
      }
    }

    const summary: ImportSheetSummary = {
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      totalRows: tbl.rows.length,
      linkedRows: linked,
      unlinkedRows: unlinked,
      mergedCellsExpanded: tbl.mergesExpanded,
    };
    clientSheetMap.set(tbl.sheetName, summary);
    sheetSummaries.push(summary);
    sheetDiagnosticsMap.set(tbl.sheetName, {
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      headers: tbl.headers,
      sampleRows: tbl.rows.slice(0, 3).map((r) => r.cells),
      mergesExpanded: tbl.mergesExpanded,
      totalRows: tbl.rows.length,
      skippedRows: 0,
      linkedRows: linked,
      unlinkedRows: unlinked,
      mappedColumns: {
        clientName: idxName,
        clientLastName: idxLastName,
        clientCode: idxCode,
        rut: idxRut,
        phone: idxPhone,
        email: idxEmail,
        entryDate: idxDate,
      },
    });
  }

  // Pre-scan ALL order / garment / machine sheets to build cross-sheet OT -> Client identity index (workbook-first!)
  for (const tbl of tables) {
    if (!['ordenes', 'prendas', 'maquinas'].includes(tbl.detectedType)) continue;
    const idxOt = resolveCol(tbl, 'otCode', OT_CODE_RULE);
    const idxName = resolveCol(tbl, 'clientName', CLIENT_NAME_RULE);
    const idxLastName = resolveCol(tbl, 'clientLastName', CLIENT_LASTNAME_RULE);
    const idxCode = resolveCol(tbl, 'clientCode', CLIENT_CODE_RULE);
    const idxRut = resolveCol(tbl, 'rut', RUT_RULE);
    const idxPhone = resolveCol(tbl, 'phone', PHONE_RULE);
    const idxEmail = resolveCol(tbl, 'email', EMAIL_RULE);

    for (const row of tbl.rows) {
      const otKey = normOtKey(getCell(row.cells, idxOt));
      if (!otKey) continue;
      const rawName = joinFullName(row.cells, idxName, idxLastName);
      const rawCode = getCell(row.cells, idxCode);
      const rawRut = getCell(row.cells, idxRut);
      const rawPhone = getCell(row.cells, idxPhone);
      const rawEmail = getCell(row.cells, idxEmail);

      let ident: ClientIdentity | null = null;
      if (isLikelyPersonName(rawName)) {
        ident = findOrCreateIdentity({
          sourceCode: rawCode,
          rut: rawRut,
          fullName: rawName,
          phoneRaw: rawPhone,
          email: rawEmail,
          createdAtDate: todayISO(),
          notes: `Detectado en hoja ${tbl.sheetName}`,
          sheetName: tbl.sheetName,
          rowNumber: row.rowNumber,
        });
      } else {
        // Even if Name is blank in this row, try resolving via ID Cliente / RUT / Phone / Email
        const codeK = normCodeKey(rawCode);
        const rutC = cleanRUT(rawRut);
        const normP = normalizePhone(rawPhone);
        const emailL = rawEmail.trim().toLowerCase();
        ident =
          (codeK ? byCode.get(codeK)?.[0] : undefined) ||
          (rutC.length >= 7 ? byRut.get(rutC)?.[0] : undefined) ||
          (normP.valid && normP.normalized ? byPhone.get(normP.normalized.slice(-8))?.[0] : undefined) ||
          (emailL ? byEmail.get(emailL)?.[0] : undefined) ||
          null;
      }
      if (ident) {
        pushMap(workbookOtToIdentity, otKey, ident);
      }
    }
  }

  // Helper: Resolve client for ANY transactional row without ever forcing "Cliente importado"
  const resolveRowClient = (params: {
    otKey: string;
    rawName: string;
    rawCode: string;
    rawRut: string;
    rawPhone: string;
    rawEmail: string;
    hasNameCol: boolean;
    sheetType: SheetDetectedType;
  }): { identity: ClientIdentity | null; reason: UnlinkReason | ''; detail: string } => {
    const cleanName = params.rawName.trim();
    const rutC = cleanRUT(params.rawRut);
    const normP = normalizePhone(params.rawPhone);
    const emailL = params.rawEmail.trim().toLowerCase();
    const codeK = normCodeKey(params.rawCode);

    // 1. Direct valid name in row
    if (cleanName && cleanName.length >= 2 && !isPlaceholderClientName(cleanName)) {
      const normN = normalizeName(cleanName);
      const nameMatches = byName.get(normN) || [];
      if (nameMatches.length === 1) {
        return { identity: nameMatches[0], reason: '', detail: '' };
      }
      if (nameMatches.length > 1) {
        // Narrow by RUT/phone/email
        const narrowed = nameMatches.find(
          (m) =>
            (rutC.length >= 7 && m.rutClean === rutC) ||
            (normP.valid && m.phone && m.phone.endsWith(normP.normalized.slice(-8))) ||
            (emailL && m.email === emailL)
        );
        if (narrowed) return { identity: narrowed, reason: '', detail: '' };
        return {
          identity: null,
          reason: 'ambiguedad_duplicado',
          detail: `Existen ${nameMatches.length} clientes con el nombre "${cleanName}" y no hay RUT/teléfono para desempatar.`,
        };
      }
    }

    // 2. Cross-sheet link by OT code — WORKBOOK takes strict priority over existing Firestore orders!
    if (params.otKey) {
      const wbHits = workbookOtToIdentity.get(params.otKey) || [];
      if (wbHits.length === 1) return { identity: wbHits[0], reason: '', detail: '' };
      if (wbHits.length > 1) {
        return {
          identity: null,
          reason: 'ambiguedad_duplicado',
          detail: `La orden ${params.otKey} está asociada a ${wbHits.length} clientes distintos dentro del archivo Excel.`,
        };
      }
      const crmHits = crmOtToIdentity.get(params.otKey) || [];
      if (crmHits.length === 1) return { identity: crmHits[0], reason: '', detail: '' };
      if (crmHits.length > 1) {
        return {
          identity: null,
          reason: 'ambiguedad_duplicado',
          detail: `La orden ${params.otKey} coincide con ${crmHits.length} clientes distintos en el CRM.`,
        };
      }
    }

    // 3. Cross-sheet / CRM link by client code, RUT, phone, email
    const checkUnique = (
      hits: ClientIdentity[] | undefined,
      label: string
    ): { identity: ClientIdentity | null; ambiguous: boolean } => {
      if (!hits || hits.length === 0) return { identity: null, ambiguous: false };
      if (hits.length === 1) return { identity: hits[0], ambiguous: false };
      return { identity: null, ambiguous: true };
    };

    const byKeyChecks: { hits?: ClientIdentity[]; label: string }[] = [
      { hits: codeK ? byCode.get(codeK) : undefined, label: `código ${params.rawCode}` },
      { hits: rutC.length >= 7 ? byRut.get(rutC) : undefined, label: `RUT ${formatRUT(rutC)}` },
      {
        hits: normP.valid && normP.normalized ? byPhone.get(normP.normalized.slice(-8)) : undefined,
        label: `teléfono ${params.rawPhone}`,
      },
      { hits: emailL ? byEmail.get(emailL) : undefined, label: `correo ${params.rawEmail}` },
    ];

    for (const chk of byKeyChecks) {
      const res = checkUnique(chk.hits, chk.label);
      if (res.identity) return { identity: res.identity, reason: '', detail: '' };
      if (res.ambiguous) {
        return {
          identity: null,
          reason: 'ambiguedad_duplicado',
          detail: `Múltiples clientes coinciden por ${chk.label}.`,
        };
      }
    }

    // 4. Explain EXACT failure reason — never invent "Cliente importado"
    if (isPlaceholderClientName(cleanName)) {
      return {
        identity: null,
        reason: 'valor_generico_omitido',
        detail: `Se encontró valor genérico "${cleanName}" sin vínculo real en el maestro.`,
      };
    }
    if (params.rawCode || rutC.length >= 7 || normP.valid || emailL) {
      return {
        identity: null,
        reason: 'sin_coincidencia_maestro',
        detail: `Referencia (${[params.rawCode, formatRUT(rutC), params.rawPhone, params.rawEmail]
          .filter(Boolean)
          .join(', ')}) sin coincidencia en el maestro de clientes.`,
      };
    }
    if (params.otKey && params.sheetType === 'prendas') {
      return {
        identity: null,
        reason: 'ot_sin_vinculo',
        detail: `La prenda referencia ${params.otKey}, pero ninguna hoja ni el CRM vinculan un cliente a esa OT.`,
      };
    }
    if (!params.hasNameCol) {
      return {
        identity: null,
        reason: 'columna_ausente',
        detail: 'La hoja no contiene columna de cliente ni llave de cruce con otra hoja.',
      };
    }
    return {
      identity: null,
      reason: 'celda_vacia',
      detail: 'La celda de cliente está vacía y no se encontró vínculo en otras hojas.',
    };
  };

  // --- Phase 3: Aggregate orders + garments + machine repairs ---
  const orderMap = new Map<string, ParsedOrderCandidate>();
  const orders: ParsedOrderCandidate[] = [];

  const placeholderOrderIds = new Set<string>();

  for (const tbl of tables.filter((t) => ['ordenes', 'prendas', 'maquinas'].includes(t.detectedType))) {
    const idxOt = resolveCol(tbl, 'otCode', OT_CODE_RULE);
    const idxName = resolveCol(tbl, 'clientName', CLIENT_NAME_RULE);
    const idxLastName = resolveCol(tbl, 'clientLastName', CLIENT_LASTNAME_RULE);
    const idxCode = resolveCol(tbl, 'clientCode', CLIENT_CODE_RULE);
    const idxRut = resolveCol(tbl, 'rut', RUT_RULE);
    const idxPhone = resolveCol(tbl, 'phone', PHONE_RULE);
    const idxEmail = resolveCol(tbl, 'email', EMAIL_RULE);
    const idxEntry = resolveCol(tbl, 'entryDate', { aliases: ['fecha ingreso', 'ingreso', 'recepcion', 'fecha'] });
    const idxDue = resolveCol(tbl, 'dueDate', { aliases: ['fecha compromiso', 'compromiso', 'entrega estimada', 'vencimiento'] });
    const idxNotice = findColumnIndex(tbl.headers, { aliases: ['fecha aviso', 'aviso'] });
    const idxDelivery = findColumnIndex(tbl.headers, { aliases: ['fecha entrega', 'entregado el'] });
    const idxStatus = resolveCol(tbl, 'status', { aliases: ['estado ot', 'estado prenda', 'estado', 'status'], exclude: ['whatsapp'] });
    const idxPay = resolveCol(tbl, 'paymentMethod', { aliases: ['forma pago', 'medio pago', 'metodo pago', 'pago'] });
    const idxDeposit = resolveCol(tbl, 'deposit', { aliases: ['abono', 'adelanto', 'anticipo', 'senia'] });
    const idxNotes = findColumnIndex(tbl.headers, { aliases: ['observaciones', 'notas', 'comentarios'], exclude: ['whatsapp'] });
    const idxGarment = resolveCol(tbl, 'garment', GARMENT_RULE);
    const idxService = resolveCol(tbl, 'service', SERVICE_RULE);
    const idxAxisCol = findColumnIndex(tbl.headers, SERVICE_AXIS_RULE);
    const idxStaffCol = findColumnIndex(tbl.headers, STAFF_RULE);
    const idxQty = resolveCol(tbl, 'qty', { aliases: ['cantidad', 'cant', 'qty', 'unidades'], exclude: ['precio', 'valor', 'total', 'listas'] });
    const idxDesc = resolveCol(tbl, 'desc', DESC_RULE);
    const idxPrice = resolveCol(tbl, 'price', {
      aliases: ['precio unitario', 'valor unitario', 'precio', 'subtotal', 'valor total', 'total ot', 'total', 'valor'],
      exclude: ['prendas', 'cantidad', 'cant', 'items', 'dias', 'costo'],
    });
    const idxCost = resolveCol(tbl, 'cost', { aliases: ['costo unitario', 'costo', 'insumos', 'repuesto'] });
    const idxBrand = resolveCol(tbl, 'brand', { aliases: ['marca', 'modelo', 'serie', 'maquina'] });

    let linked = 0;
    let unlinked = 0;
    let skipped = 0;

    for (const row of tbl.rows) {
      const rawOt = getCell(row.cells, idxOt);
      const otKey = normOtKey(rawOt);
      const rawName = joinFullName(row.cells, idxName, idxLastName);
      const rawCode = getCell(row.cells, idxCode);
      const rawRut = getCell(row.cells, idxRut);
      const rawPhone = getCell(row.cells, idxPhone);
      const rawEmail = getCell(row.cells, idxEmail);
      const rawGarmentCell = getCell(row.cells, idxGarment);
      const rawServiceCell = getCell(row.cells, idxService);
      const rawAxisCell = getCell(row.cells, idxAxisCol);
      const desc = getCell(row.cells, idxDesc);
      const brandInfo = getCell(row.cells, idxBrand);
      const price = parseClpNumber(getCell(row.cells, idxPrice));
      const notes = getCell(row.cells, idxNotes);

      // Skip blank Excel/Sheets template rows that only contain formulas like "FALTA CLIENTE"
      const hasRealIdentity =
        Boolean(otKey) ||
        isLikelyPersonName(rawName) ||
        (!isFormulaNoiseToken(rawCode) && Boolean(rawCode)) ||
        cleanRUT(rawRut).length >= 7 ||
        normalizePhone(rawPhone).valid;
      const hasRealWork =
        !isFormulaNoiseToken(rawGarmentCell) ||
        !isFormulaNoiseToken(rawServiceCell) ||
        !isFormulaNoiseToken(desc) ||
        !isFormulaNoiseToken(brandInfo) ||
        price > 0 ||
        !isFormulaNoiseToken(notes);

      if (!hasRealIdentity && !hasRealWork) {
        skipped++;
        skippedTemplateRows++;
        continue;
      }
      // In Detalle_Prendas, rows without OT and without garment/service/price are also empty template rows
      if (tbl.detectedType === 'prendas' && !otKey && !hasRealWork) {
        skipped++;
        skippedTemplateRows++;
        continue;
      }
      // In Ordenes, rows without OT, without client, and only noise like "FALTA CLIENTE" are template rows
      if (tbl.detectedType === 'ordenes' && !otKey && !isLikelyPersonName(rawName) && isFormulaNoiseToken(rawCode) && price === 0) {
        skipped++;
        skippedTemplateRows++;
        continue;
      }

      totalRows++;

      const resolved = resolveRowClient({
        otKey,
        rawName,
        rawCode,
        rawRut,
        rawPhone,
        rawEmail,
        hasNameCol: idxName !== -1,
        sheetType: tbl.detectedType,
      });

      if (resolved.identity) {
        linked++;
        linkedCount++;
      } else {
        unlinked++;
        unlinkedCount++;
        recordIssue({
          sheetName: tbl.sheetName,
          rowNumber: row.rowNumber,
          otCode: otKey || rawOt,
          reason: resolved.reason || 'celda_vacia',
          detail: resolved.detail,
          rawSnippet: row.cells.filter(Boolean).slice(0, 5).join(' | ').slice(0, 120),
        });
      }

      const isHeaderOnlyOrder =
        tbl.detectedType === 'ordenes' && !rawGarmentCell && !rawServiceCell && !desc && !brandInfo;

      const garment =
        rawGarmentCell || (tbl.detectedType === 'maquinas' ? 'Máquina doméstica' : 'Otro');
      const service =
        rawServiceCell || (tbl.detectedType === 'maquinas' ? 'Reparación máquina' : 'Otro');
      const qty = Math.max(1, parseClpNumber(getCell(row.cells, idxQty)) || 1);
      const cost = parseClpNumber(getCell(row.cells, idxCost));
      const status = parseOrderStatus(getCell(row.cells, idxStatus));
      const axis = classifyServiceAxis(
        tbl.detectedType,
        garment,
        `${rawAxisCell} ${service}`,
        `${desc} ${brandInfo}`
      );
      const staffName = getCell(row.cells, idxStaffCol);

      const item: WorkOrderItem = {
        id: generateShortId('itm'),
        garmentType: garment,
        serviceType: service,
        quantity: qty,
        description: [brandInfo && tbl.detectedType === 'maquinas' ? brandInfo : '', desc]
          .filter(Boolean)
          .join(' — '),
        unitPrice: price,
        unitCost: cost,
        isQuotePending: price === 0,
        subtotal: qty * price,
        costSubtotal: qty * cost,
        isReady: status === 'Lista para retiro' || status === 'Entregada',
      };

      const mergeKey = otKey ? `ot:${otKey}` : '';
      const existingOrder = mergeKey ? orderMap.get(mergeKey) : undefined;
      if (existingOrder) {
        if (!isHeaderOnlyOrder) {
          // If the existing order only had a placeholder item from an `ordenes` header row, replace it
          if (placeholderOrderIds.has(mergeKey)) {
            existingOrder.items = [item];
            placeholderOrderIds.delete(mergeKey);
          } else if (existingOrder.items.length < 30) {
            existingOrder.items.push(item);
          }
        }
        if (!existingOrder.clientName && resolved.identity) {
          existingOrder.clientId = resolved.identity.id;
          existingOrder.clientTempId = resolved.identity.tempId;
          existingOrder.clientName = resolved.identity.fullName;
          existingOrder.clientRut = resolved.identity.rutFormatted;
          existingOrder.clientPhone = resolved.identity.phone;
          existingOrder.unlinkedReason = '';
        }
        if (!existingOrder.assignedStaffName && staffName) {
          existingOrder.assignedStaffName = staffName;
        }
        if (existingOrder.serviceAxis === 'reparacion' && axis !== 'reparacion') {
          existingOrder.serviceAxis = axis;
        }
        continue;
      }

      const candidate: ParsedOrderCandidate = {
        sourceOtCode: otKey,
        clientId: resolved.identity?.id || '',
        clientTempId: resolved.identity?.tempId,
        clientName: resolved.identity?.fullName || '',
        clientRut: resolved.identity?.rutFormatted || formatRUT(rawRut),
        clientPhone: resolved.identity?.phone || normalizePhone(rawPhone).normalized || '',
        assignedStaffName: staffName,
        unlinkedReason: resolved.identity ? '' : resolved.reason || 'celda_vacia',
        serviceAxis: axis,
        machineInfo: tbl.detectedType === 'maquinas' ? brandInfo : '',
        entryDate: parseExcelDate(getCell(row.cells, idxEntry)) || todayISO(),
        dueDate: parseExcelDate(getCell(row.cells, idxDue)),
        noticeDate: parseExcelDate(getCell(row.cells, idxNotice)),
        deliveryDate: parseExcelDate(getCell(row.cells, idxDelivery)),
        status,
        paymentMethod: parsePaymentMethod(getCell(row.cells, idxPay)),
        deposit: parseClpNumber(getCell(row.cells, idxDeposit)),
        notes,
        sourceSheet: tbl.sheetName,
        sourceRow: row.rowNumber,
        items: [item],
      };

      if (mergeKey) {
        orderMap.set(mergeKey, candidate);
        if (isHeaderOnlyOrder) placeholderOrderIds.add(mergeKey);
      }
      orders.push(candidate);
    }

    sheetSummaries.push({
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      totalRows: tbl.rows.length - skipped,
      linkedRows: linked,
      unlinkedRows: unlinked,
      mergedCellsExpanded: tbl.mergesExpanded,
    });
    sheetDiagnosticsMap.set(tbl.sheetName, {
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      headers: tbl.headers,
      sampleRows: tbl.rows.slice(0, 3).map((r) => r.cells),
      mergesExpanded: tbl.mergesExpanded,
      totalRows: tbl.rows.length - skipped,
      skippedRows: skipped,
      linkedRows: linked,
      unlinkedRows: unlinked,
      mappedColumns: {
        otCode: idxOt,
        clientName: idxName,
        clientLastName: idxLastName,
        clientCode: idxCode,
        rut: idxRut,
        phone: idxPhone,
        email: idxEmail,
        entryDate: idxEntry,
        dueDate: idxDue,
        status: idxStatus,
        paymentMethod: idxPay,
        deposit: idxDeposit,
        garment: idxGarment,
        service: idxService,
        qty: idxQty,
        desc: idxDesc,
        price: idxPrice,
        cost: idxCost,
        brand: idxBrand,
      },
    });
  }

  // --- Phase 4: Courses sheets ---
  const courses: ParsedCourseCandidate[] = [];
  for (const tbl of tables.filter((t) => t.detectedType === 'cursos')) {
    const idxTitle = findColumnIndex(tbl.headers, { aliases: ['curso', 'titulo', 'nombre curso', 'taller', 'nombre'] });
    const idxDesc = findColumnIndex(tbl.headers, { aliases: ['descripcion', 'temario', 'detalle'] });
    const idxSched = findColumnIndex(tbl.headers, { aliases: ['horario', 'fecha', 'dias'] });
    const idxSess = findColumnIndex(tbl.headers, { aliases: ['sesiones', 'clases'] });
    const idxSeats = findColumnIndex(tbl.headers, { aliases: ['cupos', 'maximo', 'capacidad'] });
    const idxPrice = findColumnIndex(tbl.headers, { aliases: ['precio', 'valor', 'arancel'] });
    const idxCost = findColumnIndex(tbl.headers, { aliases: ['costo', 'materiales'] });
    const idxInst = findColumnIndex(tbl.headers, { aliases: ['profesor', 'docente', 'instructor', 'relator'] });

    let linked = 0;
    for (const row of tbl.rows) {
      totalRows++;
      const title = getCell(row.cells, idxTitle);
      if (!title || title.length < 2) continue;
      courses.push({
        sourceCode: '',
        title,
        description: getCell(row.cells, idxDesc),
        schedule: getCell(row.cells, idxSched),
        sessions: Math.max(1, parseClpNumber(getCell(row.cells, idxSess)) || 4),
        maxSeats: Math.max(1, parseClpNumber(getCell(row.cells, idxSeats)) || 8),
        price: parseClpNumber(getCell(row.cells, idxPrice)),
        materialCost: parseClpNumber(getCell(row.cells, idxCost)),
        instructorName: getCell(row.cells, idxInst),
        sheetName: tbl.sheetName,
        rowNumber: row.rowNumber,
      });
      linked++;
      linkedCount++;
    }

    sheetSummaries.push({
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      totalRows: tbl.rows.length,
      linkedRows: linked,
      unlinkedRows: Math.max(0, tbl.rows.length - linked),
      mergedCellsExpanded: tbl.mergesExpanded,
    });
  }

  // --- Phase 5: Products / Reused textiles sheets ---
  const products: ParsedProductCandidate[] = [];
  const existingSkus = new Set(existingProducts.map((p) => p.sku.toUpperCase()));
  for (const tbl of tables.filter((t) => t.detectedType === 'productos')) {
    const idxSku = findColumnIndex(tbl.headers, { aliases: ['sku', 'codigo', 'id'] });
    const idxName = findColumnIndex(tbl.headers, { aliases: ['producto', 'nombre producto', 'articulo', 'nombre'] });
    const idxLine = findColumnIndex(tbl.headers, { aliases: ['linea', 'categoria', 'tipo'] });
    const idxDesc = findColumnIndex(tbl.headers, { aliases: ['descripcion', 'detalle'] });
    const idxStock = findColumnIndex(tbl.headers, { aliases: ['stock', 'cantidad', 'cant'] });
    const idxUnit = findColumnIndex(tbl.headers, { aliases: ['unidad', 'medida'] });
    const idxCost = findColumnIndex(tbl.headers, { aliases: ['costo', 'valor compra'] });
    const idxPrice = findColumnIndex(tbl.headers, { aliases: ['precio', 'valor venta', 'venta'] });
    const idxOrigin = findColumnIndex(tbl.headers, { aliases: ['origen', 'procedencia', 'fuente'] });
    const idxCut = findColumnIndex(tbl.headers, { aliases: ['corte', 'fecha corte'] });
    const idxHyg = findColumnIndex(tbl.headers, { aliases: ['higieniz', 'lavado', 'limpieza', 'protocolo'] });

    let linked = 0;
    for (const row of tbl.rows) {
      totalRows++;
      const name = getCell(row.cells, idxName);
      if (!name || name.length < 2) continue;
      const rawSku = getCell(row.cells, idxSku) || `IMP-${batchId.slice(-4).toUpperCase()}-${row.rowNumber}`;
      if (existingSkus.has(rawSku.toUpperCase())) continue;

      const rawLine = normText(getCell(row.cells, idxLine) + ' ' + name);
      const isReused =
        rawLine.includes('recicla') ||
        rawLine.includes('reutiliz') ||
        rawLine.includes('upcycl') ||
        rawLine.includes('scrunchie') ||
        rawLine.includes('totebag') ||
        rawLine.includes('bolsa');
      const originRaw = getCell(row.cells, idxOrigin);
      const cutDate = parseExcelDate(getCell(row.cells, idxCut));
      const hygRaw = getCell(row.cells, idxHyg);

      let hygienization: HygienizationLog | undefined;
      if (isReused || hygRaw || cutDate) {
        const hn = normText(hygRaw);
        hygienization = {
          preCutDone: Boolean(cutDate) || hn.includes('corte') || isTruthyFlag(hygRaw),
          focalizedClean: hn.includes('focal') || isTruthyFlag(hygRaw),
          neutralSoap: hn.includes('jabon') || hn.includes('neutro'),
          whiteVinegar: hn.includes('vinagre'),
          naturalHerbs: hn.includes('hierba') || hn.includes('lavanda') || hn.includes('romero'),
          sunDried: hn.includes('sol'),
          steamIroned: hn.includes('vapor') || hn.includes('plancha'),
          date: cutDate || '',
          notes: hygRaw,
        };
      }

      products.push({
        sku: rawSku,
        name,
        line: isReused ? 'Ropa Reciclada' : 'Telas y Accesorios',
        category: getCell(row.cells, idxLine) || (isReused ? 'Reutilizados' : 'Telas y Accesorios'),
        description: getCell(row.cells, idxDesc),
        stock: Math.max(0, parseClpNumber(getCell(row.cells, idxStock)) || 1),
        unit: getCell(row.cells, idxUnit) || 'unidad',
        cost: parseClpNumber(getCell(row.cells, idxCost)),
        price: parseClpNumber(getCell(row.cells, idxPrice)),
        sizeOrMeasure: '',
        originSource: parseOriginSource(originRaw),
        cutDate,
        hygienization,
        sheetName: tbl.sheetName,
        rowNumber: row.rowNumber,
      });
      linked++;
      linkedCount++;
    }

    sheetSummaries.push({
      sheetName: tbl.sheetName,
      detectedType: tbl.detectedType,
      headerRow: tbl.headerRowIdx,
      totalRows: tbl.rows.length,
      linkedRows: linked,
      unlinkedRows: Math.max(0, tbl.rows.length - linked),
      mergedCellsExpanded: tbl.mergesExpanded,
    });
  }

  // Record ignored/unknown sheets for full auditability
  for (const tbl of tables.filter((t) => t.detectedType === 'desconocida')) {
    sheetSummaries.push({
      sheetName: tbl.sheetName,
      detectedType: 'desconocida',
      headerRow: tbl.headerRowIdx,
      totalRows: tbl.rows.length,
      linkedRows: 0,
      unlinkedRows: 0,
      mergedCellsExpanded: tbl.mergesExpanded,
    });
    sheetDiagnosticsMap.set(tbl.sheetName, {
      sheetName: tbl.sheetName,
      detectedType: 'desconocida',
      headerRow: tbl.headerRowIdx,
      headers: tbl.headers,
      sampleRows: tbl.rows.slice(0, 3).map((r) => r.cells),
      mergesExpanded: tbl.mergesExpanded,
      totalRows: tbl.rows.length,
      skippedRows: 0,
      linkedRows: 0,
      unlinkedRows: 0,
      mappedColumns: {},
    });
  }

  // Ensure courses & products also populate sheetDiagnostics
  for (const s of sheetSummaries) {
    if (!sheetDiagnosticsMap.has(s.sheetName)) {
      const tbl = tables.find((t) => t.sheetName === s.sheetName);
      if (tbl) {
        sheetDiagnosticsMap.set(s.sheetName, {
          sheetName: tbl.sheetName,
          detectedType: tbl.detectedType,
          headerRow: tbl.headerRowIdx,
          headers: tbl.headers,
          sampleRows: tbl.rows.slice(0, 3).map((r) => r.cells),
          mergesExpanded: tbl.mergesExpanded,
          totalRows: s.totalRows,
          skippedRows: 0,
          linkedRows: s.linkedRows,
          unlinkedRows: s.unlinkedRows,
          mappedColumns: {},
        });
      }
    }
  }

  return {
    batchId,
    fileName,
    analyzedAtISO: new Date().toISOString(),
    totalRows,
    skippedTemplateRows,
    linkedCount,
    unlinkedCount,
    reasonCounts,
    sheetSummaries,
    sheetDiagnostics: tables
      .map((t) => sheetDiagnosticsMap.get(t.sheetName))
      .filter((d): d is SheetDiagnostic => Boolean(d)),
    issues,
    newClients,
    orders,
    courses,
    products,
  };
}
