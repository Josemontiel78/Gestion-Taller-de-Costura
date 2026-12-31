import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AuditEntityType,
  AuditLogEntry,
  Client,
  CounterDoc,
  Course,
  CourseModule,
  Enrollment,
  ImportBatch,
  ModuleEvaluation,
  PaymentChoice,
  Product,
  PublicCourse,
  PublicProduct,
  PublicService,
  Sale,
  ServiceCatalogItem,
  SiteBanner,
  SiteSettings,
  StaffMember,
  StaffRole,
  SupportTicket,
  TeamAccessRequest,
  TeamAccessStatus,
  TicketStatus,
  WebOrder,
  WebOrderItemType,
  WebOrderStatus,
  WorkOrder,
} from '../types/models';
import { XlsmImportPlan } from '../utils/xlsmImporter';
import {
  formatCode,
  formatRUT,
  generateShortId,
  normalizeDateInput,
  normalizeName,
  normalizePhone,
  recalcWorkOrderItems,
  todayISO,
} from '../utils/formatters';
import { db, handleFirestoreError, OperationType, sanitizeSafeExternalUrl } from './firebase';

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function safeNonNeg(val: number | undefined | null): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num), 1_000_000_000);
}

// --- Correlative counters ---
export async function reserveCode(
  uid: string,
  field: 'lastClientNum' | 'lastOrderNum' | 'lastCourseNum' | 'lastSaleNum' | 'lastStaffNum',
  prefix: 'CLI' | 'OT' | 'CUR' | 'VTA' | 'EQ'
): Promise<string> {
  const counterRef = doc(db, 'counters', uid);
  try {
    const nextNum = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        const init: CounterDoc = {
          ownerId: uid,
          lastClientNum: 0,
          lastOrderNum: 0,
          lastCourseNum: 0,
          lastSaleNum: 0,
          lastStaffNum: 0,
        };
        init[field] = 1;
        tx.set(counterRef, {
          ...init,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const data = snap.data() as CounterDoc;
      const val = Math.max(0, Number(data[field] || 0)) + 1;
      tx.update(counterRef, {
        [field]: val,
        updatedAt: serverTimestamp(),
      });
      return val;
    });
    return formatCode(prefix, nextNum);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `counters/${uid}`);
  }
}

