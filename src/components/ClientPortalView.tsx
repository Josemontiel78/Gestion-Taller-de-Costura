import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Instagram,
  Landmark,
  Lock,
  MessageCircle,
  Pause,
  Play,
  QrCode,
  Scissors,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BannerCtaTab,
  Course,
  CourseModule,
  Enrollment,
  PaymentChoice,
  Product,
  ProductLine,
  PublicCourse,
  PublicProduct,
  PublicService,
  Sale,
  ServiceCatalogItem,
  SiteBanner,
  SiteSettings,
  TEXTILE_ORIGIN_LABELS,
  WebOrder,
  WebOrderItemType,
  WorkOrder,
} from '../types/models';
import {
  ASSETS,
  cleanRUT,
  formatCLP,
  formatDateCL,
  formatRUT,
  getImageByKey,
  validateRUT,
} from '../utils/formatters';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import {
  BUSINESS_INFO,
  DEFAULT_BANNER_INTERVAL_SECONDS,
  DEFAULT_BUSINESS_ADDRESS,
  DEFAULT_BUSINESS_HOURS,
  DEFAULT_INSTAGRAM_URL,
  DEFAULT_LINKTREE_URL,
} from '../lib/dataService';
import { sanitizeSafeExternalUrl } from '../lib/firebase';
import { loadSupportWhatsApp } from './PortalChatbot';
import { ImageWithFallback } from './ImageWithFallback';
import { PortalChatbot } from './PortalChatbot';
import { QrShareModal } from './QrShareModal';

interface Props {
  // Public real-time storefront (always available, zero login)
  banners: SiteBanner[];
  publicProducts: PublicProduct[];
  publicCourses: PublicCourse[];
  publicServices: PublicService[];
  // Authenticated workspace data (populated only when team member is signed in)
  workOrders: WorkOrder[];
  products: Product[];
  sales: Sale[];
  courses: Course[];
  courseModules: CourseModule[];
  enrollments: Enrollment[];
  serviceCatalog: ServiceCatalogItem[];
  siteSettings?: SiteSettings | null;
  isAuthenticated: boolean;
  canCreateWebOrder?: boolean;
  onEnterTeamPanel: () => void;
  onCreateWebOrder?: (input: {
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
  }) => Promise<WebOrder | null>;
  onCreateSupportTicket?: (input: {
    clientName: string;
    clientPhone: string;
    otCode?: string;
    question: string;
  }) => Promise<void>;
}

const DEMO_PRODUCTS: PublicProduct[] = [
  {
    id: 'demo_lino',
    ownerId: 'demo',
    sku: 'TEL-001',
    name: 'Lino Natural Lavado 180g',
    line: 'Telas y Accesorios',
    category: 'Telas por metro',
    description: 'Ancho 1,45 m. Ideal para camisas, vestidos y bolsas reutilizables.',
    stock: 14,
    unit: 'metro',
    price: 10900,
    sizeOrMeasure: '1,45 m ancho',
    imageKey: 'tiendaTelas',
    active: true,
  },
  {
    id: 'demo_chore',
    ownerId: 'demo',
    sku: 'REC-001',
    name: 'Chaqueta Patchwork Denim & Lino',
    line: 'Ropa Reciclada',
    category: 'Chaquetas únicas',
    description: 'Pieza única reconstruida con jeans vintage y lino crudo. Higienización natural.',
    stock: 1,
    unit: 'pieza',
    price: 54900,
    sizeOrMeasure: 'Talla M / Unisex',
    imageKey: 'tiendaReciclada',
    active: true,
    originSource: 'ropa_americana',
    hygienization: {
      preCutDone: true,
      focalizedClean: true,
      neutralSoap: true,
      whiteVinegar: true,
      naturalHerbs: true,
      sunDried: true,
      steamIroned: true,
    },
  },
  {
    id: 'demo_merceria',
    ownerId: 'demo',
    sku: 'ACC-014',
    name: 'Set Hilos Algodón + Botones Nácar',
    line: 'Telas y Accesorios',
    category: 'Mercería y accesorios',
    description: '4 bobinas en tonos ocre, índigo, salvia y crudo más 10 botones de nácar.',
    stock: 9,
    unit: 'set',
    price: 8900,
    sizeOrMeasure: 'Pack 14 piezas',
    imageKey: 'tiendaTelas',
    active: true,
  },
  {
    id: 'demo_mantel_15',
    ownerId: 'demo',
    sku: 'MAN-150',
    name: 'Mantel para Emprendedores Bistrech 1,5 m',
    line: 'Telas y Accesorios',
    category: 'Manteles para ferias',
    description: 'Tela Bistrech especial para stands y ferias. Disponible en Blanco o Negro.',
    stock: 10,
    unit: 'unidad',
    price: 4500,
    sizeOrMeasure: '1,5 m · Blanco o Negro',
    imageKey: 'tiendaTelas',
    active: true,
  },
  {
    id: 'demo_mantel_20',
    ownerId: 'demo',
    sku: 'MAN-200',
    name: 'Mantel para Emprendedores Bistrech 2,0 m',
    line: 'Telas y Accesorios',
    category: 'Manteles para ferias',
    description: 'Tela Bistrech especial para stands y ferias. Disponible en Blanco o Negro.',
    stock: 10,
    unit: 'unidad',
    price: 6000,
    sizeOrMeasure: '2 m · Blanco o Negro',
    imageKey: 'tiendaTelas',
    active: true,
  },
  {
    id: 'demo_mantel_25',
    ownerId: 'demo',
    sku: 'MAN-250',
    name: 'Mantel para Emprendedores Bistrech 2,5 m',
    line: 'Telas y Accesorios',
    category: 'Manteles para ferias',
    description: 'Tela Bistrech especial para stands y ferias. Disponible en Blanco o Negro.',
    stock: 10,
    unit: 'unidad',
    price: 8000,
    sizeOrMeasure: '2,5 m · Blanco o Negro',
    imageKey: 'tiendaTelas',
    active: true,
  },
];

const DEMO_COURSES: PublicCourse[] = [
  {
    id: 'demo_cur_1',
    ownerId: 'demo',
    code: 'CUR-0001',
    title: 'Costura Básica y Uso de Máquina Doméstica',
    description: 'Aprende a enhebrar, regular tensión, hacer bastas, cierres y tu primera bolsa de lino.',
    schedule: 'Sábados 10:00 – 13:00 hrs',
    sessions: 4,
    maxSeats: 6,
    enrolledCount: 2,
    price: 68000,
    imageKey: 'cursoBasico',
    status: 'Abierto',
  },
  {
    id: 'demo_cur_2',
    ownerId: 'demo',
    code: 'CUR-0002',
    title: 'Upcycling y Zurcido Visible (Sashiko)',
    description: 'Transforma tus jeans y chaquetas en piezas únicas combinando parches textiles y bordado.',
    schedule: 'Jueves 18:30 – 21:00 hrs',
    sessions: 2,
    maxSeats: 8,
    enrolledCount: 1,
    price: 42000,
    imageKey: 'cursoUpcycling',
    status: 'Abierto',
  },
];

