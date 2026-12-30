import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Folder,
  FolderPlus,
  HardDrive,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Unlink,
} from 'lucide-react';
import {
  createDriveFolder,
  DriveAuthSnapshot,
  DriveFolderSummary,
  getDriveAuthSnapshot,
  getDriveFolderMetadata,
  googleDriveLogout,
  googleDriveSignIn,
  listDriveFolders,
  sanitizeDriveExternalUrl,
  subscribeDriveAuth,
} from '../lib/googleDrive';
import { GoogleDriveProjectConfig, UserRole } from '../types';
import { formatDateTimeBR } from '../utils/format';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ClassificadosDriveCardProps {
  activeRole: UserRole;
  advertiserLabel: string;
  driveConfig?: GoogleDriveProjectConfig;
  canEdit: boolean;
  onUpdateDriveConfig: (config: GoogleDriveProjectConfig | undefined) => void;
  sectionId?: string;
  title?: string;
  subtitle?: string;
  defaultFolderPrefix?: string;
  scopeLabel?: string;
  emptyHint?: string;
  createFolderLabel?: string;
  folderHintLabel?: string;
}

export const ClassificadosDriveCard: React.FC<ClassificadosDriveCardProps> = ({
  activeRole,
  advertiserLabel,
  driveConfig,
  canEdit,
  onUpdateDriveConfig,
  sectionId = 'sec-classif-drive',
  title = 'Meu Google Drive dos Classificados (Independente de Obras e Fornecedores)',
  subtitle = 'Cada anunciante vincula sua própria pasta para fotos e vídeos de terrenos, reformas, construções, serviços e portfólios',
  defaultFolderPrefix = 'MaisObra Classificados',
  scopeLabel = 'catálogo de Classificados',
  emptyHint = 'Ative a publicação nos Classificados (Gestor Prata+ ou Plano Anunciante Classificados) para vincular seu próprio Google Drive e armazenar fotos e vídeos dos seus anúncios.',
  createFolderLabel = 'Criar nova pasta para Classificados',
  folderHintLabel = 'Entre com sua conta Google pessoal ou empresarial para escolher a pasta exclusiva dos seus anúncios de Classificados.',
}) => {
  const [authSnap, setAuthSnap] = useState<DriveAuthSnapshot>(getDriveAuthSnapshot);
  const [signingIn, setSigningIn] = useState(false);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folders, setFolders] = useState<DriveFolderSummary[]>([]);
  const [foldersLoaded, setFoldersLoaded] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newFolderName, setNewFolderName] = useState(
    `${defaultFolderPrefix} - ${advertiserLabel || 'Anunciante'}`
  );
  const [folderUrlInput, setFolderUrlInput] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [showPicker, setShowPicker] = useState(!driveConfig?.enabled);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    return subscribeDriveAuth(setAuthSnap);
  }, []);

  useEffect(() => {
    setShowPicker(!driveConfig?.enabled);
  }, [driveConfig?.enabled]);

  const loadFolders = async (query = searchTerm) => {
    if (!authSnap.accessToken) return;
    setLoadingFolders(true);
    setErrorMsg(null);
    try {
      const list = await listDriveFolders(query);
      setFolders(list);
      setFoldersLoaded(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar pastas do Google Drive.');
    } finally {
      setLoadingFolders(false);
    }
  };

  useEffect(() => {
    if (canEdit && showPicker && authSnap.accessToken && !foldersLoaded) {
      void loadFolders('');
    }
  }, [canEdit, showPicker, authSnap.accessToken, foldersLoaded]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await googleDriveSignIn();
      setFoldersLoaded(false);
      setSuccessMsg(`Conta Google conectada: ${res.user.email || 'Conectada'}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login Google. Verifique se pop-ups estão liberados.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await googleDriveLogout();
    setFolders([]);
    setFoldersLoaded(false);
    setSuccessMsg(null);
  };

  const applyFolder = (folder: DriveFolderSummary) => {
    onUpdateDriveConfig({
      enabled: true,
      folderId: folder.id,
      folderName: folder.name,
      folderUrl: folder.webViewLink,
      accountEmail: authSnap.userEmail || driveConfig?.accountEmail || '',
      accountUid: authSnap.userUid || undefined,
      linkedByUserKey: advertiserLabel || activeRole,
      linkedByRole: activeRole,
      linkedAt: new Date().toISOString(),
    });
    setShowPicker(false);
    setFolderUrlInput('');
    setSuccessMsg(`Pasta "${folder.name}" vinculada exclusivamente ao seu ${scopeLabel}.`);
    setErrorMsg(null);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const created = await createDriveFolder(name);
      applyFolder(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar pasta no Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLinkByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = folderUrlInput.trim();
    if (!raw) return;
    const match = raw.match(/folders\/([a-zA-Z0-9_-]+)/) || raw.match(/^([a-zA-Z0-9_-]{12,})$/);
    const folderId = match?.[1];
    if (!folderId) {
      setErrorMsg('Cole um link válido de pasta do Google Drive (contendo /folders/...).');
      return;
    }
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const meta = await getDriveFolderMetadata(folderId);
      applyFolder(meta);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível validar esta pasta no Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const safeFolderUrl = driveConfig?.folderUrl
    ? sanitizeDriveExternalUrl(driveConfig.folderUrl)
    : null;

  return (
    <section
      id={sectionId}
      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
            <HardDrive className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-900">{title}</h2>
            <p className="text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {driveConfig?.enabled ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3 w-3" />
              Drive Vinculado
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              Não vinculado
            </span>
          )}
          {canEdit && driveConfig?.enabled && (
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {showPicker ? 'Ocultar' : 'Alterar Pasta'}
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {driveConfig?.enabled && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs">
            <div className="min-w-0 space-y-0.5">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-950 truncate">
                <Folder className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                {driveConfig.folderName}
              </p>
              <p className="text-[11px] text-emerald-800">
                {driveConfig.accountEmail ? `Conta: ${driveConfig.accountEmail} · ` : ''}
                {driveConfig.linkedAt ? `Vinculado em ${formatDateTimeBR(driveConfig.linkedAt)}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {safeFolderUrl && (
                <a
                  href={safeFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <ExternalLink className="h-3 w-3" />
                  Abrir Pasta
                </a>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateDriveConfig(undefined);
                    setShowPicker(true);
                    setSuccessMsg(`Google Drive desvinculado do seu ${scopeLabel}.`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                >
                  <Unlink className="h-3 w-3" />
                  Desvincular
                </button>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {successMsg}
          </div>
        )}

        {!canEdit && !driveConfig?.enabled && (
          <p className="text-xs text-slate-500">{emptyHint}</p>
        )}

        {canEdit && showPicker && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-xs text-slate-600">
                {authSnap.accessToken ? (
                  <>
                    Conectado como{' '}
                    <strong className="text-slate-900">{authSnap.userEmail || 'Conta Google'}</strong>
                  </>
                ) : (
                  folderHintLabel
                )}
              </div>
              {authSnap.accessToken ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadFolders(searchTerm)}
                    disabled={loadingFolders}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingFolders ? 'animate-spin' : ''}`} />
                    Atualizar Pastas
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <LogOut className="h-3 w-3" />
                    Sair
                  </button>
                </div>
              ) : (
                <GoogleSignInButton
                  compact
                  loading={signingIn}
                  onClick={() => void handleSignIn()}
                  label="Conectar Google Drive"
                />
              )}
            </div>

            {authSnap.accessToken && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Create new folder */}
                <form
                  onSubmit={handleCreateFolder}
                  className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                >
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <FolderPlus className="h-3.5 w-3.5 text-blue-700" />
                    {createFolderLabel}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !newFolderName.trim()}
                      className="shrink-0 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Criar'}
                    </button>
                  </div>
                </form>

                {/* Link by URL */}
                <form
                  onSubmit={handleLinkByUrl}
                  className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                >
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Link2 className="h-3.5 w-3.5 text-blue-700" />
                    Ou colar link/ID de uma pasta existente
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={folderUrlInput}
                      onChange={(e) => setFolderUrlInput(e.target.value)}
                      placeholder="https://drive.google.com/drive/folders/..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !folderUrlInput.trim()}
                      className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Vincular
                    </button>
                  </div>
                </form>
              </div>
            )}

            {authSnap.accessToken && (
              <div className="space-y-2">
                <div className="relative max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void loadFolders(searchTerm);
                      }
                    }}
                    placeholder="Buscar pasta no seu Google Drive..."
                    className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {loadingFolders ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                    Carregando pastas...
                  </div>
                ) : folders.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-48 overflow-y-auto">
                    {folders.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => applyFolder(f)}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-blue-400 hover:bg-blue-50/40 transition-colors"
                      >
                        <Folder className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                        <span className="truncate font-medium text-slate-800">{f.name}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  foldersLoaded && (
                    <p className="text-[11px] text-slate-500">
                      Nenhuma pasta encontrada. Crie uma nova pasta acima para o seu {scopeLabel}.
                    </p>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
