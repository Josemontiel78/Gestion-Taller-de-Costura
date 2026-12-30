import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { CheckCircle2, Download, FileSpreadsheet, ShieldCheck, Upload } from 'lucide-react';
import { Client, WorkOrder, WorkOrderItem } from '../types/models';
import {
  formatRUT,
  generateShortId,
  normalizeDateInput,
  normalizePhone,
  todayISO,
} from '../utils/formatters';

interface Props {
  clients: Client[];
  workOrders: WorkOrder[];
  onImportClients: (
    rows: { rut: string; fullName: string; phoneRaw: string; email: string; notes: string; createdAtDate: string }[]
  ) => Promise<number>;
  onImportOrders: (
    rows: {
      clientName: string;
      clientRut: string;
      clientPhone: string;
      entryDate: string;
      dueDate: string;
      status: WorkOrder['status'];
      paymentMethod: WorkOrder['paymentMethod'];
      deposit: number;
      notes: string;
      item: WorkOrderItem;
    }[]
  ) => Promise<number>;
}

type ImportMode = 'clients' | 'orders';

function pickField(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap: Record<string, unknown> = {};
  Object.keys(row).forEach((k) => {
    lowerMap[k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()] = row[k];
  });
  for (const key of keys) {
    const norm = key.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const foundKey = Object.keys(lowerMap).find((k) => k === norm || k.includes(norm));
    if (foundKey !== undefined && lowerMap[foundKey] !== null && lowerMap[foundKey] !== undefined) {
      return String(lowerMap[foundKey]).trim();
    }
  }
  return '';
}

function parseExcelDate(val: string): string {
  if (!val) return '';
  if (/^\d{4,5}(\.\d+)?$/.test(val)) {
    const serial = Number(val);
    if (serial <= 1) return ''; // 00/01/1900 sentinel
    const parsed = XLSX.SSF.parse_date_code(serial);
    if (parsed && parsed.y >= 2000) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
    return '';
  }
  return normalizeDateInput(val);
}

