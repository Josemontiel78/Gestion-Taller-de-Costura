import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Course,
  Sale,
  STAFF_ROLES,
  StaffMember,
  StaffRole,
  TeamAccessRequest,
  TeamAccessStatus,
  WorkOrder,
} from '../types/models';
import {
  formatCLP,
  formatRUT,
  normalizePhone,
  validateRUT,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { ImageUploaderField } from './ImageUploaderField';
import { getRolePermissions } from '../utils/rbac';

interface Props {
  staff: StaffMember[];
  workOrders: WorkOrder[];
  courses: Course[];
  sales: Sale[];
  activeProfileId?: string;
  isAdmin?: boolean;
  accessRequests?: TeamAccessRequest[];
  accessError?: string | null;
  onDecideAccess?: (
    req: TeamAccessRequest,
    status: TeamAccessStatus,
    assignedRole: StaffRole,
    commissionPct: number
  ) => Promise<void>;
  onDeleteAccessRequest?: (reqUid: string) => Promise<void>;
  onSelectActiveProfile?: (id: string) => void;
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
  activeProfileId,
  isAdmin = false,
  accessRequests = [],
  accessError = null,
  onDecideAccess,
  onDeleteAccessRequest,
  onSelectActiveProfile,
  onSaveStaff,
  onDeleteStaff,
}) => {
  const [roleChoices, setRoleChoices] = useState<Record<string, StaffRole>>({});
  const [commissionChoices, setCommissionChoices] = useState<Record<string, number>>({});
  const [decidingUid, setDecidingUid] = useState<string | null>(null);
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
  const [photoUrl, setPhotoUrl] = useState('');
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
    setPhotoUrl('');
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
    setPhotoUrl(m.photoUrl || '');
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
    if (!rut.trim() || !rutCheck.valid) {
      setFormError(rutCheck.error || 'Ingresa un RUT chileno válido.');
      return;
    }
    if (!phone.trim() || !phoneCheck.valid) {
      setFormError('Ingresa un número de WhatsApp válido (ej: 56912345678).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (notes.trim().length < 3) {
      setFormError('Completa el campo Especialidad / Notas.');
      return;
    }
    setSaving(true);
    try {
      await onSaveStaff({
        id: editing?.id,
        code: editing?.code,
        fullName: fullName.trim(),
        rut: rutCheck.formatted,
        role,
        phone: phoneCheck.normalized,
        email: email.trim().toLowerCase(),
        commissionPct: Math.min(100, Math.max(0, Number(commissionPct) || 0)),
        active,
        notes: notes.trim(),
        photoUrl,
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

      {/* Admin Approval Panel for Team Email/Password & Google Requests — placed at top for immediate visibility */}
      {isAdmin && onDecideAccess && (
        <section
          id="solicitudes-acceso"
          className="bg-white border-2 border-[#1F364D]/25 rounded-xl overflow-hidden shadow-xs scroll-mt-20"
        >
          <div className="px-5 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-3 bg-[#F8F7F4]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#1F364D] mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-medium text-[#1C1F26] flex flex-wrap items-center gap-2">
                  Solicitudes de acceso al equipo
                  {accessRequests.filter((r) => r.status === 'Pendiente').length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFFAEB] text-[#B54708] border border-[#FEDF89]">
                      {accessRequests.filter((r) => r.status === 'Pendiente').length} pendiente(s)
                    </span>
                  )}
                  {accessRequests.filter((r) => r.status === 'Aprobado').length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6]">
                      {accessRequests.filter((r) => r.status === 'Aprobado').length} autorizado(s)
                    </span>
                  )}
                </h2>
                <p className="text-xs text-[#5B616E]">
                  Revisa los datos enviados desde <strong>Solicitar cuenta</strong> o <strong>Google</strong>, asigna rol y pulsa <strong>Autorizar</strong>. Al autorizar, se agrega automáticamente al listado del equipo.
                </p>
              </div>
            </div>
          </div>

          {accessError && (
            <div className="m-4 p-3 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>No pudimos cargar las solicitudes: {accessError}</span>
            </div>
          )}

          {accessRequests.length === 0 ? (
            <div className="p-5 sm:p-6 text-center text-xs text-[#5B616E] space-y-1.5">
              <p className="font-medium text-[#1C1F26]">
                Aún no hay solicitudes enviadas.
              </p>
              <p>
                Cuando un integrante se registre desde <strong>&ldquo;Solicitar cuenta&rdquo;</strong> o entre con <strong>Google</strong> y complete su ficha obligatoria, aparecerá aquí con su RUT, WhatsApp, especialidad y los botones <strong>Autorizar</strong> / <strong>Autorizado</strong> / <strong>Rechazar</strong>.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-[#5B616E] font-medium">
                    <th className="py-2.5 px-4">Solicitante y ficha</th>
                    <th className="py-2.5 px-4">Rol / Comisión</th>
                    <th className="py-2.5 px-4">Estado</th>
                    <th className="py-2.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE7]">
                  {accessRequests.map((req) => {
                    const selectedRole = roleChoices[req.uid] || req.assignedRole || req.requestedRole;
                    const selectedComm =
                      commissionChoices[req.uid] !== undefined
                        ? commissionChoices[req.uid]
                        : req.commissionPct || 0;
                    const busy = decidingUid === req.uid;
                    return (
                      <tr key={req.uid} className="hover:bg-[#F8F7F4]/50 align-top">
                        <td className="py-3 px-4">
                          <div className="flex items-start gap-2.5">
                            {req.photoUrl ? (
                              <img
                                src={req.photoUrl}
                                alt={req.fullName}
                                className="w-9 h-9 rounded-full object-cover border border-[#E5E2DC] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#F0EDE7] text-[#1F364D] text-[11px] font-semibold flex items-center justify-center shrink-0">
                                {req.fullName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-[#1C1F26]">{req.fullName}</p>
                                <span className="px-1.5 py-0.5 rounded bg-[#F0EDE7] text-[#5B616E] text-[10px] font-medium">
                                  {req.authMethod === 'google' ? 'Google' : 'Correo'}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5B616E]">{req.email}</p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-num text-[#1C1F26]">
                                {req.rut && <span>RUT: {req.rut}</span>}
                                {req.phone && <span>WA: {req.phone}</span>}
                              </div>
                              {req.notes && (
                                <p className="text-[11px] text-[#5B616E] max-w-xs leading-snug">
                                  {req.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 space-y-1.5">
                          <select
                            value={selectedRole}
                            onChange={(e) =>
                              setRoleChoices((prev) => ({
                                ...prev,
                                [req.uid]: e.target.value as StaffRole,
                              }))
                            }
                            aria-label={`Rol para ${req.fullName}`}
                            className="px-2 py-1 text-xs border border-[#E5E2DC] rounded-md bg-white w-full max-w-[175px]"
                          >
                            {STAFF_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1 text-[11px] text-[#5B616E]">
                            <span>Comisión:</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={selectedComm}
                              onChange={(e) =>
                                setCommissionChoices((prev) => ({
                                  ...prev,
                                  [req.uid]: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                                }))
                              }
                              aria-label={`Comisión para ${req.fullName}`}
                              className="w-14 px-1.5 py-0.5 text-[11px] font-mono-num border border-[#E5E2DC] rounded bg-white"
                            />
                            <span>%</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              req.status === 'Aprobado'
                                ? 'bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6]'
                                : req.status === 'Rechazado'
                                ? 'bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA]'
                                : 'bg-[#FFFAEB] text-[#B54708] border border-[#FEDF89]'
                            }`}
                          >
                            {req.status === 'Aprobado' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : req.status === 'Rechazado' ? (
                              <XCircle className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {req.status === 'Aprobado' ? 'Autorizado' : req.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {req.status === 'Aprobado' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setDecidingUid(req.uid);
                                  try {
                                    await onDecideAccess(req, 'Aprobado', selectedRole, selectedComm);
                                  } finally {
                                    setDecidingUid(null);
                                  }
                                }}
                                title="Guardar cambios de rol o comisión"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECFDF3] border border-[#ABEFC6] text-[#067647] font-semibold hover:bg-[#D1FADF] disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Autorizado
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setDecidingUid(req.uid);
                                  try {
                                    await onDecideAccess(req, 'Aprobado', selectedRole, selectedComm);
                                  } finally {
                                    setDecidingUid(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#067647] text-white font-semibold hover:bg-[#055a36] disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Autorizar
                              </button>
                            )}
                            {req.status !== 'Rechazado' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setDecidingUid(req.uid);
                                  try {
                                    await onDecideAccess(req, 'Rechazado', selectedRole, selectedComm);
                                  } finally {
                                    setDecidingUid(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#FECDCA] text-[#B42318] font-medium hover:bg-[#FEF3F2] disabled:opacity-50"
                              >
                                <X className="w-3 h-3" />
                                {req.status === 'Aprobado' ? 'Revocar' : 'Rechazar'}
                              </button>
                            )}
                            {onDeleteAccessRequest && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setDecidingUid(req.uid);
                                  try {
                                    await onDeleteAccessRequest(req.uid);
                                  } finally {
                                    setDecidingUid(null);
                                  }
                                }}
                                className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                                title="Eliminar registro"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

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
          <p className="text-xs text-[#5B616E]">Técnicos / Mantención</p>
          <p className="font-mono-num text-2xl font-semibold text-[#1C1F26] mt-1">
            {staff.filter((s) => (s.role === 'Costurera / Técnico' || s.role === 'Mantenimiento') && s.active).length}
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
                        <div className="flex items-center gap-3">
                          {m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-[#E5E2DC] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-[#F0EDE7] text-[#1F364D] text-xs font-semibold flex items-center justify-center shrink-0">
                              {m.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[#1C1F26] flex items-center gap-2">
                              <span className="truncate">{m.fullName}</span>
                              {activeProfileId === m.id && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6]">
                                  Activo ahora
                                </span>
                              )}
                              {!m.active && <span className="text-xs text-[#5B616E]">(Inactivo)</span>}
                            </p>
                            <p className="text-xs font-mono-num text-[#5B616E] truncate">
                              {m.phone || m.email || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-[#5B616E] whitespace-nowrap">
                        {m.rut || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#1C1F26]">
                        <span className="font-medium block whitespace-nowrap">{m.role}</span>
                        <span className="text-[10px] text-[#5B616E] line-clamp-1 max-w-[190px]">
                          {getRolePermissions(m.role).description}
                        </span>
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
                          {onSelectActiveProfile && m.active && activeProfileId !== m.id && (
                            <button
                              type="button"
                              onClick={() => onSelectActiveProfile(m.id)}
                              className="px-2 py-1 text-[11px] font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-md hover:bg-[#F0EDE7]"
                            >
                              Usar perfil
                            </button>
                          )}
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

      {/* RBAC Permissions Matrix Reference */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl p-5 space-y-3">
        <div>
          <h2 className="font-display text-lg font-medium text-[#1C1F26]">Permisos por perfil (RBAC)</h2>
          <p className="text-xs text-[#5B616E]">Referencia operativa de qué acciones habilita cada rol en el taller.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DC] text-[#5B616E]">
                <th className="py-2 pr-3 font-medium">Rol</th>
                <th className="py-2 px-2 text-center font-medium">Clientes</th>
                <th className="py-2 px-2 text-center font-medium">Órdenes / Fotos</th>
                <th className="py-2 px-2 text-center font-medium">Ventas</th>
                <th className="py-2 px-2 text-center font-medium">Precios</th>
                <th className="py-2 px-2 text-center font-medium">Banners</th>
                <th className="py-2 px-2 text-center font-medium">Cursos</th>
                <th className="py-2 px-2 text-center font-medium">Calificar mód.</th>
                <th className="py-2 px-2 text-center font-medium">Importar / Lotes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {STAFF_ROLES.map((r) => {
                const p = getRolePermissions(r);
                return (
                  <tr key={r}>
                    <td className="py-2 pr-3 font-medium text-[#1C1F26] whitespace-nowrap">{r}</td>
                    <td className="py-2 px-2 text-center">{p.canManageClients ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canManageOrders && p.canUploadServicePhotos ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canRegisterSales ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canUpdatePrices ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canManageBanners ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canManageCourses ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canGradeModules ? '✓' : '—'}</td>
                    <td className="py-2 px-2 text-center">{p.canImportExcel && p.canBulkDelete ? '✓' : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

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

              <ImageUploaderField
                label="Fotografía de perfil (opcional)"
                value={photoUrl}
                onChange={setPhotoUrl}
                shape="circle"
                maxWidth={320}
                helperText="JPG, PNG o WebP · visible en el selector de perfil y trazabilidad del dashboard."
              />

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
                    RUT chileno *
                  </label>
                  <input
                    type="text"
                    required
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
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Rol *</label>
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
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">WhatsApp *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="569..."
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Correo *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="equipo@bastalu.cl"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Especialidad / Notas *</label>
                <textarea
                  required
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
