import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Course,
  Sale,
  STAFF_ROLES,
  StaffMember,
  StaffRole,
  WorkOrder,
} from '../types/models';
import {
  formatCLP,
  formatRUT,
  normalizePhone,
  validateRUT,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';

interface Props {
  staff: StaffMember[];
  workOrders: WorkOrder[];
  courses: Course[];
  sales: Sale[];
  onSaveStaff: (
    input: Omit<StaffMember, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
  ) => Promise<void>;
  onDeleteStaff: (id: string) => Promise<void>;
}

export const StaffView: React.FC<Props> = ({
  staff,
  workOrders,
  courses,
  sales,
  onSaveStaff,
  onDeleteStaff,
}) => {
  const [roleFilter, setRoleFilter] = useState<'Todos' | StaffRole>('Todos');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);

  const [fullName, setFullName] = useState('');
  const [rut, setRut] = useState('');
  const [role, setRole] = useState<StaffRole>('Vendedor');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [commissionPct, setCommissionPct] = useState(0);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const statsByStaff = useMemo(() => {
    const map: Record<string, { otCount: number; otTotal: number; courseCount: number; salesCount: number; salesTotal: number }> = {};
    staff.forEach((s) => {
      map[s.id] = { otCount: 0, otTotal: 0, courseCount: 0, salesCount: 0, salesTotal: 0 };
    });
    workOrders.forEach((o) => {
      if (o.assignedStaffId && map[o.assignedStaffId] && o.status !== 'Anulada') {
        map[o.assignedStaffId].otCount += 1;
        map[o.assignedStaffId].otTotal += o.totalAmount;
      }
    });
    courses.forEach((c) => {
      if (c.instructorId && map[c.instructorId]) {
        map[c.instructorId].courseCount += 1;
      }
    });
    sales.forEach((v) => {
      if (v.sellerId && map[v.sellerId]) {
        map[v.sellerId].salesCount += 1;
        map[v.sellerId].salesTotal += v.totalAmount;
      }
    });
    return map;
  }, [staff, workOrders, courses, sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter !== 'Todos' && s.role !== roleFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.rut.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
      );
    });
  }, [staff, roleFilter, search]);

  const rutCheck = validateRUT(rut);
  const phoneCheck = normalizePhone(phone);

  const openNew = (presetRole: StaffRole = 'Vendedor') => {
    setEditing(null);
    setFullName('');
    setRut('');
    setRole(presetRole);
    setPhone('');
    setEmail('');
    setCommissionPct(0);
    setActive(true);
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (m: StaffMember) => {
    setEditing(m);
    setFullName(m.fullName);
    setRut(m.rut || '');
    setRole(m.role);
    setPhone(m.phone || '');
    setEmail(m.email || '');
    setCommissionPct(m.commissionPct || 0);
    setActive(m.active);
    setNotes(m.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Ingresa el nombre completo.');
      return;
    }
    if (rut.trim() && !rutCheck.valid) {
      setFormError(rutCheck.error || 'RUT inválido');
      return;
    }
    setSaving(true);
    try {
      await onSaveStaff({
        id: editing?.id,
        code: editing?.code,
        fullName: fullName.trim(),
        rut: rut.trim() ? rutCheck.formatted : '',
        role,
        phone: phone.trim() ? (phoneCheck.valid ? phoneCheck.normalized : phone.trim()) : '',
        email: email.trim(),
        commissionPct: Math.min(100, Math.max(0, Number(commissionPct) || 0)),
        active,
        notes: notes.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el integrante.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5B616E] mb-1">Equipo BASTA LU · Vendedores, profesores y taller</p>
          <h1 className="font-display text-3xl font-medium text-[#1C1F26]">
            Equipo y responsables
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openNew('Vendedor')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo integrante
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F0EDE7] rounded-lg overflow-x-auto w-full md:w-fit">
          {(['Todos', ...STAFF_ROLES] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === r
                  ? 'bg-white text-[#1C1F26] shadow-xs'
                  : 'text-[#5B616E] hover:text-[#1C1F26]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#5B616E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, RUT o código..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
          />
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Vendedores</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1C1F26] mt-1">
            {staff.filter((s) => s.role === 'Vendedor' && s.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Profesores</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1C1F26] mt-1">
            {staff.filter((s) => s.role === 'Profesor' && s.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Costureras / Técnicos</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1C1F26] mt-1">
            {staff.filter((s) => s.role === 'Costurera / Técnico' && s.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-4">
          <p className="text-xs text-[#5B616E]">Total activos</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1F364D] mt-1">
            {staff.filter((s) => s.active).length}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Integrante</th>
                <th className="py-3 px-4">RUT</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4 hidden md:table-cell">Actividad</th>
                <th className="py-3 px-4 text-right">Comisión est.</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#5B616E]">
                    {staff.length === 0
                      ? 'Agrega a tus vendedores, profesores y costureras/técnicos para asignarlos a órdenes, cursos y ventas.'
                      : 'No se encontraron integrantes con ese filtro.'}
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const st = statsByStaff[m.id] || { otCount: 0, otTotal: 0, courseCount: 0, salesCount: 0, salesTotal: 0 };
                  const baseTotal = st.otTotal + st.salesTotal;
                  const estCommission = Math.round(baseTotal * ((m.commissionPct || 0) / 100));
                  return (
                    <tr key={m.id} className="hover:bg-[#F8F7F4]/60">
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#1F364D] whitespace-nowrap">
                        {m.code}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1C1F26]">
                          {m.fullName}
                          {!m.active && <span className="ml-2 text-xs text-[#5B616E]">(Inactivo)</span>}
                        </p>
                        <p className="text-xs font-mono-num text-[#5B616E]">
                          {m.phone || m.email || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-[#5B616E] whitespace-nowrap">
                        {m.rut || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#1C1F26] whitespace-nowrap">
                        {m.role}
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-xs text-[#5B616E] tabular-nums">
                        {st.otCount} OT · {st.courseCount} curso(s) · {st.salesCount} venta(s)
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs whitespace-nowrap">
                        <span className="text-[#067647] font-medium">
                          {m.commissionPct > 0 ? formatCLP(estCommission) : '—'}
                        </span>
                        {m.commissionPct > 0 && (
                          <span className="block text-[10px] text-[#5B616E]">{m.commissionPct}%</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                            title="Eliminar"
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
      </div>

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 backdrop-blur-[2px] p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-[#E5E2DC] rounded-xl shadow-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editing ? `Editar ${editing.code}` : 'Nuevo integrante del equipo'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej: Lucía Morales"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    RUT chileno (opcional)
                  </label>
                  <input
                    type="text"
                    value={rut}
                    onChange={(e) => setRut(formatRUT(e.target.value))}
                    placeholder="12.345.678-9"
                    maxLength={12}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                  {rut.trim() && (
                    <p className={`mt-1 flex items-center gap-1 text-[11px] ${rutCheck.valid ? 'text-[#067647]' : 'text-[#B42318]'}`}>
                      {rutCheck.valid ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                      {rutCheck.valid ? 'RUT válido' : rutCheck.error}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Rol</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Comisión % (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="569..."
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Correo</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="equipo@bastalu.cl"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Especialidad / Notas</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Máquinas industriales, sashiko, horarios..."
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#1C1F26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded accent-[#1F364D]"
                />
                Integrante activo (aparece en selectores)
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60">
                  {saving ? 'Guardando...' : 'Guardar integrante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Eliminar ${deleteTarget?.code ?? ''}`}
        description={`¿Deseas eliminar a "${deleteTarget?.fullName}" del equipo? Sus órdenes, cursos o ventas pasadas mantendrán el registro histórico.`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteStaff(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
