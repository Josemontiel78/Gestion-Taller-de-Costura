import React, { useMemo, useRef, useState } from 'react';
import {
  Headphones,
  MessageCircle,
  Send,
  Settings,
  X,
} from 'lucide-react';
import {
  Course,
  Product,
  SERVICE_AXIS_LABELS,
  SERVICE_AXIS_LIST,
} from '../types/models';
import { formatCLP } from '../utils/formatters';
import { buildWhatsAppUrl } from '../utils/whatsapp';

import { BUSINESS_INFO } from '../lib/dataService';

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

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  needsEscalation?: boolean;
  originalQuestion?: string;
}

interface Props {
  products: Product[];
  courses: Course[];
  isAdmin?: boolean;
  onCreateSupportTicket?: (input: {
    clientName: string;
    clientPhone: string;
    otCode?: string;
    question: string;
  }) => Promise<void>;
}

const ESCALATION_KEYWORDS = [
  'reclamo',
  'garantia',
  'garantía',
  'problema',
  'urgente',
  'devolucion',
  'devolución',
  'reembolso',
  'factura',
  'humano',
  'persona',
  'encargada',
  'asesor',
  'gerente',
  'demora',
  'atrasad',
  'perdida',
  'daño',
  'dañado',
];

const QUICK_PROMPTS = [
  '¿Cuáles son los horarios y ubicación?',
  '¿Tienen manteles para ferias?',
  '¿Cómo consulto el estado de mi OT?',
  '¿Qué servicios y ejes ofrecen?',
  '¿Cuánto cuestan los cursos?',
  '¿Buscan costureras para el equipo?',
  'Necesito hablar con una persona',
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
  isAdmin = false,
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

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hola, soy el asistente virtual de BASTA LU (La Unión). Puedo ayudarte con horarios, seguimiento de órdenes, cursos, telas, ropa reciclada o medios de pago. Si necesitas atención personalizada, te derivo con nuestro equipo.',
    },
  ]);

  const activeProductsCount = products.filter((p) => p.active && p.stock > 0).length;
  const openCourses = useMemo(
    () => courses.filter((c) => c.status === 'Abierto' || c.status === 'En curso'),
    [courses]
  );

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 40);
  };

  const buildAnswer = (raw: string): { text: string; needsEscalation: boolean } => {
    const q = raw.toLowerCase();

    if (ESCALATION_KEYWORDS.some((kw) => q.includes(kw))) {
      return {
        text: 'Entiendo que tu consulta requiere revisión de nuestro equipo humano. Puedes enviarnos una notificación interna directa o escribirnos por WhatsApp con el resumen de tu mensaje.',
        needsEscalation: true,
      };
    }

    if (q.includes('horario') || q.includes('ubicacion') || q.includes('ubicación') || q.includes('donde') || q.includes('dónde') || q.includes('direccion') || q.includes('dirección')) {
      return {
        text: `Estamos en ${BUSINESS_INFO.fullAddress}. Horario regular: ${BUSINESS_INFO.hours}. También puedes escribirnos al WhatsApp ${BUSINESS_INFO.phoneDisplay} o por Instagram (${BUSINESS_INFO.instagramHandle}).`,
        needsEscalation: false,
      };
    }

    if (q.includes('rut') || q.includes('razon') || q.includes('razón') || q.includes('factura') || q.includes('boleta') || q.includes('datos') || q.includes('correo') || q.includes('email') || q.includes('telefono') || q.includes('teléfono') || q.includes('contacto') || q.includes('empresa')) {
      return {
        text: `Datos comerciales oficiales:\n• Razón Social: ${BUSINESS_INFO.legalName}\n• RUT: ${BUSINESS_INFO.rut}\n• Giro: ${BUSINESS_INFO.businessActivity}\n• Dirección: ${BUSINESS_INFO.fullAddress}\n• Correo facturación: ${BUSINESS_INFO.email}\n• Teléfono / WhatsApp: ${BUSINESS_INFO.phoneDisplay}`,
        needsEscalation: false,
      };
    }

    if (q.includes('mantel') || q.includes('feria') || q.includes('bistrech') || q.includes('emprendedor')) {
      return {
        text: 'Contamos con Manteles para Emprendedores en tela Bistrech (Blanco o Negro), especiales para ferias:\n• 1,5 m: $4.500\n• 2,0 m: $6.000\n• 2,5 m: $8.000\nPuedes solicitarlos directo en la pestaña "Catálogo" o por WhatsApp.',
        needsEscalation: false,
      };
    }

    if (q.includes('costurera') || q.includes('trabajo') || q.includes('empleo') || q.includes('postul') || q.includes('equipo')) {
      return {
        text: `¡BastaLu busca costureras! Buscamos personas que sepan coser a máquina, responsables y prolijas, con gusto por la reparación y la sustentabilidad.\nOfrecemos horario 100% flexible, pago por producción a honorarios, formación continua en costura y economía circular, y taller equipado en ${BUSINESS_INFO.address}, ${BUSINESS_INFO.commune}. Escríbenos al WhatsApp ${BUSINESS_INFO.phoneDisplay} para postular.`,
        needsEscalation: true,
      };
    }

    if (q.includes('ot') || q.includes('orden') || q.includes('estado') || q.includes('seguimiento') || q.includes('lista')) {
      return {
        text: 'Para revisar el estado de tu prenda o máquina, ingresa a la pestaña "Seguimiento OT" con tu código (ej. OT-0192) y los últimos 4 dígitos de tu WhatsApp registrado.',
        needsEscalation: false,
      };
    }

    if (q.includes('pago') || q.includes('efectivo') || q.includes('transferencia') || q.includes('tarjeta') || q.includes('abono')) {
      return {
        text: 'Aceptamos Transferencia bancaria, Efectivo y Tarjeta. Para reparaciones especiales o cursos solicitamos abono para reservar tu cupo o insumos.',
        needsEscalation: false,
      };
    }

    if (q.includes('servicio') || q.includes('eje') || q.includes('arreglo') || q.includes('maquina') || q.includes('máquina')) {
      const list = SERVICE_AXIS_LIST.map((ax) => `• ${SERVICE_AXIS_LABELS[ax]}`).join('\n');
      return {
        text: `Trabajamos en nuestros 4 ejes de economía circular textil:\n${list}`,
        needsEscalation: false,
      };
    }

    if (q.includes('curso') || q.includes('clase') || q.includes('taller') || q.includes('modulo') || q.includes('módulo')) {
      if (openCourses.length > 0) {
        const preview = openCourses
          .slice(0, 3)
          .map((c) => `• ${c.title}: ${formatCLP(c.price)} (${c.schedule || 'Horario por confirmar'})`)
          .join('\n');
        return {
          text: `Actualmente tenemos ${openCourses.length} curso(s) disponible(s):\n${preview}\nPuedes ver los módulos y avances en la pestaña "Cursos".`,
          needsEscalation: false,
        };
      }
      return {
        text: 'Realizamos talleres de costura básica, uso de máquina doméstica y upcycling textil. Escríbenos para avisarte de la próxima fecha.',
        needsEscalation: false,
      };
    }

    if (q.includes('catalogo') || q.includes('catálogo') || q.includes('tela') || q.includes('ropa') || q.includes('reciclada') || q.includes('precio')) {
      const sample = products
        .filter((p) => p.active)
        .slice(0, 3)
        .map((p) => `• ${p.name}: ${formatCLP(p.price)}`)
        .join('\n');
      return {
        text: sample
          ? `Contamos con ${activeProductsCount} producto(s) con stock (telas, accesorios y ropa reciclada con higienización natural):\n${sample}`
          : 'Revisa nuestra pestaña "Catálogo" para explorar telas por metro, accesorios y prendas de ropa reciclada únicas.',
        needsEscalation: false,
      };
    }

    return {
      text: 'No encontré una respuesta exacta en mis preguntas frecuentes. ¿Te gustaría derivar esta consulta a una persona de nuestro equipo por mensaje interno o WhatsApp?',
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

  const waTargetPhone = (supportPhone || '').replace(/\D/g, '') || DEFAULT_WA_PHONE;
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
              En línea
            </span>
          </span>
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[370px] h-[520px] max-h-[82dvh] z-50 bg-white border border-[#E5E2DC] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#172A3C] via-[#1F364D] to-[#312E81] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AssistantOrb size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Asistente BASTA LU</p>
                <p className="text-[11px] text-sky-100/90 truncate">Respuestas al instante + soporte humano</p>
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
                  className={`max-w-[88%] px-3 py-2 rounded-2xl text-xs whitespace-pre-line leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#1F364D] text-white rounded-br-sm'
                      : 'bg-white text-[#1C1F26] border border-[#E5E2DC] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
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
              placeholder="Escribe tu consulta..."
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
