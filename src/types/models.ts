export type GarmentType =
  | 'Jeans'
  | 'Pantalón'
  | 'Chaqueta'
  | 'Polerón'
  | 'Polera/Blusa'
  | 'Vestido'
  | 'Falda'
  | 'Camisa'
  | 'Abrigo'
  | 'Ropa hogar'
  | 'Máquina doméstica'
  | 'Otro';

export type ServiceType =
  | 'Basta'
  | 'Ajuste'
  | 'Cambio de cierre'
  | 'Reparación rotura'
  | 'Zurcido'
  | 'Aplicación/parche'
  | 'Confección'
  | 'Upcycling'
  | 'Reparación máquina'
  | 'Otro';

export type OrderStatus =
  | 'Recibida'
  | 'En proceso'
  | 'Lista para retiro'
  | 'Entregada'
  | 'Anulada';

export type PaymentMethod = 'Efectivo' | 'Transferencia' | 'Tarjeta' | 'Pendiente';

export type CourseStatus = 'Abierto' | 'En curso' | 'Finalizado' | 'Completo';

export type ProductLine = 'Telas y Accesorios' | 'Ropa Reciclada';

export type EnrollmentPayStatus = 'Pagado' | 'Abono' | 'Pendiente';

export type StaffRole =
  | 'Vendedor'
  | 'Profesor'
  | 'Costurera / Técnico'
  | 'Mantenimiento'
  | 'Administrador';

export const STAFF_ROLES: StaffRole[] = [
  'Vendedor',
  'Profesor',
  'Costurera / Técnico',
  'Mantenimiento',
  'Administrador',
];

export const GARMENT_TYPES: GarmentType[] = [
  'Jeans',
  'Pantalón',
  'Chaqueta',
  'Polerón',
  'Polera/Blusa',
  'Vestido',
  'Falda',
  'Camisa',
  'Abrigo',
  'Ropa hogar',
  'Máquina doméstica',
  'Otro',
];

export const SERVICE_TYPES: ServiceType[] = [
  'Basta',
  'Ajuste',
  'Cambio de cierre',
  'Reparación rotura',
  'Zurcido',
  'Aplicación/parche',
  'Confección',
  'Upcycling',
  'Reparación máquina',
  'Otro',
];

export const ORDER_STATUSES: OrderStatus[] = [
  'Recibida',
  'En proceso',
  'Lista para retiro',
  'Entregada',
  'Anulada',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Transferencia',
  'Tarjeta',
  'Pendiente',
];

export interface CounterDoc {
  ownerId: string;
  lastClientNum: number;
  lastOrderNum: number;
  lastCourseNum: number;
  lastSaleNum: number;
  lastStaffNum?: number;
}

export type ServiceAxis =
  | 'educacion'
  | 'reparacion'
  | 'maquinas'
  | 'reutilizados';

export const SERVICE_AXIS_LABELS: Record<ServiceAxis, string> = {
  educacion: 'Educación y capacitación',
  reparacion: 'Reparación textil',
  maquinas: 'Servicio técnico de máquinas',
  reutilizados: 'Productos textiles reutilizados',
};

export const SERVICE_AXIS_LIST: ServiceAxis[] = [
  'reparacion',
  'educacion',
  'maquinas',
  'reutilizados',
];

export type UnlinkReason =
  | 'celda_vacia'
  | 'columna_ausente'
  | 'sin_coincidencia_maestro'
  | 'ot_sin_vinculo'
  | 'ambiguedad_duplicado'
  | 'valor_generico_omitido';

export const UNLINK_REASON_LABELS: Record<UnlinkReason, string> = {
  celda_vacia: 'Celda de cliente vacía',
  columna_ausente: 'Columna de cliente ausente',
  sin_coincidencia_maestro: 'Sin coincidencia en maestro de clientes',
  ot_sin_vinculo: 'OT sin vínculo de cliente',
  ambiguedad_duplicado: 'Ambigüedad / posibles duplicados',
  valor_generico_omitido: 'Valor genérico omitido (ej. "Cliente importado")',
};

export type TextileOriginSource =
  | 'feria'
  | 'ropa_americana'
  | 'donacion'
  | 'descarte_taller'
  | 'nuevo';

export const TEXTILE_ORIGIN_LABELS: Record<TextileOriginSource, string> = {
  feria: 'Feria libre / local',
  ropa_americana: 'Ropa americana',
  donacion: 'Donación comunitaria',
  descarte_taller: 'Retazo / descarte de taller',
  nuevo: 'Insumo / tela nueva',
};

