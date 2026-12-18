import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive'] as const;

export const DRIVE_REF_PREFIX = 'gdrive:';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

export interface DriveAuthSnapshot {
  isCheckingAuth: boolean;
  needsAuth: boolean;
  userEmail: string | null;
  userName: string | null;
  userUid: string | null;
  accessToken: string | null;
}

export interface DriveFolderSummary {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

export interface DriveUploadResult {
  fileId: string;
  refUrl: string;
  name: string;
  mimeType: string;
  webViewLink: string;
}

export class DriveAuthRequiredError extends Error {
  constructor(message = 'Conecte sua conta Google para acessar o Google Drive desta obra.') {
    super(message);
    this.name = 'DriveAuthRequiredError';
  }
}

// Strict in-memory token and blob caches only (NEVER persisted to localStorage or sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;
let isCheckingAuth = true;
let authListenerInitialized = false;

const blobUrlCache = new Map<string, string>();
const inflightBlobFetches = new Map<string, Promise<string>>();
const listeners = new Set<(snap: DriveAuthSnapshot) => void>();

function revokeCachedBlobUrls() {
  blobUrlCache.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke failures
    }
  });
  blobUrlCache.clear();
  inflightBlobFetches.clear();
}

export function getDriveAuthSnapshot(): DriveAuthSnapshot {
  return {
    isCheckingAuth,
    needsAuth: !cachedAccessToken,
    userEmail: cachedUser?.email ?? null,
    userName: cachedUser?.displayName ?? null,
    userUid: cachedUser?.uid ?? null,
    accessToken: cachedAccessToken,
  };
}

function notifyListeners() {
  const snap = getDriveAuthSnapshot();
  listeners.forEach((cb) => cb(snap));
}

export function ensureDriveAuthListener(): () => void {
  if (!authListenerInitialized) {
    authListenerInitialized = true;
    onAuthStateChanged(auth, (user: User | null) => {
      if (user) {
        cachedUser = user;
        if (!cachedAccessToken && !isSigningIn) {
          cachedAccessToken = null;
        }
      } else {
        cachedUser = null;
        cachedAccessToken = null;
        revokeCachedBlobUrls();
      }
      isCheckingAuth = false;
      notifyListeners();
    });
  }
  return () => {};
}

export function subscribeDriveAuth(listener: (snap: DriveAuthSnapshot) => void): () => void {
  ensureDriveAuthListener();
  listeners.add(listener);
  listener(getDriveAuthSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearDriveTokenOnUnauthorized() {
  cachedAccessToken = null;
  revokeCachedBlobUrls();
  notifyListeners();
}

export async function googleDriveSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  ensureDriveAuthListener();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter a permissão temporária do Google Drive.');
    }
    if (cachedUser?.uid && result.user.uid !== cachedUser.uid) {
      revokeCachedBlobUrls();
    }
    cachedUser = result.user;
    cachedAccessToken = credential.accessToken;
    isCheckingAuth = false;
    notifyListeners();
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleDriveLogout(): Promise<void> {
  await auth.signOut();
  cachedUser = null;
  cachedAccessToken = null;
  revokeCachedBlobUrls();
  isCheckingAuth = false;
  notifyListeners();
}

export function isDrivePhotoRef(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    trimmed.startsWith(DRIVE_REF_PREFIX) ||
    /^https:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+/i.test(trimmed) ||
    /^https:\/\/drive\.google\.com\/uc\?id=[a-zA-Z0-9_-]+/i.test(trimmed)
  );
}

export function extractDriveFileId(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (trimmed.startsWith(DRIVE_REF_PREFIX)) {
    const id = trimmed.slice(DRIVE_REF_PREFIX.length).trim();
    return /^[a-zA-Z0-9_-]{8,}$/.test(id) ? id : null;
  }
  const pathMatch = trimmed.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (pathMatch?.[1]) return pathMatch[1];
  const ucMatch = trimmed.match(/^https:\/\/drive\.google\.com\/uc\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i);
  if (ucMatch?.[1]) return ucMatch[1];
  return null;
}

export function buildDrivePhotoRef(fileId: string): string {
  return `${DRIVE_REF_PREFIX}${fileId.trim()}`;
}

export function buildDriveFileViewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId.trim())}/view`;
}

export function buildDriveFolderViewUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId.trim())}`;
}

export function sanitizeDriveExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com')
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function parseDriveFolderIdInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{8,})/);
  if (urlMatch?.[1]) return urlMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{8,})/);
  if (idParamMatch?.[1]) return idParamMatch[1];
  if (/^[a-zA-Z0-9_-]{8,}$/.test(trimmed)) return trimmed;
  return null;
}

export function rejectEmbeddedPhotoDataUri(val?: string | null): string {
  if (!val) return '';
  const trimmed = val.trim();
  return /^data:image\//i.test(trimmed) ? '' : trimmed;
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = cachedAccessToken;
  if (!token) {
    throw new DriveAuthRequiredError();
  }
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearDriveTokenOnUnauthorized();
    throw new DriveAuthRequiredError('Sessão do Google Drive expirada. Entre novamente com o Google.');
  }
  return res;
}

