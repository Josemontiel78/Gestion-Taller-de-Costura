import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  ExternalLink,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Palette,
  RefreshCw,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  auth,
  AuthErrorInfo,
  googleProvider,
  isAdminEmail,
  parseFriendlyAuthError,
  parseFriendlyFirestoreError,
} from './lib/firebase';
import {
  bulkDeleteEntities,
  commitIntegralImportPlan,
  createClient,
  createEnrollment,
  createSupportTicket,
  createWebOrder,
  createWorkOrder,
  deleteClientDoc,
  deleteCourseDoc,
  deleteCourseModuleDoc,
  deleteProductDoc,
  deleteServiceCatalogItem,
  deleteSiteBanner,
  deleteStaffMember,
  deleteSupportTicket,
  deleteTeamAccessRequest,
  deleteWebOrder,
  deleteWorkOrderDoc,
  loadAllWorkspaceData,
  mergeClients,
  registerSale,
  saveCourse,
  saveCourseModule,
  saveProduct,
  saveServiceCatalogItem,
  saveSiteBanner,
  saveSiteSettings,
  saveStaffMember,
  seedStarterData,
  submitTeamAccessRequest,
  subscribeAllTeamAccessRequests,
  subscribeMyTeamAccess,
  subscribePublicSiteSettings,
  subscribePublicStorefront,
  subscribeWorkspaceData,
  syncAllPublicProjections,
  updateClient,
  updateEnrollmentPayment,
  updateEnrollmentProgress,
  updateSupportTicketStatus,
  updateTeamAccessDecision,
  updateWebOrderStatus,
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
  ModuleEvaluation,
  PaymentChoice,
  PaymentMethod,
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
  TallerTab,
  TeamAccessRequest,
  TeamAccessStatus,
  TicketStatus,
  WebOrder,
  WebOrderItemType,
  WebOrderStatus,
  WorkOrder,
} from './types/models';
import { ASSETS } from './utils/formatters';
import { XlsmImportPlan } from './utils/xlsmImporter';
import { BulkDeletePreview } from './components/BulkDeleteBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingAuth, TeamRegistrationPayload } from './components/LandingAuth';
import { ClientPortalView } from './components/ClientPortalView';
import { DashboardView } from './components/DashboardView';
import { TallerView } from './components/TallerView';
import { CoursesView } from './components/CoursesView';
import { StoreView } from './components/StoreView';
import { StaffView } from './components/StaffView';
import { PortalManagerView } from './components/PortalManagerView';
import { WorkOrderModal } from './components/WorkOrderModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { ImageWithFallback } from './components/ImageWithFallback';
import { WhatsAppTemplateType } from './utils/whatsapp';
import { getRolePermissions } from './utils/rbac';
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
  {
    id: 'portal',
    label: 'Publicidad y Portal',
    shortLabel: 'Portal',
    icon: Megaphone,
    image: ASSETS.hero,
    imageAlt: 'Publicidad y portal comercial',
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
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [siteBanners, setSiteBanners] = useState<SiteBanner[]>([]);
  const [webOrders, setWebOrders] = useState<WebOrder[]>([]);
  const [publicBanners, setPublicBanners] = useState<SiteBanner[]>([]);
  const [publicProducts, setPublicProducts] = useState<PublicProduct[]>([]);
  const [publicCourses, setPublicCourses] = useState<PublicCourse[]>([]);
  const [publicServices, setPublicServices] = useState<PublicService[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [myAccess, setMyAccess] = useState<TeamAccessRequest | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);
  const [accessRequests, setAccessRequests] = useState<TeamAccessRequest[]>([]);
  const [accessError, setAccessError] = useState<string | null>(null);

  const isUserAdmin = Boolean(user && isAdminEmail(user.email));
  const pendingAccessCount = accessRequests.filter((r) => r.status === 'Pendiente').length;
  const isUserApproved = isUserAdmin || myAccess?.status === 'Aprobado';
  const workspaceUid = isUserAdmin ? user?.uid || '' : myAccess?.workspaceOwnerId || '';

  // Opción A: Commercial / Client Portal is the default entry at /
  const [portalMode, setPortalMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    const wantsAdmin =
      params.get('view') === 'admin' ||
      params.get('panel') === '1' ||
      window.location.hash.toLowerCase().includes('admin');
    return !wantsAdmin;
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      return localStorage.getItem('basta_lu_active_profile_id') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      if (activeProfileId) {
        localStorage.setItem('basta_lu_active_profile_id', activeProfileId);
      } else {
        localStorage.removeItem('basta_lu_active_profile_id');
      }
    } catch {
      // ignore storage errors
    }
  }, [activeProfileId]);

  const activeProfile = staff.find((s) => s.id === activeProfileId && s.active) || null;
  const activePermissions = getRolePermissions(activeProfile?.role);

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
        setSupportTickets(data.supportTickets);
        setSiteBanners(data.siteBanners);
        setWebOrders(data.webOrders);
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
      if (!u) {
        setMyAccess(null);
        setAccessRequests([]);
        setAccessChecked(true);
      }
    });
    return unsub;
  }, []);

  // Listen to own team access approval doc for non-admin signed-in users
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    if (isAdminEmail(user.email)) {
      setAccessChecked(true);
      return;
    }
    setAccessChecked(false);
    const unsub = subscribeMyTeamAccess(
      user.uid,
      (req) => {
        setMyAccess(req);
        setAccessChecked(true);
      },
      () => {
        setAccessChecked(true);
      }
    );
    return () => unsub();
  }, [authReady, user?.uid, user?.email]);

  // Admin-only listener for pending/approved team access requests
  useEffect(() => {
    if (!authReady || !user?.uid || !isUserAdmin) {
      setAccessRequests([]);
      setAccessError(null);
      return;
    }
    const unsub = subscribeAllTeamAccessRequests(
      (rows) => {
        setAccessRequests(rows);
        setAccessError(null);
      },
      (err) => {
        setAccessError(parseFriendlyFirestoreError(err));
      }
    );
    return () => unsub();
  }, [authReady, user?.uid, isUserAdmin]);

  // Real-time Firestore synchronization (ONLY attached once user is approved by Admin!)
  useEffect(() => {
    if (!authReady || !user?.uid || !isUserApproved || !workspaceUid) return;
    setSyncStatus('syncing');
    const unsubscribe = subscribeWorkspaceData(workspaceUid, {
      onClients: setClients,
      onStaff: setStaff,
      onWorkOrders: setWorkOrders,
      onServiceCatalog: setServiceCatalog,
      onCourses: setCourses,
      onCourseModules: setCourseModules,
      onEnrollments: setEnrollments,
      onProducts: setProducts,
      onSales: setSales,
      onImportBatches: setImportBatches,
      onAuditLogs: setAuditLogs,
      onSupportTickets: setSupportTickets,
      onSiteBanners: setSiteBanners,
      onWebOrders: setWebOrders,
      onSyncPulse: () => {
        lastSyncTimestampRef.current = Date.now();
        const now = new Date();
        setLastSyncedAt(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
        );
        setSyncStatus('synced');
      },
      onError: (err) => {
        setSyncStatus('error');
        showToast(parseFriendlyFirestoreError(err));
      },
    });
    return () => unsubscribe();
  }, [authReady, user?.uid, isUserApproved, workspaceUid, showToast]);

  // Public storefront & payment/social settings listeners (zero PII/costs/secrets)
  useEffect(() => {
    const unsubscribe = subscribePublicStorefront({
      onBanners: setPublicBanners,
      onProducts: setPublicProducts,
      onCourses: setPublicCourses,
      onServices: setPublicServices,
      onError: () => {},
    });
    const unsubSettings = subscribePublicSiteSettings(setSiteSettings, () => {});
    return () => {
      unsubscribe();
      unsubSettings();
    };
  }, []);

  // Multi-device & multi-network auto-sync (throttled to respect Firestore read quota)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (isUserApproved && workspaceUid) {
        void refreshData(workspaceUid, { silent: true });
      } else {
        setSyncStatus('idle');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    const handleVisibilityOrFocus = () => {
      if (!isUserApproved || !workspaceUid) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastSyncTimestampRef.current;
      if (elapsed >= 30_000) {
        void refreshData(workspaceUid, { silent: true });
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
  }, [isUserApproved, workspaceUid, refreshData]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setPortalMode(false);
    } catch (err) {
      setAuthError(parseFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setPortalMode(false);
    } catch (err) {
      setAuthError(parseFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailRegister = async (input: TeamRegistrationPayload & { password: string }) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, input.email, input.password);
      await updateProfile(cred.user, { displayName: input.fullName }).catch(() => {});
      await submitTeamAccessRequest(cred.user.uid, {
        email: input.email,
        fullName: input.fullName,
        rut: input.rut,
        phone: input.phone,
        photoUrl: input.photoUrl,
        authMethod: 'email',
        commissionPct: input.commissionPct,
        requestedRole: input.requestedRole,
        notes: input.notes,
      });
      setPortalMode(false);
      showToast('Ficha enviada. Espera la autorización del administrador.');
    } catch (err) {
      setAuthError(parseFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteGoogleProfile = async (input: TeamRegistrationPayload) => {
    if (!user?.uid) {
      throw new Error('Sesión no activa. Vuelve a iniciar sesión con Google.');
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (input.fullName.trim() && user.displayName !== input.fullName.trim()) {
        await updateProfile(user, { displayName: input.fullName.trim() }).catch(() => {});
      }
      const saved = await submitTeamAccessRequest(user.uid, {
        email: user.email || input.email,
        fullName: input.fullName,
        rut: input.rut,
        phone: input.phone,
        photoUrl: input.photoUrl,
        authMethod: 'google',
        commissionPct: input.commissionPct,
        requestedRole: input.requestedRole,
        notes: input.notes,
      });
      setMyAccess(saved);
      setPortalMode(false);
      showToast('Ficha enviada. Espera la autorización del administrador.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (email: string): Promise<string> => {
    await sendPasswordResetEmail(auth, email);
    return `Te enviamos un enlace para restablecer tu contraseña a ${email}. Revisa también la carpeta de spam.`;
  };

  const handleDecideAccess = async (
    req: TeamAccessRequest,
    status: TeamAccessStatus,
    assignedRole: StaffRole,
    commissionPct: number
  ) => {
    if (!user?.uid || !isUserAdmin) return;
    const safeComm = Math.min(100, Math.max(0, Number(commissionPct) || 0));
    const existingStaff =
      (req.staffId ? staff.find((s) => s.id === req.staffId) : undefined) ||
      staff.find(
        (s) =>
          s.email &&
          req.email &&
          s.email.trim().toLowerCase() === req.email.trim().toLowerCase()
      );

    let linkedStaffId = existingStaff?.id || req.staffId || '';

    if (status === 'Aprobado') {
      const savedStaff = await saveStaffMember(user.uid, {
        id: existingStaff?.id,
        code: existingStaff?.code,
        fullName: req.fullName,
        rut: req.rut || existingStaff?.rut || '',
        role: assignedRole,
        phone: req.phone || existingStaff?.phone || '',
        email: req.email,
        commissionPct: safeComm,
        active: true,
        notes: req.notes || existingStaff?.notes || '',
        photoUrl: req.photoUrl ?? existingStaff?.photoUrl ?? '',
      });
      linkedStaffId = savedStaff.id;
      setStaff((prev) => {
        const exists = prev.some((s) => s.id === savedStaff.id);
        return exists
          ? prev.map((s) => (s.id === savedStaff.id ? savedStaff : s))
          : [savedStaff, ...prev];
      });
    } else if (existingStaff) {
      const updatedStaff = await saveStaffMember(user.uid, {
        id: existingStaff.id,
        code: existingStaff.code,
        fullName: existingStaff.fullName,
        rut: existingStaff.rut,
        role: assignedRole,
        phone: existingStaff.phone,
        email: existingStaff.email,
        commissionPct: safeComm,
        active: false,
        notes: existingStaff.notes,
        photoUrl: existingStaff.photoUrl,
      });
      setStaff((prev) => prev.map((s) => (s.id === updatedStaff.id ? updatedStaff : s)));
    }

    await updateTeamAccessDecision(req.uid, {
      status,
      assignedRole,
      workspaceOwnerId: status === 'Aprobado' ? user.uid : '',
      commissionPct: safeComm,
      staffId: linkedStaffId,
    });
    showToast(
      status === 'Aprobado'
        ? `${req.fullName} autorizado como ${assignedRole} y agregado al equipo.`
        : `Acceso de ${req.fullName} rechazado o revocado.`
    );
  };

  const handleDeleteAccessRequest = async (reqUid: string) => {
    if (!isUserAdmin) return;
    await deleteTeamAccessRequest(reqUid);
    showToast('Solicitud eliminada.');
  };

  const handleSaveSiteSettings = async (
    input: Omit<SiteSettings, 'ownerId' | 'updatedAtISO'>
  ) => {
    if (!workspaceUid) return;
    const saved = await saveSiteSettings(workspaceUid, input);
    setSiteSettings(saved);
    showToast('Pagos y redes sociales actualizados.');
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
    setSupportTickets([]);
    setSiteBanners([]);
    setWebOrders([]);
  };

  const handleNavigate = (next: AppSection, tab?: TallerTab) => {
    setSection(next);
    if (tab) setTallerTab(tab);
  };

  const openAccessApprovals = () => {
    handleNavigate('equipo');
    setTimeout(() => {
      document.getElementById('solicitudes-acceso')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 120);
  };

  const handleSeedDemo = async () => {
    if (!workspaceUid) return;
    setSeeding(true);
    try {
      await seedStarterData(workspaceUid);
      await refreshData(workspaceUid);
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
    if (!workspaceUid) return;
    const created = await createClient(workspaceUid, input);
    setClients((prev) => [created, ...prev]);
    showToast(`Cliente ${created.code} creado.`);
  };

  const handleQuickCreateClient = async (input: {
    fullName: string;
    phoneRaw: string;
    rut: string;
  }): Promise<Client> => {
    if (!workspaceUid) throw new Error('Sesión expirada');
    const created = await createClient(workspaceUid, {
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
    if (!workspaceUid) return;
    const saved = await saveStaffMember(workspaceUid, input);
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
    if (workspaceUid) await refreshData(workspaceUid);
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
    if (!workspaceUid) throw new Error('Sesión no iniciada');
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
    const created = await createWorkOrder(workspaceUid, payload);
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
    if (!workspaceUid) return;
    const saved = await saveServiceCatalogItem(workspaceUid, item);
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
    if (activeProfile && !activePermissions.canImportExcel) {
      const msg = `El perfil "${activeProfile.role}" no tiene permiso para importar planillas. Cambia a Administrador.`;
      showToast(msg);
      throw new Error(msg);
    }
    try {
      const batch = await commitIntegralImportPlan(
        workspaceUid,
        plan,
        user.email || '',
        workOrders.map((o) => o.code),
        onProgress
      );
      await refreshData(workspaceUid, { silent: true });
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
    if (!user || !workspaceUid) return;
    if (activeProfile && !activePermissions.canBulkDelete) {
      showToast(`El perfil "${activeProfile.role}" no tiene permiso de borrado por lotes. Cambia a Administrador.`);
      return;
    }
    try {
      const res = await bulkDeleteEntities(workspaceUid, {
        entityType: 'clients',
        mode: preview.mode,
        ids: preview.ids,
        dependentOrderIds: preview.dependentIds || [],
        filterSummary: preview.filterSummary,
        reason,
        userEmail: user.email || '',
      });
      await refreshData(workspaceUid, { silent: true });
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
    if (!user || !workspaceUid) return;
    if (activeProfile && !activePermissions.canBulkDelete) {
      showToast(`El perfil "${activeProfile.role}" no tiene permiso de borrado por lotes. Cambia a Administrador.`);
      return;
    }
    try {
      const res = await bulkDeleteEntities(workspaceUid, {
        entityType: 'workOrders',
        mode: preview.mode,
        ids: preview.ids,
        filterSummary: preview.filterSummary,
        reason,
        userEmail: user.email || '',
      });
      await refreshData(workspaceUid, { silent: true });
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
    if (!workspaceUid) return;
    const saved = await saveCourse(workspaceUid, input);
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
    if (!workspaceUid) return;
    const saved = await saveCourseModule(workspaceUid, input);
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
      studentRut?: string;
      studentPhone: string;
      clientId: string;
      selectedModules?: string;
      amountPaid: number;
      totalFee: number;
      notes: string;
    }
  ) => {
    if (!workspaceUid) return;
    const { enrollment, nextEnrolledCount } = await createEnrollment(workspaceUid, course, input);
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

  const handleUpdateEnrollmentProgress = async (
    id: string,
    moduleProgress: Record<string, ModuleEvaluation>
  ) => {
    const sanitized = await updateEnrollmentProgress(id, moduleProgress);
    setEnrollments((prev) => prev.map((e) => (e.id === id ? { ...e, moduleProgress: sanitized } : e)));
    showToast('Avance y evaluación guardados.');
  };

  const storeOwnerId =
    workspaceUid ||
    publicBanners[0]?.ownerId ||
    publicProducts[0]?.ownerId ||
    publicCourses[0]?.ownerId ||
    publicServices[0]?.ownerId ||
    siteSettings?.ownerId ||
    '';

  // --- Support Tickets (Chatbot Escalation — works for both public portal & team) ---
  const handleCreateSupportTicket = async (input: {
    clientName: string;
    clientPhone: string;
    otCode?: string;
    question: string;
  }) => {
    if (!storeOwnerId) return;
    await createSupportTicket(storeOwnerId, {
      ...input,
      channel: 'portal_chatbot',
    });
    showToast('Consulta derivada al equipo en tiempo real.');
  };

  const handleUpdateTicketStatus = async (id: string, status: TicketStatus) => {
    await updateSupportTicketStatus(id, status, activeProfile?.fullName || user?.displayName || '');
    showToast(`Consulta marcada como "${status}".`);
  };

  const handleDeleteTicket = async (id: string) => {
    await deleteSupportTicket(id);
    showToast('Notificación eliminada.');
  };

  // --- Portal Banners, Web Orders & Public Catalog Sync ---
  const handleSaveBanner = async (
    input: Omit<SiteBanner, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (!workspaceUid) return;
    const saved = await saveSiteBanner(workspaceUid, input);
    setSiteBanners((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      const next = exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [...prev, saved];
      return next.sort((a, b) => a.orderNum - b.orderNum);
    });
    showToast(input.id ? 'Banner actualizado.' : 'Banner publicado en el portal.');
  };

  const handleDeleteBanner = async (id: string) => {
    await deleteSiteBanner(id);
    setSiteBanners((prev) => prev.filter((b) => b.id !== id));
    showToast('Banner eliminado.');
  };

  const handleCreateWebOrder = async (input: {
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
  }): Promise<WebOrder | null> => {
    if (!storeOwnerId) return null;
    const created = await createWebOrder(storeOwnerId, input);
    showToast(`Solicitud ${created.code} enviada al equipo.`);
    return created;
  };

  const handleUpdateWebOrderStatus = async (id: string, status: WebOrderStatus) => {
    await updateWebOrderStatus(id, status);
    setWebOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    showToast(`Solicitud marcada como "${status}".`);
  };

  const handleDeleteWebOrder = async (id: string) => {
    await deleteWebOrder(id);
    setWebOrders((prev) => prev.filter((o) => o.id !== id));
    showToast('Solicitud eliminada.');
  };

  const handleSyncPublicCatalog = async () => {
    const res = await syncAllPublicProjections(products, courses, serviceCatalog);
    showToast('Catálogo público sincronizado en tiempo real.');
    return res;
  };

  // --- Store ---
  const handleSaveProduct = async (
    input: Omit<Product, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (!workspaceUid) return;
    const saved = await saveProduct(workspaceUid, input);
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
      sellerRole?: string;
      notes: string;
    }
  ): Promise<Sale> => {
    if (!workspaceUid) throw new Error('Sesión no iniciada');
    const { sale, nextStock } = await registerSale(workspaceUid, product, input);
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

  // Opción A: Primary Commercial / Client Portal (default landing, zero login required)
  if (portalMode) {
    return (
      <ClientPortalView
        banners={isUserApproved && siteBanners.length > 0 ? siteBanners : publicBanners}
        publicProducts={publicProducts}
        publicCourses={publicCourses}
        publicServices={publicServices}
        workOrders={isUserApproved ? workOrders : []}
        products={isUserApproved ? products : []}
        sales={isUserApproved ? sales : []}
        courses={isUserApproved ? courses : []}
        courseModules={isUserApproved ? courseModules : []}
        enrollments={isUserApproved ? enrollments : []}
        serviceCatalog={isUserApproved ? serviceCatalog : []}
        siteSettings={siteSettings}
        isAuthenticated={isUserApproved}
        canCreateWebOrder={Boolean(storeOwnerId)}
        onEnterTeamPanel={() => setPortalMode(false)}
        onCreateWebOrder={storeOwnerId ? handleCreateWebOrder : undefined}
        onCreateSupportTicket={storeOwnerId ? handleCreateSupportTicket : undefined}
      />
    );
  }

  if (!user || !isUserApproved) {
    return (
      <LandingAuth
        onSignIn={handleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailRegister={handleEmailRegister}
        onCompleteGoogleProfile={handleCompleteGoogleProfile}
        onResetPassword={handleResetPassword}
        onClearError={() => setAuthError(null)}
        onOpenPortal={() => setPortalMode(true)}
        loading={authLoading}
        error={authError}
        signedInEmail={user?.email || null}
        signedInDisplayName={user?.displayName || null}
        signedInPhotoUrl={user?.photoURL || null}
        pendingAccess={myAccess}
        accessLoading={Boolean(user && !accessChecked)}
        onSignOut={handleSignOut}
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
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.id === 'equipo' && isUserAdmin && pendingAccessCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B] text-white shrink-0">
                    {pendingAccessCount}
                  </span>
                )}
              </button>
            );
          })}

          {isUserAdmin && (
            <button
              type="button"
              onClick={openAccessApprovals}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 mt-2 rounded-lg text-xs font-semibold transition-colors border ${
                pendingAccessCount > 0
                  ? sidebarStyle === 'solid'
                    ? 'border-amber-300/60 bg-amber-400/25 text-amber-50 hover:bg-amber-400/35'
                    : 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708] hover:bg-[#FEF0C7]'
                  : sidebarStyle === 'solid'
                  ? 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white'
                  : 'border-[#E5E2DC] bg-[#F8F7F4] text-[#5B616E] hover:bg-[#F0EDE7]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="truncate">Autorizar accesos</span>
              </span>
              {pendingAccessCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#B54708] text-white shrink-0">
                  {pendingAccessCount}
                </span>
              ) : (
                <span className="text-[10px] font-medium opacity-70 shrink-0">0</span>
              )}
            </button>
          )}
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
          {/* Active Profile Selector */}
          <div className="px-1 space-y-1.5">
            <div className="flex items-center gap-2">
              {activeProfile?.photoUrl ? (
                <img
                  src={activeProfile.photoUrl}
                  alt={activeProfile.fullName}
                  className="w-7 h-7 rounded-full object-cover border border-white/30 shrink-0"
                />
              ) : (
                <div
                  className={`w-7 h-7 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${
                    sidebarStyle === 'solid'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#1F364D] text-white'
                  }`}
                >
                  {(activeProfile?.fullName || user.displayName || 'BL').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={`text-xs font-medium truncate ${
                    sidebarStyle === 'solid' ? 'text-white' : 'text-[#1C1F26]'
                  }`}
                >
                  {activeProfile?.fullName || user.displayName || 'Administrador'}
                </p>
                <p
                  className={`text-[10px] truncate ${
                    sidebarStyle === 'solid' ? 'text-white/70' : 'text-[#5B616E]'
                  }`}
                >
                  {activeProfile?.role || 'Administrador · Cuenta principal'}
                </p>
              </div>
            </div>
            {staff.some((s) => s.active) && (
              <select
                value={activeProfileId}
                onChange={(e) => setActiveProfileId(e.target.value)}
                aria-label="Cambiar perfil activo"
                className={`w-full px-2 py-1 text-[11px] rounded-md border focus:outline-none ${
                  sidebarStyle === 'solid'
                    ? 'bg-white/12 text-white border-white/20 [&>option]:text-[#1C1F26]'
                    : 'bg-[#F8F7F4] text-[#1C1F26] border-[#E5E2DC]'
                }`}
              >
                <option value="">Cuenta principal (Admin)</option>
                {staff.filter((s) => s.active).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} · {s.role}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPortalMode(true)}
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-[11px] font-medium rounded-lg transition-colors ${
              sidebarStyle === 'solid'
                ? 'text-white/90 bg-white/10 hover:bg-white/20'
                : 'text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] hover:bg-[#F0EDE7]'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Portal de Clientes
          </button>

          <button
            type="button"
            onClick={() => workspaceUid && void refreshData(workspaceUid, { silent: true, manual: true })}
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
                  : 'En tiempo real'}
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
          {isUserAdmin && (
            <button
              type="button"
              onClick={openAccessApprovals}
              className={`relative p-1.5 rounded-lg transition-colors ${
                sidebarStyle === 'solid'
                  ? 'text-amber-200 hover:bg-white/15'
                  : 'text-[#B54708] hover:bg-[#FFFAEB]'
              }`}
              aria-label="Autorizar accesos del equipo"
              title="Autorizar accesos del equipo"
            >
              <ShieldCheck className="w-4 h-4" />
              {pendingAccessCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#B42318] text-white text-[9px] font-bold flex items-center justify-center">
                  {pendingAccessCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => workspaceUid && void refreshData(workspaceUid, { silent: true, manual: true })}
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
            {isUserAdmin && pendingAccessCount > 0 && section !== 'equipo' && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#93370D]">
                  <ShieldCheck className="w-5 h-5 shrink-0 text-[#B54708]" />
                  <span>
                    Tienes <strong>{pendingAccessCount}</strong> solicitud(es) de ingreso al equipo esperando tu autorización.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openAccessApprovals}
                  className="px-3.5 py-1.5 rounded-lg bg-[#B54708] text-white text-xs font-semibold hover:bg-[#93370D] shrink-0 self-start sm:self-auto"
                >
                  Revisar y aprobar →
                </button>
              </div>
            )}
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
                supportTickets={supportTickets}
                seeding={seeding}
                heroImage={activeTheme.heroImage}
                onSeedDemo={handleSeedDemo}
                onNavigate={handleNavigate}
                onOpenPortal={() => setPortalMode(true)}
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
                onUpdateTicketStatus={handleUpdateTicketStatus}
                onDeleteTicket={handleDeleteTicket}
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
                canGradeModules={!activeProfile || activePermissions.canGradeModules}
                onSaveCourse={handleSaveCourse}
                onDeleteCourse={handleDeleteCourse}
                onSaveCourseModule={handleSaveCourseModule}
                onDeleteCourseModule={handleDeleteCourseModule}
                onCreateEnrollment={handleCreateEnrollment}
                onUpdateEnrollmentPayment={handleUpdateEnrollmentPayment}
                onUpdateEnrollmentProgress={handleUpdateEnrollmentProgress}
              />
            )}

            {section === 'tienda' && (
              <StoreView
                products={products}
                sales={sales}
                staff={staff}
                activeProfile={activeProfile}
                canUpdatePrices={!activeProfile || activePermissions.canUpdatePrices}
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
                activeProfileId={activeProfileId}
                isAdmin={isUserAdmin}
                accessRequests={accessRequests}
                accessError={accessError}
                onDecideAccess={handleDecideAccess}
                onDeleteAccessRequest={handleDeleteAccessRequest}
                onSelectActiveProfile={(id) => {
                  setActiveProfileId(id);
                  const chosen = staff.find((s) => s.id === id);
                  if (chosen) showToast(`Perfil activo: ${chosen.fullName} (${chosen.role})`);
                }}
                onSaveStaff={handleSaveStaff}
                onDeleteStaff={handleDeleteStaff}
              />
            )}

            {section === 'portal' && (
              <PortalManagerView
                banners={siteBanners}
                webOrders={webOrders}
                products={products}
                courses={courses}
                serviceCatalog={serviceCatalog}
                siteSettings={siteSettings}
                canManageBanners={!activeProfile || activePermissions.canManageBanners}
                onSaveBanner={handleSaveBanner}
                onDeleteBanner={handleDeleteBanner}
                onSaveSiteSettings={handleSaveSiteSettings}
                onUpdateWebOrderStatus={handleUpdateWebOrderStatus}
                onDeleteWebOrder={handleDeleteWebOrder}
                onSyncPublicCatalog={handleSyncPublicCatalog}
                onOpenPortal={() => setPortalMode(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#E5E2DC] grid grid-cols-6 px-1 pt-1.5 pb-safe">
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
                className={`relative w-6 h-6 sm:w-7 sm:h-7 rounded-md overflow-hidden mb-0.5 ${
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
                {item.id === 'equipo' && isUserAdmin && pendingAccessCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#B42318] text-white text-[9px] font-bold flex items-center justify-center">
                    {pendingAccessCount}
                  </span>
                )}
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
        activeProfileId={activeProfileId}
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
