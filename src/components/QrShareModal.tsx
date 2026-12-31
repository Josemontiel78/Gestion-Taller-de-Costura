import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, MessageCircle, Share2, X } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  url: string;
  onClose: () => void;
}

export const QrShareModal: React.FC<Props> = ({ open, title, subtitle, url, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${title}: ${url}`)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-white border border-[#E5E2DC] rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC]">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-[#1F364D] shrink-0" />
            <h3 className="font-display text-lg font-semibold text-[#1C1F26] truncate">
              Compartir / QR
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5B616E] hover:bg-[#F0EDE7]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-4">
          <div>
            <p className="text-sm font-semibold text-[#1C1F26]">{title}</p>
            {subtitle && <p className="text-xs text-[#5B616E] mt-0.5">{subtitle}</p>}
          </div>

          <div className="p-4 bg-white rounded-2xl border border-[#E5E2DC] shadow-xs">
            <QRCodeSVG value={url} size={180} level="M" includeMargin={false} fgColor="#1F364D" />
          </div>

          <div className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC]">
            <code className="flex-1 text-[11px] font-mono text-[#1C1F26] truncate text-left">
              {url}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1F364D] text-white text-[11px] font-medium shrink-0"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#067647] text-white text-xs font-medium hover:bg-[#055a36]"
          >
            <MessageCircle className="w-4 h-4" />
            Compartir enlace por WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
};
