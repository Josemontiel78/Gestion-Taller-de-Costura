import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Client,
  Course,
  CourseModule,
  CourseStatus,
  Enrollment,
  ModuleEvaluation,
  StaffMember,
} from '../types/models';
import { formatCLP, formatRUT, getImageByKey, normalizePhone, validateRUT } from '../utils/formatters';
import { buildWhatsAppUrl, generateCourseMessage } from '../utils/whatsapp';
import { ImageWithFallback } from './ImageWithFallback';
import { ConfirmModal } from './ConfirmModal';
import { CurrencyInput } from './CurrencyInput';

interface Props {
  courses: Course[];
  courseModules: CourseModule[];
  enrollments: Enrollment[];
  clients: Client[];
  staff: StaffMember[];
  onSaveCourse: (
    input: Omit<Course, 'id' | 'ownerId' | 'code'> & { id?: string; code?: string }
  ) => Promise<void>;
  onDeleteCourse: (id: string) => Promise<void>;
  onSaveCourseModule: (
    input: Omit<CourseModule, 'id' | 'ownerId'> & { id?: string }
  ) => Promise<void>;
  onDeleteCourseModule: (id: string) => Promise<void>;
  canGradeModules?: boolean;
  onCreateEnrollment: (
    course: Course,
    input: {
      studentName: string;
      studentRut?: string;
      studentPhone: string;
      clientId: string;
      selectedModules?: string;
      amountPaid: number;
      totalFee: number;
      notes: string;
    }
  ) => Promise<void>;
  onUpdateEnrollmentPayment: (id: string, amountPaid: number, totalFee: number) => Promise<void>;
  onUpdateEnrollmentProgress: (
    id: string,
    moduleProgress: Record<string, ModuleEvaluation>
  ) => Promise<void>;
}

