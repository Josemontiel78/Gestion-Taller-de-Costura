import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  BannerCtaTab,
  Course,
  PaymentChoice,
  Product,
  ServiceCatalogItem,
  SiteBanner,
  SiteSettings,
  WebOrder,
  WebOrderStatus,
} from '../types/models';
import { formatCLP, formatDateCL, formatRUT, getImageByKey } from '../utils/formatters';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import {
  BUSINESS_INFO,
  DEFAULT_BANNER_INTERVAL_SECONDS,
  DEFAULT_INSTAGRAM_URL,
  DEFAULT_LINKTREE_URL,
} from '../lib/dataService';
import { sanitizeSafeExternalUrl } from '../lib/firebase';
import { ImageWithFallback } from './ImageWithFallback';
import { ImageUploaderField } from './ImageUploaderField';
import { ConfirmModal } from './ConfirmModal';
import { QrShareModal } from './QrShareModal';

interface Props {
  banners: SiteBanner[];
  webOrders: WebOrder[];
  products: Product[];
  courses: Course[];
  serviceCatalog: ServiceCatalogItem[];
  siteSettings?: SiteSettings | null;
  canManageBanners: boolean;
  onSaveBanner: (
    input: Omit<SiteBanner, 'id' | 'ownerId'> & { id?: string }
  ) => Promise<void>;
  onDeleteBanner: (id: string) => Promise<void>;
  onSaveSiteSettings?: (
    input: Omit<SiteSettings, 'ownerId' | 'updatedAtISO'>
  ) => Promise<void>;
  onUpdateWebOrderStatus: (id: string, status: WebOrderStatus) => Promise<void>;
  onDeleteWebOrder: (id: string) => Promise<void>;
  onSyncPublicCatalog: () => Promise<{
    productsCount: number;
    coursesCount: number;
    servicesCount: number;
  }>;
  onOpenPortal: () => void;
}

const PAYMENT_CHOICE_LABELS: Record<PaymentChoice, string> = {
  mercado_pago: 'Mercado Pago',
  transferencia: 'Transferencia',
  coordinar: 'Coordinar / WhatsApp',
};

const CTA_TAB_LABELS: Record<BannerCtaTab, string> = {
  catalogo: 'Catálogo (Telas y Ropa)',
  cursos: 'Cursos de Costura',
  servicios: 'Servicios y Tarifario',
  seguimiento: 'Seguimiento OT',
  avance: 'Consulta tu avance',
};

const WEB_ORDER_STATUSES: WebOrderStatus[] = [
  'Recibida',
  'Confirmada',
  'Entregada',
  'Cancelada',
];

const QUICK_LINKS: { title: string; subtitle: string; query: string }[] = [
  { title: 'Portal Comercial', subtitle: 'Inicio público sin login', query: '' },
  { title: 'Catálogo de Tienda', subtitle: 'Telas, accesorios y ropa reciclada', query: '?tab=catalogo' },
  { title: 'Servicios y Tarifario', subtitle: 'Reparaciones y mantención', query: '?tab=servicios' },
  { title: 'Cursos de Costura', subtitle: 'Talleres y módulos disponibles', query: '?tab=cursos' },
  { title: 'Seguimiento OT', subtitle: 'Estado de órdenes y compras', query: '?tab=seguimiento' },
  { title: 'Consulta tu avance', subtitle: 'Avance de alumnas por nombre o RUT', query: '?tab=avance' },
];