export interface HygienizationLog {
  preCutDone: boolean;
  focalizedClean: boolean;
  neutralSoap: boolean;
  whiteVinegar: boolean;
  naturalHerbs: boolean;
  sunDried: boolean;
  steamIroned: boolean;
  date?: string;
  notes?: string;
}

export interface Client {
  id: string;
  ownerId: string;
  code: string;
  rut?: string;
  fullName: string;
  normalizedName: string;
  phone: string;
  phoneRaw: string;
  phoneValid: boolean;
  email: string;
  createdAtDate: string;
  notes: string;
  importBatchId?: string;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  code: string;
  fullName: string;
  rut: string;
  role: StaffRole;
  phone: string;
  email: string;
  commissionPct: number;
  active: boolean;
  notes: string;
  photoUrl?: string;
}

export interface WorkOrderItem {
  id: string;
  garmentType: GarmentType | string;
  serviceType: ServiceType | string;
  quantity: number;
  description: string;
  unitPrice: number;
  unitCost: number;
  isQuotePending: boolean;
  subtotal: number;
  costSubtotal: number;
  isReady: boolean;
}

export interface WorkOrder {
  id: string;
  ownerId: string;
  code: string;
  clientId: string;
  clientName: string;
  clientRut?: string;
  clientPhone: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  assignedStaffRole?: string;
  serviceAxis?: ServiceAxis;
  unlinkedReason?: UnlinkReason | '';
  importBatchId?: string;
  sourceSheet?: string;
  sourceRow?: number;
  machineInfo?: string;
  evidencePhotos?: string[];
  entryDate: string;
  dueDate: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  deposit: number;
  noticeDate: string;
  deliveryDate: string;
  notes: string;
  items: WorkOrderItem[];
  totalAmount: number;
  totalCost: number;
  balance: number;
  totalGarments: number;
  readyGarments: number;
  hasUnquoted: boolean;
}

export interface ServiceCatalogItem {
  id: string;
  ownerId: string;
  name: string;
  category: ServiceType | string;
  garmentDefault: GarmentType | string;
  price: number;
  estimatedCost: number;
  notes: string;
}

export interface Course {
  id: string;
  ownerId: string;
  code: string;
  title: string;
  description: string;
  schedule: string;
  sessions: number;
  maxSeats: number;
  enrolledCount: number;
  price: number;
  materialCost: number;
  imageKey: string;
  instructorId?: string;
  instructorName?: string;
  status: CourseStatus;
}

export interface CourseModule {
  id: string;
  ownerId: string;
  courseId: string;
  orderNum: number;
  title: string;
  description: string;
  durationLabel: string;
  price: number;
  materialCost: number;
  materialsIncluded: string;
  active: boolean;
}

export interface ModuleEvaluation {
  completed: boolean;
  grade?: string;
  note?: string;
}

export interface Enrollment {
  id: string;
  ownerId: string;
  courseId: string;
  courseTitle: string;
  selectedModules?: string;
  studentName: string;
  studentRut?: string;
  studentPhone: string;
  clientId: string;
  totalFee: number;
  amountPaid: number;
  paymentStatus: EnrollmentPayStatus;
  notes: string;
  moduleProgress?: Record<string, ModuleEvaluation>;
}

export interface Product {
  id: string;
  ownerId: string;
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
  imageKey: string;
  photoUrl?: string;
  active: boolean;
  importBatchId?: string;
  originSource?: TextileOriginSource;
  cutDate?: string;
  hygienization?: HygienizationLog;
}

export interface Sale {
  id: string;
  ownerId: string;
  code: string;
  productId: string;
  productName: string;
  line: ProductLine;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  totalAmount: number;
  totalCost: number;
  paymentMethod: PaymentMethod;
  clientName: string;
  clientPhone: string;
  sellerId?: string;
  sellerName?: string;
  sellerRole?: string;
  saleDate: string;
  notes: string;
}

export interface ImportSheetSummary {
  sheetName: string;
  detectedType: 'clientes' | 'ordenes' | 'prendas' | 'cursos' | 'productos' | 'maquinas' | 'desconocida';
  headerRow: number;
  totalRows: number;
  linkedRows: number;
  unlinkedRows: number;
  mergedCellsExpanded: number;
}

