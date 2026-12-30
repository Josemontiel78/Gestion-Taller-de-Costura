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

void testConnection();