export const PortalManagerView: React.FC<Props> = ({
  banners,
  webOrders,
  products,
  courses,
  serviceCatalog,
  siteSettings,
  canManageBanners,
  onSaveBanner,
  onDeleteBanner,
  onSaveSiteSettings,
  onUpdateWebOrderStatus,
  onDeleteWebOrder,
  onSyncPublicCatalog,
  onOpenPortal,
}) => {
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<SiteBanner | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badge, setBadge] = useState('Novedad');
  const [ctaLabel, setCtaLabel] = useState('Ver catálogo');
  const [ctaTab, setCtaTab] = useState<BannerCtaTab>('catalogo');
  const [imageKey, setImageKey] = useState('hero');
  const [photoUrl, setPhotoUrl] = useState('');
  const [orderNum, setOrderNum] = useState(1);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteBannerTarget, setDeleteBannerTarget] = useState<SiteBanner | null>(null);
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<WebOrder | null>(null);
  const [orderFilter, setOrderFilter] = useState<'Todas' | WebOrderStatus>('Todas');
  const [syncingPublic, setSyncingPublic] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  // Payment & social settings state
  const [mpUrl, setMpUrl] = useState(siteSettings?.mercadoPagoUrl || '');
  const [bankName, setBankName] = useState(siteSettings?.bankName || '');
  const [bankAccountType, setBankAccountType] = useState(siteSettings?.bankAccountType || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(siteSettings?.bankAccountNumber || '');
  const [bankRut, setBankRut] = useState(siteSettings?.bankRut || '');
  const [bankHolder, setBankHolder] = useState(siteSettings?.bankHolder || '');
  const [bankEmail, setBankEmail] = useState(siteSettings?.bankEmail || '');
  const [waPhone, setWaPhone] = useState(siteSettings?.whatsappPhone || BUSINESS_INFO.phoneDigits);
  const [instagramUrl, setInstagramUrl] = useState(siteSettings?.instagramUrl || DEFAULT_INSTAGRAM_URL);
  const [linktreeUrl, setLinktreeUrl] = useState(siteSettings?.linktreeUrl || DEFAULT_LINKTREE_URL);
  const [facebookUrl, setFacebookUrl] = useState(siteSettings?.facebookUrl || '');
  const [tiktokUrl, setTiktokUrl] = useState(siteSettings?.tiktokUrl || '');
  const [youtubeUrl, setYoutubeUrl] = useState(siteSettings?.youtubeUrl || '');
  const [bannerIntervalSeconds, setBannerIntervalSeconds] = useState(
    Math.min(
      15,
      Math.max(3, Math.round(Number(siteSettings?.bannerIntervalSeconds) || DEFAULT_BANNER_INTERVAL_SECONDS))
    )
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    if (!siteSettings) return;
    setMpUrl(siteSettings.mercadoPagoUrl || '');
    setBankName(siteSettings.bankName || '');
    setBankAccountType(siteSettings.bankAccountType || '');
    setBankAccountNumber(siteSettings.bankAccountNumber || '');
    setBankRut(siteSettings.bankRut || '');
    setBankHolder(siteSettings.bankHolder || '');
    setBankEmail(siteSettings.bankEmail || '');
    setWaPhone(siteSettings.whatsappPhone || BUSINESS_INFO.phoneDigits);
    setInstagramUrl(siteSettings.instagramUrl || DEFAULT_INSTAGRAM_URL);
    setLinktreeUrl(siteSettings.linktreeUrl || DEFAULT_LINKTREE_URL);
    setFacebookUrl(siteSettings.facebookUrl || '');
    setTiktokUrl(siteSettings.tiktokUrl || '');
    setYoutubeUrl(siteSettings.youtubeUrl || '');
    setBannerIntervalSeconds(
      Math.min(
        15,
        Math.max(3, Math.round(Number(siteSettings.bannerIntervalSeconds) || DEFAULT_BANNER_INTERVAL_SECONDS))
      )
    );
  }, [siteSettings]);

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveSiteSettings) return;
    setSettingsError(null);
    setSettingsSavedMsg(null);
    if (mpUrl.trim() && !sanitizeSafeExternalUrl(mpUrl)) {
      setSettingsError('El enlace de Mercado Pago debe comenzar con https://');
      return;
    }
    if (instagramUrl.trim() && !sanitizeSafeExternalUrl(instagramUrl)) {
      setSettingsError('El enlace de Instagram debe comenzar con https://');
      return;
    }
    if (linktreeUrl.trim() && !sanitizeSafeExternalUrl(linktreeUrl)) {
      setSettingsError('El enlace de Linktree debe comenzar con https://');
      return;
    }
    if (facebookUrl.trim() && !sanitizeSafeExternalUrl(facebookUrl)) {
      setSettingsError('El enlace de Facebook debe comenzar con https://');
      return;
    }
    if (tiktokUrl.trim() && !sanitizeSafeExternalUrl(tiktokUrl)) {
      setSettingsError('El enlace de TikTok debe comenzar con https://');
      return;
    }
    if (youtubeUrl.trim() && !sanitizeSafeExternalUrl(youtubeUrl)) {
      setSettingsError('El enlace de YouTube debe comenzar con https://');
      return;
    }
    setSavingSettings(true);
    try {
      await onSaveSiteSettings({
        mercadoPagoUrl: mpUrl.trim(),
        bankName: bankName.trim(),
        bankAccountType: bankAccountType.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        bankRut: bankRut.trim(),
        bankHolder: bankHolder.trim(),
        bankEmail: bankEmail.trim(),
        whatsappPhone: waPhone.trim(),
        instagramUrl: instagramUrl.trim() || DEFAULT_INSTAGRAM_URL,
        linktreeUrl: linktreeUrl.trim() || DEFAULT_LINKTREE_URL,
        facebookUrl: facebookUrl.trim(),
        tiktokUrl: tiktokUrl.trim(),
        youtubeUrl: youtubeUrl.trim(),
        bannerIntervalSeconds,
      });
      setSettingsSavedMsg('Configuración guardada y visible en tiempo real en el portal público.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingSettings(false);
    }
  };

  const [qrTarget, setQrTarget] = useState<{ title: string; subtitle: string; url: string } | null>(
    null
  );

  const pendingOrdersCount = useMemo(
    () => webOrders.filter((w) => w.status === 'Recibida').length,
    [webOrders]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'Todas') return webOrders;
    return webOrders.filter((o) => o.status === orderFilter);
  }, [webOrders, orderFilter]);

  const openNewBanner = () => {
    setEditingBanner(null);
    setTitle('');
    setSubtitle('');
    setBadge('Promoción');
    setCtaLabel('Explorar');
    setCtaTab('catalogo');
    setImageKey('hero');
    setPhotoUrl('');
    setOrderNum(banners.length + 1);
    setActive(true);
    setBannerModalOpen(true);
  };

  const openEditBanner = (b: SiteBanner) => {
    setEditingBanner(b);
    setTitle(b.title);
    setSubtitle(b.subtitle);
    setBadge(b.badge);
    setCtaLabel(b.ctaLabel);
    setCtaTab(b.ctaTab);
    setImageKey(b.imageKey);
    setPhotoUrl(b.photoUrl || '');
    setOrderNum(b.orderNum);
    setActive(b.active);
    setBannerModalOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSaveBanner({
        id: editingBanner?.id,
        title: title.trim(),
        subtitle: subtitle.trim(),
        badge: badge.trim(),
        ctaLabel: ctaLabel.trim() || 'Ver más',
        ctaTab,
        imageKey,
        photoUrl,
        active,
        orderNum: Math.max(1, Number(orderNum) || 1),
      });
      setBannerModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncPublic = async () => {
    setSyncingPublic(true);
    setSyncSummary(null);
    try {
      const res = await onSyncPublicCatalog();
      setSyncSummary(
        `Publicados en tiempo real: ${res.productsCount} productos, ${res.coursesCount} cursos y ${res.servicesCount} servicios (sin datos privados ni costos internos).`
      );
    } finally {
      setSyncingPublic(false);
    }
  };

  const buildAbsoluteUrl = (query: string) => {
    if (typeof window === 'undefined') return `/${query}`;
    return `${window.location.origin}/${query}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5B616E] mb-1">
            Portal comercial público · Banners, pedidos web y códigos QR
          </p>
          <h1 className="font-display text-3xl font-medium text-[#1C1F26]">
            Publicidad y Portal
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenPortal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
          >
            <ExternalLink className="w-4 h-4" />
            Ver portal
          </button>
          <button
            type="button"
            disabled={syncingPublic}
            onClick={() => void handleSyncPublic()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${syncingPublic ? 'animate-spin' : ''}`} />
            {syncingPublic ? 'Sincronizando...' : 'Publicar catálogo'}
          </button>
        </div>
      </div>

      {syncSummary && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">
          {syncSummary}
        </div>
      )}

      {/* Publication Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Banners activos</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1C1F26] mt-1">
            {banners.filter((b) => b.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Pedidos web nuevos</p>
          <p className="font-mono-num text-2xl font-semibold text-[#B54708] mt-1">
            {pendingOrdersCount}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Productos publicables</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1F364D] mt-1">
            {products.filter((p) => p.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Cursos / Servicios</p>
          <p className="font-mono-num text-2xl font-semibold text-[#067647] mt-1">
            {courses.length} / {serviceCatalog.length}
          </p>
        </div>
      </div>

      {/* Banners Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#1F364D]" />
            <div>
              <h2 className="font-display text-xl font-medium text-[#1C1F26]">
                Banners y publicidad del portal
              </h2>
              <p className="text-xs text-[#5B616E]">
                Destaca promociones, nuevos cursos o drops de ropa reciclada al instante.
              </p>
            </div>
          </div>
          {canManageBanners ? (
            <button
              type="button"
              onClick={openNewBanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C]"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo banner
            </button>
          ) : (
            <span className="text-[11px] text-[#B54708] bg-[#FFFAEB] border border-[#FEDF89] px-3 py-1 rounded-lg">
              Solo Administrador o Vendedor pueden editar banners.
            </span>
          )}
        </div>

        {banners.length === 0 ? (
          <div className="bg-white border border-dashed border-[#E5E2DC] rounded-xl p-8 text-center text-sm text-[#5B616E]">
            Aún no hay banners personalizados. El portal muestra la portada editorial de BASTA LU por defecto.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {banners.map((b) => (
              <article
                key={b.id}
                className={`bg-white border rounded-xl overflow-hidden flex flex-col ${
                  b.active ? 'border-[#E5E2DC]' : 'border-[#E5E2DC] opacity-70'
                }`}
              >
                <div className="aspect-[16/7] bg-[#F0EDE7] relative overflow-hidden">
                  <ImageWithFallback
                    src={b.photoUrl || getImageByKey(b.imageKey)}
                    alt={b.title}
                    className="w-full h-full object-cover"
                    fallbackLabel={b.title}
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-white/95 text-[#1F364D] text-[10px] font-semibold shadow-xs">
                      #{b.orderNum} · {b.badge || 'Destacado'}
                    </span>
                    {!b.active && (
                      <span className="px-2 py-0.5 rounded-md bg-[#1C1F26]/80 text-white text-[10px] font-medium">
                        Oculto
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <h3 className="font-display text-lg font-medium text-[#1C1F26] leading-snug">
                    {b.title}
                  </h3>
                  <p className="text-xs text-[#5B616E] flex-1">{b.subtitle}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F0EDE7]">
                    <span className="text-[11px] text-[#1F364D] font-medium">
                      Botón: &ldquo;{b.ctaLabel}&rdquo; → {CTA_TAB_LABELS[b.ctaTab]}
                    </span>
                    {canManageBanners && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void onSaveBanner({ ...b, active: !b.active })}
                          className="p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                          title={b.active ? 'Ocultar banner' : 'Activar banner'}
                        >
                          {b.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBanner(b)}
                          className="p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteBannerTarget(b)}
                          className="p-1.5 rounded-md border border-[#E5E2DC] text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Web Orders */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#1F364D]" />
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Pedidos y solicitudes web ({filteredOrders.length})
            </h2>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg overflow-x-auto">
            {(['Todas', ...WEB_ORDER_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setOrderFilter(st)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                  orderFilter === st
                    ? 'bg-white text-[#1C1F26] shadow-xs'
                    : 'text-[#5B616E] hover:text-[#1C1F26]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-4">Pedido</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Ítem solicitado</th>
                <th className="py-3 px-4 text-right">Total ref.</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[#5B616E]">
                    No hay solicitudes web en este estado.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const wa = buildWhatsAppUrl(
                    o.clientPhone,
                    `Hola ${o.clientName}, recibimos tu solicitud ${o.code} en BASTA LU por ${o.quantity}x ${o.itemName} (${formatCLP(o.totalAmount)}). ¿Confirmamos coordinación?`
                  );
                  return (
                    <tr key={o.id} className="hover:bg-[#F8F7F4]/60">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono-num text-xs font-semibold text-[#1F364D]">
                          {o.code}
                        </p>
                        <p className="text-[11px] text-[#5B616E]">
                          {formatDateCL(o.createdAtISO.slice(0, 10))}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-xs text-[#1C1F26]">{o.clientName}</p>
                        <p className="text-[11px] font-mono-num text-[#5B616E]">
                          {o.clientPhone || 'Sin teléfono'}
                          {o.clientRut ? ` · ${o.clientRut}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-medium text-[#1C1F26]">
                          {o.quantity}x {o.itemName}
                        </p>
                        <p className="text-[11px] text-[#5B616E] flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="capitalize">{o.itemType}</span>
                          {o.paymentChoice && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                o.paymentChoice === 'mercado_pago'
                                  ? 'bg-[#E0F2FE] text-[#026AA2]'
                                  : o.paymentChoice === 'transferencia'
                                  ? 'bg-[#ECFDF3] text-[#067647]'
                                  : 'bg-[#F0EDE7] text-[#5B616E]'
                              }`}
                            >
                              {PAYMENT_CHOICE_LABELS[o.paymentChoice]}
                            </span>
                          )}
                          {o.notes ? `· ${o.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-[#1C1F26]">
                        {o.totalAmount > 0 ? formatCLP(o.totalAmount) : 'A cotizar'}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={o.status}
                          onChange={(e) =>
                            void onUpdateWebOrderStatus(o.id, e.target.value as WebOrderStatus)
                          }
                          className="px-2 py-1 text-xs bg-white border border-[#E5E2DC] rounded-md"
                        >
                          {WEB_ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {wa.valid && wa.url && (
                            <a
                              href={wa.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-md text-[#067647] bg-[#ECFDF3] hover:bg-[#D1FADF]"
                              title="Responder por WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteOrderTarget(o)}
                            className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                            title="Eliminar solicitud"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safe Payments & Social Links Settings */}
      {onSaveSiteSettings && (
        <section className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <CreditCard className="w-5 h-5 text-[#1F364D] mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Configuración de pagos y redes sociales
              </h2>
              <p className="text-xs text-[#5B616E]">
                Sin claves secretas en la web: configura tu <strong>Link de Pago oficial de Mercado Pago</strong>, tus datos públicos para transferencia bancaria y tus enlaces oficiales de Instagram / Linktree.
              </p>
            </div>
          </div>

          <div className="bg-[#F8F7F4] border border-[#E5E2DC] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 text-xs">
            <div>
              <p className="text-[11px] text-[#5B616E]">Razón Social</p>
              <p className="font-semibold text-[#1C1F26]">{BUSINESS_INFO.legalName}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">RUT</p>
              <p className="font-mono-num font-semibold text-[#1C1F26]">{BUSINESS_INFO.rut}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Teléfono / WhatsApp</p>
              <p className="font-mono-num font-semibold text-[#067647]">{BUSINESS_INFO.phoneDisplay}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B616E]">Correo de facturación</p>
              <p className="font-medium text-[#1F364D] break-all">{BUSINESS_INFO.email}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-[11px] text-[#5B616E]">Dirección comercial</p>
              <p className="font-medium text-[#1C1F26]">
                {BUSINESS_INFO.fullAddress} · {BUSINESS_INFO.hours}
              </p>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 pt-1 border-t border-[#E5E2DC]">
              <p className="text-[11px] text-[#5B616E]">Giro / Glosa</p>
              <p className="text-[#1C1F26]">{BUSINESS_INFO.businessActivity}</p>
            </div>
          </div>

          {settingsError && (
            <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
              {settingsError}
            </div>
          )}
          {settingsSavedMsg && (
            <div className="p-3 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {settingsSavedMsg}
            </div>
          )}

          <form onSubmit={handleSaveSettingsSubmit} className="space-y-4">
            <div className="bg-[#F8F7F4] border border-[#E5E2DC] rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1C1F26]">
                    Velocidad de cambio del carrusel de publicidad
                  </p>
                  <p className="text-[11px] text-[#5B616E]">
                    Desliza para elegir cuántos segundos permanece visible cada imagen en el portal público.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E2DC] text-xs font-mono-num font-semibold text-[#1F364D]">
                  {bannerIntervalSeconds} segundos
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono-num text-[#5B616E] shrink-0">3 s</span>
                <input
                  type="range"
                  min={3}
                  max={15}
                  step={1}
                  value={bannerIntervalSeconds}
                  onChange={(e) => setBannerIntervalSeconds(Number(e.target.value))}
                  aria-label="Segundos entre cada imagen del carrusel"
                  className="w-full accent-[#1F364D] cursor-pointer"
                />
                <span className="text-[11px] font-mono-num text-[#5B616E] shrink-0">15 s</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Link de Pago Mercado Pago (https://...)
                </label>
                <input
                  type="url"
                  value={mpUrl}
                  onChange={(e) => setMpUrl(e.target.value)}
                  placeholder="https://mpago.la/..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
                <p className="text-[11px] text-[#8C92A0] mt-1">
                  Créalo en tu cuenta Mercado Pago → Links de pago. Nunca pegues tokens privados aquí.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  WhatsApp comercial (con código país)
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="56912345678"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                />
              </div>
            </div>

            <div className="border-t border-[#F0EDE7] pt-3.5">
              <p className="text-xs font-semibold text-[#1C1F26] mb-2.5">
                Datos públicos para Transferencia bancaria (opcional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Banco (ej: BancoEstado)"
                  className="px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
                <input
                  type="text"
                  value={bankAccountType}
                  onChange={(e) => setBankAccountType(e.target.value)}
                  placeholder="Tipo cuenta (ej: CuentaRUT / Vista)"
                  className="px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="N° de cuenta"
                  className="px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                />
                <input
                  type="text"
                  value={bankRut}
                  onChange={(e) => setBankRut(formatRUT(e.target.value))}
                  placeholder="RUT titular"
                  maxLength={12}
                  className="px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                />
                <input
                  type="text"
                  value={bankHolder}
                  onChange={(e) => setBankHolder(e.target.value)}
                  placeholder="Nombre titular"
                  className="px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
                <input
                  type="email"
                  value={bankEmail}
                  onChange={(e) => setBankEmail(e.target.value)}
                  placeholder="Correo comprobante"
                  className="px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
            </div>

            <div className="border-t border-[#F0EDE7] pt-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2.5">
                <p className="text-xs font-semibold text-[#1C1F26]">
                  Redes sociales oficiales (BASTA LU · La Unión)
                </p>
                <p className="text-[11px] text-[#5B616E]">
                  Solo se muestran en el portal los enlaces que tengan una dirección válida https://
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Instagram
                  </label>
                  <input
                    type="url"
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    placeholder="https://www.instagram.com/basta_lu_/"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Linktree / Enlaces oficiales
                  </label>
                  <input
                    type="url"
                    value={linktreeUrl}
                    onChange={(e) => setLinktreeUrl(e.target.value)}
                    placeholder="https://linktr.ee/BASTA_LU"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Facebook (opcional)
                  </label>
                  <input
                    type="url"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    placeholder="https://www.facebook.com/..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    TikTok (opcional)
                  </label>
                  <input
                    type="url"
                    value={tiktokUrl}
                    onChange={(e) => setTiktokUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    YouTube (opcional)
                  </label>
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/@..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingSettings || !canManageBanners}
                className="px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-50"
              >
                {savingSettings ? 'Guardando...' : 'Guardar pagos y redes'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* QR & Shareable Direct Links */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-[#1F364D]" />
          <div>
            <h2 className="font-display text-xl font-medium text-[#1C1F26]">
              Enlaces directos y códigos QR
            </h2>
            <p className="text-xs text-[#5B616E]">
              Comparte accesos directos al catálogo, cursos o seguimiento para mostrar en mesón o redes.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_LINKS.map((lk) => {
            const url = buildAbsoluteUrl(lk.query);
            return (
              <div
                key={lk.title}
                className="bg-white border border-[#E5E2DC] rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1F26] truncate">{lk.title}</p>
                  <p className="text-[11px] text-[#5B616E] truncate">{lk.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQrTarget({
                      title: lk.title,
                      subtitle: lk.subtitle,
                      url,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  QR
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Banner Modal */}
      {bannerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC] sticky top-0 bg-white z-10">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editingBanner ? 'Editar banner' : 'Nuevo banner publicitario'}
              </h3>
              <button
                type="button"
                onClick={() => setBannerModalOpen(false)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBanner} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Título principal *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Nueva colección de chaquetas recicladas"
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Subtítulo / mensaje breve
                </label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Piezas únicas con higienización natural en La Unión."
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Etiqueta</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="Promoción"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Texto botón
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Ver catálogo"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Orden</label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={orderNum}
                    onChange={(e) => setOrderNum(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Destino del botón
                  </label>
                  <select
                    value={ctaTab}
                    onChange={(e) => setCtaTab(e.target.value as BannerCtaTab)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    {(Object.keys(CTA_TAB_LABELS) as BannerCtaTab[]).map((k) => (
                      <option key={k} value={k}>
                        {CTA_TAB_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Imagen base (si no subes foto)
                  </label>
                  <select
                    value={imageKey}
                    onChange={(e) => setImageKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    <option value="hero">Atelier BASTA LU</option>
                    <option value="tiendaReciclada">Ropa Reciclada</option>
                    <option value="tiendaTelas">Telas y Accesorios</option>
                    <option value="cursoBasico">Costura Básica</option>
                    <option value="cursoUpcycling">Upcycling y Sashiko</option>
                  </select>
                </div>
              </div>

              <ImageUploaderField
                label="Imagen personalizada del banner (opcional)"
                value={photoUrl}
                fallbackSrc={getImageByKey(imageKey)}
                onChange={setPhotoUrl}
                shape="landscape"
                helperText="JPG, PNG o WebP · ideal formato panorámico."
              />

              <label className="inline-flex items-center gap-2 text-xs text-[#1C1F26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded accent-[#1F364D]"
                />
                Visible en el portal público
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setBannerModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteBannerTarget)}
        title="Eliminar banner"
        description={`¿Deseas eliminar "${deleteBannerTarget?.title}" del portal público?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteBannerTarget) {
            await onDeleteBanner(deleteBannerTarget.id);
            setDeleteBannerTarget(null);
          }
        }}
        onCancel={() => setDeleteBannerTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteOrderTarget)}
        title={`Eliminar ${deleteOrderTarget?.code ?? ''}`}
        description={`¿Deseas eliminar la solicitud de "${deleteOrderTarget?.clientName}"?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteOrderTarget) {
            await onDeleteWebOrder(deleteOrderTarget.id);
            setDeleteOrderTarget(null);
          }
        }}
        onCancel={() => setDeleteOrderTarget(null)}
      />

      <QrShareModal
        open={Boolean(qrTarget)}
        title={qrTarget?.title || ''}
        subtitle={qrTarget?.subtitle}
        url={qrTarget?.url || ''}
        onClose={() => setQrTarget(null)}
      />
    </div>
  );
};
