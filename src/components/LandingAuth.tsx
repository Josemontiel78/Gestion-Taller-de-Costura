import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Scissors,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  ASSETS,
  formatRUT,
  normalizePhone,
  validateRUT,
} from '../utils/formatters';
import {
  AuthErrorInfo,
  FIREBASE_AUTH_PROVIDERS_URL,
  FIREBASE_AUTH_SETTINGS_URL,
  FIREBASE_PROJECT_ID,
} from '../lib/firebase';
import { STAFF_ROLES, StaffRole, TeamAccessRequest } from '../types/models';
import { ImageWithFallback } from './ImageWithFallback';
import { ImageUploaderField } from './ImageUploaderField';

export interface TeamRegistrationPayload {
  fullName: string;
  rut: string;
  requestedRole: StaffRole;
  commissionPct: number;
  phone: string;
  email: string;
  notes: string;
  photoUrl: string;
}

interface Props {
  onSignIn: () => void;
  onEmailSignIn?: (email: string, password: string) => Promise<void>;
  onEmailRegister?: (input: TeamRegistrationPayload & { password: string }) => Promise<void>;
  onCompleteGoogleProfile?: (input: TeamRegistrationPayload) => Promise<void>;
  onResetPassword?: (email: string) => Promise<string>;
  onClearError?: () => void;
  onOpenPortal?: () => void;
  loading: boolean;
  error: AuthErrorInfo | null;
  // When signed in with Email/Password or non-admin Google waiting for profile/approval:
  signedInEmail?: string | null;
  signedInDisplayName?: string | null;
  signedInPhotoUrl?: string | null;
  pendingAccess?: TeamAccessRequest | null;
  accessLoading?: boolean;
  onSignOut?: () => void;
}

