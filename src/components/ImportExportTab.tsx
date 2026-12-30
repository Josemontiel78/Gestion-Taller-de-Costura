import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  AuditLogEntry,
  Client,
  ImportBatch,
  Product,
  UNLINK_REASON_LABELS,
  UnlinkReason,
  WorkOrder,
} from '../types/models';
import { formatDateCL, todayISO } from '../utils/formatters';
import {
  parseIntegralWorkbook,
  SheetColumnOverrides,
  SheetDetectedType,
  SheetDiagnostic,
  XlsmImportPlan,
  XlsmParseOverrides,
} from '../utils/xlsmImporter';

interface Props {
  clients: Client[];
  workOrders: WorkOrder[];
  products: Product[];
  importBatches: ImportBatch[];
  auditLogs: AuditLogEntry[];
  onCommitIntegralImport: (
    plan: XlsmImportPlan,
    onProgress?: (label: string, current: number, total: number) => void
  ) => Promise<ImportBatch>;
}

const SHEET_TYPE_LABELS: Record<SheetDetectedType, string> = {
  clientes: 'Clientes (CRM)',
  ordenes: 'Órdenes (OT)',
  prendas: 'Prendas / Detalle',
  cursos: 'Cursos / Talleres',
  productos: 'Tienda / Reutilizados',
  maquinas: 'Servicio Máquinas',
  desconocida: 'Omitida (no reconocida)',
};

const SHEET_TYPE_OPTIONS: SheetDetectedType[] = [
  'ordenes',
  'prendas',
  'clientes',
  'maquinas',
  'cursos',
  'productos',
  'desconocida',
];

const MAPPABLE_FIELDS: { key: keyof SheetColumnOverrides; label: string }[] = [
  { key: 'otCode', label: 'N° OT / Folio' },
  { key: 'clientName', label: 'Nombre Cliente' },
  { key: 'clientLastName', label: 'Apellido (si va aparte)' },
  { key: 'clientCode', label: 'ID Cliente' },
  { key: 'rut', label: 'RUT' },
  { key: 'phone', label: 'Teléfono / WhatsApp' },
  { key: 'email', label: 'Correo' },
  { key: 'entryDate', label: 'Fecha Ingreso' },
  { key: 'dueDate', label: 'Fecha Compromiso' },
  { key: 'status', label: 'Estado' },
  { key: 'garment', label: 'Prenda / Equipo' },
  { key: 'service', label: 'Servicio' },
  { key: 'price', label: 'Precio / Total' },
  { key: 'deposit', label: 'Abono' },
];

