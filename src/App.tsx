import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Palette,
  RefreshCw,
  Scissors,
  ShoppingBag,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  auth,
  AuthErrorInfo,
  googleProvider,
  parseFriendlyAuthError,
  parseFriendlyFirestoreError,
} from './lib/firebase';
import {
  bulkDeleteEntities,
  commitIntegralImportPlan,
  createClient,
  createEnrollment,
  createWorkOrder,
  deleteClientDoc,
  deleteCourseDoc,
  deleteCourseModuleDoc,
  deleteProductDoc,
  deleteServiceCatalogItem,
  deleteStaffMember,
  deleteWorkOrderDoc,
  loadAllWorkspaceData,
  mergeClients,
  registerSale,
  saveCourse,
  saveCourseModule,
  saveProduct,
  saveServiceCatalogItem,
  saveStaffMember,
  seedStarterData,
  updateClient,
  updateEnrollmentPayment,
  updateWorkOrder,
  updateWorkOrderNoticeDate,
} from './lib/dataService';
import {
  AppSection,
  AuditLogEntry,
  Client,
  Course,
  CourseModule,
  Enrollment,
  ImportBatch,
  PaymentMethod,
  Product,
  Sale,
  ServiceCatalogItem,
  StaffMember,
  TallerTab,
  WorkOrder,
} from './types/models';
import { ASSETS } from './utils/formatters';
import { XlsmImportPlan } from './utils/xlsmImporter';
import { BulkDeletePreview } from './components/BulkDeleteBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingAuth } from './components/LandingAuth';
import { DashboardView } from './components/DashboardView';
import { TallerView } from './components/TallerView';
import { CoursesView } from './components/CoursesView';
import { StoreView } from './components/StoreView';
import { StaffView } from './components/StaffView';
import { WorkOrderModal } from './components/WorkOrderModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { ImageWithFallback } from './components/ImageWithFallback';
import { WhatsAppTemplateType } from './utils/whatsapp';
import {
  applyThemeToDocument,
  ATELIER_THEMES,
  getThemeById,
  loadSavedSidebarStyle,
  loadSavedThemeId,
  saveThemePreferences,
  SidebarStyle,
  ThemeId,
} from './utils/themes';

const NAV_ITEMS: {
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  image: string;
  imageAlt: string;
}[] = [
  {
    id: 'panel',
    label: 'Panel general',
    shortLabel: 'Panel',
    icon: LayoutDashboard,
    image: ASSETS.hero,
    imageAlt: 'Taller BASTA LU',
  },
  {
    id: 'taller',
    label: 'Taller y Reparación',
    shortLabel: 'Taller',
    icon: Scissors,
    image: ASSETS.cursoUpcycling,
    imageAlt: 'Costura y upcycling',
  },
  {
    id: 'cursos',
    label: 'Cursos de Costura',
    shortLabel: 'Cursos',
    icon: GraduationCap,
    image: ASSETS.cursoBasico,
    imageAlt: 'Clases de costura',
  },
  {
    id: 'tienda',
    label: 'Telas y Reciclaje',
    shortLabel: 'Tienda',
    icon: ShoppingBag,
    image: ASSETS.tiendaReciclada,
    imageAlt: 'Ropa reciclada y telas',
  },
  {
    id: 'equipo',
    label: 'Equipo',
    shortLabel: 'Equipo',
    icon: Users,
    image: ASSETS.tiendaTelas,
    imageAlt: 'Insumos y equipo',
  },
];

function BastaLuApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);

  const [section, setSection] = useState<AppSection>('panel');
  const [tallerTab, setTallerTab] = useState<TallerTab>('ordenes');

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [serviceCatalog, setServiceCatalog] = useState<ServiceCatalogItem[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseModules, setCourseModules] = useState<CourseModule[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Modals
  const [otModalOpen, setOtModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<WorkOrder | null>(null);
  const [waOrder, setWaOrder] = useState<WorkOrder | null>(null);
  const [waTemplate, setWaTemplate] = useState<WhatsAppTemplateType>('recepcion');
  const [autoEditClientId, setAutoEditClientId] = useState<string | null>(null);
  const [autoOpenNewClient, setAutoOpenNewClient] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [themeId, setThemeId] = useState<ThemeId>(() => loadSavedThemeId());
  const [sidebarStyle, setSidebarStyle] = useState<SidebarStyle>(() => loadSavedSidebarStyle());
  const [mobileThemeOpen, setMobileThemeOpen] = useState(false);

  const activeTheme = getThemeById(themeId);

  useEffect(() => {
    applyThemeToDocument(activeTheme);
    saveThemePreferences(themeId, sidebarStyle);
  }, [activeTheme, themeId, sidebarStyle]);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline' | 'error'>(
    () => (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle')
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const lastSyncTimestampRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const refreshData = useCallback(
    async (uid: string, opts?: { silent?: boolean; manual?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setSyncStatus('offline');
        if (opts?.manual) {
          showToast('Sin conexión. Tus cambios se sincronizarán al volver internet.');
        }
        return;
      }

      if (!silent) setLoadingData(true);
      setSyncStatus('syncing');
      try {
        const data = await loadAllWorkspaceData(uid);
        setClients(data.clients);
        setStaff(data.staff);
        setWorkOrders(data.workOrders);
        setServiceCatalog(data.serviceCatalog);
        setCourses(data.courses);
        setCourseModules(data.courseModules);
        setEnrollments(data.enrollments);
        setProducts(data.products);
        setSales(data.sales);
        setImportBatches(data.importBatches);
        setAuditLogs(data.auditLogs);
        lastSyncTimestampRef.current = Date.now();
        const now = new Date();
        setLastSyncedAt(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
        );
        setSyncStatus('synced');
        if (opts?.manual) {
          showToast('Datos sincronizados con la nube.');
        }
      } catch (err) {
        setSyncStatus('error');
        if (opts?.manual || !silent) {
          showToast(parseFriendlyFirestoreError(err));
        }
      } finally {
        if (!silent) setLoadingData(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (authReady && user?.uid) {
      void refreshData(user.uid);
    }
  }, [authReady, user?.uid, refreshData]);

  // Multi-device & multi-network auto-sync (throttled to respect Firestore read quota)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (user?.uid) {
        void refreshData(user.uid, { silent: true });
      } else {
        setSyncStatus('idle');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    const handleVisibilityOrFocus = () => {
      if (!user?.uid) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastSyncTimestampRef.current;
      if (elapsed >= 30_000) {
        void refreshData(user.uid, { silent: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [user?.uid, refreshData]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(parseFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    lastSyncTimestampRef.current = 0;
    setLastSyncedAt(null);
    setSyncStatus(isOnline ? 'idle' : 'offline');
    setClients([]);
    setStaff([]);
    setWorkOrders([]);
    setServiceCatalog([]);
    setCourses([]);
    setCourseModules([]);
    setEnrollments([]);
    setProducts([]);
    setSales([]);
    setImportBatches([]);
    setAuditLogs([]);
  };

  const handleNavigate = (next: AppSection, tab?: TallerTab) => {
    setSection(next);
    if (tab) setTallerTab(tab);
  };

  const handleSeedDemo = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedStarterData(user.uid);
      await refreshData(user.uid);
      showToast('Datos de ejemplo cargados en BASTA LU.');
    } finally {
      setSeeding(false);
    }
  };

  // --- Client handlers ---
  const handleCreateClient = async (input: {
    rut: string;
    fullName: string;
    phoneRaw: string;
    email: string;
    notes: string;
    createdAtDate: string;
  }) => {
    if (!user) return;
    const created = await createClient(user.uid, input);
    setClients((prev) => [created, ...prev]);
    showToast(`Cliente ${created.code} creado.`);
  };

  const handleQuickCreateClient = async (input: {
    fullName: string;
    phoneRaw: string;
    rut: string;
  }): Promise<Client> => {
    if (!user) throw new Error('Sesión expirada');
    const created = await createClient(user.uid, {
      ...input,
      email: '',
      notes: '',
    });
    setClients((prev) => [created, ...prev]);
    showToast(`Cliente ${created.code} agregado al CRM.`);
    return created;
  };

  const handleUpdateClient = async (
    id: string,
    input: {
      rut: string;
      fullName: string;
      phoneRaw: string;
      email: string;
      notes: string;
      createdAtDate: string;
    }
  ) => {
    const relatedOrders = workOrders.filter((o) => o.clientId === id);
    const patch = await updateClient(id, input, relatedOrders);
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    // Keep client snapshot fresh in local OT list too
    setWorkOrders((prev) =>
      prev.map((o) =>
        o.clientId === id
          ? {
              ...o,
              clientName: patch.fullName ?? o.clientName,
              clientRut: patch.rut ?? o.clientRut,
              clientPhone: patch.phone ?? o.clientPhone,
            }
          : o
      )
    );
    showToast('Cliente actualizado.');
  };

  // --- Staff handlers ---
  const handleSaveStaff = async (
    input: Omit<StaffMember, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
  ) => {
    if (!user) return;
    const saved = await saveStaffMember(user.uid, input);
    setStaff((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
    });
    showToast(input.id ? 'Integrante actualizado.' : `Integrante ${saved.code} agregado.`);
  };

  const handleDeleteStaff = async (id: string) => {
    await deleteStaffMember(id);
    setStaff((prev) => prev.filter((s) => s.id !== id));
    showToast('Integrante eliminado.');
  };

  const handleDeleteClient = async (id: string) => {
    const relatedOrders = workOrders.filter((o) => o.clientId === id);
    try {
      await deleteClientDoc(id, relatedOrders);
      setClients((prev) => prev.filter((c) => c.id !== id));
      if (relatedOrders.length > 0) {
        setWorkOrders((prev) => prev.filter((o) => o.clientId !== id));
      }
      showToast(
        relatedOrders.length > 0
          ? `Cliente y ${relatedOrders.length} OT eliminadas.`
          : 'Cliente eliminado.'
      );
    } catch (err) {
      showToast(parseFriendlyFirestoreError(err));
      throw err;
    }
  };

  const handleMergeClients = async (source: Client, target: Client) => {
    const related = workOrders.filter((o) => o.clientId === source.id);
    await mergeClients(source, target, related);
    if (user) await refreshData(user.uid);
    showToast(`Clientes fusionados en ${target.code}.`);
  };

  // --- Work Order handlers ---
  const handleSaveOrder = async (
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
  ): Promise<WorkOrder> => {
    if (!user) throw new Error('Sesión no iniciada');
    if (editingId) {
      const patch = await updateWorkOrder(editingId, payload);
      let updated!: WorkOrder;
      setWorkOrders((prev) =>
        prev.map((o) => {
          if (o.id === editingId) {
            updated = { ...o, ...patch };
            return updated;
          }
          return o;
        })
      );
      showToast(`Orden ${updated?.code || ''} actualizada.`);
      return updated;
    }
    const created = await createWorkOrder(user.uid, payload);
    setWorkOrders((prev) => [created, ...prev]);
    showToast(`Orden ${created.code} registrada.`);
    return created;
  };

  const handleDeleteOrder = async (id: string) => {
    try {
      await deleteWorkOrderDoc(id);
      setWorkOrders((prev) => prev.filter((o) => o.id !== id));
      showToast('Orden eliminada.');
    } catch (err) {
      showToast(parseFriendlyFirestoreError(err));
      throw err;
    }
  };

  const handleWhatsAppSent = async (orderId: string) => {
    const dateStr = await updateWorkOrderNoticeDate(orderId);
    setWorkOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, noticeDate: dateStr } : o))
    );
  };

  // --- Service Catalog ---
  const handleSaveServiceItem = async (
    item: Omit<ServiceCatalogItem, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (!user) return;
    const saved = await saveServiceCatalogItem(user.uid, item);
    setServiceCatalog((prev) => {
      const exists = prev.some((x) => x.id === saved.id);
      const next = exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [...prev, saved];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    showToast('Tarifario actualizado.');
  };

  const handleDeleteServiceItem = async (id: string) => {
    await deleteServiceCatalogItem(id);
    setServiceCatalog((prev) => prev.filter((x) => x.id !== id));
    showToast('Servicio eliminado.');
  };

  // --- Integral Multi-Sheet .xlsm Import & Audit ---
  const handleCommitIntegralImport = async (
    plan: XlsmImportPlan,
    onProgress?: (label: string, current: number, total: number) => void
  ): Promise<ImportBatch> => {
    if (!user) throw new Error('Sesión no iniciada');
    try {
      const batch = await commitIntegralImportPlan(
        user.uid,
        plan,
        user.email || '',
        workOrders.map((o) => o.code),
        onProgress
      );
      await refreshData(user.uid, { silent: true });
      showToast(
        `Importación completada: ${batch.ordersCreated} OT, ${batch.clientsCreated} clientes (${batch.unlinkedCount} sin asociar).`
      );
      return batch;
    } catch (err) {
      showToast(parseFriendlyFirestoreError(err));
      throw err;
    }
  };

  // --- Bulk Delete with Dependency Handling & Audit Log ---
  const handleBulkDeleteClients = async (preview: BulkDeletePreview, reason: string) => {
    if (!user) return;
    try {
      const res = await bulkDeleteEntities(user.uid, {
        entityType: 'clients',
        mode: preview.mode,
        ids: preview.ids,
        dependentOrderIds: preview.dependentIds || [],
        filterSummary: preview.filterSummary,
        reason,
        userEmail: user.email || '',
      });
      await refreshData(user.uid, { silent: true });
      showToast(
        res.dependentCount > 0
          ? `Eliminados ${res.deletedCount} clientes y ${res.dependentCount} OT relacionadas.`
          : `Eliminados ${res.deletedCount} clientes.`
      );
    } catch (err) {
      showToast(parseFriendlyFirestoreError(err));
      throw err;
    }
  };

  const handleBulkDeleteOrders = async (preview: BulkDeletePreview, reason: string) => {
    if (!user) return;
    try {
      const res = await bulkDeleteEntities(user.uid, {
        entityType: 'workOrders',
        mode: preview.mode,
        ids: preview.ids,
        filterSummary: preview.filterSummary,
        reason,
        userEmail: user.email || '',
      });
      await refreshData(user.uid, { silent: true });
      showToast(`Eliminadas ${res.deletedCount} órdenes de trabajo.`);
    } catch (err) {
      showToast(parseFriendlyFirestoreError(err));
      throw err;
    }
  };

  // --- Courses ---
  const handleSaveCourse = async (
    input: Omit<Course, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
  ) => {
    if (!user) return;
    const saved = await saveCourse(user.uid, input);
    setCourses((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
    });
    showToast('Curso guardado.');
  };

  const handleDeleteCourse = async (id: string) => {
    const relatedMods = courseModules.filter((m) => m.courseId === id);
    await deleteCourseDoc(id, relatedMods);
    setCourses((prev) => prev.filter((c) => c.id !== id));
    setCourseModules((prev) => prev.filter((m) => m.courseId !== id));
    showToast('Curso eliminado.');
  };

  const handleSaveCourseModule = async (
    input: Omit<CourseModule, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (!user) return;
    const saved = await saveCourseModule(user.uid, input);
    setCourseModules((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      const next = exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [...prev, saved];
      return next.sort(
        (a, b) => a.courseId.localeCompare(b.courseId) || a.orderNum - b.orderNum
      );
    });
    showToast(input.id ? 'Módulo actualizado.' : 'Módulo agregado al curso.');
  };

  const handleDeleteCourseModule = async (id: string) => {
    await deleteCourseModuleDoc(id);
    setCourseModules((prev) => prev.filter((m) => m.id !== id));
    showToast('Módulo eliminado.');
  };

  const handleCreateEnrollment = async (
    course: Course,
    input: {
      studentName: string;
      studentPhone: string;
      clientId: string;
      selectedModules?: string;
      amountPaid: number;
      totalFee: number;
      notes: string;
    }
  ) => {
    if (!user) return;
    const { enrollment, nextEnrolledCount } = await createEnrollment(user.uid, course, input);
    setEnrollments((prev) => [enrollment, ...prev]);
    setCourses((prev) =>
      prev.map((c) =>
        c.id === course.id
          ? {
              ...c,
              enrolledCount: nextEnrolledCount,
              status: nextEnrolledCount >= c.maxSeats ? 'Completo' : c.status,
            }
          : c
      )
    );
    showToast('Participante inscrito en el curso.');
  };

  const handleUpdateEnrollmentPayment = async (
    id: string,
    amountPaid: number,
    totalFee: number
  ) => {
    const patch = await updateEnrollmentPayment(id, amountPaid, totalFee);
    setEnrollments((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    showToast('Pago de curso actualizado.');
  };

  // --- Store ---
  const handleSaveProduct = async (
    input: Omit<Product, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (!user) return;
    const saved = await saveProduct(user.uid, input);
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      const next = exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    showToast('Producto guardado.');
  };

  const handleDeleteProduct = async (id: string) => {
    await deleteProductDoc(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('Producto eliminado.');
  };

  const handleRegisterSale = async (
    product: Product,
    input: {
      quantity: number;
      paymentMethod: PaymentMethod;
      clientName: string;
      clientPhone: string;
      sellerId?: string;
      sellerName?: string;
      notes: string;
    }
  ): Promise<Sale> => {
    if (!user) throw new Error('Sesión no iniciada');
    const { sale, nextStock } = await registerSale(user.uid, product, input);
    setSales((prev) => [sale, ...prev]);
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, stock: nextStock } : p))
    );
    return sale;
  };

  // Auth loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center">
        <p className="font-display text-xl text-[#1F364D]">BASTA LU</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingAuth
        onSignIn={handleSignIn}
        loading={authLoading}
        error={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col lg:flex-row">
      {/* Desktop & Notebook Sidebar — supports Solid Theme Color OR Clean Light style */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:w-56 xl:w-64 lg:shrink-0 sticky top-0 h-[100dvh] transition-colors ${
          sidebarStyle === 'solid'
            ? 'bg-[#1F364D] text-white border-r border-black/10'
            : 'bg-white text-[#1C1F26] border-r border-[#E5E2DC]'
        }`}
      >
        <div
          className={`px-4 xl:px-6 py-4 xl:py-5 border-b ${
            sidebarStyle === 'solid' ? 'border-white/15' : 'border-[#F0EDE7]'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavigate('panel')}
            className="text-left w-full"
          >
            <span
              className={`font-display text-xl xl:text-2xl font-semibold tracking-tight block ${
                sidebarStyle === 'solid' ? 'text-white' : 'text-[#1F364D]'
              }`}
            >
              BASTA LU
            </span>
            <span
              className={`text-[11px] mt-0.5 block ${
                sidebarStyle === 'solid' ? 'text-white/75' : 'text-[#5B616E]'
              }`}
            >
              Cuando la reparación toma sentido
            </span>
          </button>
          <div
            className={`mt-3 rounded-lg overflow-hidden h-16 xl:h-20 border ${
              sidebarStyle === 'solid' ? 'border-white/20' : 'border-[#E5E2DC]'
            }`}
          >
            <ImageWithFallback
              src={activeTheme.heroImage}
              alt="Taller de costura BASTA LU"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <nav className="flex-1 p-2.5 xl:p-3 space-y-1 xl:space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            const navClass =
              sidebarStyle === 'solid'
                ? active
                  ? 'bg-white text-[#1F364D] shadow-xs'
                  : 'text-white/85 hover:bg-white/12 hover:text-white'
                : active
                ? 'bg-[#1F364D] text-white'
                : 'text-[#5B616E] hover:bg-[#F0EDE7] hover:text-[#1C1F26]';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 xl:gap-3 px-2.5 py-2 rounded-lg text-[13px] xl:text-sm font-medium transition-colors whitespace-nowrap ${navClass}`}
              >
                <div
                  className={`w-7 h-7 xl:w-8 xl:h-8 rounded-md overflow-hidden shrink-0 ${
                    active
                      ? sidebarStyle === 'solid'
                        ? 'ring-1 ring-[#1F364D]/25'
                        : 'ring-1 ring-white/40'
                      : sidebarStyle === 'solid'
                      ? 'ring-1 ring-white/20'
                      : 'border border-[#E5E2DC]'
                  }`}
                >
                  <ImageWithFallback
                    src={item.image}
                    alt={item.imageAlt}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Theme & Menu Color Selector */}
        <div
          className={`px-3 xl:px-4 py-3 border-t space-y-2.5 ${
            sidebarStyle === 'solid' ? 'border-white/15' : 'border-[#F0EDE7]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span
              className={`text-[11px] font-medium inline-flex items-center gap-1.5 ${
                sidebarStyle === 'solid' ? 'text-white/80' : 'text-[#5B616E]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Tema: {activeTheme.name.split(' ')[0]}
            </span>
            <button
              type="button"
              onClick={() => setSidebarStyle((s) => (s === 'solid' ? 'light' : 'solid'))}
              className={`text-[10px] font-medium px-2 py-0.5 rounded border transition-colors ${
                sidebarStyle === 'solid'
                  ? 'border-white/25 text-white hover:bg-white/15'
                  : 'border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]'
              }`}
            >
              {sidebarStyle === 'solid' ? 'Claro' : 'Color'}
            </button>
          </div>
          <div className="flex items-center gap-2 px-1">
            {ATELIER_THEMES.map((t) => {
              const selected = t.id === themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  title={t.name}
                  aria-label={`Tema ${t.name}`}
                  style={{ backgroundColor: t.swatch }}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    selected
                      ? sidebarStyle === 'solid'
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-transparent scale-105'
                        : 'ring-2 ring-[#1C1F26] ring-offset-2 scale-105'
                      : 'opacity-80 hover:opacity-100 hover:scale-105'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div
          className={`p-3 xl:p-4 border-t space-y-2 ${
            sidebarStyle === 'solid' ? 'border-white/15' : 'border-[#F0EDE7]'
          }`}
        >
          <div className="px-2">
            <p
              className={`text-xs font-medium truncate ${
                sidebarStyle === 'solid' ? 'text-white' : 'text-[#1C1F26]'
              }`}
            >
              {user.displayName || 'Taller BASTA LU'}
            </p>
            <p
              className={`text-[11px] truncate ${
                sidebarStyle === 'solid' ? 'text-white/70' : 'text-[#5B616E]'
              }`}
            >
              {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshData(user.uid, { silent: true, manual: true })}
            disabled={syncStatus === 'syncing'}
            title="Traer los últimos cambios guardados desde otros dispositivos"
            className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-medium rounded-lg transition-colors disabled:opacity-60 ${
              sidebarStyle === 'solid'
                ? 'text-white/85 hover:bg-white/12 hover:text-white'
                : 'text-[#5B616E] hover:bg-[#F0EDE7] hover:text-[#1C1F26]'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              {!isOnline || syncStatus === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                />
              )}
              <span className="truncate">
                {!isOnline || syncStatus === 'offline'
                  ? 'Sin conexión'
                  : syncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : syncStatus === 'error'
                  ? 'Reintentar'
                  : 'Sincronizar'}
              </span>
            </span>
            {isOnline && lastSyncedAt && syncStatus !== 'syncing' && (
              <span
                className={`font-mono text-[10px] tabular-nums shrink-0 ${
                  sidebarStyle === 'solid' ? 'text-white/60' : 'text-[#8C92A0]'
                }`}
              >
                {lastSyncedAt}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
              sidebarStyle === 'solid'
                ? 'text-white/85 hover:bg-white/12 hover:text-white'
                : 'text-[#5B616E] hover:bg-[#F0EDE7] hover:text-[#1C1F26]'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Slim Top Header */}
      <header
        className={`lg:hidden sticky top-0 z-30 border-b px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 transition-colors ${
          sidebarStyle === 'solid'
            ? 'bg-[#1F364D] text-white border-black/10'
            : 'bg-white/95 backdrop-blur-sm text-[#1C1F26] border-[#E5E2DC]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => handleNavigate('panel')}
            className={`font-display text-lg sm:text-xl font-semibold whitespace-nowrap shrink-0 ${
              sidebarStyle === 'solid' ? 'text-white' : 'text-[#1F364D]'
            }`}
          >
            BASTA LU
          </button>
          <span className={sidebarStyle === 'solid' ? 'text-white/40' : 'text-[#D6D2C9]'} aria-hidden="true">·</span>
          <span
            className={`text-xs font-medium truncate ${
              sidebarStyle === 'solid' ? 'text-white/85' : 'text-[#5B616E]'
            }`}
          >
            {NAV_ITEMS.find((i) => i.id === section)?.label}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() => void refreshData(user.uid, { silent: true, manual: true })}
            disabled={syncStatus === 'syncing'}
            className={`p-1.5 rounded-lg transition-colors disabled:opacity-60 ${
              sidebarStyle === 'solid' ? 'text-white/85 hover:bg-white/15' : 'text-[#5B616E] hover:bg-[#F0EDE7]'
            }`}
            aria-label="Sincronizar con la nube"
            title={
              !isOnline || syncStatus === 'offline'
                ? 'Sin conexión'
                : lastSyncedAt
                ? `Sincronizado ${lastSyncedAt}`
                : 'Sincronizar datos'
            }
          >
            {!isOnline || syncStatus === 'offline' ? (
              <WifiOff className="w-4 h-4" />
            ) : (
              <RefreshCw
                className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileThemeOpen((v) => !v)}
            className={`p-1.5 rounded-lg transition-colors ${
              sidebarStyle === 'solid' ? 'text-white/85 hover:bg-white/15' : 'text-[#5B616E] hover:bg-[#F0EDE7]'
            }`}
            aria-label="Cambiar tema y color del menú"
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className={`inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-lg shrink-0 ${
              sidebarStyle === 'solid' ? 'text-white/85 hover:bg-white/15' : 'text-[#5B616E] hover:bg-[#F0EDE7]'
            }`}
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Salir</span>
          </button>

          {mobileThemeOpen && (
            <div className="absolute right-0 top-10 z-50 w-56 bg-white text-[#1C1F26] border border-[#E5E2DC] rounded-xl shadow-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Tema de color</span>
                <button
                  type="button"
                  onClick={() => setSidebarStyle((s) => (s === 'solid' ? 'light' : 'solid'))}
                  className="text-[11px] font-medium px-2 py-0.5 rounded border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                >
                  {sidebarStyle === 'solid' ? 'Menú claro' : 'Menú color'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ATELIER_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setThemeId(t.id);
                      setMobileThemeOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
                      t.id === themeId
                        ? 'border-[#1C1F26] bg-[#F8F7F4]'
                        : 'border-[#E5E2DC] hover:bg-[#F8F7F4]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="truncate">{t.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-6 xl:px-10 py-5 sm:py-6 xl:py-8 pb-24 sm:pb-24 lg:pb-12 max-w-[1440px] w-full mx-auto">
        {loadingData ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-10 w-64 bg-[#E5E2DC] rounded-lg" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 bg-white border border-[#E5E2DC] rounded-xl" />
              ))}
            </div>
            <div className="h-56 bg-white border border-[#E5E2DC] rounded-xl" />
          </div>
        ) : (
          <>
            {section === 'panel' && (
              <DashboardView
                clients={clients}
                staff={staff}
                workOrders={workOrders}
                courses={courses}
                enrollments={enrollments}
                products={products}
                sales={sales}
                importBatches={importBatches}
                seeding={seeding}
                heroImage={activeTheme.heroImage}
                onSeedDemo={handleSeedDemo}
                onNavigate={handleNavigate}
                onNewOrder={() => {
                  setEditingOrder(null);
                  setOtModalOpen(true);
                }}
                onNewClientShortcut={() => {
                  setSection('taller');
                  setTallerTab('clientes');
                  setAutoOpenNewClient(true);
                }}
                onEditOrder={(order) => {
                  setEditingOrder(order);
                  setOtModalOpen(true);
                }}
                onOpenWhatsApp={(order, tpl) => {
                  setWaTemplate(tpl || 'recepcion');
                  setWaOrder(order);
                }}
              />
            )}

            {section === 'taller' && (
              <TallerView
                activeTab={tallerTab}
                onChangeTab={setTallerTab}
                clients={clients}
                workOrders={workOrders}
                products={products}
                serviceCatalog={serviceCatalog}
                importBatches={importBatches}
                auditLogs={auditLogs}
                autoEditClientId={autoEditClientId}
                autoOpenNewClient={autoOpenNewClient}
                onClearAutoEditClient={() => setAutoEditClientId(null)}
                onClearAutoOpenNewClient={() => setAutoOpenNewClient(false)}
                onNewOrder={() => {
                  setEditingOrder(null);
                  setOtModalOpen(true);
                }}
                onEditOrder={(order) => {
                  setEditingOrder(order);
                  setOtModalOpen(true);
                }}
                onDeleteOrder={handleDeleteOrder}
                onBulkDeleteOrders={handleBulkDeleteOrders}
                onOpenWhatsApp={(order, tpl) => {
                  setWaTemplate(tpl || 'recepcion');
                  setWaOrder(order);
                }}
                onCreateClient={handleCreateClient}
                onUpdateClient={handleUpdateClient}
                onDeleteClient={handleDeleteClient}
                onBulkDeleteClients={handleBulkDeleteClients}
                onMergeClients={handleMergeClients}
                onSaveServiceItem={handleSaveServiceItem}
                onDeleteServiceItem={handleDeleteServiceItem}
                onCommitIntegralImport={handleCommitIntegralImport}
              />
            )}

            {section === 'cursos' && (
              <CoursesView
                courses={courses}
                courseModules={courseModules}
                enrollments={enrollments}
                clients={clients}
                staff={staff}
                onSaveCourse={handleSaveCourse}
                onDeleteCourse={handleDeleteCourse}
                onSaveCourseModule={handleSaveCourseModule}
                onDeleteCourseModule={handleDeleteCourseModule}
                onCreateEnrollment={handleCreateEnrollment}
                onUpdateEnrollmentPayment={handleUpdateEnrollmentPayment}
              />
            )}

            {section === 'tienda' && (
              <StoreView
                products={products}
                sales={sales}
                staff={staff}
                onSaveProduct={handleSaveProduct}
                onDeleteProduct={handleDeleteProduct}
                onRegisterSale={handleRegisterSale}
              />
            )}

            {section === 'equipo' && (
              <StaffView
                staff={staff}
                workOrders={workOrders}
                courses={courses}
                sales={sales}
                onSaveStaff={handleSaveStaff}
                onDeleteStaff={handleDeleteStaff}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#E5E2DC] grid grid-cols-5 px-1 pt-1.5 pb-safe">
        {NAV_ITEMS.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] sm:text-[11px] font-medium transition-colors ${
                active ? 'text-[#1F364D]' : 'text-[#5B616E]'
              }`}
            >
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md overflow-hidden mb-0.5 ${
                  active
                    ? 'ring-2 ring-[#1F364D] ring-offset-1'
                    : 'border border-[#E5E2DC] opacity-80'
                }`}
              >
                <ImageWithFallback
                  src={item.image}
                  alt={item.imageAlt}
                  className="w-full h-full object-cover"
                />
              </div>
              {item.shortLabel}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <WorkOrderModal
        open={otModalOpen}
        editingOrder={editingOrder}
        clients={clients}
        staff={staff}
        serviceCatalog={serviceCatalog}
        onClose={() => setOtModalOpen(false)}
        onQuickCreateClient={handleQuickCreateClient}
        onSaveOrder={handleSaveOrder}
        onOpenWhatsAppAfterSave={(saved) => {
          setWaTemplate('recepcion');
          setWaOrder(saved);
        }}
      />

      <WhatsAppModal
        open={Boolean(waOrder)}
        order={waOrder}
        clientNameFallback={
          waOrder ? clients.find((c) => c.id === waOrder.clientId)?.fullName : undefined
        }
        clientPhoneFallback={
          waOrder ? clients.find((c) => c.id === waOrder.clientId)?.phone : undefined
        }
        initialTemplate={waTemplate}
        onClose={() => setWaOrder(null)}
        onSent={handleWhatsAppSent}
        onFixPhone={(cid) => {
          setSection('taller');
          setTallerTab('clientes');
          setAutoEditClientId(cid);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 px-4 py-2.5 rounded-lg bg-[#1C1F26] text-white text-xs font-medium shadow-lg text-center sm:text-left">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BastaLuApp />
    </ErrorBoundary>
  );
}