function cleanNumber(raw: string): number {
  if (!raw || raw.includes('#VALUE') || raw.includes('#N/A') || raw.includes('#REF')) return 0;
  // Handle Chilean formatted numbers like $14.500
  const stripped = raw.replace(/\./g, '').replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const n = Number(stripped);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

export const ImportExportTab: React.FC<Props> = ({
  clients,
  workOrders,
  onImportClients,
  onImportOrders,
}) => {
  const [mode, setMode] = useState<ImportMode>('clients');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSheetRows = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
      raw: false,
    });
    setRawRows(rows.slice(0, 200));
    setSelectedSheet(sheetName);
    const lower = sheetName.toLowerCase();
    if (lower.includes('client') || lower.includes('crm')) {
      setMode('clients');
    } else if (lower.includes('orden') || lower.includes('ot') || lower.includes('trabaj') || lower.includes('pedid')) {
      setMode('orders');
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setResultMsg(null);
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      // SheetJS reads .xlsm (macro-enabled Excel), .xlsx, .xls, and .csv safely without executing macros
      const wb = XLSX.read(buf, { type: 'array', bookVBA: false, cellDates: false });
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      if (wb.SheetNames.length > 0) {
        loadSheetRows(wb, wb.SheetNames[0]);
      }
    } catch {
      setErrorMsg('No se pudo leer el archivo. Sube un .xlsm, .xlsx, .xls o .csv válido.');
    }
  };

  const handleImport = async () => {
    if (rawRows.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    setResultMsg(null);
    try {
      if (mode === 'clients') {
        const mapped = rawRows
          .map((r) => ({
            rut: formatRUT(pickField(r, ['rut', 'dni', 'run', 'identificacion'])),
            fullName: pickField(r, ['nombre', 'cliente', 'fullName', 'name']),
            phoneRaw: pickField(r, ['whatsapp', 'telefono', 'celular', 'fono', 'phone']),
            email: pickField(r, ['correo', 'email', 'mail']),
            notes: pickField(r, ['notas', 'observaciones', 'notes']),
            createdAtDate: parseExcelDate(pickField(r, ['fecha alta', 'fecha', 'created'])) || todayISO(),
          }))
          .filter((r) => r.fullName.length >= 2);
        const count = await onImportClients(mapped);
        setResultMsg(
          `Se importaron ${count} cliente(s) nuevos desde la hoja "${selectedSheet}" (duplicados omitidos automáticamente).`
        );
      } else {
        const mapped = rawRows
          .map((r) => {
            const clientName = pickField(r, ['cliente', 'nombre', 'client']) || 'Cliente importado';
            const clientRut = formatRUT(pickField(r, ['rut', 'dni', 'run']));
            const clientPhone = pickField(r, ['whatsapp', 'telefono', 'celular', 'fono', 'phone']);
            const entryDate = parseExcelDate(pickField(r, ['fecha ingreso', 'ingreso', 'fecha'])) || todayISO();
            const dueDate = parseExcelDate(pickField(r, ['fecha compromiso', 'compromiso', 'entrega estimada']));
            const rawStatus = pickField(r, ['estado', 'status']);
            const status: WorkOrder['status'] =
              ['Recibida', 'En proceso', 'Lista para retiro', 'Entregada', 'Anulada'].includes(rawStatus)
                ? (rawStatus as WorkOrder['status'])
                : 'Recibida';
            const rawPay = pickField(r, ['forma pago', 'pago', 'metodo']);
            const paymentMethod: WorkOrder['paymentMethod'] =
              ['Efectivo', 'Transferencia', 'Tarjeta', 'Pendiente'].includes(rawPay)
                ? (rawPay as WorkOrder['paymentMethod'])
                : 'Pendiente';
            const qty = Math.max(1, cleanNumber(pickField(r, ['cantidad', 'cant', 'qty'])) || 1);
            const price = cleanNumber(pickField(r, ['precio', 'valor', 'total']));
            const cost = cleanNumber(pickField(r, ['costo', 'insumos']));
            const deposit = cleanNumber(pickField(r, ['abono', 'adelanto']));
            const item: WorkOrderItem = {
              id: generateShortId('imp'),
              garmentType: pickField(r, ['prenda', 'equipo', 'tipo']) || 'Otro',
              serviceType: pickField(r, ['servicio', 'trabajo', 'arreglo']) || 'Otro',
              quantity: qty,
              description: pickField(r, ['descripcion', 'detalle']),
              unitPrice: price,
              unitCost: cost,
              isQuotePending: price === 0,
              subtotal: qty * price,
              costSubtotal: qty * cost,
              isReady: status === 'Lista para retiro' || status === 'Entregada',
            };
            return {
              clientName,
              clientRut,
              clientPhone,
              entryDate,
              dueDate,
              status,
              paymentMethod,
              deposit,
              notes: pickField(r, ['observaciones', 'notas']),
              item,
            };
          })
          .filter((r) => r.clientName.length >= 2);
        const count = await onImportOrders(mapped);
        setResultMsg(
          `Se importaron ${count} orden(es) desde "${selectedSheet}" limpiando fechas 00/01/1900, RUT y errores #VALUE!.`
        );
      }
      setRawRows([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error durante la importación.');
    } finally {
      setImporting(false);
    }
  };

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
        'Fecha Ingreso': o.entryDate,
        RUT: o.clientRut || '',
        Cliente: o.clientName,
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
    XLSX.utils.book_append_sheet(wb, clientSheet, 'Clientes');
    XLSX.utils.book_append_sheet(wb, orderSheet, 'Ordenes');
    XLSX.writeFile(wb, `BASTA_LU_Respaldo_${todayISO()}.xlsx`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Import Card */}
      <div className="lg:col-span-8 bg-white border border-[#E5E2DC] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-medium text-[#1C1F26]">
              Importar Excel con macros (.xlsm), .xlsx o CSV
            </h3>
            <p className="text-xs text-[#5B616E] mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#067647]" />
              Lectura segura: extrae solo los datos de cada hoja sin ejecutar macros.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg">
            <button
              type="button"
              onClick={() => setMode('clients')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                mode === 'clients' ? 'bg-white text-[#1C1F26] shadow-xs' : 'text-[#5B616E]'
              }`}
            >
              Clientes
            </button>
            <button
              type="button"
              onClick={() => setMode('orders')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                mode === 'orders' ? 'bg-white text-[#1C1F26] shadow-xs' : 'text-[#5B616E]'
              }`}
            >
              Órdenes (OT)
            </button>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border border-dashed border-[#C8C3B8] bg-[#F8F7F4] rounded-xl p-8 cursor-pointer hover:bg-[#F0EDE7]/60 transition-colors text-center">
          <Upload className="w-6 h-6 text-[#1F364D] mb-2" strokeWidth={1.6} />
          <span className="text-sm font-medium text-[#1C1F26]">
            {fileName || 'Seleccionar archivo .xlsm, .xlsx, .xls o .csv'}
          </span>
          <span className="text-xs text-[#5B616E] mt-1 max-w-md">
            Compatible con Hojas de cálculo habilitadas para macros de Microsoft Excel (.xlsm). Limpia RUT, teléfonos chilenos, pesos ($) y fechas 00/01/1900.
          </span>
          <input
            type="file"
            accept=".xlsm,.xlsx,.xls,.csv,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFile}
            className="hidden"
          />
        </label>

        {/* Multi-sheet picker for .xlsm / .xlsx */}
        {workbook && sheetNames.length > 0 && (
          <div className="p-4 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] space-y-2">
            <label className="block text-xs font-medium text-[#1C1F26]">
              Hoja detectada en {fileName} ({sheetNames.length} hoja{sheetNames.length > 1 ? 's' : ''})
            </label>
            <div className="flex flex-wrap gap-2">
              {sheetNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => loadSheetRows(workbook, name)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    selectedSheet === name
                      ? 'bg-[#1F364D] text-white border-[#1F364D]'
                      : 'bg-white text-[#1C1F26] border-[#E5E2DC] hover:bg-[#F0EDE7]'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
            {errorMsg}
          </div>
        )}
        {resultMsg && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resultMsg}</span>
          </div>
        )}

        {rawRows.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#5B616E]">
                Vista previa de <strong>{selectedSheet}</strong>: {rawRows.length} fila(s) listas para importar como{' '}
                <strong>{mode === 'clients' ? 'Clientes' : 'Órdenes (OT)'}</strong>
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={handleImport}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
              >
                {importing ? 'Importando...' : `Importar ${rawRows.length} registros`}
              </button>
            </div>
            <div className="overflow-x-auto border border-[#E5E2DC] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F8F7F4] border-b border-[#E5E2DC]">
                  <tr>
                    {Object.keys(rawRows[0]).slice(0, 6).map((h) => (
                      <th key={h} className="py-2 px-3 font-medium text-[#5B616E] whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE7]">
                  {rawRows.slice(0, 6).map((r, i) => (
                    <tr key={i}>
                      {Object.keys(rawRows[0]).slice(0, 6).map((h) => {
                        const val = String(r[h] ?? '');
                        const lowerH = h.toLowerCase();
                        const shown = lowerH.includes('rut')
                          ? formatRUT(val) || val
                          : lowerH.includes('tel') || lowerH.includes('whats')
                          ? normalizePhone(val).normalized || val
                          : val;
                        return (
                          <td key={h} className="py-2 px-3 text-[#1C1F26] whitespace-nowrap">
                            {shown || '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Export Backup Card */}
      <div className="lg:col-span-4 bg-white border border-[#E5E2DC] rounded-xl p-6 flex flex-col justify-between gap-6">
        <div>
          <FileSpreadsheet className="w-6 h-6 text-[#1F364D] mb-3" strokeWidth={1.6} />
          <h3 className="font-display text-lg font-medium text-[#1C1F26]">
            Exportar respaldo Excel
          </h3>
          <p className="text-sm text-[#5B616E] mt-1.5 leading-relaxed">
            Descarga en un archivo <span className="font-mono-num">.xlsx</span> todas las hojas de Clientes (con RUT) y Órdenes de Trabajo (con responsable, costos y saldos).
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
  );
};