export async function listDriveFolders(searchTerm = ''): Promise<DriveFolderSummary[]> {
  const cleanSearch = searchTerm.replace(/['\\]/g, '').trim();
  const qParts = [
    "mimeType = 'application/vnd.google-apps.folder'",
    'trashed = false',
  ];
  if (cleanSearch) {
    qParts.push(`name contains '${cleanSearch}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,webViewLink,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '40',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao listar pastas do Google Drive (${res.status}): ${errText}`);
  }
  const json = (await res.json()) as { files?: Array<Record<string, unknown>> };
  return (json.files || []).map((f) => {
    const id = String(f.id || '');
    return {
      id,
      name: String(f.name || 'Pasta sem nome'),
      webViewLink: sanitizeDriveExternalUrl(String(f.webViewLink || '')) || buildDriveFolderViewUrl(id),
      modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : undefined,
    };
  });
}

export async function getDriveFolderMetadata(folderIdOrUrl: string): Promise<DriveFolderSummary> {
  const folderId = parseDriveFolderIdInput(folderIdOrUrl);
  if (!folderId) {
    throw new Error('Informe um link ou ID válido de pasta do Google Drive.');
  }
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,trashed',
    supportsAllDrives: 'true',
  });
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?${params.toString()}`
  );
  if (!res.ok) {
    throw new Error(
      res.status === 404 || res.status === 403
        ? 'Pasta não encontrada ou sem permissão na conta Google conectada.'
        : `Não foi possível validar a pasta (${res.status}).`
    );
  }
  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
    trashed?: boolean;
  };
  if (data.trashed) {
    throw new Error('Esta pasta está na lixeira do Google Drive.');
  }
  if (data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('O link/ID informado não pertence a uma pasta do Google Drive.');
  }
  const id = String(data.id || folderId);
  return {
    id,
    name: String(data.name || 'Pasta do Projeto'),
    webViewLink: sanitizeDriveExternalUrl(data.webViewLink) || buildDriveFolderViewUrl(id),
  };
}

export async function createDriveFolder(folderName: string): Promise<DriveFolderSummary> {
  const cleanName = folderName.trim() || 'Obra MaisObra';
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: cleanName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Não foi possível criar a pasta no Google Drive (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { id?: string; name?: string; webViewLink?: string };
  const id = String(data.id || '');
  return {
    id,
    name: String(data.name || cleanName),
    webViewLink: sanitizeDriveExternalUrl(data.webViewLink) || buildDriveFolderViewUrl(id),
  };
}

async function optimizeImageBlobForUpload(file: File, maxDimension = 1800, quality = 0.86): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return {
      blob: file,
      mimeType: file.type || 'application/octet-stream',
      fileName: file.name,
    };
  }
  try {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Falha ao processar imagem'));
        image.src = bitmapUrl;
      });
      const maxSide = Math.max(img.width, img.height);
      if (maxSide <= maxDimension && file.size <= 3_500_000) {
        return {
          blob: file,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
        };
      }
      const scale = Math.min(1, maxDimension / Math.max(1, maxSide));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { blob: file, mimeType: file.type || 'image/jpeg', fileName: file.name };
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outputType, quality)
      );
      if (!compressed) {
        return { blob: file, mimeType: file.type || 'image/jpeg', fileName: file.name };
      }
      return {
        blob: compressed,
        mimeType: outputType,
        fileName: file.name,
      };
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      fileName: file.name,
    };
  }
}

export async function uploadPhotoToProjectDrive(params: {
  file: File;
  folderId: string;
  fileName?: string;
  description?: string;
}): Promise<DriveUploadResult> {
  const { file, folderId, fileName, description } = params;
  if (!folderId) {
    throw new Error('Pasta do Google Drive não vinculada a esta obra.');
  }

  const prepared = await optimizeImageBlobForUpload(file);
  const metadata = {
    name: (fileName || prepared.fileName || `foto-${Date.now()}.jpg`).trim(),
    parents: [folderId],
    ...(description ? { description } : {}),
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', prepared.blob, metadata.name);

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      body: form,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      res.status === 403 || res.status === 404
        ? 'Sem permissão para enviar arquivos para a pasta vinculada. Verifique se você entrou com a conta Google correta.'
        : `Falha ao enviar foto para o Google Drive (${res.status}): ${errText}`
    );
  }

  const uploaded = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
  };
  const fileId = String(uploaded.id || '');
  if (!fileId) {
    throw new Error('O Google Drive não retornou o identificador da foto.');
  }
  return {
    fileId,
    refUrl: buildDrivePhotoRef(fileId),
    name: String(uploaded.name || metadata.name),
    mimeType: String(uploaded.mimeType || prepared.mimeType),
    webViewLink: sanitizeDriveExternalUrl(uploaded.webViewLink) || buildDriveFileViewUrl(fileId),
  };
}

export async function fetchDriveImageBlobUrl(fileId: string): Promise<string> {
  const existing = blobUrlCache.get(fileId);
  if (existing) return existing;

  const inflight = inflightBlobFetches.get(fileId);
  if (inflight) return inflight;

  const task = (async () => {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
    );
    if (!res.ok) {
      throw new Error(`Erro ao carregar foto do Google Drive (${res.status}).`);
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    blobUrlCache.set(fileId, objUrl);
    return objUrl;
  })();

  inflightBlobFetches.set(fileId, task);
  try {
    return await task;
  } finally {
    inflightBlobFetches.delete(fileId);
  }
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  if (!fileId) return;
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Erro ao remover arquivo do Google Drive (${res.status}): ${errText}`);
  }
  const cached = blobUrlCache.get(fileId);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // ignore
    }
    blobUrlCache.delete(fileId);
  }
}