export async function ensureCounterAtLeast(
  uid: string,
  updates: Partial<
    Pick<
      CounterDoc,
      'lastClientNum' | 'lastOrderNum' | 'lastCourseNum' | 'lastSaleNum' | 'lastStaffNum'
    >
  >
): Promise<void> {
  const counterRef = doc(db, 'counters', uid);
  try {
    const snap = await getDoc(counterRef);
    if (!snap.exists()) {
      await setDoc(counterRef, {
        ownerId: uid,
        lastClientNum: updates.lastClientNum ?? 0,
        lastOrderNum: updates.lastOrderNum ?? 0,
        lastCourseNum: updates.lastCourseNum ?? 0,
        lastSaleNum: updates.lastSaleNum ?? 0,
        lastStaffNum: updates.lastStaffNum ?? 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const curr = snap.data() as CounterDoc;
    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    let changed = false;
    (
      [
        'lastClientNum',
        'lastOrderNum',
        'lastCourseNum',
        'lastSaleNum',
        'lastStaffNum',
      ] as const
    ).forEach((k) => {
      const target = updates[k];
      if (typeof target === 'number' && target > (Number(curr[k]) || 0)) {
        patch[k] = target;
        changed = true;
      }
    });
    if (changed) {
      await updateDoc(counterRef, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `counters/${uid}`);
  }
}

// --- Load all atelier data for authenticated owner (bounded queries) ---
export async function loadAllWorkspaceData(uid: string) {
  const fetchCol = async <T>(name: string, maxRows = 300): Promise<T[]> => {
    try {
      const q = query(collection(db, name), where('ownerId', '==', uid), limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, name);
    }
  };

  const [
    clients,
    staff,
    workOrders,
    serviceCatalog,
    courses,
    courseModules,
    enrollments,
    products,
    sales,
    importBatches,
    auditLogs,
    supportTickets,
    siteBanners,
    webOrders,
  ] = await Promise.all([
    fetchCol<Client>('clients', 400),
    fetchCol<StaffMember>('staff', 150),
    fetchCol<WorkOrder>('workOrders', 400),
    fetchCol<ServiceCatalogItem>('serviceCatalog', 150),
    fetchCol<Course>('courses', 100),
    fetchCol<CourseModule>('courseModules', 300),
    fetchCol<Enrollment>('enrollments', 300),
    fetchCol<Product>('products', 250),
    fetchCol<Sale>('sales', 300),
    fetchCol<ImportBatch>('importBatches', 50),
    fetchCol<AuditLogEntry>('auditLogs', 100),
    fetchCol<SupportTicket>('supportTickets', 100),
    fetchCol<SiteBanner>('siteBanners', 40),
    fetchCol<WebOrder>('webOrders', 150),
  ]);

  return {
    clients: clients.sort((a, b) => b.code.localeCompare(a.code)),
    staff: staff.sort((a, b) => a.fullName.localeCompare(b.fullName)),
    workOrders: workOrders.sort((a, b) => b.code.localeCompare(a.code)),
    serviceCatalog: serviceCatalog.sort((a, b) => a.name.localeCompare(b.name)),
    courses: courses.sort((a, b) => b.code.localeCompare(a.code)),
    courseModules: courseModules.sort(
      (a, b) => a.courseId.localeCompare(b.courseId) || a.orderNum - b.orderNum
    ),
    enrollments,
    products: products.sort((a, b) => a.name.localeCompare(b.name)),
    sales: sales.sort((a, b) => (b.saleDate || '').localeCompare(a.saleDate || '')),
    importBatches: importBatches.sort((a, b) =>
      (b.importedAtISO || '').localeCompare(a.importedAtISO || '')
    ),
    auditLogs: auditLogs.sort((a, b) =>
      (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
    ),
    supportTickets: supportTickets.sort((a, b) =>
      (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
    ),
    siteBanners: siteBanners.sort((a, b) => a.orderNum - b.orderNum),
    webOrders: webOrders.sort((a, b) =>
      (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
    ),
  };
}

// --- Real-time Firestore subscriptions across all profiles/devices ---
export interface WorkspaceRealtimeHandlers {
  onClients?: (rows: Client[]) => void;
  onStaff?: (rows: StaffMember[]) => void;
  onWorkOrders?: (rows: WorkOrder[]) => void;
  onServiceCatalog?: (rows: ServiceCatalogItem[]) => void;
  onCourses?: (rows: Course[]) => void;
  onCourseModules?: (rows: CourseModule[]) => void;
  onEnrollments?: (rows: Enrollment[]) => void;
  onProducts?: (rows: Product[]) => void;
  onSales?: (rows: Sale[]) => void;
  onImportBatches?: (rows: ImportBatch[]) => void;
  onAuditLogs?: (rows: AuditLogEntry[]) => void;
  onSupportTickets?: (rows: SupportTicket[]) => void;
  onSiteBanners?: (rows: SiteBanner[]) => void;
  onWebOrders?: (rows: WebOrder[]) => void;
  onSyncPulse?: () => void;
  onError?: (err: unknown) => void;
}

export function subscribeWorkspaceData(
  uid: string,
  handlers: WorkspaceRealtimeHandlers
): () => void {
  const unsubs: Unsubscribe[] = [];
  const sub = <T>(
    name: string,
    maxRows: number,
    onData?: (rows: T[]) => void,
    sortFn?: (a: T, b: T) => number
  ) => {
    if (!onData) return;
    const q = query(collection(db, name), where('ownerId', '==', uid), limit(maxRows));
    const u = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
        if (sortFn) rows.sort(sortFn);
        onData(rows);
        handlers.onSyncPulse?.();
      },
      (err) => {
        handlers.onError?.(err);
      }
    );
    unsubs.push(u);
  };

  sub<Client>('clients', 400, handlers.onClients, (a, b) => b.code.localeCompare(a.code));
  sub<StaffMember>('staff', 150, handlers.onStaff, (a, b) => a.fullName.localeCompare(b.fullName));
  sub<WorkOrder>('workOrders', 400, handlers.onWorkOrders, (a, b) => b.code.localeCompare(a.code));
  sub<ServiceCatalogItem>('serviceCatalog', 150, handlers.onServiceCatalog, (a, b) =>
    a.name.localeCompare(b.name)
  );
  sub<Course>('courses', 100, handlers.onCourses, (a, b) => b.code.localeCompare(a.code));
  sub<CourseModule>(
    'courseModules',
    300,
    handlers.onCourseModules,
    (a, b) => a.courseId.localeCompare(b.courseId) || a.orderNum - b.orderNum
  );
  sub<Enrollment>('enrollments', 300, handlers.onEnrollments);
  sub<Product>('products', 250, handlers.onProducts, (a, b) => a.name.localeCompare(b.name));
  sub<Sale>('sales', 300, handlers.onSales, (a, b) =>
    (b.saleDate || '').localeCompare(a.saleDate || '')
  );
  sub<ImportBatch>('importBatches', 50, handlers.onImportBatches, (a, b) =>
    (b.importedAtISO || '').localeCompare(a.importedAtISO || '')
  );
  sub<AuditLogEntry>('auditLogs', 100, handlers.onAuditLogs, (a, b) =>
    (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
  );
  sub<SupportTicket>('supportTickets', 100, handlers.onSupportTickets, (a, b) =>
    (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
  );
  sub<SiteBanner>('siteBanners', 40, handlers.onSiteBanners, (a, b) => a.orderNum - b.orderNum);
  sub<WebOrder>('webOrders', 150, handlers.onWebOrders, (a, b) =>
    (b.createdAtISO || '').localeCompare(a.createdAtISO || '')
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

// --- Public storefront real-time subscriptions (no login required, zero PII/costs) ---
export interface PublicStorefrontHandlers {
  onBanners?: (rows: SiteBanner[]) => void;
  onProducts?: (rows: PublicProduct[]) => void;
  onCourses?: (rows: PublicCourse[]) => void;
  onServices?: (rows: PublicService[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribePublicStorefront(
  handlers: PublicStorefrontHandlers
): () => void {
  const unsubs: Unsubscribe[] = [];
  const subPublic = <T>(
    name: string,
    maxRows: number,
    onData?: (rows: T[]) => void,
    sortFn?: (a: T, b: T) => number
  ) => {
    if (!onData) return;
    const q = query(collection(db, name), limit(maxRows));
    const u = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
        if (sortFn) rows.sort(sortFn);
        onData(rows);
      },
      (err) => {
        handlers.onError?.(err);
      }
    );
    unsubs.push(u);
  };

  subPublic<SiteBanner>('siteBanners', 24, handlers.onBanners, (a, b) => a.orderNum - b.orderNum);
  subPublic<PublicProduct>('publicCatalog', 120, handlers.onProducts, (a, b) =>
    a.name.localeCompare(b.name)
  );
  subPublic<PublicCourse>('publicCourses', 60, handlers.onCourses, (a, b) =>
    b.code.localeCompare(a.code)
  );
  subPublic<PublicService>('publicServices', 100, handlers.onServices, (a, b) =>
    a.name.localeCompare(b.name)
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

// --- Clients CRUD ---
export async function createClient(
  uid: string,
  input: {
    rut?: string;
    fullName: string;
    phoneRaw: string;
    email: string;
    notes: string;
    createdAtDate?: string;
    codeOverride?: string;
    importBatchId?: string;
  }
): Promise<Client> {
  const code = input.codeOverride || (await reserveCode(uid, 'lastClientNum', 'CLI'));
  const id = generateShortId('cli');
  const normPhone = normalizePhone(input.phoneRaw);
  const fullName = clampStr(input.fullName, 140);
  const rut = clampStr(formatRUT(input.rut), 20);
  const docData: Record<string, unknown> = {
    ownerId: uid,
    code,
    rut,
    fullName,
    normalizedName: clampStr(normalizeName(fullName), 140),
    phone: clampStr(normPhone.normalized, 24),
    phoneRaw: clampStr(input.phoneRaw, 40),
    phoneValid: normPhone.valid,
    email: clampStr(input.email, 160),
    createdAtDate: clampStr(normalizeDateInput(input.createdAtDate) || todayISO(), 20),
    notes: clampStr(input.notes, 1200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.importBatchId) {
    docData.importBatchId = clampStr(input.importBatchId, 128);
  }
  try {
    await setDoc(doc(db, 'clients', id), docData);
    return {
      id,
      ownerId: uid,
      code,
      rut,
      fullName,
      normalizedName: docData.normalizedName as string,
      phone: docData.phone as string,
      phoneRaw: docData.phoneRaw as string,
      phoneValid: docData.phoneValid as boolean,
      email: docData.email as string,
      createdAtDate: docData.createdAtDate as string,
      notes: docData.notes as string,
      ...(input.importBatchId ? { importBatchId: clampStr(input.importBatchId, 128) } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clients/${id}`);
  }
}

export async function updateClient(
  id: string,
  input: {
    rut?: string;
    fullName: string;
    phoneRaw: string;
    email: string;
    notes: string;
    createdAtDate: string;
  },
  relatedOrders: WorkOrder[] = []
): Promise<Partial<Client>> {
  const normPhone = normalizePhone(input.phoneRaw);
  const fullName = clampStr(input.fullName, 140);
  const rut = clampStr(formatRUT(input.rut), 20);
  const patch = {
    rut,
    fullName,
    normalizedName: clampStr(normalizeName(fullName), 140),
    phone: clampStr(normPhone.normalized, 24),
    phoneRaw: clampStr(input.phoneRaw, 40),
    phoneValid: normPhone.valid,
    email: clampStr(input.email, 160),
    createdAtDate: clampStr(normalizeDateInput(input.createdAtDate) || todayISO(), 20),
    notes: clampStr(input.notes, 1200),
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'clients', id), patch);
    // Sync client snapshot on their work orders so WhatsApp & tables never show stale names
    relatedOrders.slice(0, 40).forEach((o) => {
      batch.update(doc(db, 'workOrders', o.id), {
        clientId: id,
        clientName: patch.fullName,
        clientRut: patch.rut,
        clientPhone: patch.phone,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return {
      rut: patch.rut,
      fullName: patch.fullName,
      normalizedName: patch.normalizedName,
      phone: patch.phone,
      phoneRaw: patch.phoneRaw,
      phoneValid: patch.phoneValid,
      email: patch.email,
      createdAtDate: patch.createdAtDate,
      notes: patch.notes,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${id}`);
  }
}

export async function deleteClientDoc(
  id: string,
  relatedOrders: WorkOrder[] = []
): Promise<void> {
  try {
    if (relatedOrders.length > 0) {
      const batch = writeBatch(db);
      relatedOrders.slice(0, 45).forEach((order) => {
        batch.delete(doc(db, 'workOrders', order.id));
      });
      batch.delete(doc(db, 'clients', id));
      await batch.commit();
      return;
    }
    await deleteDoc(doc(db, 'clients', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${id}`);
  }
}

export async function mergeClients(
  source: Client,
  target: Client,
  relatedOrders: WorkOrder[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    relatedOrders.forEach((order) => {
      batch.update(doc(db, 'workOrders', order.id), {
        clientId: target.id,
        clientName: target.fullName,
        clientRut: target.rut || '',
        clientPhone: target.phone,
        updatedAt: serverTimestamp(),
      });
    });
    const combinedNotes = [target.notes, source.notes ? `Fusionado (${source.code}): ${source.notes}` : '']
      .filter(Boolean)
      .join(' | ')
      .slice(0, 1200);
    batch.update(doc(db, 'clients', target.id), {
      notes: combinedNotes,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'clients', source.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clients/merge/${source.id}`);
  }
}

// --- Staff CRUD (Vendedores, Profesores, Costureras/Técnicos) ---
export async function saveStaffMember(
  uid: string,
  input: Omit<StaffMember, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
): Promise<StaffMember> {
  const isNew = !input.id;
  const id = input.id || generateShortId('eq');
  const code = input.code || (isNew ? await reserveCode(uid, 'lastStaffNum', 'EQ') : 'EQ-0001');
  const data: Record<string, unknown> = {
    fullName: clampStr(input.fullName, 140),
    rut: clampStr(formatRUT(input.rut), 20),
    role: input.role,
    phone: clampStr(input.phone, 24),
    email: clampStr(input.email, 160),
    commissionPct: Math.min(100, Math.max(0, Number(input.commissionPct) || 0)),
    active: Boolean(input.active),
    notes: clampStr(input.notes, 600),
    updatedAt: serverTimestamp(),
  };
  if (input.photoUrl !== undefined) {
    data.photoUrl = clampStr(input.photoUrl, 220000);
  }
  try {
    if (isNew) {
      await setDoc(doc(db, 'staff', id), {
        ownerId: uid,
        code,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'staff', id), data);
    }
    const { updatedAt: _u, ...rest } = data;
    return { id, ownerId: uid, code, ...rest } as StaffMember;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `staff/${id}`);
  }
}

export async function deleteStaffMember(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staff', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff/${id}`);
  }
}

// --- Work Orders CRUD ---
export async function createWorkOrder(
  uid: string,
  input: Omit<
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
  > & {
    codeOverride?: string;
  }
): Promise<WorkOrder> {
  const code = input.codeOverride || (await reserveCode(uid, 'lastOrderNum', 'OT'));
  const id = generateShortId('ot');
  const trimmedItems = input.items.slice(0, 30);
  const calc = recalcWorkOrderItems(trimmedItems, input.deposit);
  const cleanDeposit = safeNonNeg(input.deposit);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    code,
    clientId: input.clientId || '',
    clientName: clampStr(input.clientName, 140),
    clientRut: clampStr(formatRUT(input.clientRut), 20),
    clientPhone: clampStr(input.clientPhone, 24),
    assignedStaffId: clampStr(input.assignedStaffId, 128),
    assignedStaffName: clampStr(input.assignedStaffName, 140),
    entryDate: clampStr(normalizeDateInput(input.entryDate) || todayISO(), 20),
    dueDate: clampStr(normalizeDateInput(input.dueDate), 20),
    status: input.status,
    paymentMethod: input.paymentMethod,
    deposit: cleanDeposit,
    noticeDate: clampStr(normalizeDateInput(input.noticeDate), 20),
    deliveryDate: clampStr(normalizeDateInput(input.deliveryDate), 20),
    notes: clampStr(input.notes, 1500),
    items: calc.items.map((it) => ({
      id: clampStr(it.id || generateShortId('it'), 64),
      garmentType: clampStr(it.garmentType, 60),
      serviceType: clampStr(it.serviceType, 60),
      quantity: Math.max(1, Math.min(999, Math.floor(Number(it.quantity) || 1))),
      description: clampStr(it.description, 400),
      unitPrice: safeNonNeg(it.unitPrice),
      unitCost: safeNonNeg(it.unitCost),
      isQuotePending: Boolean(it.isQuotePending),
      subtotal: safeNonNeg(it.subtotal),
      costSubtotal: safeNonNeg(it.costSubtotal),
      isReady: Boolean(it.isReady),
    })),
    totalAmount: safeNonNeg(calc.totalAmount),
    totalCost: safeNonNeg(calc.totalCost),
    balance: calc.balance,
    totalGarments: safeNonNeg(calc.totalGarments),
    readyGarments: safeNonNeg(calc.readyGarments),
    hasUnquoted: calc.hasUnquoted,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.assignedStaffRole) payload.assignedStaffRole = clampStr(input.assignedStaffRole, 60);
  if (input.serviceAxis) payload.serviceAxis = input.serviceAxis;
  if (input.unlinkedReason) payload.unlinkedReason = clampStr(input.unlinkedReason, 60);
  if (input.importBatchId) payload.importBatchId = clampStr(input.importBatchId, 128);
  if (input.sourceSheet) payload.sourceSheet = clampStr(input.sourceSheet, 120);
  if (typeof input.sourceRow === 'number' && input.sourceRow >= 0) payload.sourceRow = Math.round(input.sourceRow);
  if (input.machineInfo) payload.machineInfo = clampStr(input.machineInfo, 200);
  if (Array.isArray(input.evidencePhotos) && input.evidencePhotos.length > 0) {
    payload.evidencePhotos = input.evidencePhotos.slice(0, 4).map((u) => clampStr(u, 200000)).filter(Boolean);
  }

  try {
    await setDoc(doc(db, 'workOrders', id), payload);
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { id, ...rest } as WorkOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workOrders/${id}`);
  }
}

export async function updateWorkOrder(
  id: string,
  input: Omit<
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
  >
): Promise<Partial<WorkOrder>> {
  const trimmedItems = input.items.slice(0, 30);
  const calc = recalcWorkOrderItems(trimmedItems, input.deposit);
  const cleanDeposit = safeNonNeg(input.deposit);
  const patch: Record<string, unknown> = {
    clientId: input.clientId,
    clientName: clampStr(input.clientName, 140),
    clientRut: clampStr(formatRUT(input.clientRut), 20),
    clientPhone: clampStr(input.clientPhone, 24),
    assignedStaffId: clampStr(input.assignedStaffId, 128),
    assignedStaffName: clampStr(input.assignedStaffName, 140),
    entryDate: clampStr(normalizeDateInput(input.entryDate) || todayISO(), 20),
    dueDate: clampStr(normalizeDateInput(input.dueDate), 20),
    status: input.status,
    paymentMethod: input.paymentMethod,
    deposit: cleanDeposit,
    noticeDate: clampStr(normalizeDateInput(input.noticeDate), 20),
    deliveryDate: clampStr(normalizeDateInput(input.deliveryDate), 20),
    notes: clampStr(input.notes, 1500),
    items: calc.items.map((it) => ({
      id: clampStr(it.id || generateShortId('it'), 64),
      garmentType: clampStr(it.garmentType, 60),
      serviceType: clampStr(it.serviceType, 60),
      quantity: Math.max(1, Math.min(999, Math.floor(Number(it.quantity) || 1))),
      description: clampStr(it.description, 400),
      unitPrice: safeNonNeg(it.unitPrice),
      unitCost: safeNonNeg(it.unitCost),
      isQuotePending: Boolean(it.isQuotePending),
      subtotal: safeNonNeg(it.subtotal),
      costSubtotal: safeNonNeg(it.costSubtotal),
      isReady: Boolean(it.isReady),
    })),
    totalAmount: safeNonNeg(calc.totalAmount),
    totalCost: safeNonNeg(calc.totalCost),
    balance: calc.balance,
    totalGarments: safeNonNeg(calc.totalGarments),
    readyGarments: safeNonNeg(calc.readyGarments),
    hasUnquoted: calc.hasUnquoted,
    updatedAt: serverTimestamp(),
  };
  if (input.clientId) {
    patch.unlinkedReason = '';
  } else if (input.unlinkedReason) {
    patch.unlinkedReason = clampStr(input.unlinkedReason, 60);
  }
  if (input.assignedStaffRole !== undefined) patch.assignedStaffRole = clampStr(input.assignedStaffRole, 60);
  if (input.serviceAxis) patch.serviceAxis = input.serviceAxis;
  if (input.machineInfo !== undefined) patch.machineInfo = clampStr(input.machineInfo, 200);
  if (input.evidencePhotos !== undefined) {
    patch.evidencePhotos = input.evidencePhotos.slice(0, 4).map((u) => clampStr(u, 200000)).filter(Boolean);
  }

  try {
    await updateDoc(doc(db, 'workOrders', id), patch);
    const { updatedAt: _u, ...rest } = patch;
    return rest as Partial<WorkOrder>;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workOrders/${id}`);
  }
}

export async function updateWorkOrderNoticeDate(id: string): Promise<string> {
  const dateStr = todayISO();
  try {
    await updateDoc(doc(db, 'workOrders', id), {
      noticeDate: dateStr,
      updatedAt: serverTimestamp(),
    });
    return dateStr;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workOrders/${id}`);
  }
}

export async function deleteWorkOrderDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workOrders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workOrders/${id}`);
  }
}

// --- Service Catalog CRUD ---
export async function saveServiceCatalogItem(
  uid: string,
  item: Omit<ServiceCatalogItem, 'id' | 'ownerId'> & { id?: string }
): Promise<ServiceCatalogItem> {
  const isNew = !item.id;
  const id = item.id || generateShortId('srv');
  const data = {
    name: clampStr(item.name, 120),
    category: clampStr(item.category, 60),
    garmentDefault: clampStr(item.garmentDefault, 60),
    price: safeNonNeg(item.price),
    estimatedCost: safeNonNeg(item.estimatedCost),
    notes: clampStr(item.notes, 400),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'serviceCatalog', id), {
        ownerId: uid,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'serviceCatalog', id), data);
    }
    const saved: ServiceCatalogItem = {
      id,
      ownerId: uid,
      name: data.name,
      category: data.category,
      garmentDefault: data.garmentDefault,
      price: data.price,
      estimatedCost: data.estimatedCost,
      notes: data.notes,
    };
    void upsertPublicServiceProjection(saved).catch(() => {});
    return saved;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `serviceCatalog/${id}`);
  }
}

export async function deleteServiceCatalogItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'serviceCatalog', id));
    void deleteDoc(doc(db, 'publicServices', id)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `serviceCatalog/${id}`);
  }
}

// --- Courses & Enrollments ---
export async function saveCourse(
  uid: string,
  input: Omit<Course, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
): Promise<Course> {
  const isNew = !input.id;
  const id = input.id || generateShortId('cur');
  const code = input.code || (isNew ? await reserveCode(uid, 'lastCourseNum', 'CUR') : 'CUR-0001');
  const data = {
    title: clampStr(input.title, 140),
    description: clampStr(input.description, 800),
    schedule: clampStr(input.schedule, 160),
    sessions: safeNonNeg(input.sessions),
    maxSeats: Math.max(1, safeNonNeg(input.maxSeats)),
    enrolledCount: safeNonNeg(input.enrolledCount),
    price: safeNonNeg(input.price),
    materialCost: safeNonNeg(input.materialCost),
    imageKey: clampStr(input.imageKey || 'cursoBasico', 60),
    instructorId: clampStr(input.instructorId, 128),
    instructorName: clampStr(input.instructorName, 140),
    status: input.status,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'courses', id), {
        ownerId: uid,
        code,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'courses', id), data);
    }
    const { updatedAt: _u, ...rest } = data;
    const saved = { id, ownerId: uid, code, ...rest };
    void upsertPublicCourseProjection(saved).catch(() => {});
    return saved;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `courses/${id}`);
  }
}

