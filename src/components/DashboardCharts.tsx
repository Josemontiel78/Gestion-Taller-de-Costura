import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Leaf, Recycle, Scissors, Wrench } from 'lucide-react';
import {
  Course,
  Enrollment,
  ImportBatch,
  Product,
  Sale,
  WorkOrder,
} from '../types/models';
import {
  computeCircularEconomyMetrics,
  computeFourAxesDistribution,
  computeImportStatusMetrics,
  computeTemporalEvolution,
} from '../utils/analytics';
import { formatCLP } from '../utils/formatters';

interface Props {
  workOrders: WorkOrder[];
  courses: Course[];
  enrollments: Enrollment[];
  products: Product[];
  sales: Sale[];
  importBatches: ImportBatch[];
}

const AXIS_COLORS: Record<string, string> = {
  reparacion: '#1F364D',
  educacion: '#B5851B',
  maquinas: '#475569',
  reutilizados: '#067647',
};

export const DashboardCharts: React.FC<Props> = ({
  workOrders,
  courses,
  enrollments,
  products,
  sales,
  importBatches,
}) => {
  const [granularity, setGranularity] = useState<'monthly' | 'weekly'>('monthly');

  const axesData = useMemo(
    () => computeFourAxesDistribution(workOrders, courses, enrollments, products, sales),
    [workOrders, courses, enrollments, products, sales]
  );

  const importStatus = useMemo(
    () => computeImportStatusMetrics(workOrders, importBatches),
    [workOrders, importBatches]
  );

  const temporalData = useMemo(
    () => computeTemporalEvolution(workOrders, sales, granularity),
    [workOrders, sales, granularity]
  );

  const circular = useMemo(
    () => computeCircularEconomyMetrics(workOrders, products, sales, courses, enrollments),
    [workOrders, products, sales, courses, enrollments]
  );

  const importPieData = [
    { name: 'Asociadas', value: importStatus.linkedCount, color: '#067647' },
    { name: 'No asociadas', value: importStatus.unlinkedCount, color: '#B42318' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Row 1: 4 Axes Distribution + Temporal Evolution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Distribución por los 4 ejes de Basta Lu
              </h2>
              <p className="text-xs text-[#5B616E]">
                Montos recaudados/registrados (CLP), órdenes y unidades por servicio.
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={axesData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F0EDE7" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#5B616E' }}
                  axisLine={{ stroke: '#E5E2DC' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#5B616E' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip
                  formatter={(value) => formatCLP(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E5E2DC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="totalAmount" name="Monto" radius={[6, 6, 0, 0]} maxBarSize={54}>
                  {axesData.map((entry) => (
                    <Cell key={entry.axis} fill={AXIS_COLORS[entry.axis] || '#1F364D'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#F0EDE7]">
            {axesData.map((a) => (
              <div key={a.axis} className="text-xs">
                <p className="flex items-center gap-1.5 text-[#5B616E] truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: AXIS_COLORS[a.axis] }}
                  />
                  <span className="truncate">{a.shortLabel}</span>
                </p>
                <p className="font-mono-num font-semibold text-[#1C1F26] mt-0.5">
                  {formatCLP(a.totalAmount)}
                </p>
                <p className="text-[10px] text-[#5B616E] tabular-nums">
                  {a.ordersCount} reg. · {a.unitsCount} u.
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Evolución temporal
              </h2>
              <p className="text-xs text-[#5B616E]">
                Ingresos y actividad de reparación, máquinas y reutilizados.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg">
              <button
                type="button"
                onClick={() => setGranularity('monthly')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  granularity === 'monthly' ? 'bg-white text-[#1C1F26] shadow-xs' : 'text-[#5B616E]'
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setGranularity('weekly')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  granularity === 'weekly' ? 'bg-white text-[#1C1F26] shadow-xs' : 'text-[#5B616E]'
                }`}
              >
                Semanal
              </button>
            </div>
          </div>

          {temporalData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#5B616E] bg-[#F8F7F4] rounded-lg border border-dashed border-[#E5E2DC]">
              Aún no hay movimientos con fecha para graficar la evolución.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={temporalData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="bastaAmountGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1F364D" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1F364D" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0EDE7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#5B616E' }}
                    axisLine={{ stroke: '#E5E2DC' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5B616E' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === 'Monto' ? formatCLP(Number(value) || 0) : `${value}`
                    }
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E5E2DC',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Monto"
                    stroke="#1F364D"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#bastaAmountGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#F0EDE7] text-xs">
            <div>
              <p className="text-[#5B616E]">Períodos</p>
              <p className="font-mono-num font-semibold text-[#1C1F26] mt-0.5">
                {temporalData.length}
              </p>
            </div>
            <div>
              <p className="text-[#5B616E]">Órdenes período</p>
              <p className="font-mono-num font-semibold text-[#1C1F26] mt-0.5">
                {temporalData.reduce((a, b) => a + b.orders, 0)}
              </p>
            </div>
            <div>
              <p className="text-[#5B616E]">Total acumulado</p>
              <p className="font-mono-num font-semibold text-[#1F364D] mt-0.5">
                {formatCLP(temporalData.reduce((a, b) => a + b.amount, 0))}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Import Status Audit + Circular Economy & Natural Hygienization */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-medium text-[#1C1F26]">
              Estado de asociación (Importación .xlsm)
            </h2>
            <p className="text-xs text-[#5B616E]">
              Registros asociados a un cliente real vs. pendientes por motivo auditable.
            </p>
          </div>

          {importStatus.totalRecords === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-[#5B616E] bg-[#F8F7F4] rounded-lg border border-dashed border-[#E5E2DC]">
              Sube un archivo .xlsm para visualizar la auditoría de vinculación.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={importPieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {importPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E5E2DC',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-7 space-y-2.5 text-xs">
                <div className="flex items-baseline justify-between border-b border-[#F0EDE7] pb-1.5">
                  <span className="text-[#5B616E]">Tasa de asociación</span>
                  <span className="font-mono-num text-lg font-semibold text-[#067647]">
                    {importStatus.linkedPct}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B616E]">Asociadas</span>
                  <span className="font-mono-num font-medium text-[#067647]">
                    {importStatus.linkedCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B616E]">No asociadas</span>
                  <span className="font-mono-num font-medium text-[#B42318]">
                    {importStatus.unlinkedCount}
                  </span>
                </div>
              </div>
            </div>
          )}

          {importStatus.reasonBreakdown.length > 0 && (
            <div className="pt-3 border-t border-[#F0EDE7] space-y-1.5">
              <p className="text-[11px] font-medium text-[#5B616E]">Motivos registrados:</p>
              {importStatus.reasonBreakdown.map((item) => (
                <div key={item.reason} className="flex items-center justify-between text-xs gap-2">
                  <span className="text-[#1C1F26] truncate">{item.label}</span>
                  <span className="font-mono-num font-semibold text-[#B42318] shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-medium text-[#1C1F26]">
                Economía circular textil · La Unión
              </h2>
              <p className="text-xs text-[#5B616E]">
                Impacto de los 4 ejes y trazabilidad de higienización focalizada (sin químicos agresivos).
              </p>
            </div>
            <Leaf className="w-5 h-5 text-[#067647] shrink-0" strokeWidth={1.6} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC]">
              <Scissors className="w-4 h-4 text-[#1F364D] mb-2" />
              <p className="font-mono-num text-2xl font-semibold text-[#1C1F26]">
                {circular.repairedGarments}
              </p>
              <p className="text-[11px] text-[#5B616E] mt-0.5">Prendas reparadas</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC]">
              <Wrench className="w-4 h-4 text-[#475569] mb-2" />
              <p className="font-mono-num text-2xl font-semibold text-[#1C1F26]">
                {circular.machinesServiced}
              </p>
              <p className="text-[11px] text-[#5B616E] mt-0.5">Máquinas intervenidas</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC]">
              <Recycle className="w-4 h-4 text-[#067647] mb-2" />
              <p className="font-mono-num text-2xl font-semibold text-[#1C1F26]">
                {circular.reusedProductsStock + circular.reusedProductsSold}
              </p>
              <p className="text-[11px] text-[#5B616E] mt-0.5">
                Piezas reutilizadas ({circular.reusedProductsSold} vend.)
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6]">
              <Leaf className="w-4 h-4 text-[#067647] mb-2" />
              <p className="font-mono-num text-2xl font-semibold text-[#067647]">
                {circular.hygienizationPct}%
              </p>
              <p className="text-[11px] text-[#067647] mt-0.5">Trazabilidad natural</p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#F0EDE7] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1F26]">
                Protocolo de higienización focalizada (corte previo + lavado natural)
              </span>
              <span className="font-mono-num text-[#067647]">
                {circular.preCutRegistered} con corte previo · {circular.naturalStepsAvg}/7 pasos prom.
              </span>
            </div>
            <div className="w-full h-2 bg-[#F0EDE7] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#067647] rounded-full transition-all"
                style={{ width: `${circular.hygienizationPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5B616E]">
              Etapas: corte previo de la pieza · limpieza focalizada · jabón neutro · vinagre blanco · hierbas naturales · secado al sol · plancha a vapor.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