export const ImportExportTab: React.FC<Props> = ({
  clients,
  workOrders,
  products,
  importBatches,
  auditLogs,
  onCommitIntegralImport,
}) => {
  const fileBufRef = useRef<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState('');
  const [overrides, setOverrides] = useState<XlsmParseOverrides>({});
  const [plan, setPlan] = useState<XlsmImportPlan | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [progress, setProgress] = useState<{ label: string; current: number; total: number } | null>(
    null
  );
  const [committedBatch, setCommittedBatch] = useState<ImportBatch | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedSheet, setExpandedSheet] = useState<string | null>(null);
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [issueSheetFilter, setIssueSheetFilter] = useState<string>('ALL');
  const [issueReasonFilter, setIssueReasonFilter] = useState<string>('ALL');
  const [issueSearch, setIssueSearch] = useState('');
  const [copiedDiag, setCopiedDiag] = useState(false);

  const runAnalysis = (
    buf: ArrayBuffer,
    name: string,
    nextOverrides: XlsmParseOverrides
  ): XlsmImportPlan => {
    return parseIntegralWorkbook(buf, name, clients, workOrders, products, nextOverrides);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setCommittedBatch(null);
    setPlan(null);
    setOverrides({});
    setExpandedSheet(null);
    setIssueSheetFilter('ALL');
    setIssueReasonFilter('ALL');
    setIssueSearch('');
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setAnalyzing(true);
    try {
      const buf = await file.arrayBuffer();
      fileBufRef.current = buf;
      const analyzed = runAnalysis(buf, file.name, {});
      setPlan(analyzed);
    } catch (err) {
      fileBufRef.current = null;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo analizar el archivo. Sube un .xlsm, .xlsx, .xls o .csv válido.'
      );
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const handleSheetTypeOverride = (sheetName: string, nextType: SheetDetectedType) => {
    if (!fileBufRef.current || !fileName) return;
    const nextOverrides: XlsmParseOverrides = {
      ...overrides,
      sheetTypes: {
        ...(overrides.sheetTypes || {}),
        [sheetName]: nextType,
      },
    };
    setOverrides(nextOverrides);
    try {
      setPlan(runAnalysis(fileBufRef.current, fileName, nextOverrides));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al re-analizar la hoja.');
    }
  };

  const handleColumnOverride = (
    sheetName: string,
    field: keyof SheetColumnOverrides,
    colIdx: number
  ) => {
    if (!fileBufRef.current || !fileName) return;
    const nextOverrides: XlsmParseOverrides = {
      ...overrides,
      columns: {
        ...(overrides.columns || {}),
        [sheetName]: {
          ...(overrides.columns?.[sheetName] || {}),
          [field]: colIdx,
        },
      },
    };
    setOverrides(nextOverrides);
    try {
      setPlan(runAnalysis(fileBufRef.current, fileName, nextOverrides));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al aplicar mapeo de columna.');
    }
  };

  const handleCommit = async () => {
    if (!plan) return;
    setCommitting(true);
    setProgress({ label: 'Iniciando importación...', current: 0, total: 1 });
    setErrorMsg(null);
    try {
      const batch = await onCommitIntegralImport(plan, (label, current, total) => {
        setProgress({ label, current, total });
      });
      setCommittedBatch(batch);
      setPlan(null);
      fileBufRef.current = null;
      setOverrides({});
      setExpandedBatchId(batch.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el lote importado.');
    } finally {
      setCommitting(false);
      setProgress(null);
    }
  };

  const handleCopyDiagnostic = async () => {
    if (!plan) return;
    const diag = {
      fileName: plan.fileName,
      totalRows: plan.totalRows,
      skippedTemplateRows: plan.skippedTemplateRows,
      linkedCount: plan.linkedCount,
      unlinkedCount: plan.unlinkedCount,
      reasonCounts: plan.reasonCounts,
      distribution: {
        newClients: plan.newClients.length,
        orders: plan.orders.length,
        courses: plan.courses.length,
        products: plan.products.length,
      },
      sheets: plan.sheetDiagnostics.map((s) => ({
        sheetName: s.sheetName,
        type: s.detectedType,
        headerRow: s.headerRow,
        totalRows: s.totalRows,
        skippedRows: s.skippedRows,
        linkedRows: s.linkedRows,
        unlinkedRows: s.unlinkedRows,
        mergesExpanded: s.mergesExpanded,
        headers: s.headers,
        mappedColumns: Object.fromEntries(
          Object.entries(s.mappedColumns)
            .filter(([, idx]) => typeof idx === 'number' && idx >= 0)
            .map(([k, idx]) => [k, `${idx}:${s.headers[idx as number] || ''}`])
        ),
      })),
      sampleIssues: plan.issues.slice(0, 15).map((i) => ({
        sheet: i.sheetName,
        row: i.rowNumber,
        ot: i.otCode,
        reason: i.reason,
        detail: i.detail,
        snippet: i.rawSnippet,
      })),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(diag, null, 2));
      setCopiedDiag(true);
      setTimeout(() => setCopiedDiag(false), 2500);
    } catch {
      setErrorMsg('No se pudo copiar automáticamente al portapapeles.');
    }
  };

  const filteredIssues = useMemo(() => {
    if (!plan) return [];
    const q = issueSearch.trim().toLowerCase();
    return plan.issues.filter((iss) => {
      if (issueSheetFilter !== 'ALL' && iss.sheetName !== issueSheetFilter) return false;
      if (issueReasonFilter !== 'ALL' && iss.reason !== issueReasonFilter) return false;
      if (q) {
        const hay = `${iss.sheetName} ${iss.otCode} ${iss.detail} ${iss.rawSnippet}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [plan, issueSheetFilter, issueReasonFilter, issueSearch]);

  const handleExportAll = () => {
    const wb = XLSX.utils.book_new();
    const clientSheet = XLSX.utils.json_to_sheet(
      clients.map((c) => ({
        'ID Cliente': c.code,
        RUT: c.rut || '',
        Nombre: c.fullName,
        WhatsApp: c.phone,
        Correo: c.email,
        'Fecha Alta': c.createdAtDate,
        'Total OT': workOrders.filter((o) => o.clientId === c.id).length,
        Notas: c.notes,
      }))
    );
    const orderSheet = XLSX.utils.json_to_sheet(
      workOrders.map((o) => ({
        'N° OT': o.code,
        Eje: o.serviceAxis || 'reparacion',
        'Fecha Ingreso': o.entryDate,
        RUT: o.clientRut || '',
        Cliente: o.clientName || '(Sin asociar)',
        'Motivo No Asociación': o.unlinkedReason
          ? UNLINK_REASON_LABELS[o.unlinkedReason as UnlinkReason] || o.unlinkedReason
          : '',
        WhatsApp: o.clientPhone,
        Responsable: o.assignedStaffName || '',
        'Fecha Compromiso': o.dueDate || 'Por confirmar',
        Estado: o.status,
        'Forma Pago': o.paymentMethod,
        'N° Prendas': o.totalGarments,
        'Prendas Listas': o.readyGarments,
        'Total OT': o.totalAmount,
        'Costo Est.': o.totalCost,
        Abono: o.deposit,
        Saldo: o.balance,
        Observaciones: o.notes,
      }))
    );
    const productSheet = XLSX.utils.json_to_sheet(
      products.map((p) => ({
        SKU: p.sku,
        Producto: p.name,
        Línea: p.line,
        Categoría: p.category,
        Origen: p.originSource || 'nuevo',
        'Fecha Corte': p.cutDate || '',
        'Higienización Focalizada': p.hygienization?.focalizedClean ? 'Sí' : 'No',
        Stock: p.stock,
        Unidad: p.unit,
        Costo: p.cost,
        Precio: p.price,
      }))
    );
    XLSX.utils.book_append_sheet(wb, clientSheet, 'Clientes');
    XLSX.utils.book_append_sheet(wb, orderSheet, 'Ordenes');
    XLSX.utils.book_append_sheet(wb, productSheet, 'Productos');
    XLSX.writeFile(wb, `BASTA_LU_Respaldo_${todayISO()}.xlsx`);
  };

  const renderDiagnosticPanel = (d: SheetDiagnostic) => {
    const canMapColumns = ['clientes', 'ordenes', 'prendas', 'maquinas'].includes(d.detectedType);
    const visibleFields =
      d.detectedType === 'clientes'
        ? MAPPABLE_FIELDS.filter((f) =>
            ['clientName', 'clientLastName', 'clientCode', 'rut', 'phone', 'email', 'entryDate'].includes(
              f.key
            )
          )
        : MAPPABLE_FIELDS;

    return (
      <div className="bg-[#F8F7F4] border-t border-[#E5E2DC] p-3.5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium text-[#1C1F26]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F364D]" />
            <span>Encabezados detectados ({d.headers.length}) y mapeo manual</span>
          </div>
          <span className="text-[11px] text-[#5B616E]">
            Al cambiar el tipo o una columna, la vista previa se recalcula al instante.
          </span>
        </div>

        {canMapColumns && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {visibleFields.map((field) => {
              const currentIdx =
                overrides.columns?.[d.sheetName]?.[field.key] ??
                d.mappedColumns[field.key] ??
                -1;
              return (
                <label
                  key={field.key}
                  className="flex flex-col gap-1 bg-white border border-[#E5E2DC] rounded-lg px-2.5 py-1.5"
                >
                  <span className="text-[10px] font-medium text-[#5B616E]">{field.label}</span>
                  <select
                    value={currentIdx}
                    onChange={(e) =>
                      handleColumnOverride(d.sheetName, field.key, Number(e.target.value))
                    }
                    className="text-xs text-[#1C1F26] bg-transparent focus:outline-none truncate"
                  >
                    <option value={-1}>— No usar / Sin columna —</option>
                    {d.headers.map((h, idx) => (
                      <option key={`${field.key}-${idx}`} value={idx}>
                        Col {idx + 1}: {h}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        )}

        {d.sampleRows.length > 0 && (
          <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead className="bg-[#F0EDE7]/60 border-b border-[#E5E2DC] text-[#5B616E]">
                <tr>
                  {d.headers.slice(0, 10).map((h, i) => (
                    <th key={i} className="py-1.5 px-2 whitespace-nowrap font-medium">
                      {h}
                    </th>
                  ))}
                  {d.headers.length > 10 && (
                    <th className="py-1.5 px-2 whitespace-nowrap text-[#888]">
                      +{d.headers.length - 10} cols
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {d.sampleRows.map((row, ri) => (
                  <tr key={ri}>
                    {d.headers.slice(0, 10).map((_, ci) => (
                      <td
                        key={ci}
                        className="py-1.5 px-2 whitespace-nowrap max-w-[160px] truncate text-[#1C1F26]"
                        title={row[ci] || ''}
                      >
                        {row[ci] || <span className="text-[#AAA]">—</span>}
                      </td>
                    ))}
                    {d.headers.length > 10 && <td className="py-1.5 px-2 text-[#AAA]">...</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Integral Multi-sheet Importer */}
        <div className="lg:col-span-8 bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display text-lg font-medium text-[#1C1F26]">
              Importación integral de libro Excel (.xlsm, .xlsx, .xls, .csv)
            </h3>
            <p className="text-xs text-[#5B616E] mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#067647] shrink-0" />
              Lee todas las hojas a la vez, convierte fechas Excel exactas, expande celdas combinadas, cruza clientes por OT/RUT/teléfono/correo y permite ajustar mapeo manual antes de guardar.
            </p>
          </div>

          <label className="flex flex-col items-center justify-center border border-dashed border-[#C8C3B8] bg-[#F8F7F4] rounded-xl p-7 cursor-pointer hover:bg-[#F0EDE7]/60 transition-colors text-center">
            <Upload className="w-6 h-6 text-[#1F364D] mb-2" strokeWidth={1.6} />
            <span className="text-sm font-medium text-[#1C1F26]">
              {analyzing
                ? 'Analizando todas las hojas...'
                : fileName || 'Subir archivo completo .xlsm, .xlsx, .xls o .csv'}
            </span>
            <span className="text-xs text-[#5B616E] mt-1 max-w-lg">
              Distribuye automáticamente Clientes, Órdenes (OT), Prendas, Máquinas, Cursos y Productos Reutilizados. Primero verás la vista previa auditable con opción de corregir columnas.
            </span>
            <input
              type="file"
              accept=".xlsm,.xlsx,.xls,.csv,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFile}
              className="hidden"
            />
          </label>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
              {errorMsg}
            </div>
          )}

          {/* Auditable Commit Result */}
          {committedBatch && (
            <div className="p-4 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647] space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Lote importado y auditado: {committedBatch.fileName}
              </div>
              <p>
                Total filas analizadas:{' '}
                <strong className="font-mono-num">{committedBatch.totalRows}</strong> · Asociadas:{' '}
                <strong className="font-mono-num">{committedBatch.linkedCount}</strong> · Sin asociar
                (motivo guardado):{' '}
                <strong className="font-mono-num">{committedBatch.unlinkedCount}</strong>
              </p>
              <p>
                Distribuido en la app: <strong>{committedBatch.clientsCreated}</strong> clientes,{' '}
                <strong>{committedBatch.ordersCreated}</strong> órdenes,{' '}
                <strong>{committedBatch.coursesCreated}</strong> cursos y{' '}
                <strong>{committedBatch.productsCreated}</strong> productos.
              </p>
            </div>
          )}

          {/* Dry-run Preview & Audit Report */}
          {plan && (
            <div className="space-y-4 border border-[#E5E2DC] rounded-xl p-4 bg-[#F8F7F4]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-base font-semibold text-[#1C1F26]">
                    Vista previa auditable: {plan.fileName}
                  </h4>
                  <p className="text-xs text-[#5B616E]">
                    Haz clic en cualquier hoja para ver sus encabezados, filas de muestra y ajustar columnas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyDiagnostic}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors"
                  >
                    {copiedDiag ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#067647]" />
                        Diagnóstico copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar diagnóstico
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={committing}
                    onClick={handleCommit}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
                  >
                    {committing ? 'Guardando lote...' : 'Confirmar e importar todo'}
                  </button>
                </div>
              </div>

              {/* Live commit progress */}
              {committing && progress && (
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[#1C1F26]">
                    <span className="font-medium">{progress.label}</span>
                    <span className="font-mono-num text-[#5B616E]">
                      {progress.total > 0
                        ? `${Math.round((progress.current / progress.total) * 100)}%`
                        : '0%'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F0EDE7] overflow-hidden">
                    <div
                      className="h-full bg-[#1F364D] transition-all duration-200"
                      style={{
                        width: `${
                          progress.total > 0
                            ? Math.min(100, Math.round((progress.current / progress.total) * 100))
                            : 5
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3">
                  <p className="text-[#5B616E]">Filas válidas</p>
                  <p className="font-mono-num text-xl font-semibold text-[#1C1F26] mt-0.5">
                    {plan.totalRows}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3">
                  <p className="text-[#5B616E]">Asociadas</p>
                  <p className="font-mono-num text-xl font-semibold text-[#067647] mt-0.5">
                    {plan.linkedCount}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3">
                  <p className="text-[#5B616E]">No asociadas</p>
                  <p className="font-mono-num text-xl font-semibold text-[#B42318] mt-0.5">
                    {plan.unlinkedCount}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3">
                  <p className="text-[#5B616E]">Plantilla omit.</p>
                  <p className="font-mono-num text-xl font-semibold text-[#5B616E] mt-0.5">
                    {plan.skippedTemplateRows}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2DC] rounded-lg p-3 col-span-2 sm:col-span-1">
                  <p className="text-[#5B616E]">Distribución</p>
                  <p className="font-mono-num text-[11px] text-[#1C1F26] mt-1 leading-snug">
                    {plan.newClients.length} cli · {plan.orders.length} OT · {plan.courses.length} cur
                    · {plan.products.length} prod
                  </p>
                </div>
              </div>

              {/* Sheet diagnostics & override list */}
              <div className="space-y-2">
                {plan.sheetDiagnostics.map((d) => {
                  const isOpen = expandedSheet === d.sheetName;
                  return (
                    <div
                      key={d.sheetName}
                      className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setExpandedSheet(isOpen ? null : d.sheetName)}
                          className="flex items-center gap-2 font-medium text-[#1C1F26] text-left min-w-0 hover:text-[#1F364D]"
                        >
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 shrink-0 text-[#5B616E]" />
                          ) : (
                            <ChevronRight className="w-4 h-4 shrink-0 text-[#5B616E]" />
                          )}
                          <span className="truncate">{d.sheetName}</span>
                          <span className="text-[10px] font-mono-num text-[#5B616E] bg-[#F8F7F4] border border-[#E5E2DC] rounded px-1.5 py-0.5 shrink-0">
                            Enc. F{d.headerRow} · {d.totalRows} filas
                            {d.skippedRows > 0 ? ` (${d.skippedRows} omit.)` : ''}
                            {d.mergesExpanded > 0 ? ` · ${d.mergesExpanded} comb.` : ''}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            aria-label={`Tipo de hoja ${d.sheetName}`}
                            value={d.detectedType}
                            onChange={(e) =>
                              handleSheetTypeOverride(
                                d.sheetName,
                                e.target.value as SheetDetectedType
                              )
                            }
                            className="text-[11px] bg-[#F8F7F4] border border-[#E5E2DC] rounded-md px-2 py-1 text-[#1C1F26]"
                          >
                            {SHEET_TYPE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {SHEET_TYPE_LABELS[opt]}
                              </option>
                            ))}
                          </select>
                          <span className="font-mono-num text-[11px] text-[#067647] font-semibold">
                            {d.linkedRows} ok
                          </span>
                          {d.unlinkedRows > 0 && (
                            <span className="font-mono-num text-[11px] text-[#B42318] font-semibold">
                              {d.unlinkedRows} s/a
                            </span>
                          )}
                        </div>
                      </div>
                      {isOpen && renderDiagnosticPanel(d)}
                    </div>
                  );
                })}
              </div>

              {/* Reason breakdown + Filterable Issues table */}
              {Object.keys(plan.reasonCounts).length > 0 && (
                <div className="bg-[#FEF3F2] border border-[#FECDCA] rounded-lg p-3.5 space-y-2 text-xs text-[#7A271A]">
                  <p className="font-semibold flex items-center gap-1.5 text-[#B42318]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Desglose obligatorio de registros sin asociar (nunca se usa «Cliente importado»):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {Object.entries(plan.reasonCounts).map(([k, count]) => (
                      <div
                        key={k}
                        className="flex justify-between gap-2 bg-white/70 rounded px-2.5 py-1"
                      >
                        <span>{UNLINK_REASON_LABELS[k as UnlinkReason] || k}</span>
                        <strong className="font-mono-num">{count}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {plan.issues.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="w-3.5 h-3.5 text-[#5B616E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={issueSearch}
                        onChange={(e) => setIssueSearch(e.target.value)}
                        placeholder="Buscar OT, detalle o texto..."
                        className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#E5E2DC] rounded-lg text-xs"
                      />
                    </div>
                    <select
                      value={issueSheetFilter}
                      onChange={(e) => setIssueSheetFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-[#E5E2DC] rounded-lg text-xs"
                    >
                      <option value="ALL">Todas las hojas</option>
                      {Array.from(new Set(plan.issues.map((i) => i.sheetName))).map((sn) => (
                        <option key={sn} value={sn}>
                          {sn}
                        </option>
                      ))}
                    </select>
                    <select
                      value={issueReasonFilter}
                      onChange={(e) => setIssueReasonFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-[#E5E2DC] rounded-lg text-xs"
                    >
                      <option value="ALL">Todos los motivos</option>
                      {Object.keys(plan.reasonCounts).map((r) => (
                        <option key={r} value={r}>
                          {UNLINK_REASON_LABELS[r as UnlinkReason] || r}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] font-mono-num text-[#5B616E]">
                      {filteredIssues.length}/{plan.issues.length}
                    </span>
                  </div>

                  <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead className="bg-[#F8F7F4] border-b border-[#E5E2DC] sticky top-0 text-[#5B616E]">
                        <tr>
                          <th className="py-2 px-3">Hoja / Fila</th>
                          <th className="py-2 px-3">OT</th>
                          <th className="py-2 px-3">Motivo</th>
                          <th className="py-2 px-3">Detalle</th>
                          <th className="py-2 px-3">Muestra de fila</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EDE7]">
                        {filteredIssues.map((iss, i) => (
                          <tr key={`${iss.sheetName}-${iss.rowNumber}-${i}`}>
                            <td className="py-2 px-3 whitespace-nowrap font-mono-num">
                              {iss.sheetName} · F{iss.rowNumber}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-mono-num">
                              {iss.otCode || '—'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap text-[#B42318] font-medium">
                              {UNLINK_REASON_LABELS[iss.reason] || iss.reason}
                            </td>
                            <td className="py-2 px-3 text-[#5B616E] min-w-[180px]">{iss.detail}</td>
                            <td
                              className="py-2 px-3 text-[#5B616E] max-w-[200px] truncate"
                              title={iss.rawSnippet}
                            >
                              {iss.rawSnippet || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Export Backup Card */}
        <div className="lg:col-span-4 bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col justify-between gap-6 h-fit">
          <div>
            <FileSpreadsheet className="w-6 h-6 text-[#1F364D] mb-3" strokeWidth={1.6} />
            <h3 className="font-display text-lg font-medium text-[#1C1F26]">
              Exportar respaldo Excel
            </h3>
            <p className="text-sm text-[#5B616E] mt-1.5 leading-relaxed">
              Descarga en <span className="font-mono-num">.xlsx</span> las hojas de Clientes, Órdenes
              (con eje y motivo de no asociación si aplica) y Productos (con origen e higienización).
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors"
          >
            <Download className="w-4 h-4" />
            Descargar respaldo (.xlsx)
          </button>
        </div>
      </div>

      {/* Imported Batches Detailed Audit */}
      {importBatches.length > 0 && (
        <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#1F364D]" />
            <h3 className="font-display text-base font-medium text-[#1C1F26]">
              Lotes .xlsm importados ({importBatches.length})
            </h3>
          </div>
          <div className="divide-y divide-[#F0EDE7]">
            {importBatches.map((batch) => {
              const isOpen = expandedBatchId === batch.id;
              return (
                <div key={batch.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedBatchId(isOpen ? null : batch.id)}
                    className="w-full px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-left text-xs hover:bg-[#F8F7F4] transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#5B616E] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#5B616E] shrink-0" />
                      )}
                      <span className="font-medium text-[#1C1F26] truncate">{batch.fileName}</span>
                      <span className="font-mono-num text-[11px] text-[#5B616E] shrink-0">
                        {formatDateCL(batch.importedAtISO.slice(0, 10))}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono-num text-[11px] shrink-0">
                      <span className="text-[#5B616E]">{batch.totalRows} filas</span>
                      <span className="text-[#067647] font-semibold">
                        {batch.linkedCount} asociadas
                      </span>
                      <span className="text-[#B42318] font-semibold">
                        {batch.unlinkedCount} sin asociar
                      </span>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 bg-[#F8F7F4] border-t border-[#E5E2DC] space-y-3 text-xs">
                      <div className="overflow-x-auto bg-white border border-[#E5E2DC] rounded-lg">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="bg-[#F8F7F4] border-b border-[#E5E2DC] text-[#5B616E]">
                            <tr>
                              <th className="py-1.5 px-3">Hoja</th>
                              <th className="py-1.5 px-3">Tipo</th>
                              <th className="py-1.5 px-3 text-right">Enc.</th>
                              <th className="py-1.5 px-3 text-right">Comb.</th>
                              <th className="py-1.5 px-3 text-right">Asociadas</th>
                              <th className="py-1.5 px-3 text-right">Sin asociar</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0EDE7]">
                            {batch.sheetSummaries.map((s) => (
                              <tr key={s.sheetName}>
                                <td className="py-1.5 px-3 font-medium text-[#1C1F26]">
                                  {s.sheetName}
                                </td>
                                <td className="py-1.5 px-3 text-[#5B616E]">
                                  {SHEET_TYPE_LABELS[s.detectedType] || s.detectedType}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono-num">
                                  F{s.headerRow}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono-num">
                                  {s.mergedCellsExpanded}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono-num text-[#067647]">
                                  {s.linkedRows}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono-num text-[#B42318]">
                                  {s.unlinkedRows}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {Object.keys(batch.reasonCounts || {}).length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(batch.reasonCounts).map(([k, count]) => (
                            <span
                              key={k}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF3F2] border border-[#FECDCA] text-[11px] text-[#B42318]"
                            >
                              {UNLINK_REASON_LABELS[k as UnlinkReason] || k}:{' '}
                              <strong className="font-mono-num">{count}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Audit History (Imports & Bulk Deletes) */}
      {auditLogs.length > 0 && (
        <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-center gap-2">
            <History className="w-4 h-4 text-[#1F364D]" />
            <h3 className="font-display text-base font-medium text-[#1C1F26]">
              Log de auditoría (importaciones y borrados por lotes)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F8F7F4] border-b border-[#E5E2DC] text-[#5B616E]">
                <tr>
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-4">Acción</th>
                  <th className="py-2.5 px-4">Entidad / Alcance</th>
                  <th className="py-2.5 px-4 text-right">Cantidad</th>
                  <th className="py-2.5 px-4">Detalle / Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono-num whitespace-nowrap text-[#5B616E]">
                      {formatDateCL(log.createdAtISO.slice(0, 10))}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#1C1F26]">
                      {log.action === 'xlsm_import' ? 'Importación .xlsm' : 'Borrado por lotes'}
                    </td>
                    <td className="py-2.5 px-4 text-[#5B616E] whitespace-nowrap">
                      {log.filterSummary || log.entityType}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-semibold">
                      {log.count}
                      {log.dependentCount > 0 ? ` (+${log.dependentCount})` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-[#5B616E]">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
