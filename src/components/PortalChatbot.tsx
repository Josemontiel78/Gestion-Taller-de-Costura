import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Headphones,
  MessageCircle,
  Send,
  Settings,
  X,
} from 'lucide-react';
import {
  BannerCtaTab,
  Course,
  CourseModule,
  Enrollment,
  Product,
  PublicCourse,
  PublicProduct,
  PublicService,
  SERVICE_AXIS_LABELS,
  SERVICE_AXIS_LIST,
  ServiceCatalogItem,
  SiteSettings,
  TEXTILE_ORIGIN_LABELS,
  WorkOrder,
} from '../types/models';
import { cleanRUT, formatCLP, formatDateCL } from '../utils/formatters';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { BUSINESS_INFO } from '../lib/dataService';
import { sanitizeSafeExternalUrl } from '../lib/firebase';

const WA_PHONE_STORAGE_KEY = 'basta_lu_support_whatsapp_v1';
const DEFAULT_WA_PHONE = BUSINESS_INFO.phoneDigits;

export function loadSupportWhatsApp(): string {
  try {
    const stored = (localStorage.getItem(WA_PHONE_STORAGE_KEY) || '').replace(/\D/g, '');
    if (!stored || stored === '56900000000') return DEFAULT_WA_PHONE;
    return stored;
  } catch {
    return DEFAULT_WA_PHONE;
  }
}

export function saveSupportWhatsApp(phone: string) {
  try {
    localStorage.setItem(WA_PHONE_STORAGE_KEY, phone.replace(/\D/g, '').slice(0, 15));
  } catch {
    // ignore storage errors
  }
}

interface ChatAction {
  label: string;
  tab?: BannerCtaTab;
  externalUrl?: string;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actions?: ChatAction[];
  needsEscalation?: boolean;
  originalQuestion?: string;
}

interface Props {
  products: (Product | PublicProduct)[];
  courses: (Course | PublicCourse)[];
  services?: (ServiceCatalogItem | PublicService)[];
  courseModules?: CourseModule[];
  workOrders?: WorkOrder[];
  enrollments?: Enrollment[];
  siteSettings?: SiteSettings | null;
  isAdmin?: boolean;
  onNavigateTab?: (tab: BannerCtaTab) => void;
  onCreateSupportTicket?: (input: {
    clientName: string;
    clientPhone: string;
    otCode?: string;
    question: string;
  }) => Promise<void>;
}

const SPANISH_STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'y', 'o',
  'en', 'a', 'que', 'es', 'son', 'fue', 'me', 'mi', 'mis', 'su', 'sus', 'tu', 'tus',
  'te', 'se', 'le', 'les', 'nos', 'por', 'para', 'con', 'sin', 'si', 'no', 'hay',
  'tiene', 'tienen', 'tengo', 'tienes', 'puedo', 'puedes', 'puede', 'pueden',
  'quiero', 'queria', 'necesito', 'busco', 'saber', 'decir', 'dime', 'hola', 'buenas',
  'buenos', 'dias', 'tardes', 'noches', 'gracias', 'favor', 'cuanto', 'cuanta',
  'cuantos', 'cuantas', 'sale', 'salen', 'cuesta', 'cuestan', 'vale', 'valen',
  'precio', 'precios', 'valor', 'valores', 'cobran', 'cobra', 'cual', 'cuales',
  'como', 'donde', 'cuando', 'sobre', 'info', 'informacion', 'mas', 'muy', 'esta',
  'estan', 'este', 'esto', 'estos', 'esas', 'ese', 'esa', 'eso', 'todo', 'toda',
  'algun', 'alguna', 'algunos', 'ustedes', 'aca', 'aqui', 'alla', 'hoy', 'mañana',
  'basta', 'lu', 'bastalu', 'taller', 'hacer', 'hacen', 'vende', 'venden', 'ver',
]);

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(raw: string): string[] {
  const norm = normalizeText(raw).replace(/[.,]/g, ' ');
  return Array.from(
    new Set(
      norm
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !SPANISH_STOPWORDS.has(t))
    )
  );
}

function scoreMatch(tokens: string[], normalizedQuery: string, fields: string[]): number {
  if (tokens.length === 0) return 0;
  const hay = normalizeText(fields.filter(Boolean).join(' '));
  if (!hay) return 0;
  const hayWords = hay.split(' ');
  let score = 0;

  if (normalizedQuery.length >= 4 && hay.includes(normalizedQuery)) {
    score += 8;
  }

  for (const tok of tokens) {
    if (hayWords.includes(tok)) {
      score += 4;
    } else if (tok.length >= 3 && hayWords.some((w) => w.startsWith(tok) || tok.startsWith(w))) {
      score += 2.5;
    } else if (tok.length >= 4 && hay.includes(tok)) {
      score += 1.5;
    } else if (tok.length >= 3 && hay.includes(tok.slice(0, -1))) {
      // simple plural/singular tolerance (e.g. manteles -> mantel, cierres -> cierre)
      score += 1.5;
    }
  }
  return score;
}