const DEMO_SERVICES: PublicService[] = [
  {
    id: 'demo_srv_1',
    ownerId: 'demo',
    name: 'Basta pantalón o jeans original',
    category: 'Basta',
    garmentDefault: 'Jeans',
    price: 7000,
    notes: 'Mantiene bastilla y desgaste original.',
  },
  {
    id: 'demo_srv_2',
    ownerId: 'demo',
    name: 'Cambio de cierre chaqueta',
    category: 'Cambio de cierre',
    garmentDefault: 'Chaqueta',
    price: 14500,
    notes: 'Incluye cierre metálico o diente perro.',
  },
  {
    id: 'demo_srv_3',
    ownerId: 'demo',
    name: 'Zurcido visible estilo sashiko',
    category: 'Zurcido',
    garmentDefault: 'Jeans',
    price: 12000,
    notes: 'Refuerzo interior más bordado creativo.',
  },
  {
    id: 'demo_srv_4',
    ownerId: 'demo',
    name: 'Mantención máquina doméstica',
    category: 'Reparación máquina',
    garmentDefault: 'Máquina doméstica',
    price: 28000,
    notes: 'Limpieza, lubricación y ajuste de tensión.',
  },
];

type ProgressState = 'idle' | 'loading' | 'validationError' | 'empty' | 'error' | 'results';

function looksLikeRut(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/^\d{1,2}\.\d{3}/.test(s) || s.includes('-')) return true;
  const digitsAndK = s.replace(/[^0-9kK]/g, '');
  return digitsAndK.length >= 7 && /^[0-9]+[0-9kK]$/.test(digitsAndK);
}

function maskName(full: string): string {
  return full
    .trim()
    .split(/\s+/)
    .map((part) => (part.length <= 2 ? part[0] + '*' : part.slice(0, 2) + '***'))
    .join(' ');
}

function parseInitialTab(): BannerCtaTab {
  if (typeof window === 'undefined') return 'catalogo';
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('tab') || '').toLowerCase();
  if (
    raw === 'catalogo' ||
    raw === 'cursos' ||
    raw === 'servicios' ||
    raw === 'seguimiento' ||
    raw === 'avance'
  ) {
    return raw;
  }
  return 'catalogo';
}