export interface ImportIssue {
  sheetName: string;
  rowNumber: number;
  otCode: string;
  reason: UnlinkReason;
  detail: string;
  rawSnippet: string;
}

export interface ImportBatch {
  id: string;
  ownerId: string;
  fileName: string;
  importedAtISO: string;
  totalRows: number;
  linkedCount: number;
  unlinkedCount: number;
  clientsCreated: number;
  ordersCreated: number;
  coursesCreated: number;
  productsCreated: number;
  reasonCounts: Record<string, number>;
  sheetSummaries: ImportSheetSummary[];
  issues: ImportIssue[];
}

export type AuditEntityType = 'clients' | 'workOrders' | 'products' | 'courses' | 'enrollments';

export interface AuditLogEntry {
  id: string;
  ownerId: string;
  action: 'bulk_delete' | 'xlsm_import';
  entityType: AuditEntityType | 'workbook';
  mode: 'selected' | 'all' | 'filtered' | 'import';
  count: number;
  dependentCount: number;
  filterSummary: string;
  reason: string;
  idsPreview: string[];
  performedByEmail: string;
  createdAtISO: string;
}

export type TicketStatus = 'Pendiente' | 'En atención' | 'Resuelta';

export interface SupportTicket {
  id: string;
  ownerId: string;
  clientName: string;
  clientPhone: string;
  otCode?: string;
  question: string;
  channel: 'portal_chatbot' | 'whatsapp';
  status: TicketStatus;
  assignedStaffName?: string;
  replyNote?: string;
  createdAtISO: string;
}

export type BannerCtaTab = 'catalogo' | 'cursos' | 'servicios' | 'seguimiento' | 'avance';

export interface SiteBanner {
  id: string;
  ownerId: string;
  title: string;
  subtitle: string;
  badge: string;
  ctaLabel: string;
  ctaTab: BannerCtaTab;
  imageKey: string;
  photoUrl?: string;
  active: boolean;
  orderNum: number;
}

export type WebOrderItemType = 'producto' | 'curso' | 'servicio';
export type WebOrderStatus = 'Recibida' | 'Confirmada' | 'Entregada' | 'Cancelada';
export type PaymentChoice = 'mercado_pago' | 'transferencia' | 'coordinar';

export interface WebOrder {
  id: string;
  ownerId: string;
  code: string;
  clientName: string;
  clientPhone: string;
  clientRut?: string;
  itemType: WebOrderItemType;
  itemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentChoice?: PaymentChoice;
  notes: string;
  status: WebOrderStatus;
  createdAtISO: string;
}

export type TeamAccessStatus = 'Pendiente' | 'Aprobado' | 'Rechazado';

export type TeamAccessAuthMethod = 'email' | 'google';

export interface TeamAccessRequest {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  rut?: string;
  phone?: string;
  photoUrl?: string;
  authMethod?: TeamAccessAuthMethod;
  commissionPct?: number;
  staffId?: string;
  requestedRole: StaffRole;
  assignedRole: StaffRole;
  status: TeamAccessStatus;
  workspaceOwnerId: string;
  notes: string;
  createdAtISO: string;
  updatedAtISO: string;
}

export interface SiteSettings {
  ownerId: string;
  mercadoPagoUrl: string;
  bankName: string;
  bankAccountType: string;
  bankAccountNumber: string;
  bankRut: string;
  bankHolder: string;
  bankEmail: string;
  whatsappPhone: string;
  instagramUrl: string;
  linktreeUrl: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  bannerIntervalSeconds?: number;
  updatedAtISO: string;
}

export interface PublicProduct {
  id: string;
  ownerId: string;
  sku: string;
  name: string;
  line: ProductLine;
  category: string;
  description: string;
  stock: number;
  unit: string;
  price: number;
  sizeOrMeasure: string;
  imageKey: string;
  photoUrl?: string;
  active: boolean;
  originSource?: TextileOriginSource;
  hygienization?: HygienizationLog;
}

export interface PublicCourse {
  id: string;
  ownerId: string;
  code: string;
  title: string;
  description: string;
  schedule: string;
  sessions: number;
  maxSeats: number;
  enrolledCount: number;
  price: number;
  imageKey: string;
  status: CourseStatus;
}

export interface PublicService {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  garmentDefault: string;
  price: number;
  notes: string;
}

export type AppSection = 'panel' | 'taller' | 'cursos' | 'tienda' | 'equipo' | 'portal';
export type TallerTab = 'ordenes' | 'clientes' | 'tarifario' | 'importar';