export async function deleteCourseDoc(
  id: string,
  relatedModules: CourseModule[] = []
): Promise<void> {
  try {
    if (relatedModules.length > 0) {
      const batch = writeBatch(db);
      relatedModules.forEach((m) => batch.delete(doc(db, 'courseModules', m.id)));
      batch.delete(doc(db, 'courses', id));
      await batch.commit();
      void deleteDoc(doc(db, 'publicCourses', id)).catch(() => {});
      return;
    }
    await deleteDoc(doc(db, 'courses', id));
    void deleteDoc(doc(db, 'publicCourses', id)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${id}`);
  }
}

export async function saveCourseModule(
  uid: string,
  input: Omit<CourseModule, 'id' | 'ownerId'> & { id?: string }
): Promise<CourseModule> {
  const isNew = !input.id;
  const id = input.id || generateShortId('mod');
  const orderNum = Math.min(999, Math.max(1, Math.round(Number(input.orderNum) || 1)));
  const data = {
    orderNum,
    title: clampStr(input.title, 140),
    description: clampStr(input.description, 600),
    durationLabel: clampStr(input.durationLabel, 80),
    price: safeNonNeg(input.price),
    materialCost: safeNonNeg(input.materialCost),
    materialsIncluded: clampStr(input.materialsIncluded, 300),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'courseModules', id), {
        ownerId: uid,
        courseId: input.courseId,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'courseModules', id), data);
    }
    const { updatedAt: _u, ...rest } = data;
    return {
      id,
      ownerId: uid,
      courseId: input.courseId,
      ...rest,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `courseModules/${id}`
    );
  }
}

export async function deleteCourseModuleDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'courseModules', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courseModules/${id}`);
  }
}