const STRICT_ESCALATION_KEYWORDS = [
  'reclamo',
  'garantia',
  'devolucion',
  'reembolso',
  'hablar con persona',
  'hablar con humano',
  'atencion humana',
  'asesor humano',
  'encargada',
  'gerente',
  'queja',
  'perdida',
  'dano',
  'danado',
  'atrasad',
  'demora',
  'urgente',
  'estafa',
  'malo',
  'equivocado',
];

const QUICK_PROMPTS = [
  '¿Qué productos y precios tienen?',
  '¿Cuánto salen los arreglos?',
  '¿Qué cursos hay disponibles?',
  '¿Tienen manteles para ferias?',
  'Horarios, dirección y RUT',
  '¿Cómo pago o transfiero?',
  '¿Cómo reviso mi OT?',
];

const AssistantOrb: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const isSm = size === 'sm';
  const wrapClass = isSm ? 'w-9 h-9' : 'w-11 h-11';
  const svgClass = isSm ? 'w-5 h-5' : 'w-6 h-6';
  const gradId = isSm ? 'orbSparkleSm' : 'orbSparkleMd';

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${wrapClass}`}>
      <span
        aria-hidden="true"
        className="assistant-orb-glow absolute -inset-0.5 rounded-full blur-sm pointer-events-none will-change-transform"
      />
      <span
        aria-hidden="true"
        className="assistant-orb-halo absolute inset-0 rounded-full p-[2px]"
      >
        <span className="block w-full h-full rounded-full bg-slate-950/90" />
      </span>
      <svg
        viewBox="0 0 32 32"
        className={`relative z-10 ${svgClass} drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]`}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="45%" stopColor="#C4B5FD" />
            <stop offset="78%" stopColor="#F9A8D4" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        </defs>
        <path
          className="assistant-sparkle-main"
          d="M16 3C16.6 10.6 21.4 15.4 29 16C21.4 16.6 16.6 21.4 16 29C15.4 21.4 10.6 16.6 3 16C10.6 15.4 15.4 10.6 16 3Z"
          fill={`url(#${gradId})`}
        />
        <circle className="assistant-sparkle-dot-1" cx="25" cy="7" r="2" fill="#BAE6FD" />
        <circle className="assistant-sparkle-dot-2" cx="7.5" cy="24.5" r="1.6" fill="#FDE68A" />
      </svg>
    </span>
  );
};