export const CoursesView: React.FC<Props> = ({
  courses,
  courseModules,
  enrollments,
  clients,
  staff,
  onSaveCourse,
  onDeleteCourse,
  onSaveCourseModule,
  onDeleteCourseModule,
  canGradeModules = true,
  onCreateEnrollment,
  onUpdateEnrollmentPayment,
  onUpdateEnrollmentProgress,
}) => {
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [sessions, setSessions] = useState(4);
  const [maxSeats, setMaxSeats] = useState(6);
  const [price, setPrice] = useState(45000);
  const [materialCost, setMaterialCost] = useState(10000);
  const [imageKey, setImageKey] = useState('cursoBasico');
  const [instructorId, setInstructorId] = useState('');
  const [status, setStatus] = useState<CourseStatus>('Abierto');

  // Optional Course Modules state
  const [expandedModulesCourseId, setExpandedModulesCourseId] = useState<string | null>(null);
  const [modulesModalCourse, setModulesModalCourse] = useState<Course | null>(null);
  const [editingModule, setEditingModule] = useState<CourseModule | null>(null);
  const [modOrder, setModOrder] = useState(1);
  const [modTitle, setModTitle] = useState('');
  const [modDesc, setModDesc] = useState('');
  const [modDuration, setModDuration] = useState('');
  const [modPrice, setModPrice] = useState(0);
  const [modCost, setModCost] = useState(0);
  const [modMaterials, setModMaterials] = useState('');
  const [modActive, setModActive] = useState(true);
  const [deleteModuleTarget, setDeleteModuleTarget] = useState<CourseModule | null>(null);

  // Enrollment state
  const [enrollTarget, setEnrollTarget] = useState<Course | null>(null);
  const [enrollMode, setEnrollMode] = useState<'full' | 'modules'>('full');
  const [selectedModIds, setSelectedModIds] = useState<string[]>([]);
  const [enrollTotalFee, setEnrollTotalFee] = useState(0);
  const [studentName, setStudentName] = useState('');
  const [studentRut, setStudentRut] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [amountPaid, setAmountPaid] = useState(0);
  const [enrollNotes, setEnrollNotes] = useState('');
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [progressTarget, setProgressTarget] = useState<Enrollment | null>(null);
  const [progressDraft, setProgressDraft] = useState<Record<string, ModuleEvaluation>>({});

  const modulesByCourse = useMemo(() => {
    const map: Record<string, CourseModule[]> = {};
    courseModules.forEach((m) => {
      if (!map[m.courseId]) map[m.courseId] = [];
      map[m.courseId].push(m);
    });
    Object.values(map).forEach((arr) => arr.sort((a, b) => a.orderNum - b.orderNum));
    return map;
  }, [courseModules]);

  const openNewCourse = () => {
    setEditingCourse(null);
    setTitle('');
    setDescription('');
    setSchedule('');
    setSessions(4);
    setMaxSeats(6);
    setPrice(45000);
    setMaterialCost(10000);
    setImageKey('cursoBasico');
    setInstructorId('');
    setStatus('Abierto');
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setTitle(c.title);
    setDescription(c.description);
    setSchedule(c.schedule);
    setSessions(c.sessions);
    setMaxSeats(c.maxSeats);
    setPrice(c.price);
    setMaterialCost(c.materialCost);
    setImageKey(c.imageKey);
    setInstructorId(c.instructorId || '');
    setStatus(c.status);
    setCourseModalOpen(true);
  };

  const resetModuleForm = (nextOrder: number) => {
    setEditingModule(null);
    setModOrder(nextOrder);
    setModTitle('');
    setModDesc('');
    setModDuration('');
    setModPrice(0);
    setModCost(0);
    setModMaterials('');
    setModActive(true);
  };

  const openModulesModal = (course: Course) => {
    const list = modulesByCourse[course.id] || [];
    setModulesModalCourse(course);
    resetModuleForm(list.length + 1);
  };

  const startEditModule = (mod: CourseModule) => {
    setEditingModule(mod);
    setModOrder(mod.orderNum);
    setModTitle(mod.title);
    setModDesc(mod.description);
    setModDuration(mod.durationLabel);
    setModPrice(mod.price);
    setModCost(mod.materialCost);
    setModMaterials(mod.materialsIncluded);
    setModActive(mod.active);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const instructor = staff.find((s) => s.id === instructorId);
    setSaving(true);
    try {
      await onSaveCourse({
        id: editingCourse?.id,
        code: editingCourse?.code,
        title: title.trim(),
        description: description.trim(),
        schedule: schedule.trim(),
        sessions: Math.max(1, Number(sessions) || 1),
        maxSeats: Math.max(1, Number(maxSeats) || 1),
        enrolledCount: editingCourse?.enrolledCount || 0,
        price: Math.max(0, Number(price) || 0),
        materialCost: Math.max(0, Number(materialCost) || 0),
        imageKey,
        instructorId: instructor?.id || '',
        instructorName: instructor?.fullName || '',
        status,
      });
      setCourseModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modulesModalCourse || modTitle.trim().length < 2) return;
    setSaving(true);
    try {
      await onSaveCourseModule({
        id: editingModule?.id,
        courseId: modulesModalCourse.id,
        orderNum: Math.max(1, Number(modOrder) || 1),
        title: modTitle.trim(),
        description: modDesc.trim(),
        durationLabel: modDuration.trim(),
        price: Math.max(0, Number(modPrice) || 0),
        materialCost: Math.max(0, Number(modCost) || 0),
        materialsIncluded: modMaterials.trim(),
        active: modActive,
      });
      const currentCount = (modulesByCourse[modulesModalCourse.id] || []).length;
      resetModuleForm(editingModule ? currentCount + 1 : currentCount + 2);
    } finally {
      setSaving(false);
    }
  };

  const openEnrollModal = (course: Course) => {
    setEnrollTarget(course);
    setEnrollMode('full');
    setSelectedModIds([]);
    setEnrollTotalFee(course.price);
    setAmountPaid(0);
    setStudentName('');
    setStudentRut('');
    setStudentPhone('');
    setSelectedClientId('');
    setEnrollNotes('');
    setEnrollError(null);
  };

  const toggleEnrollModule = (mod: CourseModule, course: Course) => {
    const activeMods = (modulesByCourse[course.id] || []).filter((m) => m.active);
    const exists = selectedModIds.includes(mod.id);
    const nextIds = exists
      ? selectedModIds.filter((id) => id !== mod.id)
      : [...selectedModIds, mod.id];
    setSelectedModIds(nextIds);
    const chosen = activeMods.filter((m) => nextIds.includes(m.id));
    const sum = chosen.reduce((acc, m) => acc + (m.price > 0 ? m.price : 0), 0);
    if (sum > 0) {
      setEnrollTotalFee(sum);
    } else if (chosen.length === 0) {
      setEnrollTotalFee(0);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    if (!enrollTarget || !studentName.trim()) return;
    if (studentRut.trim()) {
      const check = validateRUT(studentRut);
      if (!check.valid) {
        setEnrollError(check.error || 'RUT chileno inválido.');
        return;
      }
    }
    const activeMods = (modulesByCourse[enrollTarget.id] || []).filter((m) => m.active);
    const chosenMods =
      enrollMode === 'modules'
        ? activeMods.filter((m) => selectedModIds.includes(m.id))
        : [];
    const selectedModulesLabel =
      chosenMods.length > 0
        ? chosenMods.map((m) => `M${m.orderNum}: ${m.title}`).join(', ')
        : '';

    setSaving(true);
    try {
      await onCreateEnrollment(enrollTarget, {
        studentName: studentName.trim(),
        studentRut: studentRut.trim() ? formatRUT(studentRut) : '',
        studentPhone: studentPhone.trim(),
        clientId: selectedClientId,
        selectedModules: selectedModulesLabel,
        amountPaid: Math.max(0, Number(amountPaid) || 0),
        totalFee: Math.max(0, Number(enrollTotalFee) || 0),
        notes: enrollNotes.trim(),
      });
      setEnrollTarget(null);
      setStudentName('');
      setStudentRut('');
      setStudentPhone('');
      setSelectedClientId('');
      setSelectedModIds([]);
      setAmountPaid(0);
      setEnrollNotes('');
      setEnrollError(null);
    } finally {
      setSaving(false);
    }
  };

  const visibleEnrollments = selectedCourseId
    ? enrollments.filter((en) => en.courseId === selectedCourseId)
    : enrollments;

  const modalCourseModules = modulesModalCourse
    ? modulesByCourse[modulesModalCourse.id] || []
    : [];
  const modalCoursePricedTotal = modalCourseModules.reduce((acc, m) => acc + m.price, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5B616E] mb-1">Frente 02 · Formación textil</p>
          <h1 className="font-display text-3xl font-medium text-[#1C1F26]">
            Cursos de costura
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewCourse}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo curso
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="bg-white border border-[#E5E2DC] rounded-xl p-10 text-center">
          <p className="text-sm text-[#5B616E]">
            Aún no hay cursos creados. Agrega tus talleres de costura básica, upcycling o uso de máquina doméstica.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {courses.map((course) => {
            const seatsLeft = Math.max(0, course.maxSeats - course.enrolledCount);
            const margin = course.price - course.materialCost;
            const cModules = modulesByCourse[course.id] || [];
            const isExpanded = expandedModulesCourseId === course.id;
            return (
              <article
                key={course.id}
                className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/9] bg-[#F0EDE7] overflow-hidden">
                  <ImageWithFallback
                    src={getImageByKey(course.imageKey)}
                    alt={course.title}
                    className="w-full h-full object-cover"
                    fallbackLabel={course.title}
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-center justify-between text-xs text-[#5B616E] mb-1.5">
                    <span>
                      <span className="font-mono-num">{course.code}</span> · {course.status}
                    </span>
                    <span className="tabular-nums">{course.sessions} sesión(es)</span>
                  </div>
                  <h2 className="font-display text-xl font-medium text-[#1C1F26] mb-1">
                    {course.title}
                  </h2>
                  {course.instructorName && (
                    <p className="text-xs text-[#1F364D] font-medium mb-1.5">
                      Profesor/a: {course.instructorName}
                    </p>
                  )}
                  <p className="text-sm text-[#5B616E] leading-relaxed mb-4 flex-1">
                    {course.description || course.schedule}
                  </p>

                  {/* Optional Modules Preview */}
                  <div className="mb-4 rounded-lg border border-[#E5E2DC] bg-[#F8F7F4]/70">
                    <div className="flex items-center justify-between px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          cModules.length > 0
                            ? setExpandedModulesCourseId(isExpanded ? null : course.id)
                            : openModulesModal(course)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1F26] hover:text-[#1F364D]"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#1F364D]" />
                        {cModules.length > 0
                          ? `${cModules.length} módulo${cModules.length === 1 ? '' : 's'} creado${cModules.length === 1 ? '' : 's'}`
                          : 'Sin módulos (opcional)'}
                        {cModules.length > 0 &&
                          (isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-[#5B616E]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#5B616E]" />
                          ))}
                      </button>
                      <button
                        type="button"
                        onClick={() => openModulesModal(course)}
                        className="text-xs font-medium text-[#1F364D] hover:underline whitespace-nowrap"
                      >
                        {cModules.length > 0 ? 'Gestionar' : '+ Crear módulo'}
                      </button>
                    </div>
                    {isExpanded && cModules.length > 0 && (
                      <ul className="border-t border-[#E5E2DC] divide-y divide-[#F0EDE7] bg-white rounded-b-lg">
                        {cModules.map((m) => (
                          <li
                            key={m.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p
                                className={`font-medium truncate ${
                                  m.active ? 'text-[#1C1F26]' : 'text-[#5B616E] line-through'
                                }`}
                              >
                                <span className="font-mono-num text-[#5B616E] mr-1.5">
                                  M{m.orderNum}
                                </span>
                                {m.title}
                              </p>
                              {m.durationLabel && (
                                <p className="text-[11px] text-[#5B616E] truncate">
                                  {m.durationLabel}
                                </p>
                              )}
                            </div>
                            <span className="font-mono-num text-[11px] text-[#1F364D] whitespace-nowrap shrink-0">
                              {m.price > 0 ? formatCLP(m.price) : 'Incluido'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#F0EDE7] text-xs tabular-nums mb-4">
                    <div>
                      <span className="text-[#5B616E] block">Valor curso</span>
                      <span className="font-mono-num font-semibold text-[#1C1F26]">
                        {formatCLP(course.price)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5B616E] block">Costo mat.</span>
                      <span className="font-mono-num text-[#5B616E]">
                        {formatCLP(course.materialCost)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5B616E] block">Margen/cupo</span>
                      <span className="font-mono-num font-medium text-[#067647]">
                        {formatCLP(margin)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#5B616E]">
                      <Users className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {course.enrolledCount}/{course.maxSeats} inscritos ({seatsLeft} disp.)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditCourse(course)}
                        className="p-2 rounded-lg border border-[#E5E2DC] text-[#5B616E] hover:bg-[#F0EDE7]"
                        aria-label="Editar curso"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(course)}
                        className="p-2 rounded-lg border border-[#E5E2DC] text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                        aria-label="Eliminar curso"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEnrollModal(course)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Inscribir
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Enrollments Table */}
      <section className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-medium text-[#1C1F26]">
            Alumnas y alumnos inscritos ({visibleEnrollments.length})
          </h2>
          {courses.length > 0 && (
            <select
              value={selectedCourseId || ''}
              onChange={(e) => setSelectedCourseId(e.target.value || null)}
              className="px-3 py-1.5 text-xs bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
            >
              <option value="">Todos los cursos</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#F8F7F4] text-xs font-medium text-[#5B616E]">
                <th className="py-3 px-4">Participante</th>
                <th className="py-3 px-4">Curso / Módulo</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4 text-right">Pagado</th>
                <th className="py-3 px-4 text-right">Saldo</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {visibleEnrollments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#5B616E]">
                    Aún no hay inscripciones registradas.
                  </td>
                </tr>
              ) : (
                visibleEnrollments.map((en) => {
                  const course = courses.find((c) => c.id === en.courseId);
                  const balance = Math.max(0, en.totalFee - en.amountPaid);
                  const wa = course
                    ? buildWhatsAppUrl(
                        en.studentPhone,
                        generateCourseMessage(
                          en.studentName,
                          course,
                          en.amountPaid,
                          en.totalFee,
                          en.selectedModules
                        )
                      )
                    : { valid: false, url: null };
                  return (
                    <tr key={en.id} className="hover:bg-[#F8F7F4]/60">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1C1F26]">{en.studentName}</p>
                        <p className="text-xs font-mono-num text-[#5B616E]">
                          {en.studentRut ? `${en.studentRut} · ` : ''}
                          {en.studentPhone || 'Sin teléfono'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs text-[#1C1F26]">{en.courseTitle}</p>
                        {en.selectedModules && (
                          <p className="text-[11px] text-[#1F364D] mt-0.5">
                            {en.selectedModules}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs">
                        {formatCLP(en.totalFee)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#067647]">
                        {formatCLP(en.amountPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-medium">
                        {formatCLP(balance)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#1C1F26]">
                        {en.paymentStatus}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setProgressTarget(en);
                              setProgressDraft(en.moduleProgress || {});
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-md hover:bg-[#F0EDE7]"
                            title="Avance por módulos y evaluaciones"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            Avance
                          </button>
                          {balance > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateEnrollmentPayment(en.id, en.totalFee, en.totalFee)
                              }
                              className="px-2.5 py-1 text-xs font-medium text-[#067647] bg-[#ECFDF3] rounded-md hover:bg-[#D1FADF]"
                            >
                              Marcar pagado
                            </button>
                          )}
                          {wa.valid && wa.url && (
                            <a
                              href={wa.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-md text-[#1F364D] hover:bg-[#F0EDE7]"
                              title="Enviar WhatsApp"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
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

      {/* Course Modal */}
      {courseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#E5E2DC] rounded-xl overflow-hidden shadow-lg max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
              <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                {editingCourse ? 'Editar curso' : 'Nuevo curso o taller'}
              </h3>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B616E] mb-1">
                  Descripción
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Horario</label>
                  <input
                    type="text"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    placeholder="Sábados 10:00 – 13:00"
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Imagen</label>
                  <select
                    value={imageKey}
                    onChange={(e) => setImageKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    <option value="cursoBasico">Costura y máquina</option>
                    <option value="cursoUpcycling">Upcycling y zurcido</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Sesiones</label>
                  <input
                    type="number"
                    min={1}
                    value={sessions}
                    onChange={(e) => setSessions(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Cupos</label>
                  <input
                    type="number"
                    min={1}
                    value={maxSeats}
                    onChange={(e) => setMaxSeats(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Valor ($)
                  </label>
                  <CurrencyInput value={price} onChange={setPrice} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Costo mat. ($)
                  </label>
                  <CurrencyInput value={materialCost} onChange={setMaterialCost} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Profesor/a asignado/a
                  </label>
                  <select
                    value={instructorId}
                    onChange={(e) => setInstructorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    <option value="">Sin asignar</option>
                    {staff
                      .filter((s) => s.active)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CourseStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                  >
                    <option value="Abierto">Abierto</option>
                    <option value="En curso">En curso</option>
                    <option value="Completo">Completo</option>
                    <option value="Finalizado">Finalizado</option>
                  </select>
                </div>
              </div>
              {editingCourse && (
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC]">
                  <span className="text-xs text-[#5B616E]">
                    ¿Necesitas dividir este curso en módulos opcionales?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingCourse;
                      setCourseModalOpen(false);
                      openModulesModal(target);
                    }}
                    className="text-xs font-medium text-[#1F364D] hover:underline whitespace-nowrap ml-3"
                  >
                    Gestionar módulos ({(modulesByCourse[editingCourse.id] || []).length})
                  </button>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar curso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Optional Course Modules Modal */}
      {modulesModalCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-[#E5E2DC] rounded-xl overflow-hidden shadow-lg max-h-[92dvh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                  Módulos de curso · {modulesModalCourse.title}
                </h3>
                <p className="text-xs text-[#5B616E]">
                  Opcional: úsalos para detallar el temario o vender módulos por separado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModulesModalCourse(null)}
                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto">
              {/* Module Create / Edit Form */}
              <form
                onSubmit={handleSaveModule}
                className="p-4 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#1C1F26]">
                    {editingModule ? `Editando Módulo ${editingModule.orderNum}` : 'Agregar nuevo módulo'}
                  </p>
                  {editingModule && (
                    <button
                      type="button"
                      onClick={() => resetModuleForm(modalCourseModules.length + 1)}
                      className="text-xs text-[#5B616E] hover:text-[#1C1F26]"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      N° Orden
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={modOrder}
                      onChange={(e) => setModOrder(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      Nombre del módulo *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={modTitle}
                      onChange={(e) => setModTitle(e.target.value)}
                      placeholder="Ej: Enhebrado y puntadas básicas"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      Duración / sesiones
                    </label>
                    <input
                      type="text"
                      value={modDuration}
                      onChange={(e) => setModDuration(e.target.value)}
                      placeholder="Ej: 2 clases · 4 hrs"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                    Contenidos / descripción
                  </label>
                  <textarea
                    rows={2}
                    value={modDesc}
                    onChange={(e) => setModDesc(e.target.value)}
                    placeholder="Qué aprenderá la alumna o alumno en este módulo..."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      Valor separado ($, 0 = incluido)
                    </label>
                    <CurrencyInput value={modPrice} onChange={setModPrice} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      Costo materiales ($)
                    </label>
                    <CurrencyInput value={modCost} onChange={setModCost} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#5B616E] mb-1">
                      Materiales incluidos
                    </label>
                    <input
                      type="text"
                      value={modMaterials}
                      onChange={(e) => setModMaterials(e.target.value)}
                      placeholder="Retazos, hilos, guía..."
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#1C1F26] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modActive}
                      onChange={(e) => setModActive(e.target.checked)}
                      className="rounded border-[#E5E2DC] text-[#1F364D]"
                    />
                    Módulo activo (disponible para inscripción)
                  </label>
                  <button
                    type="submit"
                    disabled={saving || modTitle.trim().length < 2}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {editingModule ? 'Guardar cambios' : 'Agregar módulo'}
                  </button>
                </div>
              </form>

              {/* Existing Modules List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#5B616E]">
                  <span>Módulos registrados ({modalCourseModules.length})</span>
                  {modalCoursePricedTotal > 0 && (
                    <span className="font-mono-num">
                      Suma por separado: {formatCLP(modalCoursePricedTotal)} · Curso completo:{' '}
                      {formatCLP(modulesModalCourse.price)}
                    </span>
                  )}
                </div>

                {modalCourseModules.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#5B616E] border border-dashed border-[#E5E2DC] rounded-lg">
                    Este curso aún no tiene módulos. Puedes agregar uno arriba si lo requieres.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0EDE7] border border-[#E5E2DC] rounded-xl overflow-hidden">
                    {modalCourseModules.map((mod) => {
                      const modMargin = mod.price > 0 ? mod.price - mod.materialCost : null;
                      return (
                        <div
                          key={mod.id}
                          className="p-3.5 bg-white flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                mod.active ? 'text-[#1C1F26]' : 'text-[#5B616E] line-through'
                              }`}
                            >
                              <span className="font-mono-num text-xs text-[#5B616E] mr-2">
                                Módulo {mod.orderNum}
                              </span>
                              {mod.title}
                            </p>
                            {mod.description && (
                              <p className="text-xs text-[#5B616E] mt-0.5">{mod.description}</p>
                            )}
                            <p className="text-[11px] text-[#5B616E] mt-1 tabular-nums">
                              {mod.durationLabel || 'Duración por confirmar'}
                              {mod.materialsIncluded ? ` · Mat.: ${mod.materialsIncluded}` : ''}
                              {!mod.active ? ' · Inactivo' : ''}
                            </p>
                          </div>
                          <div className="flex items-start gap-3 shrink-0">
                            <div className="text-right tabular-nums">
                              <p className="font-mono-num text-xs font-semibold text-[#1F364D]">
                                {mod.price > 0 ? formatCLP(mod.price) : 'Incluido'}
                              </p>
                              {mod.materialCost > 0 && (
                                <p className="font-mono-num text-[11px] text-[#5B616E]">
                                  Costo {formatCLP(mod.materialCost)}
                                </p>
                              )}
                              {modMargin !== null && (
                                <p className="font-mono-num text-[11px] text-[#067647]">
                                  Margen {formatCLP(modMargin)}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditModule(mod)}
                                className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                                aria-label="Editar módulo"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteModuleTarget(mod)}
                                className="p-1.5 rounded-md text-[#5B616E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                                aria-label="Eliminar módulo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enroll Modal */}
      {enrollTarget && (() => {
        const activeMods = (modulesByCourse[enrollTarget.id] || []).filter((m) => m.active);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md bg-white border border-[#E5E2DC] rounded-xl overflow-hidden shadow-lg max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                    Inscribir participante
                  </h3>
                  <p className="text-xs text-[#5B616E]">
                    {enrollTarget.title} · {formatCLP(enrollTarget.price)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnrollTarget(null)}
                  className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleEnroll} className="p-6 space-y-4">
                {activeMods.length > 0 && (
                  <div className="space-y-2.5 p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E2DC]">
                    <p className="text-xs font-medium text-[#1C1F26]">
                      Modalidad de inscripción
                    </p>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F0EDE7] rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setEnrollMode('full');
                          setSelectedModIds([]);
                          setEnrollTotalFee(enrollTarget.price);
                        }}
                        className={`px-2 py-1.5 text-xs font-medium rounded-md ${
                          enrollMode === 'full'
                            ? 'bg-white text-[#1C1F26] shadow-xs'
                            : 'text-[#5B616E]'
                        }`}
                      >
                        Curso completo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEnrollMode('modules');
                          setSelectedModIds([]);
                          setEnrollTotalFee(0);
                        }}
                        className={`px-2 py-1.5 text-xs font-medium rounded-md ${
                          enrollMode === 'modules'
                            ? 'bg-white text-[#1C1F26] shadow-xs'
                            : 'text-[#5B616E]'
                        }`}
                      >
                        Por módulo
                      </button>
                    </div>
                    {enrollMode === 'modules' && (
                      <div className="space-y-1.5 pt-1">
                        {activeMods.map((mod) => (
                          <label
                            key={mod.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white border border-[#E5E2DC] rounded-lg text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={selectedModIds.includes(mod.id)}
                                onChange={() => toggleEnrollModule(mod, enrollTarget)}
                                className="rounded border-[#E5E2DC] text-[#1F364D]"
                              />
                              <span className="truncate font-medium text-[#1C1F26]">
                                M{mod.orderNum}: {mod.title}
                              </span>
                            </span>
                            <span className="font-mono-num text-[#1F364D] whitespace-nowrap">
                              {mod.price > 0 ? formatCLP(mod.price) : 'A definir'}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {clients.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Vincular desde CRM (opcional)
                    </label>
                    <select
                      value={selectedClientId}
                      onChange={(e) => {
                        const c = clients.find((cl) => cl.id === e.target.value);
                        setSelectedClientId(e.target.value);
                        if (c) {
                          setStudentName(c.fullName);
                          setStudentRut(c.rut || '');
                          setStudentPhone(c.phone);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                    >
                      <option value="">Escribir nuevo participante...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {enrollError && (
                  <div className="p-2.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
                    {enrollError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    RUT chileno (opcional · permite consultar avance)
                  </label>
                  <input
                    type="text"
                    value={studentRut}
                    onChange={(e) => {
                      setStudentRut(formatRUT(e.target.value));
                      setEnrollError(null);
                    }}
                    placeholder="12.345.678-9"
                    maxLength={12}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                  {studentRut.trim() && (
                    <p
                      className={`text-[11px] mt-1 ${
                        validateRUT(studentRut).valid ? 'text-[#067647]' : 'text-[#B42318]'
                      }`}
                    >
                      {validateRUT(studentRut).valid
                        ? 'RUT válido'
                        : validateRUT(studentRut).error || 'Formato inválido'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    WhatsApp
                  </label>
                  <input
                    type="text"
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    placeholder="569..."
                    className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                  />
                  {studentPhone && (
                    <p
                      className={`text-[11px] mt-1 ${
                        normalizePhone(studentPhone).valid ? 'text-[#067647]' : 'text-[#B42318]'
                      }`}
                    >
                      {normalizePhone(studentPhone).valid
                        ? `Normalizado: ${normalizePhone(studentPhone).normalized}`
                        : 'Formato inválido'}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Valor a cobrar ($)
                    </label>
                    <CurrencyInput value={enrollTotalFee} onChange={setEnrollTotalFee} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Abono / Pago ($)
                    </label>
                    <CurrencyInput value={amountPaid} onChange={setAmountPaid} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">Notas</label>
                  <input
                    type="text"
                    value={enrollNotes}
                    onChange={(e) => setEnrollNotes(e.target.value)}
                    placeholder="Trae máquina propia, alergias, etc."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEnrollTarget(null)}
                    className="px-4 py-2 text-sm font-medium bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-sm font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60"
                  >
                    {saving ? 'Inscribiendo...' : 'Confirmar cupo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar curso"
        description={`¿Deseas eliminar "${deleteTarget?.title}" y sus módulos asociados?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteCourse(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteModuleTarget)}
        title="Eliminar módulo"
        description={`¿Deseas eliminar el módulo "${deleteModuleTarget?.title}"?`}
        confirmLabel="Eliminar"
        destructive
        onConfirm={async () => {
          if (deleteModuleTarget) {
            await onDeleteCourseModule(deleteModuleTarget.id);
            if (editingModule?.id === deleteModuleTarget.id) {
              resetModuleForm(Math.max(1, modalCourseModules.length));
            }
            setDeleteModuleTarget(null);
          }
        }}
        onCancel={() => setDeleteModuleTarget(null)}
      />

      {progressTarget && (() => {
        const mods = modulesByCourse[progressTarget.courseId] || [];
        const entries =
          mods.length > 0
            ? mods.map((m) => ({ key: m.id, label: `M${m.orderNum}: ${m.title}` }))
            : [{ key: 'general', label: 'Evaluación general del curso' }];
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F26]/40 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-lg bg-white border border-[#E5E2DC] rounded-xl overflow-hidden shadow-xl max-h-[90dvh] flex flex-col">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1C1F26]">
                    Avance y evaluaciones
                  </h3>
                  <p className="text-xs text-[#5B616E]">
                    {progressTarget.studentName} · {progressTarget.courseTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProgressTarget(null)}
                  className="p-1.5 rounded-md text-[#5B616E] hover:bg-[#F0EDE7]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 overflow-y-auto">
                {entries.map((item) => {
                  const ev = progressDraft[item.key] || { completed: false, grade: '', note: '' };
                  return (
                    <div
                      key={item.key}
                      className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E5E2DC] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1C1F26]">{item.label}</span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#067647] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ev.completed)}
                            onChange={(e) =>
                              setProgressDraft((prev) => ({
                                ...prev,
                                [item.key]: { ...ev, completed: e.target.checked },
                              }))
                            }
                            className="rounded accent-[#067647]"
                          />
                          Completado
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={ev.grade || ''}
                          onChange={(e) =>
                            setProgressDraft((prev) => ({
                              ...prev,
                              [item.key]: { ...ev, grade: e.target.value },
                            }))
                          }
                          placeholder="Nota / estado (Ej: 6,5 / Aprob.)"
                          className="sm:col-span-1 px-2.5 py-1.5 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                        />
                        <input
                          type="text"
                          value={ev.note || ''}
                          onChange={(e) =>
                            setProgressDraft((prev) => ({
                              ...prev,
                              [item.key]: { ...ev, note: e.target.value },
                            }))
                          }
                          placeholder="Observación de la profesora..."
                          className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-[#E5E2DC] rounded-lg"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="px-5 py-3.5 border-t border-[#E5E2DC] bg-[#F8F7F4] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setProgressTarget(null)}
                  className="px-4 py-2 text-xs font-medium bg-white border border-[#E5E2DC] rounded-lg"
                >
                  {canGradeModules ? 'Cancelar' : 'Cerrar'}
                </button>
                {canGradeModules ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onUpdateEnrollmentProgress(progressTarget.id, progressDraft);
                        setProgressTarget(null);
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1F364D] rounded-lg disabled:opacity-60"
                  >
                    {saving ? 'Guardando...' : 'Guardar avance'}
                  </button>
                ) : (
                  <span className="text-[11px] text-[#B54708] self-center">
                    Solo Profesor o Administrador pueden calificar módulos.
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