export async function createEnrollment(
  uid: string,
  course: Course,
  input: {
    studentName: string;
    studentRut?: string;
    studentPhone: string;
    clientId: string;
    selectedModules?: string;
    amountPaid: number;
    totalFee: number;
    notes: string;
  }
): Promise<{ enrollment: Enrollment; nextEnrolledCount: number }> {
  const id = generateShortId('enr');
  const phoneRes = normalizePhone(input.studentPhone);
  const amountPaid = safeNonNeg(input.amountPaid);
  const totalFee = safeNonNeg(input.totalFee);
  const paymentStatus =
    amountPaid >= totalFee && totalFee > 0 ? 'Pagado' : amountPaid > 0 ? 'Abono' : 'Pendiente';
  const nextCount = course.enrolledCount + 1;
  const studentRut = clampStr(formatRUT(input.studentRut), 20);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    courseId: course.id,
    courseTitle: clampStr(course.title, 140),
    selectedModules: clampStr(input.selectedModules, 400),
    studentName: clampStr(input.studentName, 140),
    studentPhone: clampStr(phoneRes.normalized || input.studentPhone, 24),
    clientId: clampStr(input.clientId, 128),
    totalFee,
    amountPaid,
    paymentStatus,
    notes: clampStr(input.notes, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (studentRut) payload.studentRut = studentRut;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'enrollments', id), payload);
    batch.update(doc(db, 'courses', course.id), {
      enrolledCount: nextCount,
      status: nextCount >= course.maxSeats ? 'Completo' : course.status,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { enrollment: { id, ...rest } as Enrollment, nextEnrolledCount: nextCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `enrollments/${id}`);
  }
}