export const LandingAuth: React.FC<Props> = ({
  onSignIn,
  onEmailSignIn,
  onEmailRegister,
  onCompleteGoogleProfile,
  onResetPassword,
  onClearError,
  onOpenPortal,
  loading,
  error,
  signedInEmail,
  signedInDisplayName,
  signedInPhotoUrl,
  pendingAccess,
  accessLoading,
  onSignOut,
}) => {
  const [copied, setCopied] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [rut, setRut] = useState('');
  const [requestedRole, setRequestedRole] = useState<StaffRole>('Vendedor');
  const [commissionPct, setCommissionPct] = useState<number>(0);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [localMsg, setLocalMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [submittingReset, setSubmittingReset] = useState(false);
  const [submittingProfile, setSubmittingProfile] = useState(false);

  // Prefill Google profile details when a non-admin signed in with Google and has no request yet
  useEffect(() => {
    if (signedInEmail && !pendingAccess && !accessLoading) {
      setEmail((prev) => prev || signedInEmail);
      if (signedInDisplayName) {
        setFullName((prev) => prev || signedInDisplayName);
      }
      if (signedInPhotoUrl) {
        setPhotoUrl((prev) => prev || signedInPhotoUrl);
      }
    }
  }, [signedInEmail, signedInDisplayName, signedInPhotoUrl, pendingAccess, accessLoading]);

  const rutCheck = validateRUT(rut);
  const phoneCheck = normalizePhone(phone);

  const switchTab = (next: 'login' | 'register') => {
    setAuthTab(next);
    setLocalMsg(null);
    onClearError?.();
  };

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const validateProfileFields = (emailToValidate: string): string | null => {
    if (fullName.trim().length < 2) {
      return 'Ingresa tu nombre completo.';
    }
    if (!rut.trim() || !rutCheck.valid) {
      return rutCheck.error || 'Ingresa un RUT chileno válido (ej: 12.345.678-9).';
    }
    if (!phone.trim() || !phoneCheck.valid) {
      return 'Ingresa un número de WhatsApp válido (ej: +56 9 1234 5678).';
    }
    if (!emailToValidate.trim() || !emailToValidate.includes('@')) {
      return 'Ingresa un correo electrónico válido.';
    }
    if (notes.trim().length < 3) {
      return 'Completa el campo Especialidad / Notas (ej: Costura, ventas, horarios...).';
    }
    return null;
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);
    onClearError?.();
    if (!email.trim() || !password) {
      setLocalMsg({ type: 'error', text: 'Ingresa tu correo y contraseña.' });
      return;
    }
    if (!onEmailSignIn) return;
    await onEmailSignIn(email.trim(), password);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);
    onClearError?.();
    const profileErr = validateProfileFields(email);
    if (profileErr) {
      setLocalMsg({ type: 'error', text: profileErr });
      return;
    }
    if (password.length < 6) {
      setLocalMsg({ type: 'error', text: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    if (password !== confirmPassword) {
      setLocalMsg({ type: 'error', text: 'Las contraseñas no coinciden.' });
      return;
    }
    if (!onEmailRegister) return;
    await onEmailRegister({
      fullName: fullName.trim(),
      rut: rutCheck.formatted,
      requestedRole,
      commissionPct: Math.min(100, Math.max(0, Number(commissionPct) || 0)),
      phone: phoneCheck.normalized,
      email: email.trim().toLowerCase(),
      notes: notes.trim(),
      photoUrl,
      password,
    });
  };

  const handleCompleteGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);
    onClearError?.();
    const finalEmail = signedInEmail || email;
    const profileErr = validateProfileFields(finalEmail);
    if (profileErr) {
      setLocalMsg({ type: 'error', text: profileErr });
      return;
    }
    if (!onCompleteGoogleProfile) return;
    setSubmittingProfile(true);
    try {
      await onCompleteGoogleProfile({
        fullName: fullName.trim(),
        rut: rutCheck.formatted,
        requestedRole,
        commissionPct: Math.min(100, Math.max(0, Number(commissionPct) || 0)),
        phone: phoneCheck.normalized,
        email: finalEmail.trim().toLowerCase(),
        notes: notes.trim(),
        photoUrl,
      });
    } catch (err) {
      setLocalMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'No pudimos enviar tu solicitud. Intenta de nuevo.',
      });
    } finally {
      setSubmittingProfile(false);
    }
  };

  const handleForgotPassword = async () => {
    setLocalMsg(null);
    if (!email.trim()) {
      setLocalMsg({
        type: 'error',
        text: 'Escribe tu correo arriba para enviarte el enlace de recuperación.',
      });
      return;
    }
    if (!onResetPassword) return;
    setSubmittingReset(true);
    try {
      const msg = await onResetPassword(email.trim());
      setLocalMsg({ type: 'success', text: msg });
    } catch {
      setLocalMsg({
        type: 'error',
        text: 'No pudimos enviar el correo de recuperación. Verifica la dirección.',
      });
    } finally {
      setSubmittingReset(false);
    }
  };

  // Signed-in non-admin gate:
  // 1) Loading access state -> spinner
  // 2) No request doc yet (e.g. first-time Google Sign-In) -> MANDATORY Team Profile Form!
  // 3) Request exists (Pendiente / Rechazado) -> Status card
  if (signedInEmail) {
    const needsProfileForm = !accessLoading && !loading && !pendingAccess && Boolean(onCompleteGoogleProfile);

    if (needsProfileForm) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col">
          <header className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4 border-b border-[#E5E2DC]">
            <span className="font-display text-2xl font-semibold tracking-tight text-[#1F364D]">
              BASTA LU
            </span>
            <div className="flex items-center gap-2">
              {onOpenPortal && (
                <button
                  type="button"
                  onClick={onOpenPortal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Portal Comercial
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#5B616E] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Cerrar sesión
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-lg bg-white border border-[#E5E2DC] rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B5851B]">
                  Paso obligatorio antes de autorizar
                </p>
                <h1 className="font-display text-2xl font-medium text-[#1C1F26]">
                  Completa tu ficha del equipo
                </h1>
                <p className="text-xs text-[#5B616E] leading-relaxed">
                  Tu cuenta <strong>{signedInEmail}</strong> ya está conectada. Completa tus datos para enviar la solicitud al administrador. La fotografía es opcional.
                </p>
              </div>

              {localMsg && (
                <p
                  className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                    localMsg.type === 'success'
                      ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]'
                      : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                  }`}
                >
                  {localMsg.text}
                </p>
              )}

              <form onSubmit={handleCompleteGoogleSubmit} className="space-y-4">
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
                      <p
                        className={`mt-1 flex items-center gap-1 text-[11px] ${
                          rutCheck.valid ? 'text-[#067647]' : 'text-[#B42318]'
                        }`}
                      >
                        {rutCheck.valid ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertCircle className="w-3 h-3" />
                        )}
                        {rutCheck.valid ? 'RUT válido' : rutCheck.error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Rol solicitado *
                    </label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                    >
                      {STAFF_ROLES.filter((r) => r !== 'Administrador').map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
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
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      WhatsApp *
                    </label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+56 9 1234 5678"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                    />
                    {phone.trim() && !phoneCheck.valid && (
                      <p className="mt-1 text-[11px] text-[#B42318]">
                        Incluye código país y 9 dígitos (ej: 56912345678).
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Correo *
                    </label>
                    <input
                      type="email"
                      required
                      readOnly
                      value={signedInEmail}
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-[#F8F7F4] text-[#5B616E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Especialidad / Notas *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Máquinas industriales, sashiko, horarios..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingProfile || loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors disabled:opacity-60"
                >
                  {submittingProfile ? 'Enviando solicitud...' : 'Enviar solicitud al administrador'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </main>
        </div>
      );
    }

    const isRejected = pendingAccess?.status === 'Rechazado';
    const isBusy = Boolean(accessLoading || loading);
    return (
      <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col">
        <header className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4 border-b border-[#E5E2DC]">
          <span className="font-display text-2xl font-semibold tracking-tight text-[#1F364D]">
            BASTA LU
          </span>
          <div className="flex items-center gap-2">
            {onOpenPortal && (
              <button
                type="button"
                onClick={onOpenPortal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Portal Comercial
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#5B616E] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-[#E5E2DC] rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
            <div
              className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
                isBusy
                  ? 'bg-[#F0EDE7] text-[#1F364D]'
                  : isRejected
                  ? 'bg-[#FEF3F2] text-[#B42318]'
                  : 'bg-[#FFFAEB] text-[#B54708]'
              }`}
            >
              {isRejected ? <XCircle className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-medium text-[#1C1F26]">
                {isBusy
                  ? 'Verificando tu acceso...'
                  : isRejected
                  ? 'Solicitud no autorizada'
                  : 'Pendiente de autorización'}
              </h1>
              <p className="text-xs sm:text-sm text-[#5B616E] leading-relaxed">
                {isBusy
                  ? 'Estamos comprobando el estado de tu solicitud con el equipo administrador.'
                  : isRejected
                  ? 'Tu solicitud de ingreso al panel del equipo fue rechazada o revocada. Si crees que es un error, contacta al administrador.'
                  : 'Tu ficha ya fue enviada al administrador. En cuanto autorice tu perfil entrarás automáticamente al panel.'}
              </p>
            </div>

            <div className="bg-[#F8F7F4] border border-[#E5E2DC] rounded-xl p-4 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5B616E]">Cuenta</span>
                <span className="font-medium text-[#1C1F26] truncate">{signedInEmail}</span>
              </div>
              {pendingAccess && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5B616E]">Nombre</span>
                    <span className="font-medium text-[#1C1F26]">{pendingAccess.fullName}</span>
                  </div>
                  {pendingAccess.rut && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5B616E]">RUT</span>
                      <span className="font-mono-num font-medium text-[#1C1F26]">
                        {pendingAccess.rut}
                      </span>
                    </div>
                  )}
                  {pendingAccess.phone && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5B616E]">WhatsApp</span>
                      <span className="font-mono-num font-medium text-[#1C1F26]">
                        {pendingAccess.phone}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5B616E]">Perfil solicitado</span>
                    <span className="font-medium text-[#1F364D]">
                      {pendingAccess.requestedRole}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5B616E]">Estado</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        isRejected
                          ? 'bg-[#FEF3F2] text-[#B42318]'
                          : 'bg-[#FFFAEB] text-[#B54708]'
                      }`}
                    >
                      {pendingAccess.status}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {onOpenPortal && (
                <button
                  type="button"
                  onClick={onOpenPortal}
                  className="flex-1 py-2.5 px-4 text-xs sm:text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C]"
                >
                  Ir al Portal Comercial
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex-1 py-2.5 px-4 text-xs sm:text-sm font-medium text-[#1C1F26] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7]"
                >
                  Usar otra cuenta
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex items-center justify-between gap-4 sm:gap-8 border-b border-[#E5E2DC]">
        <a
          href="#inicio"
          className="font-display text-2xl font-semibold tracking-tight text-[#1F364D] whitespace-nowrap shrink-0"
        >
          BASTA LU
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5B616E]">
          <a href="#frentes" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Frentes
          </a>
          <a href="#taller" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Taller y OT
          </a>
          <a href="#cursos" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Cursos
          </a>
          <a href="#tienda" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Tienda
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {onOpenPortal && (
            <button
              type="button"
              onClick={onOpenPortal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1F364D] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Volver al Portal</span>
              <span className="sm:hidden">Portal</span>
            </button>
          )}
        </div>
      </header>

      <main
        id="inicio"
        className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-12 space-y-12 sm:space-y-16"
      >
        {/* Hero Split with Team Auth Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div
            className={`${
              authTab === 'register' ? 'lg:col-span-6' : 'lg:col-span-5'
            } bg-white border border-[#E5E2DC] rounded-2xl p-6 sm:p-7 shadow-xs space-y-5 transition-all`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B5851B] mb-1">
                Acceso exclusivo equipo de trabajo
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1F26] leading-tight">
                Panel de gestión BASTA LU
              </h1>
              <p className="text-xs text-[#5B616E] mt-1.5 leading-relaxed">
                Ingresa con tu correo y contraseña o solicita tu registro completando tu ficha. El administrador aprueba el ingreso antes del primer acceso.
              </p>
            </div>

            {/* Error Banners */}
            {error && error.code === 'auth/unauthorized-domain' ? (
              <div className="text-xs bg-[#FEF3F2] border border-[#FECDCA] text-[#7A271A] rounded-xl p-3.5 space-y-2.5">
                <p className="font-semibold text-[#B42318]">
                  Falta autorizar este dominio en Firebase
                </p>
                <p className="leading-relaxed">
                  Agrega este dominio en <span className="font-mono font-medium">{FIREBASE_PROJECT_ID}</span>:
                </p>
                {error.domain && (
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#FECDCA] rounded-lg px-2.5 py-1.5">
                    <code className="font-mono text-[11px] text-[#1C1F26] truncate">
                      {error.domain}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyDomain(error.domain || '')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1F364D] text-white text-[10px] font-medium shrink-0"
                    >
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                )}
                <a
                  href={FIREBASE_AUTH_SETTINGS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#1F364D] hover:underline"
                >
                  Abrir Authorized domains en Firebase Console
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : error && error.code === 'auth/operation-not-allowed' ? (
              <div className="text-xs bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] rounded-xl p-3.5 space-y-2">
                <p className="font-semibold">
                  Activa &ldquo;Correo/Contraseña&rdquo; en Firebase Console
                </p>
                <p className="leading-relaxed">
                  Para permitir cuentas con correo y clave del equipo, activa el proveedor <strong>Email/Password</strong> en Authentication → Sign-in method.
                </p>
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1F364D] hover:underline"
                >
                  Activar Correo/Contraseña en Firebase Console
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : error ? (
              <div className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5 space-y-2">
                <p>{error.message}</p>
                {(error.code === 'auth/email-already-in-use' ||
                  error.code === 'auth/invalid-credential' ||
                  error.code === 'auth/wrong-password') && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {error.code === 'auth/email-already-in-use' && (
                      <button
                        type="button"
                        onClick={() => switchTab('login')}
                        className="px-2.5 py-1 rounded bg-white border border-[#FECDCA] text-[#1F364D] font-semibold hover:bg-[#F8F7F4]"
                      >
                        Ir a Ingresar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClearError?.();
                        onSignIn();
                      }}
                      className="px-2.5 py-1 rounded bg-[#1F364D] text-white font-semibold hover:bg-[#172A3C]"
                    >
                      Entrar con Google
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {localMsg && (
              <p
                className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                  localMsg.type === 'success'
                    ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]'
                    : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                }`}
              >
                {localMsg.text}
              </p>
            )}

            {/* Tabs: Ingresar / Solicitar cuenta */}
            <div className="grid grid-cols-2 p-1 bg-[#F0EDE7] rounded-lg border border-[#E5E2DC]">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  authTab === 'login'
                    ? 'bg-white text-[#1F364D] shadow-xs'
                    : 'text-[#5B616E] hover:text-[#1C1F26]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => switchTab('register')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  authTab === 'register'
                    ? 'bg-white text-[#1F364D] shadow-xs'
                    : 'text-[#5B616E] hover:text-[#1C1F26]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Solicitar cuenta
              </button>
            </div>

            {authTab === 'login' ? (
              <form onSubmit={handleEmailLoginSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8C92A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu-correo@ejemplo.cl"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#5B616E]">Contraseña</label>
                    <button
                      type="button"
                      disabled={submittingReset}
                      onClick={() => void handleForgotPassword()}
                      className="text-[11px] font-medium text-[#1F364D] hover:underline disabled:opacity-50"
                    >
                      {submittingReset ? 'Enviando...' : '¿Olvidaste tu clave?'}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3 pr-10 py-2.5 text-sm border border-[#E5E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8C92A0] hover:text-[#1C1F26]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors disabled:opacity-60"
                >
                  {loading ? 'Ingresando...' : 'Ingresar al panel'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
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
                      <p
                        className={`mt-1 flex items-center gap-1 text-[11px] ${
                          rutCheck.valid ? 'text-[#067647]' : 'text-[#B42318]'
                        }`}
                      >
                        {rutCheck.valid ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertCircle className="w-3 h-3" />
                        )}
                        {rutCheck.valid ? 'RUT válido' : rutCheck.error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Rol solicitado *
                    </label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg bg-white"
                    >
                      {STAFF_ROLES.filter((r) => r !== 'Administrador').map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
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
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      WhatsApp *
                    </label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+56 9 1234 5678"
                      className="w-full px-3 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg"
                    />
                    {phone.trim() && !phoneCheck.valid && (
                      <p className="mt-1 text-[11px] text-[#B42318]">
                        Ej: +56 9 1234 5678 (9 dígitos).
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Correo electrónico *
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="equipo@bastalu.cl"
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B616E] mb-1">
                    Especialidad / Notas *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Máquinas industriales, sashiko, horarios..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Contraseña *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mín. 6 caracteres"
                        className="w-full pl-3 pr-9 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#8C92A0]"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B616E] mb-1">
                      Repetir clave *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirmar"
                      className="w-full px-3 py-2 text-sm border border-[#E5E2DC] rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors disabled:opacity-60"
                >
                  {loading ? 'Enviando solicitud...' : 'Solicitar registro y autorización'}
                </button>
                <p className="text-[11px] text-[#5B616E] flex items-start gap-1.5 leading-snug">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#067647] shrink-0 mt-0.5" />
                  Tu cuenta quedará pendiente hasta que el administrador autorice tu perfil.
                </p>
              </form>
            )}

            <div className="relative py-1">
              <div className="border-t border-[#E5E2DC]" />
              <span className="absolute left-1/2 -translate-x-1/2 -top-1.5 bg-white px-2 text-[11px] text-[#8C92A0]">
                o acceso rápido con Google
              </span>
            </div>

            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1F364D] bg-[#F8F7F4] border border-[#E5E2DC] rounded-lg hover:bg-[#F0EDE7] transition-colors disabled:opacity-60"
            >
              Continuar con Google
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className={`${authTab === 'register' ? 'lg:col-span-6' : 'lg:col-span-7'} space-y-5`}>
            <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-[#F0EDE7] h-[280px] sm:h-[340px] lg:h-[420px]">
              <ImageWithFallback
                src={ASSETS.hero}
                alt="Taller de costura y reparación BASTA LU con luz natural, máquina doméstica y telas de lino e índigo"
                className="w-full h-full object-cover"
                fallbackLabel="Taller BASTA LU"
              />
            </div>
            <div className="px-1">
              <p className="text-xs font-medium text-[#B5851B] mb-1">
                BastaLU SpA · RUT 78.492.952-3 · Esmeralda 467, Local C, La Unión
              </p>
              <p className="text-[11px] text-[#5B616E] mb-2">
                10:00 a 18:00 hrs (horario continuado) · +56 9 8595 9652 · Contacto.bastalu@gmail.com
              </p>
              <p className="text-sm text-[#5B616E] leading-relaxed max-w-[60ch]">
                Reemplaza la planilla de cálculo por un sistema ordenado para gestionar órdenes de trabajo, clientes sin duplicados, valores con costos reales, cursos y venta de telas y ropa reciclada.
              </p>
            </div>
          </div>
        </section>

        {/* Full-width 3 Fronts Strip */}
        <section id="frentes" className="border-t border-[#E5E2DC] pt-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1F26]">
                Una operación en tres frentes
              </h2>
              <p className="text-sm text-[#5B616E] mt-1.5">
                Todo conectado en la nube con cálculo de márgenes, alertas de entrega y WhatsApp en 1 clic.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article id="taller" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.cursoUpcycling}
                  alt="Reparación visible y upcycling en jeans vintage"
                  className="w-full h-full object-cover"
                  fallbackLabel="Taller y Reparación"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">01 · Taller y Reparación</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Órdenes de trabajo y CRM
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Clientes sin duplicados, prendas dinámicas con opción por cotizar, costos por servicio, alertas de fechas y 3 plantillas de WhatsApp.
                </p>
              </div>
            </article>

            <article id="cursos" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.cursoBasico}
                  alt="Clase de costura básica en máquina doméstica sobre mesa de madera"
                  className="w-full h-full object-cover"
                  fallbackLabel="Cursos de Costura"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">02 · Cursos de Costura</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Cupos, abonos y talleres
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Control de sesiones, alumnas inscritas, costo de materiales, saldos pendientes y aviso directo por WhatsApp.
                </p>
              </div>
            </article>

            <article id="tienda" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.tiendaReciclada}
                  alt="Chaqueta patchwork reciclada de mezclilla y lino"
                  className="w-full h-full object-cover"
                  fallbackLabel="Tienda y Ropa Reciclada"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">03 · Tienda y Reciclaje</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Telas, accesorios y upcycling
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Inventario por metro o pieza única, costo versus precio de venta y registro rápido con descuento de stock.
                </p>
              </div>
            </article>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 border-t border-[#E5E2DC] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B616E]">
        <div className="flex items-center gap-2">
          <Scissors className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>BASTA LU · Cuando la reparación toma sentido</span>
        </div>
        <span>Gestión persistente en la nube con acceso autorizado</span>
      </footer>
    </div>
  );
};
