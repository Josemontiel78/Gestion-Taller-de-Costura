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

export type StaffRole = 'Vendedor' | 'Profesor' | 'Costurera / Técnico' | 'Administrador';

export const STAFF_ROLES: StaffRole[] = [
  'Vendedor',
  'Profesor',
  'Costurera / Técnico',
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

export interface Enrollment {
  id: string;
  ownerId: string;
  courseId: string;
  courseTitle: string;
  selectedModules?: string;
  studentName: string;
  studentPhone: string;
  clientId: string;
  totalFee: number;
  amountPaid: number;
  paymentStatus: EnrollmentPayStatus;
  notes: string;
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
  active: boolean;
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
  saleDate: string;
  notes: string;
}

export type AppSection = 'panel' | 'taller' | 'cursos' | 'tienda' | 'equipo';
export type TallerTab = 'ordenes' | 'clientes' | 'tarifario' | 'importar';