export const ClientPortalView: React.FC<Props> = ({
  banners,
  publicProducts,
  publicCourses,
  publicServices,
  workOrders,
  products,
  sales,
  courses,
  courseModules,
  enrollments,
  serviceCatalog,
  siteSettings,
  isAuthenticated,
  canCreateWebOrder = false,
  onEnterTeamPanel,
  onCreateWebOrder,
  onCreateSupportTicket,
}) => {
  const [tab, setTab] = useState<BannerCtaTab>(() => parseInitialTab());
  const [bannerIdx, setBannerIdx] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [bannerHovered, setBannerHovered] = useState(false);

  // Order tracking state
  const [otCodeQuery, setOtCodeQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [phoneLast4, setPhoneLast4] = useState('');
  const [otSearched, setOtSearched] = useState(false);

  // Catalog filter
  const [catalogLine, setCatalogLine] = useState<'Todas' | ProductLine>('Todas');

  // Fixed "Consulta tu avance" state
  const [studentQuery, setStudentQuery] = useState('');
  const [progressState, setProgressState] = useState<ProgressState>('idle');
  const [progressErrorMsg, setProgressErrorMsg] = useState('');
  const [progressResults, setProgressResults] = useState<Enrollment[]>([]);

  // Web order modal state
  const [orderTarget, setOrderTarget] = useState<{
    type: WebOrderItemType;
    id: string;
    name: string;
    unitPrice: number;
    maxStock?: number;
  } | null>(null);
  const [orderClientName, setOrderClientName] = useState('');
  const [orderClientPhone, setOrderClientPhone] = useState('');
  const [orderClientRut, setOrderClientRut] = useState('');
  const [orderQty, setOrderQty] = useState(1);
  const [orderPaymentChoice, setOrderPaymentChoice] = useState<PaymentChoice>('coordinar');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState<WebOrder | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);

  const safeMpUrl = sanitizeSafeExternalUrl(siteSettings?.mercadoPagoUrl);
  const safeInstagramUrl =
    sanitizeSafeExternalUrl(siteSettings?.instagramUrl) || DEFAULT_INSTAGRAM_URL;
  const safeLinktreeUrl =
    sanitizeSafeExternalUrl(siteSettings?.linktreeUrl) || DEFAULT_LINKTREE_URL;
  const safeFacebookUrl = sanitizeSafeExternalUrl(siteSettings?.facebookUrl);
  const safeTiktokUrl = sanitizeSafeExternalUrl(siteSettings?.tiktokUrl);
  const safeYoutubeUrl = sanitizeSafeExternalUrl(siteSettings?.youtubeUrl);
  const cleanFooterWaPhone =
    (siteSettings?.whatsappPhone || '').replace(/\D/g, '') || BUSINESS_INFO.phoneDigits;
  const safeFooterWaUrl = `https://wa.me/${cleanFooterWaPhone}?text=${encodeURIComponent(
    'Hola BASTA LU (La Unión), quiero hacer una consulta.'
  )}`;
  const hasBankInfo = Boolean(
    siteSettings?.bankName && siteSettings?.bankAccountNumber && siteSettings?.bankHolder
  );

  // QR share modal
  const [qrModal, setQrModal] = useState<{ title: string; subtitle?: string; url: string } | null>(
    null
  );

  // Sync URL ?tab=... safely without throwing inside restricted iframes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      url.searchParams.delete('view');
      url.searchParams.delete('panel');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore iframe history restrictions
    }
  }, [tab]);

  // Effective storefront lists (prefer live private when signed in, then public projections, then editorial demo showcase)
  const effectiveProducts: PublicProduct[] = useMemo(() => {
    if (isAuthenticated && products.length > 0) {
      return products
        .filter((p) => p.active)
        .map((p) => ({
          id: p.id,
          ownerId: p.ownerId,
          sku: p.sku,
          name: p.name,
          line: p.line,
          category: p.category,
          description: p.description,
          stock: p.stock,
          unit: p.unit,
          price: p.price,
          sizeOrMeasure: p.sizeOrMeasure,
          imageKey: p.imageKey,
          photoUrl: p.photoUrl,
          active: p.active,
          originSource: p.originSource,
          hygienization: p.hygienization,
        }));
    }
    if (publicProducts.length > 0) return publicProducts.filter((p) => p.active);
    return DEMO_PRODUCTS;
  }, [isAuthenticated, products, publicProducts]);

  const effectiveCourses: PublicCourse[] = useMemo(() => {
    if (isAuthenticated && courses.length > 0) {
      return courses.map((c) => ({
        id: c.id,
        ownerId: c.ownerId,
        code: c.code,
        title: c.title,
        description: c.description,
        schedule: c.schedule,
        sessions: c.sessions,
        maxSeats: c.maxSeats,
        enrolledCount: c.enrolledCount,
        price: c.price,
        imageKey: c.imageKey,
        status: c.status,
      }));
    }
    if (publicCourses.length > 0) return publicCourses;
    return DEMO_COURSES;
  }, [isAuthenticated, courses, publicCourses]);

  const effectiveServices: PublicService[] = useMemo(() => {
    if (isAuthenticated && serviceCatalog.length > 0) {
      return serviceCatalog.map((s) => ({
        id: s.id,
        ownerId: s.ownerId,
        name: s.name,
        category: s.category,
        garmentDefault: s.garmentDefault,
        price: s.price,
        notes: s.notes,
      }));
    }
    if (publicServices.length > 0) return publicServices;
    return DEMO_SERVICES;
  }, [isAuthenticated, serviceCatalog, publicServices]);

  const isDemoCatalog = !isAuthenticated && publicProducts.length === 0;
  const isDemoCourses = !isAuthenticated && publicCourses.length === 0;
  const isDemoServices = !isAuthenticated && publicServices.length === 0;

  const activeBanners: SiteBanner[] = useMemo(() => {
    const live = banners.filter((b) => b.active).sort((a, b) => a.orderNum - b.orderNum);
    if (live.length > 0) return live;
    return [
      {
        id: 'default_hero',
        ownerId: 'demo',
        badge: 'La Unión · Economía Circular Textil',
        title: 'Cuando la reparación toma sentido.',
        subtitle:
          'Explora nuestras telas por metro, ropa reciclada con higienización natural, cursos de costura y reparación de prendas o máquinas domésticas.',
        ctaLabel: 'Explorar catálogo',
        ctaTab: 'catalogo',
        imageKey: 'hero',
        active: true,
        orderNum: 1,
      },
      {
        id: 'default_courses',
        ownerId: 'demo',
        badge: 'Formación Textil',
        title: 'Aprende costura básica y upcycling',
        subtitle:
          'Talleres presenciales en grupos pequeños. Revisa módulos disponibles o consulta tu avance por nombre o RUT.',
        ctaLabel: 'Ver cursos',
        ctaTab: 'cursos',
        imageKey: 'cursoBasico',
        active: true,
        orderNum: 2,
      },
      {
        id: 'default_manteles',
        ownerId: 'demo',
        badge: 'Para Emprendedores',
        title: 'Manteles Bistrech para ferias desde $4.500',
        subtitle:
          'Disponibles en Blanco o Negro en medidas 1,5 m ($4.500), 2,0 m ($6.000) y 2,5 m ($8.000). Retira en Esmeralda 467, Local C.',
        ctaLabel: 'Ver manteles',
        ctaTab: 'catalogo',
        imageKey: 'tiendaTelas',
        active: true,
        orderNum: 3,
      },
      {
        id: 'default_services',
        ownerId: 'demo',
        badge: 'Taller y Reparación',
        title: 'Bastas, cierres y mantención de máquinas',
        subtitle:
          'Atención continuada de 10:00 a 18:00 hrs en La Unión. Revisa el tarifario o consulta el estado de tu orden.',
        ctaLabel: 'Ver servicios',
        ctaTab: 'servicios',
        imageKey: 'cursoUpcycling',
        active: true,
        orderNum: 4,
      },
    ];
  }, [banners]);

  const currentBanner = activeBanners[bannerIdx % activeBanners.length];
  const bannerIntervalSeconds = Math.min(
    15,
    Math.max(3, Math.round(Number(siteSettings?.bannerIntervalSeconds) || DEFAULT_BANNER_INTERVAL_SECONDS))
  );
  const isBannerAutoPlaying = activeBanners.length > 1 && !bannerPaused && !bannerHovered;
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (progressBarRef.current) {
      progressBarRef.current.style.animationDuration = `${bannerIntervalSeconds}s`;
    }
  }, [bannerIntervalSeconds, bannerIdx, isBannerAutoPlaying]);

  useEffect(() => {
    if (!isBannerAutoPlaying) return;
    const timer = window.setTimeout(() => {
      setBannerIdx((i) => (i + 1) % activeBanners.length);
    }, bannerIntervalSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [isBannerAutoPlaying, activeBanners.length, bannerIdx, bannerIntervalSeconds]);

  const handleBannerAction = (nextTab: BannerCtaTab) => {
    setTab(nextTab);
    setTimeout(() => {
      document.getElementById('portal-contenido')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
  };

  const visibleProducts = useMemo(() => {
    return effectiveProducts.filter(
      (p) => catalogLine === 'Todas' || p.line === catalogLine
    );
  }, [effectiveProducts, catalogLine]);

  const modulesByCourse = useMemo(() => {
    const map: Record<string, CourseModule[]> = {};
    courseModules.forEach((m) => {
      if (!map[m.courseId]) map[m.courseId] = [];
      map[m.courseId].push(m);
    });
    Object.values(map).forEach((arr) => arr.sort((a, b) => a.orderNum - b.orderNum));
    return map;
  }, [courseModules]);

  const matchedOrders = useMemo(() => {
    const code = otCodeQuery.trim().toLowerCase();
    const last4 = phoneLast4.replace(/\D/g, '').slice(-4);
    if (!code) return [];
    return workOrders.filter((o) => {
      if (!o.code.toLowerCase().includes(code)) return false;
      if (!last4) return true;
      const digits = (o.clientPhone || '').replace(/\D/g, '');
      return digits.endsWith(last4);
    });
  }, [workOrders, otCodeQuery, phoneLast4]);

  const matchedSales = useMemo(() => {
    const code = otCodeQuery.trim().toLowerCase();
    const last4 = phoneLast4.replace(/\D/g, '').slice(-4);
    if (!code && !last4) return [];
    return sales.filter((s) => {
      const codeOk = code ? s.code.toLowerCase().includes(code) : false;
      const phoneDigits = (s.clientPhone || '').replace(/\D/g, '');
      const phoneOk = last4.length === 4 ? phoneDigits.endsWith(last4) : false;
      return codeOk || phoneOk;
    });
  }, [sales, otCodeQuery, phoneLast4]);

  // Fixed progress search handler
  const handleProgressSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = studentQuery.trim();
    if (raw.length < 3) {
      setProgressState('validationError');
      setProgressErrorMsg(
        'Ingresa al menos 3 caracteres (nombre, RUT chileno o últimos 4 dígitos de WhatsApp).'
      );
      setProgressResults([]);
      return;
    }

    if (looksLikeRut(raw)) {
      const check = validateRUT(raw);
      if (!check.valid) {
        setProgressState('validationError');
        setProgressErrorMsg(
          check.error || 'El RUT ingresado no es válido. Revisa el dígito verificador.'
        );
        setProgressResults([]);
        return;
      }
    }

    setProgressState('loading');
    setProgressErrorMsg('');

    window.setTimeout(() => {
      try {
        if (!isAuthenticated) {
          // Strict privacy isolation: never leak personal records to unauthenticated sessions
          setProgressResults([]);
          setProgressState('empty');
          setProgressErrorMsg(
            'Por privacidad de datos, la consulta directa por RUT o nombre requiere sesión autorizada del equipo o verificación por WhatsApp con el taller.'
          );
          return;
        }

        const qLower = raw.toLowerCase();
        const qRutClean = cleanRUT(raw);
        const qDigits = raw.replace(/\D/g, '');
        const isRutSearch = looksLikeRut(raw);

        const matches = enrollments.filter((en) => {
          if (isRutSearch && en.studentRut) {
            return cleanRUT(en.studentRut) === qRutClean;
          }
          const nameOk = en.studentName.toLowerCase().includes(qLower);
          const rutOk = en.studentRut ? cleanRUT(en.studentRut).includes(qRutClean) && qRutClean.length >= 4 : false;
          const phoneOk =
            qDigits.length >= 4 && (en.studentPhone || '').replace(/\D/g, '').endsWith(qDigits.slice(-4));
          return nameOk || rutOk || phoneOk;
        });

        setProgressResults(matches);
        setProgressState(matches.length > 0 ? 'results' : 'empty');
        if (matches.length === 0) {
          setProgressErrorMsg(
            'No encontramos inscripciones con ese nombre, RUT o últimos dígitos. Verifica que el RUT esté registrado en la inscripción del curso.'
          );
        }
      } catch {
        setProgressState('error');
        setProgressErrorMsg('No fue posible consultar en este momento. Intenta nuevamente.');
      }
    }, 220);
  };

  const resetProgressSearch = () => {
    setStudentQuery('');
    setProgressState('idle');
    setProgressErrorMsg('');
    setProgressResults([]);
  };

  const openOrderModal = (target: {
    type: WebOrderItemType;
    id: string;
    name: string;
    unitPrice: number;
    maxStock?: number;
  }) => {
    setOrderTarget(target);
    setOrderQty(1);
    setOrderPaymentChoice('coordinar');
    setOrderClientName('');
    setOrderClientPhone('');
    setOrderClientRut('');
    setOrderNotes('');
    setOrderError(null);
    setOrderConfirmation(null);
    setCopiedBank(false);
  };

  const handleCopyBankDetails = async () => {
    if (!siteSettings) return;
    const text = [
      `Banco: ${siteSettings.bankName}`,
      siteSettings.bankAccountType ? `Tipo: ${siteSettings.bankAccountType}` : '',
      `N° Cuenta: ${siteSettings.bankAccountNumber}`,
      siteSettings.bankRut ? `RUT: ${siteSettings.bankRut}` : '',
      `Titular: ${siteSettings.bankHolder}`,
      siteSettings.bankEmail ? `Correo: ${siteSettings.bankEmail}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBank(true);
      setTimeout(() => setCopiedBank(false), 2200);
    } catch {
      setCopiedBank(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderTarget) return;
    setOrderError(null);
    if (orderClientName.trim().length < 2) {
      setOrderError('Ingresa tu nombre para registrar la solicitud.');
      return;
    }
    if (orderClientRut.trim()) {
      const check = validateRUT(orderClientRut);
      if (!check.valid) {
        setOrderError(check.error || 'RUT inválido.');
        return;
      }
    }

    if (!onCreateWebOrder || !canCreateWebOrder) {
      // Graceful WhatsApp fallback if store isn't published yet
      const phone = siteSettings?.whatsappPhone || loadSupportWhatsApp();
      const body = `Hola BASTA LU, soy ${orderClientName.trim()}. Quiero solicitar ${orderQty}x ${orderTarget.name} (${formatCLP(orderQty * orderTarget.unitPrice)}). ${orderNotes.trim()}`;
      const wa = buildWhatsAppUrl(phone, body).url || `https://wa.me/?text=${encodeURIComponent(body)}`;
      window.open(wa, '_blank', 'noopener,noreferrer');
      setOrderTarget(null);
      return;
    }

    setOrderSubmitting(true);
    try {
      const created = await onCreateWebOrder({
        clientName: orderClientName.trim(),
        clientPhone: orderClientPhone.trim(),
        clientRut: orderClientRut.trim() ? formatRUT(orderClientRut) : '',
        itemType: orderTarget.type,
        itemId: orderTarget.id,
        itemName: orderTarget.name,
        quantity: orderQty,
        unitPrice: orderTarget.unitPrice,
        paymentChoice: orderPaymentChoice,
        notes: orderNotes.trim(),
      });
      if (created) {
        setOrderConfirmation(created);
      } else {
        setOrderError('No se pudo enviar tu solicitud. Intenta por WhatsApp.');
      }
    } catch {
      setOrderError('No se pudo conectar con el servidor. Intenta nuevamente o usa WhatsApp.');
    } finally {
      setOrderSubmitting(false);
    }
  };

  const currentShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?tab=${tab}`
      : `/?tab=${tab}`;

  const supportPhone = siteSettings?.whatsappPhone || loadSupportWhatsApp();

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col">
      {/* Top Bar: Brand + Public Tabs + Cliente / Equipo Switch */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5E2DC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-xl font-semibold text-[#1F364D] leading-tight">
              BASTA LU
            </p>
            <p className="text-[11px] text-[#5B616E] truncate">
              Economía Circular Textil · La Unión, Región de Los Ríos
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setQrModal({
                  title: 'Compartir Portal BASTA LU',
                  subtitle: 'Escanea para abrir esta vista en cualquier celular sin iniciar sesión.',
                  url: currentShareUrl,
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E2DC] text-xs font-medium text-[#1F364D] hover:bg-[#F0EDE7]"
              title="Compartir enlace o código QR"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR</span>
            </button>

            <div className="inline-flex items-center p-0.5 bg-[#F0EDE7] rounded-lg border border-[#E5E2DC]">
              <span className="px-2.5 py-1 text-[11px] font-semibold bg-white text-[#1F364D] rounded-md shadow-xs">
                Cliente
              </span>
              <button
                type="button"
                onClick={onEnterTeamPanel}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#5B616E] hover:text-[#1C1F26] rounded-md whitespace-nowrap"
              >
                <UserCheck className="w-3 h-3" />
                {isAuthenticated ? 'Panel equipo' : 'Equipo'}
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="border-t border-[#F0EDE7] bg-white">
          <nav className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ['catalogo', 'Catálogo', ShoppingBag],
                ['servicios', 'Servicios', Scissors],
                ['cursos', 'Cursos', BookOpen],
                ['seguimiento', 'Seguimiento OT', ClipboardList],
                ['avance', 'Consulta tu avance', GraduationCap],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === id
                    ? 'bg-[#1F364D] text-white'
                    : 'text-[#5B616E] hover:bg-[#F0EDE7] hover:text-[#1C1F26]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 pb-28">
        {/* Promotional Banner Carousel (standard fixed height, auto-advance every 3s, zero layout shift) */}
        <section
          className="bg-white border border-[#E5E2DC] rounded-2xl overflow-hidden flex flex-col md:grid md:grid-cols-12 md:h-[360px] lg:h-[390px] relative"
          onMouseEnter={() => setBannerHovered(true)}
          onMouseLeave={() => setBannerHovered(false)}
          onFocusCapture={() => setBannerHovered(true)}
          onBlurCapture={() => setBannerHovered(false)}
          aria-roledescription="carrusel"
          aria-label="Destacados de BASTA LU"
        >
          <div className="md:col-span-6 lg:col-span-5 h-[260px] sm:h-[245px] md:h-full p-5 sm:p-7 lg:p-8 flex flex-col justify-between overflow-hidden shrink-0">
            <div key={currentBanner.id} className="banner-fade-in space-y-2.5 overflow-hidden">
              <span className="block text-[11px] font-semibold text-[#B5851B] tracking-wide uppercase truncate">
                {currentBanner.badge || 'BASTA LU'}
              </span>
              <h1 className="font-display text-xl sm:text-2xl lg:text-[2rem] leading-[1.14] font-medium text-[#1C1F26] line-clamp-2">
                {currentBanner.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#5B616E] leading-relaxed line-clamp-3">
                {currentBanner.subtitle}
              </p>
            </div>

            <div className="pt-2 shrink-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBannerAction(currentBanner.ctaTab)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap"
                >
                  {currentBanner.ctaLabel || 'Explorar'}
                </button>
                <button
                  type="button"
                  onClick={() => handleBannerAction('avance')}
                  className="px-3.5 py-2 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors whitespace-nowrap"
                >
                  Consulta tu avance
                </button>
              </div>
              {activeBanners.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIdx((i) => (i - 1 + activeBanners.length) % activeBanners.length)
                    }
                    className="p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7] transition-colors"
                    aria-label="Banner anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {activeBanners.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBannerIdx(idx)}
                        aria-label={`Ver banner ${idx + 1}: ${b.title}`}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === bannerIdx % activeBanners.length
                            ? 'w-6 bg-[#1F364D]'
                            : 'w-1.5 bg-[#D6D2C9] hover:bg-[#B8B2A6]'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBannerIdx((i) => (i + 1) % activeBanners.length)}
                    className="p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7] transition-colors"
                    aria-label="Siguiente banner"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerPaused((p) => !p)}
                    className="ml-1 p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7] transition-colors"
                    aria-label={bannerPaused ? 'Reanudar cambio automático' : 'Pausar cambio automático'}
                    title={bannerPaused ? `Reanudar (${bannerIntervalSeconds} s)` : 'Pausar'}
                  >
                    {bannerPaused ? (
                      <Play className="w-3 h-3" />
                    ) : (
                      <Pause className="w-3 h-3" />
                    )}
                  </button>
                  <span className="text-[10px] font-mono-num text-[#5B616E]">
                    {(bannerIdx % activeBanners.length) + 1}/{activeBanners.length} · {bannerIntervalSeconds}s
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="md:col-span-6 lg:col-span-7 relative h-[210px] sm:h-[240px] md:h-full w-full bg-[#F0EDE7] overflow-hidden shrink-0">
            {activeBanners.map((b, idx) => {
              const isCurrent = idx === bannerIdx % activeBanners.length;
              return (
                <ImageWithFallback
                  key={b.id}
                  src={b.photoUrl || getImageByKey(b.imageKey)}
                  alt={b.title}
                  className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
                    isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                  fallbackLabel="BASTA LU"
                />
              );
            })}
          </div>
          {activeBanners.length > 1 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#F0EDE7] overflow-hidden pointer-events-none z-20">
              {isBannerAutoPlaying ? (
                <div
                  ref={progressBarRef}
                  key={`prog_${bannerIdx % activeBanners.length}_${bannerIntervalSeconds}`}
                  className="banner-progress-bar h-full w-full bg-[#1F364D]"
                />
              ) : (
                <div className="h-full w-full bg-[#B5851B]/45" />
              )}
            </div>
          )}
        </section>

        <div id="portal-contenido" className="scroll-mt-28" />

        {/* TAB: CATÁLOGO */}
        {tab === 'catalogo' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg w-fit">
                {(['Todas', 'Telas y Accesorios', 'Ropa Reciclada'] as const).map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setCatalogLine(line)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                      catalogLine === line
                        ? 'bg-white text-[#1C1F26] shadow-xs'
                        : 'text-[#5B616E] hover:text-[#1C1F26]'
                    }`}
                  >
                    {line}
                  </button>
                ))}
              </div>
              {isDemoCatalog && (
                <span className="text-[11px] text-[#5B616E] bg-white border border-[#E5E2DC] px-2.5 py-1 rounded-md">
                  Vista referencial del taller · pronto más stock en vivo
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleProducts.map((p) => (
                <article
                  key={p.id}
                  className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                    <ImageWithFallback
                      src={p.photoUrl || getImageByKey(p.imageKey)}
                      alt={p.name}
                      className="w-full h-full object-cover"
                      fallbackLabel={p.name}
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <p className="text-[11px] text-[#5B616E]">
                      {p.line} · <span className="font-mono-num">{p.sku}</span>
                    </p>
                    <h2 className="font-display text-lg font-medium text-[#1C1F26] mt-0.5">
                      {p.name}
                    </h2>
                    <p className="text-xs text-[#5B616E] line-clamp-2 mt-1 flex-1">
                      {p.description || p.sizeOrMeasure || p.category}
                    </p>
                    {p.line === 'Ropa Reciclada' &&
                      (p.originSource || p.hygienization?.focalizedClean) && (
                        <p className="mt-2.5 text-[11px] text-[#067647] bg-[#ECFDF3] border border-[#ABEFC6] rounded-md px-2 py-1">
                          {p.originSource
                            ? TEXTILE_ORIGIN_LABELS[p.originSource]
                            : 'Prenda reutilizada'}
                          {p.hygienization?.focalizedClean ? ' · Higienización natural ✓' : ''}
                        </p>
                      )}
                    <div className="flex items-baseline justify-between pt-3 mt-3 border-t border-[#F0EDE7]">
                      <span className="font-mono-num text-lg font-semibold text-[#1F364D]">
                        {formatCLP(p.price)}
                      </span>
                      <span className="text-xs text-[#5B616E]">
                        {p.stock > 0 ? `${p.stock} ${p.unit}(s) disp.` : 'Agotado'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() =>
                          openOrderModal({
                            type: 'producto',
                            id: p.id,
                            name: p.name,
                            unitPrice: p.price,
                            maxStock: p.stock,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-[#1F364D] hover:bg-[#172A3C] disabled:opacity-40"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        {p.stock > 0 ? 'Solicitar / Comprar' : 'Sin stock'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setQrModal({
                            title: p.name,
                            subtitle: `${formatCLP(p.price)} · ${p.line}`,
                            url:
                              typeof window !== 'undefined'
                                ? `${window.location.origin}/?tab=catalogo`
                                : '/?tab=catalogo',
                          })
                        }
                        className="p-2 rounded-lg border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                        title="Compartir producto con QR"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* TAB: SERVICIOS */}
        {tab === 'servicios' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1C1F26]">
                  Servicios de reparación y mantención
                </h2>
                <p className="text-xs sm:text-sm text-[#5B616E] mt-1">
                  Valores referenciales en CLP. El presupuesto final se confirma al evaluar la prenda o máquina en taller.
                </p>
              </div>
              {isDemoServices && (
                <span className="text-[11px] text-[#5B616E] bg-white border border-[#E5E2DC] px-2.5 py-1 rounded-md">
                  Tarifario referencial
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {effectiveServices.map((s) => (
                <article
                  key={s.id}
                  className="bg-white border border-[#E5E2DC] rounded-xl p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-[11px] text-[#B5851B] font-medium">
                      {s.category}
                      {s.garmentDefault ? ` · ${s.garmentDefault}` : ''}
                    </p>
                    <h3 className="font-display text-lg font-medium text-[#1C1F26] mt-0.5">
                      {s.name}
                    </h3>
                    {s.notes && <p className="text-xs text-[#5B616E] mt-1">{s.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#F0EDE7]">
                    <span className="font-mono-num text-lg font-semibold text-[#1F364D]">
                      Desde {formatCLP(s.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openOrderModal({
                          type: 'servicio',
                          id: s.id,
                          name: s.name,
                          unitPrice: s.price,
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[#1F364D] hover:bg-[#172A3C]"
                    >
                      Agendar / Cotizar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* TAB: CURSOS */}
        {tab === 'cursos' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1C1F26]">
                  Cursos de costura y talleres
                </h2>
                <p className="text-xs sm:text-sm text-[#5B616E] mt-1">
                  ¿Ya estás inscrita? Revisa tu progreso y evaluaciones en la pestaña{' '}
                  <button
                    type="button"
                    onClick={() => setTab('avance')}
                    className="text-[#1F364D] font-medium underline underline-offset-2"
                  >
                    Consulta tu avance
                  </button>
                  .
                </p>
              </div>
              {isDemoCourses && (
                <span className="text-[11px] text-[#5B616E] bg-white border border-[#E5E2DC] px-2.5 py-1 rounded-md">
                  Talleres referenciales
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {effectiveCourses.map((c) => {
                const mods = modulesByCourse[c.id] || [];
                const seatsLeft = Math.max(0, c.maxSeats - c.enrolledCount);
                return (
                  <article
                    key={c.id}
                    className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-[#F0EDE7] overflow-hidden">
                      <ImageWithFallback
                        src={getImageByKey(c.imageKey)}
                        alt={c.title}
                        className="w-full h-full object-cover"
                        fallbackLabel={c.title}
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs text-[#5B616E]">
                        <span>
                          {c.status} · {c.sessions} sesión(es)
                        </span>
                        <span>{seatsLeft} cupo(s) disp.</span>
                      </div>
                      <h3 className="font-display text-xl font-medium text-[#1C1F26]">{c.title}</h3>
                      <p className="text-xs text-[#5B616E] leading-relaxed">
                        {c.description || c.schedule}
                      </p>
                      {mods.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-[#1C1F26]">
                          {mods.map((m) => (
                            <li
                              key={m.id}
                              className="flex justify-between gap-2 border-t border-[#F0EDE7] pt-1"
                            >
                              <span>
                                M{m.orderNum}: {m.title}
                              </span>
                              <span className="font-mono-num text-[#5B616E]">
                                {m.price > 0 ? formatCLP(m.price) : 'Incluido'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="pt-3 mt-auto border-t border-[#F0EDE7] flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-num text-lg font-semibold text-[#1F364D] block">
                            {formatCLP(c.price)}
                          </span>
                          <span className="text-[11px] text-[#5B616E]">{c.schedule}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openOrderModal({
                              type: 'curso',
                              id: c.id,
                              name: c.title,
                              unitPrice: c.price,
                            })
                          }
                          className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#1F364D] hover:bg-[#172A3C]"
                        >
                          Reservar cupo
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB: SEGUIMIENTO OT */}
        {tab === 'seguimiento' && (
          <section className="space-y-5">
            {!isAuthenticated && (
              <div className="p-4 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#B54708]">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 mt-0.5 shrink-0" />
                  <p>
                    Por privacidad de datos, el detalle completo de órdenes personales solo se muestra con sesión autorizada del equipo. También puedes consultar tu OT directo en el <strong>Asistente virtual</strong> o por WhatsApp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onEnterTeamPanel}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1F364D] text-white font-medium whitespace-nowrap shrink-0"
                >
                  Acceso equipo
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setOtSearched(true);
              }}
              className="bg-white border border-[#E5E2DC] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Código de Orden o Venta (OT / VTA)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={otCodeQuery}
                    onChange={(e) => {
                      setOtCodeQuery(e.target.value);
                      setOtSearched(false);
                    }}
                    placeholder="Ej: OT-0192 o VTA-0001"
                    className="w-full pl-9 pr-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Últimos 4 dígitos de tu WhatsApp
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={phoneLast4}
                  onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Ej: 1234"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="sm:col-span-3 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C]"
              >
                Consultar estado
              </button>
            </form>

            {otSearched && matchedOrders.length === 0 && matchedSales.length === 0 && (
              <div className="bg-white border border-[#E5E2DC] rounded-xl p-8 text-center text-sm text-[#5B616E] space-y-3">
                <p>
                  {isAuthenticated
                    ? 'No encontramos registros que coincidan con esa búsqueda.'
                    : 'Para revisar tu orden específica sin iniciar sesión, escríbenos al asistente virtual o por WhatsApp.'}
                </p>
                {!isAuthenticated && (
                  <a
                    href={
                      buildWhatsAppUrl(
                        supportPhone,
                        `Hola BASTA LU, quiero consultar el estado de mi orden ${otCodeQuery || ''}.`
                      ).url ||
                      `https://wa.me/?text=${encodeURIComponent(`Hola BASTA LU, quiero consultar el estado de mi orden ${otCodeQuery || ''}.`)}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#067647] text-white text-xs font-medium"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Consultar por WhatsApp
                  </a>
                )}
              </div>
            )}

            {matchedOrders.map((order) => (
              <article key={order.id} className="bg-white border border-[#E5E2DC] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-sm font-semibold text-[#1F364D]">{order.code}</p>
                    <h3 className="font-display text-xl font-medium text-[#1C1F26]">
                      {isAuthenticated
                        ? order.clientName || 'Orden registrada'
                        : maskName(order.clientName || 'Cliente')}
                    </h3>
                    <p className="text-xs text-[#5B616E]">
                      Ingreso: {formatDateCL(order.entryDate)} · Compromiso:{' '}
                      {order.dueDate ? formatDateCL(order.dueDate) : 'Por confirmar'}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      order.status === 'Lista para retiro'
                        ? 'bg-[#ECFDF3] text-[#067647]'
                        : order.status === 'Entregada'
                        ? 'bg-[#F0EDE7] text-[#1F364D]'
                        : 'bg-[#FFFAEB] text-[#B54708]'
                    }`}
                  >
                    {order.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#F0EDE7] text-xs tabular-nums">
                  <div>
                    <span className="text-[#5B616E] block">Prendas listas</span>
                    <span className="font-mono-num font-semibold text-[#1C1F26]">
                      {order.readyGarments} / {order.totalGarments}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#5B616E] block">Total</span>
                    <span className="font-mono-num font-semibold">{formatCLP(order.totalAmount)}</span>
                  </div>
                  <div>
                    <span className="text-[#5B616E] block">Abono</span>
                    <span className="font-mono-num text-[#067647]">{formatCLP(order.deposit)}</span>
                  </div>
                  <div>
                    <span className="text-[#5B616E] block">Saldo pendiente</span>
                    <span className="font-mono-num font-semibold text-[#1F364D]">
                      {formatCLP(Math.max(0, order.balance))}
                    </span>
                  </div>
                </div>

                {order.evidencePhotos && order.evidencePhotos.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#5B616E]">
                      Evidencia fotográfica del servicio
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {order.evidencePhotos.map((url, idx) => (
                        <img
                          key={idx}
                          src={url}
                          alt={`Evidencia ${idx + 1}`}
                          className="w-full h-28 object-cover rounded-lg border border-[#E5E2DC]"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}

            {matchedSales.map((s) => (
              <article
                key={s.id}
                className="bg-white border border-[#E5E2DC] rounded-xl p-5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-mono-num text-xs font-semibold text-[#1F364D]">
                    {s.code} · Compra registrada
                  </p>
                  <h3 className="font-medium text-[#1C1F26]">
                    {s.quantity}x {s.productName}
                  </h3>
                  <p className="text-xs text-[#5B616E]">
                    {formatDateCL(s.saleDate)} · {s.paymentMethod}
                  </p>
                </div>
                <p className="font-mono-num text-base font-semibold text-[#067647]">
                  {formatCLP(s.totalAmount)}
                </p>
              </article>
            ))}
          </section>
        )}

        {/* TAB: CONSULTA TU AVANCE (Fixed explicit form with RUT validation & clear states) */}
        {tab === 'avance' && (
          <section className="space-y-5">
            <div className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1C1F26]">
                  Consulta tu avance de curso
                </h2>
                <p className="text-xs sm:text-sm text-[#5B616E] mt-1">
                  Busca por tu <strong>nombre</strong>, tu <strong>RUT chileno</strong> (ej. 12.345.678-9) o los <strong>últimos 4 dígitos</strong> de tu WhatsApp.
                </p>
              </div>

              {!isAuthenticated && (
                <div className="p-3.5 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC] flex items-start gap-2.5 text-xs text-[#5B616E]">
                  <Lock className="w-4 h-4 mt-0.5 text-[#1F364D] shrink-0" />
                  <p>
                    Resguardamos los datos personales de nuestras alumnas: teléfonos, correos y saldos no se exponen públicamente. Si deseas consultar tu avance desde fuera del taller, puedes pedirlo directo al equipo por WhatsApp.
                  </p>
                </div>
              )}

              <form onSubmit={handleProgressSearch} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={studentQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      // Auto-format only when user clearly types a RUT
                      if (/^[\d.\-kK]+$/.test(val.trim()) && val.replace(/\D/g, '').length >= 7) {
                        setStudentQuery(formatRUT(val));
                      } else {
                        setStudentQuery(val);
                      }
                      if (progressState !== 'idle') setProgressState('idle');
                    }}
                    placeholder="Nombre, RUT (12.345.678-9) o últimos 4 dígitos..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={progressState === 'loading'}
                    className="flex-1 sm:flex-none px-5 py-2.5 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
                  >
                    {progressState === 'loading' ? 'Buscando...' : 'Buscar'}
                  </button>
                  {(studentQuery || progressState !== 'idle') && (
                    <button
                      type="button"
                      onClick={resetProgressSearch}
                      className="px-3.5 py-2.5 text-sm font-medium text-[#5B616E] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </form>

              {progressState === 'validationError' && (
                <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#B42318]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{progressErrorMsg}</span>
                </div>
              )}

              {progressState === 'error' && (
                <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#B42318]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{progressErrorMsg}</span>
                </div>
              )}

              {progressState === 'empty' && (
                <div className="p-4 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] space-y-3 text-xs text-[#B54708]">
                  <p>{progressErrorMsg}</p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={
                        buildWhatsAppUrl(
                          supportPhone,
                          `Hola BASTA LU, me gustaría consultar el avance de mi curso (búsqueda: ${studentQuery}).`
                        ).url ||
                        `https://wa.me/?text=${encodeURIComponent(`Hola BASTA LU, me gustaría consultar el avance de mi curso (búsqueda: ${studentQuery}).`)}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#067647] text-white font-medium"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Solicitar avance por WhatsApp
                    </a>
                    {!isAuthenticated && (
                      <button
                        type="button"
                        onClick={onEnterTeamPanel}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1F364D] text-white font-medium"
                      >
                        Iniciar sesión equipo
                      </button>
                    )}
                  </div>
                </div>
              )}

              {progressState === 'results' && progressResults.length > 0 && (
                <div className="space-y-3 pt-2">
                  {progressResults.map((en) => {
                    const mods = modulesByCourse[en.courseId] || [];
                    const entries =
                      mods.length > 0
                        ? mods.map((m) => ({
                            key: m.id,
                            label: `M${m.orderNum}: ${m.title}`,
                            ev: en.moduleProgress?.[m.id],
                          }))
                        : [
                            {
                              key: 'general',
                              label: 'Evaluación general',
                              ev: en.moduleProgress?.general,
                            },
                          ];
                    const completedCount = entries.filter((x) => x.ev?.completed).length;
                    return (
                      <div
                        key={en.id}
                        className="p-4 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-sm text-[#1C1F26]">
                              {isAuthenticated ? en.studentName : maskName(en.studentName)}
                            </p>
                            <p className="text-xs text-[#5B616E]">
                              {en.courseTitle}
                              {isAuthenticated && en.studentRut ? ` · ${en.studentRut}` : ''}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-[#067647] bg-[#ECFDF3] px-2.5 py-0.5 rounded-full">
                            {completedCount}/{entries.length} completado(s)
                            {isAuthenticated ? ` · ${en.paymentStatus}` : ''}
                          </span>
                        </div>
                        <ul className="divide-y divide-[#E5E2DC] bg-white rounded-lg border border-[#E5E2DC]">
                          {entries.map((item) => (
                            <li
                              key={item.key}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1F26]">
                                <CheckCircle2
                                  className={`w-3.5 h-3.5 ${
                                    item.ev?.completed ? 'text-[#067647]' : 'text-[#D6D2C9]'
                                  }`}
                                />
                                {item.label}
                              </span>
                              <span className="text-[#5B616E]">
                                {item.ev?.grade
                                  ? `Nota: ${item.ev.grade}`
                                  : item.ev?.completed
                                  ? 'Aprobado'
                                  : 'Pendiente'}
                                {item.ev?.note ? ` · ${item.ev.note}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[#E5E2DC] bg-white py-7 px-4 sm:px-6 text-xs text-[#5B616E]">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-center lg:items-start justify-between gap-5">
          <div className="text-center lg:text-left space-y-1 max-w-xl">
            <p className="font-semibold text-[#1C1F26]">
              {BUSINESS_INFO.legalName} · RUT <span className="font-mono-num">{BUSINESS_INFO.rut}</span> · Centro de Economía Circular Textil
            </p>
            <p className="text-[11px] text-[#1F364D] font-medium">
              {DEFAULT_BUSINESS_ADDRESS} · {DEFAULT_BUSINESS_HOURS}
            </p>
            <p className="text-[11px] text-[#5B616E]">
              {BUSINESS_INFO.businessActivity}
            </p>
            <p className="text-[11px] text-[#5B616E] flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-0.5 pt-0.5">
              <a
                href={`mailto:${BUSINESS_INFO.email}`}
                className="text-[#1F364D] hover:underline font-medium"
              >
                {BUSINESS_INFO.email}
              </a>
              <span>·</span>
              <a
                href={safeFooterWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-num text-[#067647] hover:underline font-medium"
              >
                {BUSINESS_INFO.phoneDisplay}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
            <a
              href={safeInstagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2DC] text-[#1C1F26] hover:bg-[#F0EDE7] font-medium transition-colors"
            >
              <Instagram className="w-3.5 h-3.5 text-[#E1306C]" />
              @basta_lu_
            </a>
            {safeFacebookUrl && (
              <a
                href={safeFacebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2DC] text-[#1C1F26] hover:bg-[#F0EDE7] font-medium transition-colors"
              >
                <svg className="w-3.5 h-3.5 text-[#1877F2]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.12 8.44 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99C18.34 21.12 22 16.99 22 12z" />
                </svg>
                Facebook
              </a>
            )}
            {safeTiktokUrl && (
              <a
                href={safeTiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2DC] text-[#1C1F26] hover:bg-[#F0EDE7] font-medium transition-colors"
              >
                <svg className="w-3.5 h-3.5 text-[#1C1F26]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 00-.79-.05A6.34 6.34 0 003.15 15.2a6.34 6.34 0 0010.86 4.43v-7.15a8.16 8.16 0 005.58 2.2v-3.45a4.85 4.85 0 01-3.77-1.54z" />
                </svg>
                TikTok
              </a>
            )}
            {safeYoutubeUrl && (
              <a
                href={safeYoutubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2DC] text-[#1C1F26] hover:bg-[#F0EDE7] font-medium transition-colors"
              >
                <svg className="w-3.5 h-3.5 text-[#FF0000]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
                YouTube
              </a>
            )}
            {safeFooterWaUrl && (
              <a
                href={safeFooterWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] text-[#067647] hover:bg-[#DCFAE6] font-medium transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            )}
            <a
              href={safeLinktreeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2DC] text-[#1C1F26] hover:bg-[#F0EDE7] font-medium transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#1F364D]" />
              Linktree
            </a>
            <button
              type="button"
              onClick={onEnterTeamPanel}
              className="ml-1 text-[#1F364D] font-semibold hover:underline"
            >
              Acceso equipo →
            </button>
          </div>
        </div>
      </footer>

      {/* Web Order / Purchase Request Modal */}
      {orderTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/45 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E2DC] rounded-2xl shadow-xl overflow-hidden max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                  {orderConfirmation ? 'Solicitud registrada' : 'Solicitar / Comprar'}
                </h3>
                <p className="text-xs text-[#5B616E] truncate max-w-[260px]">
                  {orderTarget.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderTarget(null)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {orderConfirmation ? (
              <div className="p-5 space-y-4 text-center">
                <CheckCircle2 className="w-10 h-10 text-[#067647] mx-auto" />
                <div>
                  <p className="text-xs text-[#5B616E]">Código de solicitud</p>
                  <p className="font-mono-num text-2xl font-semibold text-[#1F364D]">
                    {orderConfirmation.code}
                  </p>
                </div>

                {orderConfirmation.paymentChoice === 'mercado_pago' && safeMpUrl && (
                  <div className="p-3.5 rounded-xl bg-[#F0F9FF] border border-[#B9E6FE] text-left space-y-2.5">
                    <p className="text-xs font-semibold text-[#026AA2]">
                      Pago externo seguro con Mercado Pago
                    </p>
                    <p className="text-[11px] text-[#065986] leading-relaxed">
                      Serás dirigido al enlace oficial de Mercado Pago de BASTA LU. Tu tarjeta nunca pasa por nuestra web.
                    </p>
                    <a
                      href={safeMpUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-[#009EE3] text-white text-xs font-semibold hover:bg-[#0089C7]"
                    >
                      <CreditCard className="w-4 h-4" />
                      Ir a pagar en Mercado Pago
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                {orderConfirmation.paymentChoice === 'transferencia' && hasBankInfo && siteSettings && (
                  <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] text-left space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C1F26] inline-flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-[#1F364D]" />
                        Datos para transferir
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyBankDetails()}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#E5E2DC] text-[11px] font-medium text-[#1F364D]"
                      >
                        {copiedBank ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedBank ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <div className="space-y-0.5 text-[11px] text-[#5B616E]">
                      <p><strong>Banco:</strong> {siteSettings.bankName}</p>
                      {siteSettings.bankAccountType && <p><strong>Tipo:</strong> {siteSettings.bankAccountType}</p>}
                      <p className="font-mono-num"><strong>N° Cuenta:</strong> {siteSettings.bankAccountNumber}</p>
                      {siteSettings.bankRut && <p className="font-mono-num"><strong>RUT:</strong> {siteSettings.bankRut}</p>}
                      <p><strong>Titular:</strong> {siteSettings.bankHolder}</p>
                      {siteSettings.bankEmail && <p><strong>Correo:</strong> {siteSettings.bankEmail}</p>}
                    </div>
                    <p className="text-[11px] text-[#5B616E]">
                      Indica el código <strong>{orderConfirmation.code}</strong> en el comentario y envía tu comprobante por WhatsApp.
                    </p>
                  </div>
                )}

                <p className="text-xs text-[#5B616E] leading-relaxed">
                  Nuestro equipo recibió tu solicitud en tiempo real. Confirma stock, despacho o retiro directamente por WhatsApp.
                </p>
                <a
                  href={
                    buildWhatsAppUrl(
                      supportPhone,
                      `Hola BASTA LU, registré la solicitud ${orderConfirmation.code} por ${orderConfirmation.quantity}x ${orderConfirmation.itemName} (${formatCLP(orderConfirmation.totalAmount)}). Modalidad: ${orderConfirmation.paymentChoice || 'coordinar'}. Soy ${orderConfirmation.clientName}.`
                    ).url ||
                    `https://wa.me/?text=${encodeURIComponent(`Hola BASTA LU, registré la solicitud ${orderConfirmation.code} por ${orderConfirmation.quantity}x ${orderConfirmation.itemName}.`)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-[#067647] text-white text-sm font-medium"
                >
                  <MessageCircle className="w-4 h-4" />
                  Confirmar por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setOrderTarget(null)}
                  className="w-full py-2 text-xs font-medium text-[#5B616E] hover:text-[#1C1F26]"
                >
                  Cerrar
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitOrder} className="p-5 space-y-3.5">
                {orderError && (
                  <div className="p-2.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
                    {orderError}
                  </div>
                )}
                <div className="p-2.5 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] flex items-start gap-2 text-[11px] text-[#067647]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Compra segura: este formulario solo registra tu solicitud para que el equipo te contacte. No solicitamos ni almacenamos datos de tarjetas aquí.
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Tu nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={orderClientName}
                    onChange={(e) => setOrderClientName(e.target.value)}
                    placeholder="Nombre y apellido"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      WhatsApp
                    </label>
                    <input
                      type="text"
                      value={orderClientPhone}
                      onChange={(e) => setOrderClientPhone(e.target.value)}
                      placeholder="569..."
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      RUT (opcional)
                    </label>
                    <input
                      type="text"
                      value={orderClientRut}
                      onChange={(e) => setOrderClientRut(formatRUT(e.target.value))}
                      placeholder="12.345.678-9"
                      maxLength={12}
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    max={orderTarget.maxStock || 50}
                    value={orderQty}
                    onChange={(e) => setOrderQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1.5">
                    ¿Cómo prefieres pagar?
                  </label>
                  <div className="space-y-1.5">
                    {safeMpUrl && (
                      <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E5E2DC] cursor-pointer hover:bg-[#F8F7F4] text-xs">
                        <input
                          type="radio"
                          name="paymentChoice"
                          checked={orderPaymentChoice === 'mercado_pago'}
                          onChange={() => setOrderPaymentChoice('mercado_pago')}
                          className="accent-[#009EE3]"
                        />
                        <CreditCard className="w-4 h-4 text-[#009EE3] shrink-0" />
                        <span className="font-medium text-[#1C1F26]">
                          Mercado Pago (enlace oficial externo)
                        </span>
                      </label>
                    )}
                    {hasBankInfo && (
                      <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E5E2DC] cursor-pointer hover:bg-[#F8F7F4] text-xs">
                        <input
                          type="radio"
                          name="paymentChoice"
                          checked={orderPaymentChoice === 'transferencia'}
                          onChange={() => setOrderPaymentChoice('transferencia')}
                          className="accent-[#1F364D]"
                        />
                        <Landmark className="w-4 h-4 text-[#1F364D] shrink-0" />
                        <span className="font-medium text-[#1C1F26]">
                          Transferencia bancaria
                        </span>
                      </label>
                    )}
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E5E2DC] cursor-pointer hover:bg-[#F8F7F4] text-xs">
                      <input
                        type="radio"
                        name="paymentChoice"
                        checked={orderPaymentChoice === 'coordinar'}
                        onChange={() => setOrderPaymentChoice('coordinar')}
                        className="accent-[#067647]"
                      />
                      <MessageCircle className="w-4 h-4 text-[#067647] shrink-0" />
                      <span className="font-medium text-[#1C1F26]">
                        Coordinar pago con el equipo / WhatsApp
                      </span>
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Comentario / talla / horario
                  </label>
                  <textarea
                    rows={2}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Indica detalles de tu pedido o consulta..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC] flex justify-between items-center text-sm">
                  <span className="text-[#5B616E]">Total referencial</span>
                  <span className="font-mono-num font-semibold text-[#1F364D]">
                    {formatCLP(orderQty * orderTarget.unitPrice)}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={orderSubmitting}
                  className="w-full py-2.5 rounded-lg bg-[#1F364D] text-white text-sm font-medium hover:bg-[#172A3C] disabled:opacity-60"
                >
                  {orderSubmitting
                    ? 'Enviando solicitud...'
                    : canCreateWebOrder
                    ? 'Registrar solicitud'
                    : 'Solicitar por WhatsApp'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <PortalChatbot
        products={effectiveProducts}
        courses={effectiveCourses}
        services={effectiveServices}
        courseModules={courseModules}
        workOrders={workOrders}
        enrollments={enrollments}
        siteSettings={siteSettings}
        isAdmin={isAuthenticated}
        onNavigateTab={handleBannerAction}
        onCreateSupportTicket={onCreateSupportTicket}
      />

      <QrShareModal
        open={Boolean(qrModal)}
        title={qrModal?.title || ''}
        subtitle={qrModal?.subtitle}
        url={qrModal?.url || ''}
        onClose={() => setQrModal(null)}
      />
    </div>
  );
};