export async function updateEnrollmentPayment(
  id: string,
  amountPaid: number,
  totalFee: number
): Promise<Pick<Enrollment, 'amountPaid' | 'paymentStatus'>> {
  const safePaid = safeNonNeg(amountPaid);
  const paymentStatus =
    safePaid >= totalFee && totalFee > 0 ? 'Pagado' : safePaid > 0 ? 'Abono' : 'Pendiente';
  try {
    await updateDoc(doc(db, 'enrollments', id), {
      amountPaid: safePaid,
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
    return { amountPaid: safePaid, paymentStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enrollments/${id}`);
  }
}

export async function updateEnrollmentProgress(
  id: string,
  moduleProgress: Record<string, ModuleEvaluation>
): Promise<Record<string, ModuleEvaluation>> {
  const sanitized: Record<string, ModuleEvaluation> = {};
  Object.entries(moduleProgress)
    .slice(0, 30)
    .forEach(([modId, ev]) => {
      sanitized[modId] = {
        completed: Boolean(ev.completed),
        grade: clampStr(ev.grade, 24),
        note: clampStr(ev.note, 200),
      };
    });
  try {
    await updateDoc(doc(db, 'enrollments', id), {
      moduleProgress: sanitized,
      updatedAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enrollments/${id}`);
  }
}

// --- Store Products & Sales ---
export async function saveProduct(
  uid: string,
  input: Omit<Product, 'id' | 'ownerId'> & { id?: string }
): Promise<Product> {
  const isNew = !input.id;
  const id = input.id || generateShortId('prd');
  const data: Record<string, unknown> = {
    sku: clampStr(input.sku, 40),
    name: clampStr(input.name, 140),
    line: input.line,
    category: clampStr(input.category, 80),
    description: clampStr(input.description, 600),
    stock: safeNonNeg(input.stock),
    unit: clampStr(input.unit || 'unidad', 30),
    cost: safeNonNeg(input.cost),
    price: safeNonNeg(input.price),
    sizeOrMeasure: clampStr(input.sizeOrMeasure, 60),
    imageKey: clampStr(input.imageKey || (input.line === 'Ropa Reciclada' ? 'tiendaReciclada' : 'tiendaTelas'), 60),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };
  if (input.photoUrl !== undefined) data.photoUrl = clampStr(input.photoUrl, 220000);
  if (input.originSource) data.originSource = input.originSource;
  if (input.cutDate !== undefined) data.cutDate = clampStr(normalizeDateInput(input.cutDate), 20);
  if (input.importBatchId && isNew) data.importBatchId = clampStr(input.importBatchId, 128);
  if (input.hygienization) {
    data.hygienization = {
      preCutDone: Boolean(input.hygienization.preCutDone),
      focalizedClean: Boolean(input.hygienization.focalizedClean),
      neutralSoap: Boolean(input.hygienization.neutralSoap),
      whiteVinegar: Boolean(input.hygienization.whiteVinegar),
      naturalHerbs: Boolean(input.hygienization.naturalHerbs),
      sunDried: Boolean(input.hygienization.sunDried),
      steamIroned: Boolean(input.hygienization.steamIroned),
      date: clampStr(normalizeDateInput(input.hygienization.date), 20),
      notes: clampStr(input.hygienization.notes, 300),
    };
  }
  try {
    if (isNew) {
      await setDoc(doc(db, 'products', id), {
        ownerId: uid,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', id), data);
    }
    const { updatedAt: _u, ...rest } = data;
    const saved = { id, ownerId: uid, ...rest } as Product;
    void upsertPublicProductProjection(saved).catch(() => {});
    return saved;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `products/${id}`);
  }
}

export async function deleteProductDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', id));
    void deleteDoc(doc(db, 'publicCatalog', id)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
  }
}

export async function registerSale(
  uid: string,
  product: Product,
  input: {
    quantity: number;
    paymentMethod: Sale['paymentMethod'];
    clientName: string;
    clientPhone: string;
    sellerId?: string;
    sellerName?: string;
    sellerRole?: string;
    notes: string;
  }
): Promise<{ sale: Sale; nextStock: number }> {
  const code = await reserveCode(uid, 'lastSaleNum', 'VTA');
  const id = generateShortId('vta');
  const qty = Math.max(0.5, Number(input.quantity) || 1);
  const totalAmount = safeNonNeg(qty * product.price);
  const totalCost = safeNonNeg(qty * product.cost);
  const nextStock = Math.max(0, Number((product.stock - qty).toFixed(2)));
  const normPhone = normalizePhone(input.clientPhone);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    code,
    productId: product.id,
    productName: clampStr(product.name, 140),
    line: product.line,
    quantity: qty,
    unitPrice: safeNonNeg(product.price),
    unitCost: safeNonNeg(product.cost),
    totalAmount,
    totalCost,
    paymentMethod: input.paymentMethod,
    clientName: clampStr(input.clientName || 'Venta en taller', 140),
    clientPhone: clampStr(normPhone.valid ? normPhone.normalized : '', 24),
    sellerId: clampStr(input.sellerId, 128),
    sellerName: clampStr(input.sellerName, 140),
    saleDate: todayISO(),
    notes: clampStr(input.notes, 400),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.sellerRole) payload.sellerRole = clampStr(input.sellerRole, 60);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'sales', id), payload);
    batch.update(doc(db, 'products', product.id), {
      stock: nextStock,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { sale: { id, ...rest } as Sale, nextStock };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sales/${id}`);
  }
}

// --- Explicit user action: Seed realistic BASTA LU starter dataset ---
export async function seedStarterData(uid: string): Promise<void> {
  const today = todayISO();
  const addDays = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  try {
    const batch = writeBatch(db);

    const c1 = { id: 'seed_cli_1', code: 'CLI-0001', rut: '17.452.891-3', fullName: 'Camila Soto Vera', phoneRaw: '+56 9 8451 2203', email: 'camila.soto@ejemplo.cl', notes: 'Prefiere retiro en la tarde.' };
    const c2 = { id: 'seed_cli_2', code: 'CLI-0002', rut: '18.903.412-K', fullName: 'Javiera Muñoz Rojas', phoneRaw: '9 7310 4489', email: 'javi.munoz@ejemplo.cl', notes: 'Alumna interesada en upcycling.' };
    const c3 = { id: 'seed_cli_3', code: 'CLI-0003', rut: '16.210.554-7', fullName: 'Tomás Herrera Díaz', phoneRaw: '56962091174', email: '', notes: 'Trae máquina Singer familiar.' };

    [c1, c2, c3].forEach((c) => {
      const p = normalizePhone(c.phoneRaw);
      batch.set(doc(db, 'clients', c.id), {
        ownerId: uid,
        code: c.code,
        rut: c.rut,
        fullName: c.fullName,
        normalizedName: normalizeName(c.fullName),
        phone: p.normalized,
        phoneRaw: c.phoneRaw,
        phoneValid: p.valid,
        email: c.email,
        createdAtDate: addDays(-12),
        notes: c.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Staff starter
    batch.set(doc(db, 'staff', 'seed_eq_1'), {
      ownerId: uid,
      code: 'EQ-0001',
      fullName: 'Lucía Morales',
      rut: '15.320.411-2',
      role: 'Profesor',
      phone: '56991234567',
      email: 'lucia@bastalu.cl',
      commissionPct: 10,
      active: true,
      notes: 'Directora de taller y profesora de costura básica y upcycling.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'staff', 'seed_eq_2'), {
      ownerId: uid,
      code: 'EQ-0002',
      fullName: 'Valentina Lagos',
      rut: '19.551.820-6',
      role: 'Vendedor',
      phone: '56982345678',
      email: 'ventas@bastalu.cl',
      commissionPct: 5,
      active: true,
      notes: 'Atención mesón, telas y ropa reciclada.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ot1Items = recalcWorkOrderItems(
      [
        {
          id: 'it_seed_1',
          garmentType: 'Jeans',
          serviceType: 'Basta',
          quantity: 2,
          description: 'Basta original manteniendo desgaste',
          unitPrice: 7000,
          unitCost: 1200,
          isQuotePending: false,
          subtotal: 14000,
          costSubtotal: 2400,
          isReady: true,
        },
        {
          id: 'it_seed_2',
          garmentType: 'Chaqueta',
          serviceType: 'Cambio de cierre',
          quantity: 1,
          description: 'Cierre metálico bronce 65 cm',
          unitPrice: 14500,
          unitCost: 4500,
          isQuotePending: false,
          subtotal: 14500,
          costSubtotal: 4500,
          isReady: true,
        },
      ],
      10000
    );

    batch.set(doc(db, 'workOrders', 'seed_ot_1'), {
      ownerId: uid,
      code: 'OT-0001',
      clientId: c1.id,
      clientName: c1.fullName,
      clientRut: c1.rut,
      clientPhone: '56984512203',
      assignedStaffId: 'seed_eq_1',
      assignedStaffName: 'Lucía Morales',
      entryDate: addDays(-5),
      dueDate: addDays(-1),
      status: 'Lista para retiro',
      paymentMethod: 'Transferencia',
      deposit: 10000,
      noticeDate: '',
      deliveryDate: '',
      notes: 'Cliente pidió conservar bastilla original.',
      ...ot1Items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ot2Items = recalcWorkOrderItems(
      [
        {
          id: 'it_seed_3',
          garmentType: 'Vestido',
          serviceType: 'Ajuste',
          quantity: 1,
          description: 'Entallar cintura y acortar tirantes',
          unitPrice: 16000,
          unitCost: 2200,
          isQuotePending: false,
          subtotal: 16000,
          costSubtotal: 2200,
          isReady: false,
        },
      ],
      5000
    );

    batch.set(doc(db, 'workOrders', 'seed_ot_2'), {
      ownerId: uid,
      code: 'OT-0002',
      clientId: c2.id,
      clientName: c2.fullName,
      clientRut: c2.rut,
      clientPhone: '56973104489',
      assignedStaffId: 'seed_eq_1',
      assignedStaffName: 'Lucía Morales',
      entryDate: addDays(-3),
      dueDate: today,
      status: 'En proceso',
      paymentMethod: 'Efectivo',
      deposit: 5000,
      noticeDate: '',
      deliveryDate: '',
      notes: 'Vence hoy — confirmar hora de retiro.',
      ...ot2Items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ot3Items = recalcWorkOrderItems(
      [
        {
          id: 'it_seed_4',
          garmentType: 'Máquina doméstica',
          serviceType: 'Reparación máquina',
          quantity: 1,
          description: 'Mantención general y revisión tensión hilo inferior',
          unitPrice: 0,
          unitCost: 5000,
          isQuotePending: true,
          subtotal: 0,
          costSubtotal: 5000,
          isReady: false,
        },
      ],
      0
    );

    batch.set(doc(db, 'workOrders', 'seed_ot_3'), {
      ownerId: uid,
      code: 'OT-0003',
      clientId: c3.id,
      clientName: c3.fullName,
      clientRut: c3.rut,
      clientPhone: '56962091174',
      assignedStaffId: 'seed_eq_1',
      assignedStaffName: 'Lucía Morales',
      entryDate: today,
      dueDate: '',
      status: 'Recibida',
      paymentMethod: 'Pendiente',
      deposit: 0,
      noticeDate: '',
      deliveryDate: '',
      notes: 'Avisar presupuesto antes de cambiar repuestos.',
      ...ot3Items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const services = [
      { id: 'seed_srv_1', name: 'Basta pantalón o jeans original', category: 'Basta', garmentDefault: 'Jeans', price: 7000, estimatedCost: 1200, notes: 'Mantiene costura original' },
      { id: 'seed_srv_2', name: 'Cambio de cierre chaqueta', category: 'Cambio de cierre', garmentDefault: 'Chaqueta', price: 14500, estimatedCost: 4500, notes: 'Incluye cierre metálico o diente perro' },
      { id: 'seed_srv_3', name: 'Ajuste cintura o entalle vestido', category: 'Ajuste', garmentDefault: 'Vestido', price: 16000, estimatedCost: 2200, notes: 'Toma de medidas en taller' },
      { id: 'seed_srv_4', name: 'Zurcido visible estilo sashiko', category: 'Zurcido', garmentDefault: 'Jeans', price: 12000, estimatedCost: 1800, notes: 'Refuerzo interior + bordado decorativo' },
      { id: 'seed_srv_5', name: 'Mantención máquina doméstica', category: 'Reparación máquina', garmentDefault: 'Máquina doméstica', price: 28000, estimatedCost: 5000, notes: 'Limpieza, lubricación y ajuste de tensión' },
    ];
    services.forEach((s) => {
      batch.set(doc(db, 'serviceCatalog', s.id), {
        ownerId: uid,
        name: s.name,
        category: s.category,
        garmentDefault: s.garmentDefault,
        price: s.price,
        estimatedCost: s.estimatedCost,
        notes: s.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'courses', 'seed_cur_1'), {
      ownerId: uid,
      code: 'CUR-0001',
      title: 'Costura Básica y Uso de Máquina Doméstica',
      description: 'Aprende a enhebrar, regular tensión, hacer bastas, cierres y tu primera bolsa de lino.',
      schedule: 'Sábados 10:00 – 13:00 hrs',
      sessions: 4,
      maxSeats: 6,
      enrolledCount: 2,
      price: 68000,
      materialCost: 14000,
      imageKey: 'cursoBasico',
      instructorId: 'seed_eq_1',
      instructorName: 'Lucía Morales',
      status: 'Abierto',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'courses', 'seed_cur_2'), {
      ownerId: uid,
      code: 'CUR-0002',
      title: 'Upcycling y Zurcido Visible (Sashiko)',
      description: 'Transforma tus jeans y chaquetas en piezas únicas combinando parches textiles y costura creativa.',
      schedule: 'Jueves 18:30 – 21:00 hrs',
      sessions: 2,
      maxSeats: 8,
      enrolledCount: 1,
      price: 42000,
      materialCost: 9500,
      imageKey: 'cursoUpcycling',
      instructorId: 'seed_eq_1',
      instructorName: 'Lucía Morales',
      status: 'Abierto',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'products', 'seed_prd_1'), {
      ownerId: uid,
      sku: 'TEL-001',
      name: 'Lino Natural Lavado 180g',
      line: 'Telas y Accesorios',
      category: 'Telas por metro',
      description: 'Ancho 1,45 m. Ideal para camisas, vestidos y bolsas reutilizables.',
      stock: 14,
      unit: 'metro',
      cost: 5200,
      price: 10900,
      sizeOrMeasure: '1,45 m ancho',
      imageKey: 'tiendaTelas',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'products', 'seed_prd_2'), {
      ownerId: uid,
      sku: 'ACC-014',
      name: 'Set Hilos Algodón + Botones Nácar',
      line: 'Telas y Accesorios',
      category: 'Mercería y accesorios',
      description: 'Incluye 4 bobinas en tonos ocre, índigo, salvia y crudo más 10 botones de nácar.',
      stock: 9,
      unit: 'set',
      cost: 4100,
      price: 8900,
      sizeOrMeasure: 'Pack 14 piezas',
      imageKey: 'tiendaTelas',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'products', 'seed_prd_3'), {
      ownerId: uid,
      sku: 'REC-001',
      name: 'Chaqueta Chore Patchwork Denim & Lino',
      line: 'Ropa Reciclada',
      category: 'Chaquetas únicas',
      description: 'Pieza única reconstruida a partir de jeans vintage y paneles de lino crudo con costuras vistas.',
      stock: 1,
      unit: 'pieza',
      cost: 16500,
      price: 54900,
      sizeOrMeasure: 'Talla M / Unisex',
      imageKey: 'tiendaReciclada',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'counters', uid), {
      ownerId: uid,
      lastClientNum: 3,
      lastOrderNum: 3,
      lastCourseNum: 2,
      lastSaleNum: 0,
      lastStaffNum: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStarterData');
  }
}

// --- Commit Integral .xlsm Multi-Sheet Import Plan with Auditable Batch & Log ---
export async function commitIntegralImportPlan(
  uid: string,
  plan: XlsmImportPlan,
  userEmail: string,
  existingOrderCodes: string[] = [],
  onProgress?: (label: string, current: number, total: number) => void
): Promise<ImportBatch> {
  const tempToRealClientId = new Map<string, string>();
  const usedOrderCodes = new Set(existingOrderCodes.map((c) => c.toUpperCase()));
  let clientsCreated = 0;
  let ordersCreated = 0;
  let coursesCreated = 0;
  let productsCreated = 0;

  const grandTotal =
    plan.newClients.length + plan.orders.length + plan.courses.length + plan.products.length;
  let doneCount = 0;

  // 1. Create new clients first so orders can reference real Firestore client IDs
  for (const cand of plan.newClients) {
    onProgress?.(
      `Creando clientes (${clientsCreated + 1}/${plan.newClients.length})...`,
      doneCount,
      grandTotal
    );
    const created = await createClient(uid, {
      rut: cand.rut,
      fullName: cand.fullName,
      phoneRaw: cand.phoneRaw,
      email: cand.email,
      notes: cand.notes || `Importado desde ${plan.fileName} (${cand.sheetName})`,
      createdAtDate: cand.createdAtDate,
      importBatchId: plan.batchId,
    });
    tempToRealClientId.set(cand.tempId, created.id);
    clientsCreated++;
    doneCount++;
  }

  // 2. Create work orders (linked OR explicitly unlinked with exact reason — NEVER "Cliente Importado")
  for (const o of plan.orders) {
    onProgress?.(
      `Importando órdenes (${ordersCreated + 1}/${plan.orders.length})...`,
      doneCount,
      grandTotal
    );
    const resolvedClientId =
      o.clientId || (o.clientTempId ? tempToRealClientId.get(o.clientTempId) || '' : '');
    const candidateCode =
      o.sourceOtCode && /^OT-\d{4,8}$/.test(o.sourceOtCode) ? o.sourceOtCode : undefined;
    // Only reuse the original Excel OT code when it does not already exist in Firestore
    const codeOverride =
      candidateCode && !usedOrderCodes.has(candidateCode.toUpperCase()) ? candidateCode : undefined;
    const created = await createWorkOrder(uid, {
      clientId: resolvedClientId,
      clientName: resolvedClientId ? o.clientName : '',
      clientRut: o.clientRut,
      clientPhone: o.clientPhone,
      assignedStaffName: o.assignedStaffName || '',
      serviceAxis: o.serviceAxis,
      unlinkedReason: resolvedClientId ? '' : o.unlinkedReason || 'celda_vacia',
      importBatchId: plan.batchId,
      sourceSheet: o.sourceSheet,
      sourceRow: o.sourceRow,
      machineInfo: o.machineInfo,
      entryDate: o.entryDate,
      dueDate: o.dueDate,
      status: o.status,
      paymentMethod: o.paymentMethod,
      deposit: o.deposit,
      noticeDate: o.noticeDate || '',
      deliveryDate: o.deliveryDate || '',
      notes: o.notes,
      items: o.items,
      codeOverride,
    });
    usedOrderCodes.add(created.code.toUpperCase());
    ordersCreated++;
    doneCount++;
  }

  // 3. Create courses
  for (const c of plan.courses) {
    onProgress?.(
      `Importando cursos (${coursesCreated + 1}/${plan.courses.length})...`,
      doneCount,
      grandTotal
    );
    await saveCourse(uid, {
      title: c.title,
      description: c.description,
      schedule: c.schedule,
      sessions: c.sessions,
      maxSeats: c.maxSeats,
      enrolledCount: 0,
      price: c.price,
      materialCost: c.materialCost,
      imageKey: 'cursoBasico',
      instructorId: '',
      instructorName: c.instructorName,
      status: 'Abierto',
    });
    coursesCreated++;
    doneCount++;
  }

  // 4. Create products (including reused textiles + hygienization traceability)
  for (const p of plan.products) {
    onProgress?.(
      `Importando productos (${productsCreated + 1}/${plan.products.length})...`,
      doneCount,
      grandTotal
    );
    await saveProduct(uid, {
      sku: p.sku,
      name: p.name,
      line: p.line,
      category: p.category,
      description: p.description,
      stock: p.stock,
      unit: p.unit,
      cost: p.cost,
      price: p.price,
      sizeOrMeasure: p.sizeOrMeasure,
      imageKey: p.line === 'Ropa Reciclada' ? 'tiendaReciclada' : 'tiendaTelas',
      active: true,
      importBatchId: plan.batchId,
      originSource: p.originSource,
      cutDate: p.cutDate,
      hygienization: p.hygienization,
    });
    productsCreated++;
    doneCount++;
  }
  onProgress?.('Guardando resumen de auditoría...', grandTotal, grandTotal);

  // 5. Persist auditable import batch summary & audit log entry
  const nowISO = new Date().toISOString();
  const batchDoc: ImportBatch = {
    id: plan.batchId,
    ownerId: uid,
    fileName: clampStr(plan.fileName, 180),
    importedAtISO: nowISO,
    totalRows: safeNonNeg(plan.totalRows),
    linkedCount: safeNonNeg(plan.linkedCount),
    unlinkedCount: safeNonNeg(plan.unlinkedCount),
    clientsCreated,
    ordersCreated,
    coursesCreated,
    productsCreated,
    reasonCounts: plan.reasonCounts,
    sheetSummaries: plan.sheetSummaries.slice(0, 40),
    issues: plan.issues.slice(0, 100),
  };

  try {
    const b = writeBatch(db);
    b.set(doc(db, 'importBatches', plan.batchId), {
      ownerId: uid,
      fileName: batchDoc.fileName,
      importedAtISO: batchDoc.importedAtISO,
      totalRows: batchDoc.totalRows,
      linkedCount: batchDoc.linkedCount,
      unlinkedCount: batchDoc.unlinkedCount,
      clientsCreated: batchDoc.clientsCreated,
      ordersCreated: batchDoc.ordersCreated,
      coursesCreated: batchDoc.coursesCreated,
      productsCreated: batchDoc.productsCreated,
      reasonCounts: batchDoc.reasonCounts,
      sheetSummaries: batchDoc.sheetSummaries,
      issues: batchDoc.issues,
      createdAt: serverTimestamp(),
    });
    const logId = generateShortId('log');
    b.set(doc(db, 'auditLogs', logId), {
      ownerId: uid,
      action: 'xlsm_import',
      entityType: 'workbook',
      mode: 'import',
      count: batchDoc.totalRows,
      dependentCount: clientsCreated + ordersCreated + coursesCreated + productsCreated,
      filterSummary: clampStr(`Archivo: ${plan.fileName}`, 300),
      reason: clampStr(
        `Asociadas: ${plan.linkedCount} | No asociadas: ${plan.unlinkedCount}`,
        400
      ),
      idsPreview: [plan.batchId],
      performedByEmail: clampStr(userEmail, 160),
      createdAtISO: nowISO,
      createdAt: serverTimestamp(),
    });
    await b.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `importBatches/${plan.batchId}`);
  }

  return batchDoc;
}

// --- Bulk Delete with Dependency Handling & Audit Log ---
export async function bulkDeleteEntities(
  uid: string,
  params: {
    entityType: AuditEntityType;
    mode: 'selected' | 'all' | 'filtered';
    ids: string[];
    dependentOrderIds?: string[];
    dependentModuleIds?: string[];
    filterSummary: string;
    reason: string;
    userEmail: string;
  }
): Promise<{ deletedCount: number; dependentCount: number }> {
  const uniqueIds = Array.from(new Set(params.ids.filter(Boolean)));
  const depOrders = Array.from(new Set((params.dependentOrderIds || []).filter(Boolean)));
  const depModules = Array.from(new Set((params.dependentModuleIds || []).filter(Boolean)));

  const ops: { col: string; id: string }[] = [];
  depOrders.forEach((id) => ops.push({ col: 'workOrders', id }));
  depModules.forEach((id) => ops.push({ col: 'courseModules', id }));
  uniqueIds.forEach((id) => ops.push({ col: params.entityType, id }));

  // Chunk into safe Firestore batches (<= 250 writes each)
  const chunkSize = 250;
  try {
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batch = writeBatch(db);
      ops.slice(i, i + chunkSize).forEach((op) => {
        batch.delete(doc(db, op.col, op.id));
      });
      await batch.commit();
    }

    const logId = generateShortId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      ownerId: uid,
      action: 'bulk_delete',
      entityType: params.entityType,
      mode: params.mode,
      count: uniqueIds.length,
      dependentCount: depOrders.length + depModules.length,
      filterSummary: clampStr(params.filterSummary, 300),
      reason: clampStr(params.reason || 'Eliminación por lotes solicitada por usuario', 400),
      idsPreview: uniqueIds.slice(0, 50),
      performedByEmail: clampStr(params.userEmail, 160),
      createdAtISO: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });

    return {
      deletedCount: uniqueIds.length,
      dependentCount: depOrders.length + depModules.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bulkDelete/${params.entityType}`);
  }
}

