import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Por favor revisa la configuración de Firebase (cliente offline).');
    }
  }
}

export function parseFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    const inner = String(parsed.error || '');
    if (inner.includes('Missing or insufficient permissions') || inner.includes('PERMISSION_DENIED')) {
      if (parsed.authInfo?.emailVerified === false) {
        return 'Tu correo no figura como verificado en la sesión actual. Cierra sesión y vuelve a entrar con Google.';
      }
      return 'Permiso denegado por la base de datos. Revisa que tu sesión siga activa e inténtalo de nuevo.';
    }
    if (inner.includes('offline') || inner.includes('unavailable')) {
      return 'Sin conexión a la base de datos. Revisa tu internet e inténtalo nuevamente.';
    }
    if (inner.includes('Quota exceeded')) {
      return 'Se alcanzó la cuota diaria gratuita de Firestore.';
    }
    return inner || 'No se pudo completar la operación.';
  } catch {
    return raw || 'No se pudo completar la operación.';
  }
}

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

export const ADMIN_EMAILS = [
  'montielmarquezjoseeduardo@gmail.com',
  'montielmarquez@gmail.com',
  'kathyforever329@gmail.com',
] as const;

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_EMAILS.some((e) => e.toLowerCase() === normalized);
}

/**
 * Validates user-configurable external URLs (Mercado Pago, Instagram, Linktree)
 * strictly allowing http:// and https:// schemes to prevent javascript:/data: injection.
 */
export function sanitizeSafeExternalUrl(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export interface AuthErrorInfo {
  code: string;
  message: string;
  domain?: string;
}

export function parseFriendlyAuthError(err: unknown): AuthErrorInfo {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';

  if (
    rawCode === 'auth/unauthorized-domain' ||
    rawMessage.includes('auth/unauthorized-domain')
  ) {
    return {
      code: 'auth/unauthorized-domain',
      domain: hostname,
      message: `El dominio "${hostname || 'actual'}" aún no está autorizado en Firebase Authentication.`,
    };
  }
  if (rawCode === 'auth/operation-not-allowed') {
    return {
      code: rawCode,
      message: 'El método de acceso Correo/Contraseña aún no está habilitado en Firebase Console.',
    };
  }
  if (
    rawCode === 'auth/invalid-credential' ||
    rawCode === 'auth/wrong-password' ||
    rawCode === 'auth/user-not-found'
  ) {
    return {
      code: rawCode,
      message:
        'Correo o contraseña incorrectos. Si antes entraste con Google, usa el botón "Continuar con Google" abajo o pulsa "¿Olvidaste tu clave?" para crear una contraseña.',
    };
  }
  if (rawCode === 'auth/email-already-in-use') {
    return {
      code: rawCode,
      message:
        'Este correo ya tiene una cuenta creada. Si te registraste con Google, usa "Continuar con Google". Si usaste clave, cambia a "Ingresar" (o usa "¿Olvidaste tu clave?").',
    };
  }
  if (rawCode === 'auth/weak-password') {
    return {
      code: rawCode,
      message: 'La contraseña debe tener al menos 6 caracteres.',
    };
  }
  if (rawCode === 'auth/invalid-email') {
    return {
      code: rawCode,
      message: 'Ingresa un correo electrónico válido.',
    };
  }
  if (rawCode === 'auth/too-many-requests') {
    return {
      code: rawCode,
      message: 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.',
    };
  }
  if (rawCode === 'auth/popup-blocked') {
    return {
      code: rawCode,
      message: 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.',
    };
  }
  if (rawCode === 'auth/popup-closed-by-user' || rawCode === 'auth/cancelled-popup-request') {
    return {
      code: rawCode,
      message: 'Se cerró la ventana de acceso antes de completar el inicio de sesión.',
    };
  }
  if (rawCode === 'auth/network-request-failed') {
    return {
      code: rawCode,
      message: 'Error de red al conectar con Google/Firebase. Verifica tu conexión a internet e inténtalo de nuevo.',
    };
  }
  return {
    code: rawCode || 'auth/unknown',
    message: rawMessage || 'No se pudo iniciar sesión. Inténtalo nuevamente.',
  };
}

void testConnection();
