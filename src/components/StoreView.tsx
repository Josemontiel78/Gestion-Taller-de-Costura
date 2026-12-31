import React, { useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import {
  HygienizationLog,
  PAYMENT_METHODS,
  PaymentMethod,
  Product,
  ProductLine,
  Sale,
  StaffMember,
  TEXTILE_ORIGIN_LABELS,
  TextileOriginSource,
} from '../types/models';
import { formatCLP, formatDateCL, getImageByKey } from '../utils/formatters';
import { buildWhatsAppUrl, generateSaleMessage } from '../utils/whatsapp';
import { ImageWithFallback } from './ImageWithFallback';
import { ImageUploaderField } from './ImageUploaderField';
import { ConfirmModal } from './ConfirmModal';
import { CurrencyInput } from './CurrencyInput';

interface Props {
  products: Product[];
  sales: Sale[];
  staff: StaffMember[];
  activeProfile?: StaffMember | null;
  canUpdatePrices?: boolean;
  onSaveProduct: (input: Omit<Product, 'id' | 'ownerId'> & { id?: string }) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onRegisterSale: (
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
  ) => Promise<Sale>;
}

export const StoreView: React.FC<Props> = ({
  products,
  sales,
  staff,
  activeProfile,
  canUpdatePrices = true,
  onSaveProduct,
  onDeleteProduct,
  onRegisterSale,
}) => {
  const [lineFilter, setLineFilter] = useState<'Todas' | ProductLine>('Todas');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [line, setLine] = useState<ProductLine>('Telas y Accesorios');
  const [category, setCategory] = useState('Telas por metro');
  const [description, setDescription] = useState('');
  const [stock, setStock] = useState(1);
  const [unit, setUnit] = useState('unidad');
  const [cost, setCost] = useState(0);
  const [price, setPrice] = useState(0);
  const [sizeOrMeasure, setSizeOrMeasure] = useState('');
  const [imageKey, setImageKey] = useState('tiendaTelas');
  const [photoUrl, setPhotoUrl] = useState('');
  const [originSource, setOriginSource] = useState<TextileOriginSource>('nuevo');
  const [cutDate, setCutDate] = useState('');
  const [hyg, setHyg] = useState<HygienizationLog>({
    preCutDone: false,
    focalizedClean: false,
    neutralSoap: false,
    whiteVinegar: false,
    naturalHerbs: false,
    sunDried: false,
    steamIroned: false,
    date: '',
    notes: '',
  });

  const [saleTarget, setSaleTarget] = useState<Product | null>(null);
  const [saleQty, setSaleQty] = useState(1);
  const [salePay, setSalePay] = useState<PaymentMethod>('Transferencia');
  const [saleClient, setSaleClient] = useState('');
  const [salePhone, setSalePhone] = useState('');
  const [saleSellerId, setSaleSellerId] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const filteredProducts = useMemo(() => {
    if (lineFilter === 'Todas') return products;
    return products.filter((p) => p.line === lineFilter);
  }, [products, lineFilter]);

  const openNewProduct = () => {
    setEditingProduct(null);
    setSku('');
    setName('');
    setLine('Telas y Accesorios');
    setCategory('Telas por metro');
    setDescription('');
    setStock(1);
    setUnit('metro');
    setCost(0);
    setPrice(0);
    setSizeOrMeasure('');
    setImageKey('tiendaTelas');
    setPhotoUrl('');
    setOriginSource('nuevo');
    setCutDate('');
    setHyg({
      preCutDone: false,
      focalizedClean: false,
      neutralSoap: false,
      whiteVinegar: false,
      naturalHerbs: false,
      sunDried: false,
      steamIroned: false,
      date: '',
      notes: '',
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setSku(p.sku);
    setName(p.name);
    setLine(p.line);
    setCategory(p.category);
    setDescription(p.description);
    setStock(p.stock);
    setUnit(p.unit);
    setCost(p.cost);
    setPrice(p.price);
    setSizeOrMeasure(p.sizeOrMeasure);
    setImageKey(p.imageKey);
    setPhotoUrl(p.photoUrl || '');
    setOriginSource(p.originSource || (p.line === 'Ropa Reciclada' ? 'feria' : 'nuevo'));
    setCutDate(p.cutDate || '');
    setHyg(
      p.hygienization || {
        preCutDone: false,
        focalizedClean: false,
        neutralSoap: false,
        whiteVinegar: false,
        naturalHerbs: false,
        sunDried: false,
        steamIroned: false,
        date: '',
        notes: '',
      }
    );
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSaveProduct({
        id: editingProduct?.id,
        sku: sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        name: name.trim(),
        line,
        category: category.trim() || 'General',
        description: description.trim(),
        stock: Math.max(0, Number(stock) || 0),
        unit: unit.trim() || 'unidad',
        cost: Math.max(0, Number(cost) || 0),
        price: Math.max(0, Number(price) || 0),
        sizeOrMeasure: sizeOrMeasure.trim(),
        imageKey: line === 'Ropa Reciclada' ? 'tiendaReciclada' : imageKey,
        photoUrl,
        active: true,
        originSource,
        cutDate,
        hygienization: line === 'Ropa Reciclada' ? hyg : undefined,
      });
      setProductModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleTarget) return;
    const seller = staff.find((s) => s.id === saleSellerId);
    setSaving(true);
    try {
      const created = await onRegisterSale(saleTarget, {
        quantity: Math.max(0.5, Number(saleQty) || 1),
        paymentMethod: salePay,
        clientName: saleClient.trim(),
        clientPhone: salePhone.trim(),
        sellerId: seller?.id || '',
        sellerName: seller?.fullName || '',
        sellerRole: seller?.role || '',
        notes: saleNotes.trim(),
      });
      setSaleTarget(null);
      setLastSale(created);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5B616E] mb-1">Frente 03 · Tienda y economía circular</p>
          <h1 className="font-display text-3xl font-medium text-[#1C1F26]">
            Telas, accesorios y ropa reciclada
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewProduct}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo producto
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg w-fit">
        {(['Todas', 'Telas y Accesorios', 'Ropa Reciclada'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setLineFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              lineFilter === tab
                ? 'bg-white text-[#1C1F26] shadow-xs'
                : 'text-[#5B616E] hover:text-[#1C1F26]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {lastSale && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-sm text-[#067647]">
          <span>
            Venta <strong className="font-mono-num">{lastSale.code}</strong> registrada: {lastSale.quantity}x {lastSale.productName} ({formatCLP(lastSale.totalAmount)}). Stock actualizado.
          </span>
          <div className="flex items-center gap-2">
            {lastSale.clientPhone && (
              <a
                href={buildWhatsAppUrl(lastSale.clientPhone, generateSaleMessage(lastSale)).url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#ABEFC6] rounded-lg text-[#067647]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Enviar comprobante
              </a>
            )}
            <button type="button" onClick={() => setLastSale(null)} className="text-xs underline">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-10 text-center text-sm text-[#5B616E]">
          Aún no hay productos en esta línea. Agrega telas por metro, mercería o piezas únicas recicladas.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((p) => {
            const margin = p.price - p.cost;
            return (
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
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-[11px] text-[#5B616E] mb-1">
                    {p.line} · <span className="font-mono-num">{p.sku}</span>
                  </p>
                  <h3 className="font-display text-lg font-medium text-[#1C1F26] leading-snug mb-1">
                    {p.name}
                  </h3>
                  <p className="text-xs text-[#5B616E] line-clamp-2 mb-3 flex-1">
                    {p.description || p.sizeOrMeasure || p.category}
                  </p>
                  {p.line === 'Ropa Reciclada' && (p.originSource || p.hygienization?.focalizedClean) && (
                    <p className="text-[11px] text-[#067647] bg-[#ECFDF3] border border-[#ABEFC6] rounded-md px-2 py-1 mb-3">
                      {p.originSource ? TEXTILE_ORIGIN_LABELS[p.originSource] : 'Reutilizado'}
                      {p.hygienization?.focalizedClean ? ' · Higienización natural ✓' : ''}
                    </p>
                  )}

                  <div className="flex items-baseline justify-between pt-3 border-t border-[#F0EDE7] mb-4 tabular-nums">
                    <div>
                      <p className="font-mono-num text-lg font-semibold text-[#1C1F26]">
                        {formatCLP(p.price)}
                      </p>
                      <p className="text-[11px] text-[#5B616E]">
                        Costo {formatCLP(p.cost)} · Margen {formatCLP(margin)}
                      </p>
                    </div>
                    <span className={`text-xs font-medium ${p.stock <= 2 ? 'text-[#B42318]' : 'text-[#5B616E]'}`}>
                      {p.stock} {p.unit}(s)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="p-2 rounded-lg border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                        aria-label="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="p-2 rounded-lg border border-[#E5E2DC] text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                        aria-label="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => {
                        setSaleTarget(p);
                        setSaleQty(1);
                        setSalePay('Transferencia');
                        setSaleClient('');
                        setSalePhone('');
                        setSaleSellerId(activeProfile?.id || '');
                        setSaleNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-40 whitespace-nowrap"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      {p.stock <= 0 ? 'Sin stock' : 'Registrar venta'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sales History Table */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC]">
          <h2 className="font-display text-lg font-medium text-[#1C1F26]">
            Historial de ventas ({sales.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Producto</th>
                <th className="py-3 px-4 hidden md:table-cell">Cliente</th>
                <th className="py-3 px-4 text-right">Cant.</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Margen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {sales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#5B616E]">
                    Aún no hay ventas registradas.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8F7F4]/60">
                    <td className="py-3 px-4 font-mono-num text-xs font-medium text-[#1F364D]">
                      {s.code}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5B616E] tabular-nums">
                      {formatDateCL(s.saleDate)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#1C1F26]">{s.productName}</p>
                      <p className="text-[11px] text-[#5B616E]">{s.line} · {s.paymentMethod}</p>
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell text-xs text-[#5B616E]">
                      {s.clientName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs">{s.quantity}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-medium">
                      {formatCLP(s.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#067647]">
                      {formatCLP(s.totalAmount - s.totalCost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-2.5 sm:p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#E5E2DC] sticky top-0 bg-white z-10">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editingProduct ? 'Editar producto' : 'Nuevo producto'}
              </h3>
              <button type="button" onClick={() => setProductModalOpen(false)} className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Línea</label>
                  <select value={line} onChange={(e) => {
                    const v = e.target.value as ProductLine;
                    setLine(v);
                    setImageKey(v === 'Ropa Reciclada' ? 'tiendaReciclada' : 'tiendaTelas');
                    setUnit(v === 'Ropa Reciclada' ? 'pieza' : 'metro');
                  }} className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white">
                    <option value="Telas y Accesorios">Telas y Accesorios</option>
                    <option value="Ropa Reciclada">Ropa Reciclada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">SKU</label>
                  <input type="text" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="TEL-002 / REC-002" className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Nombre *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Categoría</label>
                  <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Telas / Mercería / Chaqueta" className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Talla o medida</label>
                  <input type="text" value={sizeOrMeasure} onChange={(e) => setSizeOrMeasure(e.target.value)} placeholder="Talla M / 1,45 m ancho" className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Stock</label>
                  <input type="number" min={0} step={0.5} value={stock} onChange={(e) => setStock(Number(e.target.value) || 0)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Unidad</label>
                  <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Costo ($)</label>
                  <CurrencyInput value={cost} onChange={setCost} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Precio ($)</label>
                  {canUpdatePrices || !editingProduct ? (
                    <CurrencyInput value={price} onChange={setPrice} />
                  ) : (
                    <div
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg bg-[#F8F7F4] text-[#5B616E]"
                      title="Solo Administrador puede modificar precios"
                    >
                      {formatCLP(price)}
                    </div>
                  )}
                </div>
              </div>
              {editingProduct && !canUpdatePrices && (
                <p className="text-[11px] text-[#B54708]">
                  Tu perfil activo solo permite editar fotos/descripción/stock. Para cambiar precios, cambia a Administrador.
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Descripción</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
              </div>

              <ImageUploaderField
                label="Fotografía del producto"
                value={photoUrl}
                fallbackSrc={getImageByKey(line === 'Ropa Reciclada' ? 'tiendaReciclada' : imageKey)}
                onChange={setPhotoUrl}
                shape="landscape"
                helperText="JPG, PNG o WebP · máx. 5 MB. Se mostrará en tienda, panel general y portal de clientes."
              />

              {line === 'Ropa Reciclada' && (
                <div className="p-3.5 rounded-xl bg-[#ECFDF3]/60 border border-[#ABEFC6] space-y-3">
                  <p className="text-xs font-semibold text-[#067647]">
                    Trazabilidad circular e higienización natural focalizada
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                        Origen de la prenda
                      </label>
                      <select
                        value={originSource}
                        onChange={(e) => setOriginSource(e.target.value as TextileOriginSource)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                      >
                        {(Object.keys(TEXTILE_ORIGIN_LABELS) as TextileOriginSource[]).map((k) => (
                          <option key={k} value={k}>{TEXTILE_ORIGIN_LABELS[k]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                        Fecha de corte previo
                      </label>
                      <input
                        type="date"
                        value={cutDate}
                        onChange={(e) => setCutDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#1C1F26]">
                    {(
                      [
                        ['preCutDone', 'Corte previo'],
                        ['focalizedClean', 'Limpieza focalizada'],
                        ['neutralSoap', 'Jabón neutro'],
                        ['whiteVinegar', 'Vinagre blanco'],
                        ['naturalHerbs', 'Hierbas naturales'],
                        ['sunDried', 'Secado al sol'],
                        ['steamIroned', 'Plancha a vapor'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hyg[key]}
                          onChange={(e) =>
                            setHyg((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="rounded border-[#ABEFC6]"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setProductModalOpen(false)} className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg">Cancelar</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60">
                  {saving ? 'Guardando...' : 'Guardar producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sale Modal */}
      {saleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-2.5 sm:p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#E5E2DC] sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1F26]">Registrar venta</h3>
                <p className="text-xs text-[#5B616E]">{saleTarget.name} · {formatCLP(saleTarget.price)} c/u</p>
              </div>
              <button type="button" onClick={() => setSaleTarget(null)} className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaleSubmit} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Cantidad (máx {saleTarget.stock})
                  </label>
                  <input type="number" min={0.5} max={saleTarget.stock} step={0.5} value={saleQty} onChange={(e) => setSaleQty(Number(e.target.value) || 1)} className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Forma pago</label>
                  <select value={salePay} onChange={(e) => setSalePay(e.target.value as PaymentMethod)} className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white">
                    {PAYMENT_METHODS.map((pm) => <option key={pm} value={pm}>{pm}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Vendedor/a (opcional)</label>
                <select
                  value={saleSellerId}
                  onChange={(e) => setSaleSellerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                >
                  <option value="">Sin asignar</option>
                  {staff.filter((s) => s.active).map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Nombre comprador (opcional)</label>
                <input type="text" value={saleClient} onChange={(e) => setSaleClient(e.target.value)} placeholder="Venta en taller" className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">WhatsApp comprobante (opcional)</label>
                <input type="text" value={salePhone} onChange={(e) => setSalePhone(e.target.value)} placeholder="569..." className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg" />
              </div>
              <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC] flex justify-between items-center text-sm">
                <span className="text-[#5B616E]">Total a cobrar</span>
                <span className="font-mono-num font-semibold text-[#1C1F26] text-base">
                  {formatCLP(saleQty * saleTarget.price)}
                </span>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setSaleTarget(null)} className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg">Cancelar</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60">
                  {saving ? 'Registrando...' : 'Confirmar venta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar producto"
        description={`¿Deseas eliminar "${deleteTarget?.name}" del inventario?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteProduct(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
