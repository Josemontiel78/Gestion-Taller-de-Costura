import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink, MessageCircle, X } from 'lucide-react';
import { WorkOrder } from '../types/models';
import { buildWhatsAppUrl, generateOrderMessage, WhatsAppTemplateType } from '../utils/whatsapp';
import { normalizePhone } from '../utils/formatters';

interface Props {
  open: boolean;
  order: WorkOrder | null;
  clientNameFallback?: string;
  clientPhoneFallback?: string;
  initialTemplate?: WhatsAppTemplateType;
  onClose: () => void;
  onSent?: (orderId: string) => void;
  onFixPhone?: (clientId: string) => void;
}

const TEMPLATES: { id: WhatsAppTemplateType; label: string; hint: string }[] = [
  { id: 'recepcion', label: 'Recepción', hint: 'Detalle, precios, abono y saldo' },
  { id: 'lista', label: 'Lista para retiro', hint: 'Prendas listas y saldo' },
  { id: 'recordatorio', label: 'Recordatorio', hint: 'Orden disponible en taller' },
];

export const WhatsAppModal: React.FC<Props> = ({
  open,
  order,
  clientNameFallback,
  clientPhoneFallback,
  initialTemplate = 'recepcion',
  onClose,
  onSent,
  onFixPhone,
}) => {
  const [template, setTemplate] = useState<WhatsAppTemplateType>(initialTemplate);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const resolvedOrder = order
    ? {
        ...order,
        clientName: clientNameFallback || order.clientName,
        clientPhone: clientPhoneFallback || order.clientPhone,
      }
    : null;

  useEffect(() => {
    if (open && resolvedOrder) {
      setTemplate(initialTemplate);
      setMessage(generateOrderMessage(resolvedOrder, initialTemplate));
      setCopied(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order?.id, clientNameFallback, clientPhoneFallback, initialTemplate]);

  if (!open || !resolvedOrder) return null;

  const phoneToUse = resolvedOrder.clientPhone || '';
  const phoneCheck = normalizePhone(phoneToUse);
  const wa = buildWhatsAppUrl(phoneToUse, message);

  const handleSelectTemplate = (tpl: WhatsAppTemplateType) => {
    setTemplate(tpl);
    setMessage(generateOrderMessage(resolvedOrder, tpl));
    setCopied(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors inside restricted frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#E5E2DC] sticky top-0 bg-white z-10">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
              WhatsApp · {resolvedOrder.code}
            </h3>
            <p className="text-xs text-[#5B616E] mt-0.5">
              {resolvedOrder.clientName} ·{' '}
              <span className="font-mono-num">
                {phoneCheck.valid ? phoneCheck.display : 'Teléfono inválido o faltante'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#5B616E] hover:bg-[#F0EDE7] transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!wa.valid && (
            <div className="flex items-start justify-between gap-3 p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318]">
              <div className="flex items-start gap-2.5 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">Corregir teléfono</p>
                  <p className="text-xs opacity-90 mt-0.5">
                    {wa.error}. El enlace de envío permanecerá deshabilitado hasta registrar un número válido (ej: 56912345678).
                  </p>
                </div>
              </div>
              {onFixPhone && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFixPhone(resolvedOrder.clientId);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-[#FDA29B] rounded-md text-[#B42318] hover:bg-[#FEF3F2] whitespace-nowrap shrink-0"
                >
                  Editar cliente
                </button>
              )}
            </div>
          )}

          {/* Segmented control for the 3 required templates */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F0EDE7] rounded-lg">
            {TEMPLATES.map((tpl) => {
              const active = template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#1C1F26] shadow-xs'
                      : 'text-[#5B616E] hover:text-[#1C1F26]'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B616E] mb-1.5">
              Mensaje listo para enviar (editable)
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={9}
              className="w-full rounded-lg border border-[#E5E2DC] bg-[#F8F7F4] p-3.5 text-sm text-[#1C1F26] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-[#067647]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar texto'}
            </button>

            <div className="flex items-center gap-2">
              {wa.valid && wa.url ? (
                <a
                  href={wa.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onSent?.(resolvedOrder.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Abrir en WhatsApp
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#98A2B3] bg-[#F0EDE7] rounded-lg cursor-not-allowed whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Corregir teléfono
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