export const PortalChatbot: React.FC<Props> = ({
  products,
  courses,
  services = [],
  courseModules = [],
  workOrders = [],
  enrollments = [],
  siteSettings = null,
  isAdmin = false,
  onNavigateTab,
  onCreateSupportTicket,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [supportPhone, setSupportPhone] = useState(() => loadSupportWhatsApp());
  const [showPhoneConfig, setShowPhoneConfig] = useState(false);

  const [escOpen, setEscOpen] = useState(false);
  const [escQuestion, setEscQuestion] = useState('');
  const [escName, setEscName] = useState('');
  const [escPhone, setEscPhone] = useState('');
  const [escOt, setEscOt] = useState('');
  const [escSending, setEscSending] = useState(false);
  const [escDone, setEscDone] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const openCourses = useMemo(
    () => courses.filter((c) => c.status === 'Abierto' || c.status === 'En curso'),
    [courses]
  );

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: `¡Hola! Soy el asistente de BASTA LU (${BUSINESS_INFO.commune}). Busco en vivo dentro del sistema: productos, precios, stock, servicios y arreglos, cursos, módulos, órdenes OT, medios de pago y datos comerciales. Escríbeme lo que buscas (ej: "mantel 2m", "cambio de cierre", "curso básico" o "OT-0192").`,
      actions: [
        { label: 'Catálogo', tab: 'catalogo' },
        { label: 'Servicios', tab: 'servicios' },
        { label: 'Cursos', tab: 'cursos' },
      ],
    },
  ]);

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 40);
  };

  const handleActionClick = (action: ChatAction) => {
    if (action.tab && onNavigateTab) {
      onNavigateTab(action.tab);
      setOpen(false);
    }
  };

  const buildAnswer = (
    raw: string
  ): { text: string; actions?: ChatAction[]; needsEscalation: boolean } => {
    const qNorm = normalizeText(raw);
    const tokens = tokenizeQuery(raw);
    const effectivePhone =
      (siteSettings?.whatsappPhone || '').replace(/\D/g, '') ||
      (supportPhone || '').replace(/\D/g, '') ||
      DEFAULT_WA_PHONE;
    const safeMpUrl = sanitizeSafeExternalUrl(siteSettings?.mercadoPagoUrl);
    const safeIgUrl =
      sanitizeSafeExternalUrl(siteSettings?.instagramUrl) || BUSINESS_INFO.instagramUrl;
    const safeLtUrl =
      sanitizeSafeExternalUrl(siteSettings?.linktreeUrl) || BUSINESS_INFO.linktreeUrl;

    // 1. Greetings / Thanks
    if (/^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|ola|que tal)\b/.test(qNorm) && tokens.length <= 2) {
      return {
        text: `¡Hola! Qué gusto saludarte. Puedo buscar al instante en nuestro sistema:\n• ${activeProducts.length} producto(s) con precio y stock\n• ${services.length} servicio(s) del tarifario\n• ${courses.length} curso(s) y sus módulos\n• Dirección, horarios, RUT, pagos y estado de OT\n¿Qué te gustaría consultar?`,
        actions: [
          { label: 'Ver Catálogo', tab: 'catalogo' },
          { label: 'Ver Servicios', tab: 'servicios' },
          { label: 'Ver Cursos', tab: 'cursos' },
        ],
        needsEscalation: false,
      };
    }

    if (/^(gracias|muchas gracias|te pasaste|genial|perfecto|ok|vale|listo|chao|adios|hasta luego)\b/.test(qNorm) && tokens.length <= 3) {
      return {
        text: `¡Con gusto! Si necesitas revisar otro producto, servicio, curso u orden de trabajo, solo pregúntame. Estamos en ${BUSINESS_INFO.fullAddress} (${BUSINESS_INFO.hours}).`,
        needsEscalation: false,
      };
    }

    // 2. Strict human escalation / complaints ONLY
    if (
      STRICT_ESCALATION_KEYWORDS.some((kw) => qNorm.includes(kw)) ||
      /\b(humano|persona|ejecutiv[ao]|soporte humano)\b/.test(qNorm)
    ) {
      return {
        text: `Entiendo, te conecto con el equipo de ${BUSINESS_INFO.legalName} para darte atención personalizada. Puedes enviar una notificación interna directa o abrir nuestro WhatsApp (${BUSINESS_INFO.phoneDisplay}) con tu mensaje listo.`,
        needsEscalation: true,
      };
    }

    // 3. Direct OT lookup (e.g. OT-0192 or "estado de mi orden 192")
    const otMatch = raw.match(/\bOT[\s\-_]*(\d{1,6})\b/i);
    const asksAboutOrder =
      Boolean(otMatch) || /\b(ot|orden|ordenes|seguimiento|retiro|lista|entrega)\b/.test(qNorm);
    if (asksAboutOrder) {
      if (otMatch && workOrders.length > 0) {
        const digits = otMatch[1].replace(/^0+/, '');
        const found = workOrders.find((o) => {
          const oCodeNorm = o.code.replace(/\D/g, '').replace(/^0+/, '');
          return oCodeNorm === digits || o.code.toLowerCase().includes(otMatch[1].toLowerCase());
        });
        if (found) {
          const summary = [
            `Encontré la orden ${found.code}:`,
            `• Estado: ${found.status}`,
            `• Prendas/ítems: ${found.items?.length || 0}`,
            `• Total: ${formatCLP(found.totalAmount)} · Abonado: ${formatCLP(found.deposit)} · Saldo: ${formatCLP(found.balance)}`,
            found.dueDate ? `• Fecha compromiso: ${formatDateCL(found.dueDate)}` : '',
          ]
            .filter(Boolean)
            .join('\n');
          return {
            text: summary,
            actions: [{ label: 'Abrir Seguimiento OT', tab: 'seguimiento' }],
            needsEscalation: false,
          };
        }
        return {
          text: `Busqué la orden OT-${otMatch[1]} en el sistema y no apareció coincidencia. Verifica el número en la pestaña "Seguimiento OT" o escríbenos para revisarlo juntos.`,
          actions: [{ label: 'Ir a Seguimiento OT', tab: 'seguimiento' }],
          needsEscalation: true,
        };
      }

      return {
        text: `Para revisar el estado exacto de una orden de trabajo por privacidad de datos, ingresa a "Seguimiento OT" con tu código (ej. OT-0192) y los últimos 4 dígitos del WhatsApp registrado.${
          workOrders.length > 0
            ? ` (Actualmente hay ${workOrders.length} orden(es) cargadas en el sistema; puedes escribirme el código exacto, ej: "OT-0192".)`
            : ''
        }`,
        actions: [{ label: 'Ir a Seguimiento OT', tab: 'seguimiento' }],
        needsEscalation: false,
      };
    }

    // 4. Student progress / RUT lookup
    const rutMatch = raw.match(/\b\d{1,2}\.?\d{3}\.?\d{3}[\s\-]?[\dkK]\b/);
    const asksProgress =
      Boolean(rutMatch) ||
      /\b(avance|matricula|inscripcion|evaluacion|nota|notas|progreso|alumno|alumna|certificado)\b/.test(qNorm);
    if (asksProgress) {
      if (enrollments.length > 0) {
        const cleanedTarget = rutMatch ? cleanRUT(rutMatch[0]) : '';
        const matched = enrollments.filter((enr) => {
          if (cleanedTarget && enr.studentRut && cleanRUT(enr.studentRut) === cleanedTarget) {
            return true;
          }
          if (tokens.length > 0) {
            return scoreMatch(tokens, qNorm, [enr.studentName, enr.courseTitle]) >= 4;
          }
          return false;
        });
        if (matched.length > 0) {
          const lines = matched.slice(0, 3).map((enr) => {
            const doneCount = enr.moduleProgress
              ? Object.values(enr.moduleProgress).filter((m) => m.completed).length
              : 0;
            const totalMods = courseModules.filter((m) => m.courseId === enr.courseId).length;
            return `• ${enr.studentName} — ${enr.courseTitle}\n  Pago: ${enr.paymentStatus} (${formatCLP(enr.amountPaid)} / ${formatCLP(enr.totalFee)})${
              totalMods > 0 ? ` · Módulos: ${doneCount}/${totalMods}` : ''
            }`;
          });
          return {
            text: `Encontré ${matched.length} inscripción(es):\n${lines.join('\n')}`,
            actions: [{ label: 'Ver Consulta tu avance', tab: 'avance' }],
            needsEscalation: false,
          };
        }
      }
      return {
        text: 'Puedes consultar tu avance por módulos, evaluaciones y estado de pago ingresando tu nombre o RUT en la pestaña "Consulta tu avance".',
        actions: [{ label: 'Ir a Consulta tu avance', tab: 'avance' }],
        needsEscalation: false,
      };
    }

    // 5. Recruitment / Costureras
    if (/\b(costurera|costureras|trabajo|empleo|postul|vacante|equipo|unirme|trabajar)\b/.test(qNorm)) {
      return {
        text: `¡BastaLu busca costureras! Buscamos personas que sepan coser a máquina, responsables y prolijas, con gusto por la reparación y la sustentabilidad.\n• Horario 100% flexible\n• Pago por producción a honorarios\n• Formación continua en Costura y Economía Circular\n• Taller equipado en ${BUSINESS_INFO.address}, ${BUSINESS_INFO.commune}\nPuedes postular directo por WhatsApp al ${BUSINESS_INFO.phoneDisplay}.`,
        actions: [
          {
            label: 'Postular por WhatsApp',
            externalUrl: `https://wa.me/${effectivePhone}?text=${encodeURIComponent(
              'Hola BASTA LU, me interesa postular como costurera en el taller de La Unión.'
            )}`,
          },
        ],
        needsEscalation: false,
      };
    }

    // 6. Payment methods & live transfer / Mercado Pago info
    if (/\b(pago|pagos|pagar|transferencia|transferir|mercado pago|mpago|tarjeta|efectivo|abono|cuenta|banco|rut banco)\b/.test(qNorm)) {
      const lines: string[] = ['Medios de pago disponibles en BASTA LU:'];
      if (safeMpUrl) {
        lines.push('• Mercado Pago (enlace oficial seguro https:// disponible al solicitar un producto o curso).');
      }
      if (siteSettings?.bankName && siteSettings?.bankAccountNumber && siteSettings?.bankHolder) {
        lines.push(
          `• Transferencia bancaria:\n  Banco: ${siteSettings.bankName} (${siteSettings.bankAccountType || 'Cuenta'})\n  N°: ${siteSettings.bankAccountNumber}\n  Titular: ${siteSettings.bankHolder}${
            siteSettings.bankRut ? ` · RUT ${siteSettings.bankRut}` : ''
          }${siteSettings.bankEmail ? `\n  Comprobante: ${siteSettings.bankEmail}` : ''}`
        );
      } else {
        lines.push('• Transferencia bancaria (coordinamos los datos al confirmar tu solicitud).');
      }
      lines.push('• Efectivo y Tarjeta presencial en Esmeralda 467, Local C, La Unión.');
      lines.push('• Las solicitudes web NO piden ni almacenan datos de tu tarjeta.');
      return {
        text: lines.join('\n'),
        actions: [
          { label: 'Explorar Catálogo', tab: 'catalogo' },
          ...(safeMpUrl ? [{ label: 'Abrir Mercado Pago', externalUrl: safeMpUrl }] : []),
        ],
        needsEscalation: false,
      };
    }

    // 7. Commercial / Legal / Location / Hours / Socials
    if (
      /\b(horario|horarios|ubicacion|direccion|donde|abierto|abren|cierran|atienden|rut|razon|factura|boleta|datos|correo|email|telefono|whatsapp|contacto|empresa|instagram|facebook|tiktok|youtube|linktree|redes|sociales)\b/.test(qNorm)
    ) {
      const wantsLegal = /\b(rut|razon|factura|boleta|datos|correo|email|empresa)\b/.test(qNorm);
      const wantsSocial = /\b(instagram|facebook|tiktok|youtube|linktree|redes|sociales)\b/.test(qNorm);
      const lines: string[] = [];

      if (wantsLegal) {
        lines.push(
          `Datos comerciales oficiales:\n• Razón Social: ${BUSINESS_INFO.legalName}\n• RUT: ${BUSINESS_INFO.rut}\n• Giro: ${BUSINESS_INFO.businessActivity}\n• Dirección: ${BUSINESS_INFO.fullAddress}\n• Correo facturación: ${BUSINESS_INFO.email}\n• Teléfono / WhatsApp: ${BUSINESS_INFO.phoneDisplay}`
        );
      } else {
        lines.push(
          `📍 Dirección: ${BUSINESS_INFO.fullAddress}\n🕒 Horario: ${BUSINESS_INFO.hours}\n📱 WhatsApp: ${BUSINESS_INFO.phoneDisplay}\n✉️ Correo: ${BUSINESS_INFO.email}`
        );
      }

      if (wantsSocial || !wantsLegal) {
        lines.push(`📸 Instagram: ${BUSINESS_INFO.instagramHandle} · Linktree oficial disponible abajo.`);
      }

      const actions: ChatAction[] = [
        {
          label: 'Escribir por WhatsApp',
          externalUrl: `https://wa.me/${effectivePhone}?text=${encodeURIComponent(
            'Hola BASTA LU (La Unión), quiero hacer una consulta.'
          )}`,
        },
        { label: `Instagram ${BUSINESS_INFO.instagramHandle}`, externalUrl: safeIgUrl },
        { label: 'Linktree', externalUrl: safeLtUrl },
      ];

      return {
        text: lines.join('\n'),
        actions,
        needsEscalation: false,
      };
    }

    // 8. LIVE FUZZY SEARCH across Products, Services, Courses & Modules!
    const matchedProducts = activeProducts
      .map((p) => ({
        item: p,
        score: scoreMatch(tokens, qNorm, [
          p.name,
          p.category,
          p.line,
          p.sku,
          p.description,
          p.sizeOrMeasure,
          p.originSource ? TEXTILE_ORIGIN_LABELS[p.originSource] : '',
        ]),
      }))
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const matchedServices = services
      .map((s) => ({
        item: s,
        score: scoreMatch(tokens, qNorm, [s.name, s.category, s.garmentDefault, s.notes]),
      }))
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const matchedCourses = courses
      .map((c) => {
        const mods = courseModules.filter((m) => m.courseId === c.id);
        const modText = mods.map((m) => `${m.title} ${m.description} ${m.materialsIncluded}`).join(' ');
        return {
          item: c,
          mods,
          score: scoreMatch(tokens, qNorm, [c.title, c.code, c.description, c.schedule, c.status, modText]),
        };
      })
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const hasSpecificMatches =
      matchedProducts.length > 0 || matchedServices.length > 0 || matchedCourses.length > 0;

    if (hasSpecificMatches) {
      const blocks: string[] = [];
      const actions: ChatAction[] = [];

      if (matchedProducts.length > 0) {
        const pLines = matchedProducts.map(({ item: p }) => {
          const stockText = p.stock > 0 ? `Stock: ${p.stock} ${p.unit}(s)` : 'Sin stock';
          const measure = p.sizeOrMeasure ? ` · ${p.sizeOrMeasure}` : '';
          return `• ${p.name}: ${formatCLP(p.price)} (${stockText}${measure})`;
        });
        blocks.push(`🛍️ Productos encontrados:\n${pLines.join('\n')}`);
        actions.push({ label: 'Ver en Catálogo', tab: 'catalogo' });
      }

      if (matchedServices.length > 0) {
        const sLines = matchedServices.map(
          ({ item: s }) =>
            `• ${s.name}: ${formatCLP(s.price)}${s.notes ? ` (${s.notes})` : ''}`
        );
        blocks.push(`🧵 Servicios encontrados:\n${sLines.join('\n')}`);
        actions.push({ label: 'Ver tarifario completo', tab: 'servicios' });
      }

      if (matchedCourses.length > 0) {
        const cLines = matchedCourses.map(({ item: c, mods }) => {
          const free = Math.max(0, c.maxSeats - c.enrolledCount);
          const modSummary =
            mods.length > 0
              ? `\n  Módulos: ${mods.slice(0, 3).map((m) => m.title).join(', ')}${mods.length > 3 ? '...' : ''}`
              : '';
          return `• ${c.title}: ${formatCLP(c.price)} · ${c.schedule || 'Horario por confirmar'} · ${free} cupo(s) libre(s)${modSummary}`;
        });
        blocks.push(`🎓 Cursos encontrados:\n${cLines.join('\n')}`);
        actions.push({ label: 'Ver Cursos', tab: 'cursos' });
      }

      return {
        text: blocks.join('\n\n'),
        actions,
        needsEscalation: false,
      };
    }

    // 9. Broad browsing intents (catalog / services / courses / axes)
    const asksCatalog = /\b(catalogo|producto|productos|tienda|comprar|stock|tela|telas|accesorio|accesorios|ropa|reciclada|upcycling|venta)\b/.test(qNorm);
    const asksServices = /\b(servicio|servicios|eje|ejes|arreglo|arreglos|reparacion|reparaciones|tarifario|tarifa|coser|maquina|maquinas|mantencion|basta|cierre|ajuste)\b/.test(qNorm);
    const asksCourses = /\b(curso|cursos|clase|clases|taller|talleres|modulo|modulos|aprender|ensenan|enseñan|cupo|cupos)\b/.test(qNorm);

    if (asksCatalog) {
      const preview = activeProducts
        .slice(0, 5)
        .map((p) => `• ${p.name}: ${formatCLP(p.price)} (${p.stock > 0 ? `Stock ${p.stock}` : 'Agotado'})`)
        .join('\n');
      return {
        text: activeProducts.length
          ? `Tenemos ${activeProducts.length} producto(s) en catálogo (telas, accesorios, manteles para ferias y ropa reciclada):\n${preview}${activeProducts.length > 5 ? `\n… y ${activeProducts.length - 5} más en la pestaña Catálogo.` : ''}`
          : 'Revisa nuestra pestaña "Catálogo" para ver telas por metro, accesorios y prendas recicladas disponibles.',
        actions: [{ label: 'Abrir Catálogo', tab: 'catalogo' }],
        needsEscalation: false,
      };
    }

    if (asksServices) {
      const axisList = SERVICE_AXIS_LIST.map((ax) => `• ${SERVICE_AXIS_LABELS[ax]}`).join('\n');
      const srvList = services
        .slice(0, 5)
        .map((s) => `• ${s.name}: ${formatCLP(s.price)}`)
        .join('\n');
      return {
        text: srvList
          ? `Trabajamos en 4 ejes de economía circular textil. Algunos valores de referencia:\n${srvList}\n\nEjes:\n${axisList}`
          : `Trabajamos en nuestros 4 ejes de economía circular textil:\n${axisList}`,
        actions: [{ label: 'Ver todos los servicios', tab: 'servicios' }],
        needsEscalation: false,
      };
    }

    if (asksCourses) {
      const listToUse = openCourses.length > 0 ? openCourses : courses;
      if (listToUse.length > 0) {
        const preview = listToUse
          .slice(0, 4)
          .map((c) => {
            const free = Math.max(0, c.maxSeats - c.enrolledCount);
            return `• ${c.title}: ${formatCLP(c.price)} (${c.schedule || 'Por confirmar'} · ${free} cupo(s) libre(s))`;
          })
          .join('\n');
        return {
          text: `Cursos disponibles (${listToUse.length}):\n${preview}`,
          actions: [
            { label: 'Ver Cursos y módulos', tab: 'cursos' },
            { label: 'Consulta tu avance', tab: 'avance' },
          ],
          needsEscalation: false,
        };
      }
      return {
        text: 'Realizamos talleres de costura básica, uso de máquina doméstica y upcycling textil. Escríbenos para avisarte de la próxima fecha.',
        actions: [{ label: 'Ir a Cursos', tab: 'cursos' }],
        needsEscalation: false,
      };
    }

    // 10. Helpful fallback (shows real system snapshot instead of blindly pushing to human)
    const sampleNames = [
      activeProducts[0]?.name,
      services[0]?.name,
      courses[0]?.title,
    ].filter(Boolean);

    return {
      text: `No encontré coincidencia exacta para "${raw.trim()}", pero busco en tiempo real en:\n• ${activeProducts.length} producto(s) del catálogo\n• ${services.length} servicio(s) de reparación\n• ${courses.length} curso(s) de costura\n• Órdenes OT, horarios, RUT y medios de pago\n\nPrueba preguntando por ejemplo: ${
        sampleNames.length > 0
          ? sampleNames.map((n) => `"${n}"`).join(', ')
          : '"mantel", "basta", "curso básico" o "OT-0192"'
      }.`,
      actions: [
        { label: 'Catálogo', tab: 'catalogo' },
        { label: 'Servicios', tab: 'servicios' },
        { label: 'Cursos', tab: 'cursos' },
      ],
      needsEscalation: true,
    };
  };

  const handleSend = (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean) return;
    if (!textToSend) setInput('');

    const answer = buildAnswer(clean);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: clean,
    };
    const botMsg: ChatMessage = {
      id: `b_${Date.now() + 1}`,
      sender: 'bot',
      text: answer.text,
      actions: answer.actions,
      needsEscalation: answer.needsEscalation,
      originalQuestion: clean,
    };
    setMessages((prev) => [...prev, userMsg, botMsg]);
    scrollToBottom();
  };

  const openEscalation = (question: string) => {
    setEscQuestion(question);
    setEscDone(false);
    setEscOpen(true);
  };

  const handleEscalateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escName.trim() || !escQuestion.trim()) return;
    setEscSending(true);
    try {
      if (onCreateSupportTicket) {
        await onCreateSupportTicket({
          clientName: escName.trim(),
          clientPhone: escPhone.trim(),
          otCode: escOt.trim().toUpperCase(),
          question: escQuestion.trim(),
        });
      }
      setEscDone(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `esc_${Date.now()}`,
          sender: 'bot',
          text: onCreateSupportTicket
            ? 'Tu consulta fue enviada al equipo de BASTA LU en tiempo real. También puedes continuar por WhatsApp con el botón directo.'
            : 'Para continuar con atención humana, usa el botón de WhatsApp directo con tu resumen pre-llenado.',
        },
      ]);
      scrollToBottom();
    } finally {
      setEscSending(false);
    }
  };

  const waTargetPhone =
    (siteSettings?.whatsappPhone || '').replace(/\D/g, '') ||
    (supportPhone || '').replace(/\D/g, '') ||
    DEFAULT_WA_PHONE;
  const buildEscWaUrl = (q: string, name?: string, ot?: string) => {
    const body = `Hola BASTA LU, soy ${name || 'cliente del portal'}${ot ? ` (OT: ${ot})` : ''}. Necesito ayuda con: "${q}".`;
    return (
      buildWhatsAppUrl(waTargetPhone, body).url ||
      `https://wa.me/${waTargetPhone}?text=${encodeURIComponent(body)}`
    );
  };

  return (
    <>
      {/* Floating interactive launcher button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="assistant-launcher-float group fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 pl-1.5 pr-1.5 sm:pr-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-indigo-200/80 shadow-[0_10px_30px_-6px_rgba(79,70,229,0.45)] hover:shadow-[0_14px_38px_-6px_rgba(236,72,153,0.5)] transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-sky-400"
          aria-label="Abrir asistente virtual BASTA LU"
        >
          <AssistantOrb size="md" />
          <span className="hidden sm:flex flex-col items-start text-left leading-tight pr-0.5">
            <span className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
              Asistente virtual
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Buscador en vivo
            </span>
          </span>
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[385px] h-[545px] max-h-[84dvh] z-50 bg-white border border-[#E5E2DC] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#172A3C] via-[#1F364D] to-[#312E81] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AssistantOrb size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Asistente BASTA LU</p>
                <p className="text-[11px] text-sky-100/90 truncate">
                  {activeProducts.length} prod · {services.length} serv · {courses.length} cursos en vivo
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowPhoneConfig((v) => !v)}
                  className="p-1.5 rounded-lg hover:bg-white/15"
                  title="Configurar WhatsApp de derivación"
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15"
                aria-label="Cerrar asistente"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showPhoneConfig && isAdmin && (
            <div className="px-4 py-2.5 bg-[#F8F7F4] border-b border-[#E5E2DC] flex items-center gap-2">
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                placeholder="WhatsApp destino 569..."
                className="flex-1 px-2.5 py-1 text-xs font-mono-num bg-white border border-[#E5E2DC] rounded-md"
              />
              <button
                type="button"
                onClick={() => {
                  saveSupportWhatsApp(supportPhone);
                  setShowPhoneConfig(false);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-[#1F364D] text-white rounded-md"
              >
                Guardar
              </button>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F8F7F4]/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] px-3 py-2.5 rounded-2xl text-xs whitespace-pre-line leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#1F364D] text-white rounded-br-sm'
                      : 'bg-white text-[#1C1F26] border border-[#E5E2DC] rounded-bl-sm shadow-xs'
                  }`}
                >
                  {m.text}
                </div>

                {m.actions && m.actions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                    {m.actions.map((act) =>
                      act.externalUrl ? (
                        <a
                          key={act.label}
                          href={act.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6] text-[11px] font-medium hover:bg-[#DCFAE6]"
                        >
                          {act.label}
                          <ArrowRight className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0EDE7] text-[#1F364D] border border-[#E5E2DC] text-[11px] font-medium hover:bg-[#E5E2DC]"
                        >
                          {act.label}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </div>
                )}

                {m.needsEscalation && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEscalation(m.originalQuestion || '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA] text-[11px] font-medium hover:bg-[#FEE4E2]"
                    >
                      <Headphones className="w-3 h-3" />
                      Derivar a equipo
                    </button>
                    <a
                      href={buildEscWaUrl(m.originalQuestion || 'Consulta desde portal')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6] text-[11px] font-medium"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp directo
                    </a>
                  </div>
                )}
              </div>
            ))}

            {/* Quick suggestions */}
            <div className="pt-1 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-[#E5E2DC] text-[#1F364D] hover:bg-[#F0EDE7] transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Escalation form drawer inside chat */}
          {escOpen && (
            <form
              onSubmit={handleEscalateSubmit}
              className="p-3 bg-white border-t border-[#E5E2DC] space-y-2 shrink-0"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#1C1F26]">
                  Derivar consulta a una persona
                </p>
                <button type="button" onClick={() => setEscOpen(false)} className="text-[#5B616E]">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {escDone ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#067647]">
                    ¡Derivación registrada! Nuestro equipo verá la notificación al instante.
                  </p>
                  <a
                    href={buildEscWaUrl(escQuestion, escName, escOt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg bg-[#067647] text-white text-xs font-medium"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Abrir WhatsApp con resumen
                  </a>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      required
                      value={escName}
                      onChange={(e) => setEscName(e.target.value)}
                      placeholder="Tu nombre *"
                      className="px-2.5 py-1.5 text-xs border border-[#E5E2DC] rounded-lg"
                    />
                    <input
                      type="text"
                      value={escPhone}
                      onChange={(e) => setEscPhone(e.target.value)}
                      placeholder="WhatsApp 569..."
                      className="px-2.5 py-1.5 text-xs font-mono-num border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={escOt}
                    onChange={(e) => setEscOt(e.target.value)}
                    placeholder="N° OT (opcional, ej. OT-0192)"
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                  <textarea
                    rows={2}
                    required
                    value={escQuestion}
                    onChange={(e) => setEscQuestion(e.target.value)}
                    placeholder="Describe brevemente tu consulta..."
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E5E2DC] rounded-lg"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={escSending}
                      className="flex-1 py-1.5 rounded-lg bg-[#1F364D] text-white text-xs font-medium disabled:opacity-60"
                    >
                      {escSending ? 'Enviando...' : 'Notificar al equipo'}
                    </button>
                    <a
                      href={buildEscWaUrl(escQuestion, escName, escOt)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6] text-xs font-medium"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </>
              )}
            </form>
          )}

          {/* Input */}
          <div className="p-2.5 bg-white border-t border-[#E5E2DC] flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ej: mantel 2m, basta pantalón, cursos..."
              className="flex-1 px-3 py-2 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg focus:outline-none focus:border-[#1F364D]"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              className="p-2 rounded-lg bg-[#1F364D] text-white hover:bg-[#172A3C]"
              aria-label="Enviar mensaje"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