// --- Support Tickets (Chatbot -> Human Escalation Notifications) ---
export async function createSupportTicket(
  ownerId: string,
  input: {
    clientName: string;
    clientPhone: string;
    otCode?: string;
    question: string;
    channel: 'portal_chatbot' | 'whatsapp';
  }
): Promise<SupportTicket> {
  const id = generateShortId('tkt');
  const nowISO = new Date().toISOString();
  const payload = {
    ownerId: clampStr(ownerId, 128),
    clientName: clampStr(input.clientName || 'Visitante portal', 120),
    clientPhone: clampStr(input.clientPhone, 24),
    otCode: clampStr(input.otCode, 32),
    question: clampStr(input.question, 800),
    channel: input.channel,
    status: 'Pendiente' as TicketStatus,
    assignedStaffName: '',
    replyNote: '',
    createdAtISO: nowISO,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'supportTickets', id), payload);
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { id, ...rest } as SupportTicket;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function updateSupportTicketStatus(
  id: string,
  status: TicketStatus,
  assignedStaffName?: string,
  replyNote?: string
): Promise<void> {
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (assignedStaffName !== undefined) patch.assignedStaffName = clampStr(assignedStaffName, 140);
  if (replyNote !== undefined) patch.replyNote = clampStr(replyNote, 500);
  try {
    await updateDoc(doc(db, 'supportTickets', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${id}`);
  }
}

export async function deleteSupportTicket(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'supportTickets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `supportTickets/${id}`);
  }
}

// --- Public Safe Projections (Zero PII, Zero Internal Costs) ---
function toPublicProductPayload(p: Product) {
  const payload: Record<string, unknown> = {
    ownerId: clampStr(p.ownerId, 128),
    sku: clampStr(p.sku, 40),
    name: clampStr(p.name, 140),
    line: p.line,
    category: clampStr(p.category, 80),
    description: clampStr(p.description, 600),
    stock: safeNonNeg(p.stock),
    unit: clampStr(p.unit || 'unidad', 30),
    price: safeNonNeg(p.price),
    sizeOrMeasure: clampStr(p.sizeOrMeasure, 60),
    imageKey: clampStr(p.imageKey || (p.line === 'Ropa Reciclada' ? 'tiendaReciclada' : 'tiendaTelas'), 60),
    active: Boolean(p.active),
    updatedAt: serverTimestamp(),
  };
  if (p.photoUrl) payload.photoUrl = clampStr(p.photoUrl, 220000);
  if (p.originSource) payload.originSource = p.originSource;
  if (p.hygienization) {
    payload.hygienization = {
      preCutDone: Boolean(p.hygienization.preCutDone),
      focalizedClean: Boolean(p.hygienization.focalizedClean),
      neutralSoap: Boolean(p.hygienization.neutralSoap),
      whiteVinegar: Boolean(p.hygienization.whiteVinegar),
      naturalHerbs: Boolean(p.hygienization.naturalHerbs),
      sunDried: Boolean(p.hygienization.sunDried),
      steamIroned: Boolean(p.hygienization.steamIroned),
      date: clampStr(p.hygienization.date, 20),
      notes: clampStr(p.hygienization.notes, 300),
    };
  }
  return payload;
}

export async function upsertPublicProductProjection(product: Product): Promise<void> {
  await setDoc(doc(db, 'publicCatalog', product.id), toPublicProductPayload(product));
}

export async function upsertPublicCourseProjection(course: Course): Promise<void> {
  await setDoc(doc(db, 'publicCourses', course.id), {
    ownerId: clampStr(course.ownerId, 128),
    code: clampStr(course.code, 32),
    title: clampStr(course.title, 140),
    description: clampStr(course.description, 800),
    schedule: clampStr(course.schedule, 160),
    sessions: safeNonNeg(course.sessions),
    maxSeats: Math.max(1, safeNonNeg(course.maxSeats)),
    enrolledCount: safeNonNeg(course.enrolledCount),
    price: safeNonNeg(course.price),
    imageKey: clampStr(course.imageKey || 'cursoBasico', 60),
    status: course.status,
    updatedAt: serverTimestamp(),
  });
}

export async function upsertPublicServiceProjection(service: ServiceCatalogItem): Promise<void> {
  await setDoc(doc(db, 'publicServices', service.id), {
    ownerId: clampStr(service.ownerId, 128),
    name: clampStr(service.name, 120),
    category: clampStr(service.category, 60),
    garmentDefault: clampStr(service.garmentDefault, 60),
    price: safeNonNeg(service.price),
    notes: clampStr(service.notes, 400),
    updatedAt: serverTimestamp(),
  });
}

export async function syncAllPublicProjections(
  products: Product[],
  courses: Course[],
  services: ServiceCatalogItem[]
): Promise<{ productsCount: number; coursesCount: number; servicesCount: number }> {
  try {
    const ops: { col: string; id: string; data: Record<string, unknown> }[] = [];
    products.slice(0, 120).forEach((p) => {
      ops.push({ col: 'publicCatalog', id: p.id, data: toPublicProductPayload(p) });
    });
    courses.slice(0, 60).forEach((c) => {
      ops.push({
        col: 'publicCourses',
        id: c.id,
        data: {
          ownerId: clampStr(c.ownerId, 128),
          code: clampStr(c.code, 32),
          title: clampStr(c.title, 140),
          description: clampStr(c.description, 800),
          schedule: clampStr(c.schedule, 160),
          sessions: safeNonNeg(c.sessions),
          maxSeats: Math.max(1, safeNonNeg(c.maxSeats)),
          enrolledCount: safeNonNeg(c.enrolledCount),
          price: safeNonNeg(c.price),
          imageKey: clampStr(c.imageKey || 'cursoBasico', 60),
          status: c.status,
          updatedAt: serverTimestamp(),
        },
      });
    });
    services.slice(0, 100).forEach((s) => {
      ops.push({
        col: 'publicServices',
        id: s.id,
        data: {
          ownerId: clampStr(s.ownerId, 128),
          name: clampStr(s.name, 120),
          category: clampStr(s.category, 60),
          garmentDefault: clampStr(s.garmentDefault, 60),
          price: safeNonNeg(s.price),
          notes: clampStr(s.notes, 400),
          updatedAt: serverTimestamp(),
        },
      });
    });

    const chunkSize = 150;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batch = writeBatch(db);
      ops.slice(i, i + chunkSize).forEach((op) => {
        batch.set(doc(db, op.col, op.id), op.data);
      });
      await batch.commit();
    }

    return {
      productsCount: Math.min(products.length, 120),
      coursesCount: Math.min(courses.length, 60),
      servicesCount: Math.min(services.length, 100),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicProjections/sync');
  }
}

// --- Promotional Banners CRUD (public read, owner/admin write) ---
export async function saveSiteBanner(
  uid: string,
  input: Omit<SiteBanner, 'id' | 'ownerId'> & { id?: string }
): Promise<SiteBanner> {
  const isNew = !input.id;
  const id = input.id || generateShortId('bnr');
  const data: Record<string, unknown> = {
    title: clampStr(input.title, 120),
    subtitle: clampStr(input.subtitle, 280),
    badge: clampStr(input.badge, 50),
    ctaLabel: clampStr(input.ctaLabel, 40),
    ctaTab: input.ctaTab,
    imageKey: clampStr(input.imageKey || 'hero', 60),
    active: Boolean(input.active),
    orderNum: Math.max(1, Math.min(999, Math.round(Number(input.orderNum) || 1))),
    updatedAt: serverTimestamp(),
  };
  if (input.photoUrl !== undefined) {
    data.photoUrl = clampStr(input.photoUrl, 220000);
  }
  try {
    if (isNew) {
      await setDoc(doc(db, 'siteBanners', id), {
        ownerId: uid,
        ...data,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'siteBanners', id), data);
    }
    const { updatedAt: _u, ...rest } = data;
    return { id, ownerId: uid, ...rest } as SiteBanner;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `siteBanners/${id}`);
  }
}

export async function deleteSiteBanner(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'siteBanners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `siteBanners/${id}`);
  }
}

// --- Public Web Orders (unauthenticated create, owner/admin read/manage) ---
export async function createWebOrder(
  ownerId: string,
  input: {
    clientName: string;
    clientPhone: string;
    clientRut?: string;
    itemType: WebOrderItemType;
    itemId: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    paymentChoice?: PaymentChoice;
    notes: string;
  }
): Promise<WebOrder> {
  const id = generateShortId('ped');
  const suffix = String(Math.floor(100000 + Math.random() * 899999));
  const code = `PED-${suffix}`;
  const quantity = Math.max(1, Math.min(999, Number(input.quantity) || 1));
  const unitPrice = safeNonNeg(input.unitPrice);
  const totalAmount = safeNonNeg(quantity * unitPrice);
  const nowISO = new Date().toISOString();
  const safeChoice: PaymentChoice =
    input.paymentChoice === 'mercado_pago' || input.paymentChoice === 'transferencia'
      ? input.paymentChoice
      : 'coordinar';
  const payload: Record<string, unknown> = {
    ownerId: clampStr(ownerId, 128),
    code,
    clientName: clampStr(input.clientName, 140),
    clientPhone: clampStr(input.clientPhone, 24),
    clientRut: clampStr(formatRUT(input.clientRut), 20),
    itemType: input.itemType,
    itemId: clampStr(input.itemId, 128),
    itemName: clampStr(input.itemName, 140),
    quantity,
    unitPrice,
    totalAmount,
    paymentChoice: safeChoice,
    notes: clampStr(input.notes, 600),
    status: 'Recibida' as WebOrderStatus,
    createdAtISO: nowISO,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'webOrders', id), payload);
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { id, ...rest } as WebOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `webOrders/${id}`);
  }
}

export async function updateWebOrderStatus(
  id: string,
  status: WebOrderStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'webOrders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `webOrders/${id}`);
  }
}

export async function deleteWebOrder(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'webOrders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `webOrders/${id}`);
  }
}

// --- Team Access Requests (Email/Password & Google registration + Admin approval gate) ---
export async function submitTeamAccessRequest(
  uid: string,
  input: {
    email: string;
    fullName: string;
    rut?: string;
    phone?: string;
    photoUrl?: string;
    authMethod?: 'email' | 'google';
    commissionPct?: number;
    requestedRole: StaffRole;
    notes?: string;
  }
): Promise<TeamAccessRequest> {
  const nowISO = new Date().toISOString();
  const safeCommission = Math.min(100, Math.max(0, Number(input.commissionPct) || 0));
  const payload: Record<string, unknown> = {
    uid: clampStr(uid, 128),
    email: clampStr(input.email.toLowerCase(), 160),
    fullName: clampStr(input.fullName, 140),
    rut: clampStr(formatRUT(input.rut), 20),
    phone: clampStr(input.phone, 24),
    photoUrl: clampStr(input.photoUrl, 220000),
    authMethod: input.authMethod === 'google' ? 'google' : 'email',
    commissionPct: safeCommission,
    staffId: '',
    requestedRole: input.requestedRole,
    assignedRole: input.requestedRole,
    status: 'Pendiente' as TeamAccessStatus,
    workspaceOwnerId: '',
    notes: clampStr(input.notes, 400),
    createdAtISO: nowISO,
    updatedAtISO: nowISO,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'teamAccessRequests', uid), payload);
    const { createdAt: _c, updatedAt: _u, ...rest } = payload;
    return { id: uid, ...rest } as TeamAccessRequest;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teamAccessRequests/${uid}`);
  }
}

export function subscribeMyTeamAccess(
  uid: string,
  onData: (req: TeamAccessRequest | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'teamAccessRequests', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as object) } as TeamAccessRequest);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeAllTeamAccessRequests(
  onData: (rows: TeamAccessRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'teamAccessRequests'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as object) }) as TeamAccessRequest)
        .sort((a, b) => (b.createdAtISO || '').localeCompare(a.createdAtISO || ''));
      onData(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function updateTeamAccessDecision(
  reqUid: string,
  input: {
    status: TeamAccessStatus;
    assignedRole: StaffRole;
    workspaceOwnerId: string;
    commissionPct?: number;
    staffId?: string;
    notes?: string;
  }
): Promise<void> {
  const nowISO = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: input.status,
    assignedRole: input.assignedRole,
    workspaceOwnerId: input.status === 'Aprobado' ? clampStr(input.workspaceOwnerId, 128) : '',
    updatedAtISO: nowISO,
    updatedAt: serverTimestamp(),
  };
  if (input.commissionPct !== undefined) {
    patch.commissionPct = Math.min(100, Math.max(0, Number(input.commissionPct) || 0));
  }
  if (input.staffId !== undefined) {
    patch.staffId = clampStr(input.staffId, 128);
  }
  if (input.notes !== undefined) {
    patch.notes = clampStr(input.notes, 400);
  }
  try {
    await updateDoc(doc(db, 'teamAccessRequests', reqUid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teamAccessRequests/${reqUid}`);
  }
}

export async function deleteTeamAccessRequest(reqUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teamAccessRequests', reqUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamAccessRequests/${reqUid}`);
  }
}

// --- Public Site Settings (Payment links, bank transfer info & verified social URLs; zero secrets) ---
export const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/basta_lu_/';
export const DEFAULT_LINKTREE_URL = 'https://linktr.ee/BASTA_LU';
export const DEFAULT_BUSINESS_ADDRESS = 'Esmeralda 467, Local C, La Unión, Región de Los Ríos';
export const DEFAULT_BUSINESS_HOURS = '10:00 a 18:00 hrs · Horario continuado';
export const DEFAULT_WHATSAPP_PHONE = '56985959652';
export const DEFAULT_BANNER_INTERVAL_SECONDS = 7;

export const BUSINESS_INFO = {
  legalName: 'BastaLU SpA',
  rut: '78.492.952-3',
  businessActivity:
    'Reparación, reutilización y venta al por menor de prendas de vestir y accesorios textiles upcycled.',
  address: 'Esmeralda 467 Local C',
  commune: 'La Unión',
  region: 'Los Ríos',
  fullAddress: DEFAULT_BUSINESS_ADDRESS,
  hours: DEFAULT_BUSINESS_HOURS,
  email: 'Contacto.bastalu@gmail.com',
  phoneDisplay: '+56 9 8595 9652',
  phoneDigits: DEFAULT_WHATSAPP_PHONE,
  instagramHandle: '@basta_lu_',
  instagramUrl: DEFAULT_INSTAGRAM_URL,
  linktreeUrl: DEFAULT_LINKTREE_URL,
} as const;

export function subscribePublicSiteSettings(
  onData: (settings: SiteSettings | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'siteSettings'), limit(1));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const d = snap.docs[0];
      onData({ ...(d.data() as SiteSettings), ownerId: d.id });
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveSiteSettings(
  ownerId: string,
  input: Omit<SiteSettings, 'ownerId' | 'updatedAtISO'>
): Promise<SiteSettings> {
  const nowISO = new Date().toISOString();
  const payload = {
    ownerId: clampStr(ownerId, 128),
    mercadoPagoUrl: clampStr(sanitizeSafeExternalUrl(input.mercadoPagoUrl), 400),
    bankName: clampStr(input.bankName, 80),
    bankAccountType: clampStr(input.bankAccountType, 60),
    bankAccountNumber: clampStr(input.bankAccountNumber, 40),
    bankRut: clampStr(formatRUT(input.bankRut), 20),
    bankHolder: clampStr(input.bankHolder, 120),
    bankEmail: clampStr(input.bankEmail, 160),
    whatsappPhone: clampStr(input.whatsappPhone.replace(/[^\d+]/g, ''), 24),
    instagramUrl: clampStr(sanitizeSafeExternalUrl(input.instagramUrl) || DEFAULT_INSTAGRAM_URL, 300),
    linktreeUrl: clampStr(sanitizeSafeExternalUrl(input.linktreeUrl) || DEFAULT_LINKTREE_URL, 300),
    facebookUrl: clampStr(sanitizeSafeExternalUrl(input.facebookUrl), 300),
    tiktokUrl: clampStr(sanitizeSafeExternalUrl(input.tiktokUrl), 300),
    youtubeUrl: clampStr(sanitizeSafeExternalUrl(input.youtubeUrl), 300),
    bannerIntervalSeconds: Math.min(
      15,
      Math.max(3, Math.round(Number(input.bannerIntervalSeconds) || DEFAULT_BANNER_INTERVAL_SECONDS))
    ),
    updatedAtISO: nowISO,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'siteSettings', ownerId), payload);
    const { updatedAt: _u, ...rest } = payload;
    return rest as SiteSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `siteSettings/${ownerId}`);
  }
}



