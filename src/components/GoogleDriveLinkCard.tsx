import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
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
  ShieldCheck,
  Unlink,
  X,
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
import { GoogleDriveProjectConfig, ObraProject, UserRole } from '../types';
import { formatDateTimeBR } from '../utils/format';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveLinkCardProps {
  project: ObraProject;
  activeRole: UserRole;
  gestorUsername?: string;
  sectionId?: string;
  compact?: boolean;
  onUpdateDriveConfig: (config: GoogleDriveProjectConfig | undefined) => void;
}

type PendingAction =
  | { type: 'unlink' }
  | { type: 'replace'; folder: DriveFolderSummary };

export const GoogleDriveLinkCard: React.FC<GoogleDriveLinkCardProps> = ({
  project,
  activeRole,
  gestorUsername = 'gestor',
  sectionId,
  compact = false,
  onUpdateDriveConfig,
}) => {
  const isGestor = activeRole === 'gestor';
  const currentConfig = project.googleDriveConfig;

  const [authSnap, setAuthSnap] = useState<DriveAuthSnapshot>(getDriveAuthSnapshot);
  const [signingIn, setSigningIn] = useState(false);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folders, setFolders] = useState<DriveFolderSummary[]>([]);
  const [foldersLoaded, setFoldersLoaded] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newFolderName, setNewFolderName] = useState(`MaisObra - ${project.nome}`);
  const [folderUrlInput, setFolderUrlInput] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(!currentConfig?.enabled);
  const [pendingConfirm, setPendingConfirm] = useState<PendingAction | null>(null);

  useEffect(() => {
    return subscribeDriveAuth(setAuthSnap);
  }, []);

  useEffect(() => {
    setNewFolderName(`MaisObra - ${project.nome}`);
    setShowPicker(!project.googleDriveConfig?.enabled);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [project.id, project.nome, project.googleDriveConfig?.enabled]);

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
    if (isGestor && showPicker && authSnap.accessToken && !foldersLoaded) {
      void loadFolders('');
    }
  }, [isGestor, showPicker, authSnap.accessToken, foldersLoaded]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await googleDriveSignIn();
      setFoldersLoaded(false);
      if (isGestor && showPicker) {
        setLoadingFolders(true);
        try {
          const list = await listDriveFolders(searchTerm);
          setFolders(list);
          setFoldersLoaded(true);
        } catch {
          // ignore initial folder fetch error
        } finally {
          setLoadingFolders(false);
        }
      }
      setSuccessMsg(`Conta Google conectada: ${res.user.email || 'Conectada'}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login com o Google. Verifique se pop-ups estão liberados.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleDriveLogout();
    setFolders([]);
    setFoldersLoaded(false);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const applyLinkedFolder = (folder: DriveFolderSummary) => {
    const email = authSnap.userEmail || currentConfig?.accountEmail || '';
    onUpdateDriveConfig({
      enabled: true,
      folderId: folder.id,
      folderName: folder.name,
      folderUrl: folder.webViewLink,
      accountEmail: email,
      accountUid: authSnap.userUid || undefined,
      linkedByUserKey: gestorUsername,
      linkedByRole: activeRole,
      linkedAt: new Date().toISOString(),
    });
    setShowPicker(false);
    setFolderUrlInput('');
    setSuccessMsg(`Pasta "${folder.name}" vinculada exclusivamente à obra ${project.nome}.`);
    setErrorMsg(null);
  };

  const requestSelectFolder = (folder: DriveFolderSummary) => {
    if (currentConfig?.enabled && currentConfig.folderId !== folder.id) {
      setPendingConfirm({ type: 'replace', folder });
      return;
    }
    applyLinkedFolder(folder);
  };

  const handleCreateFolderAndLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSnap.accessToken) {
      setErrorMsg('Entre com sua conta Google antes de criar a pasta no Drive.');
      return;
    }
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createDriveFolder(newFolderName.trim() || `MaisObra - ${project.nome}`);
      requestSelectFolder(created);
      setFolders((prev) => [created, ...prev]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar pasta no Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLinkByUrlOrId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authSnap.accessToken) {
      setErrorMsg('Entre com sua conta Google para validar a pasta do Drive.');
      return;
    }
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const folder = await getDriveFolderMetadata(folderUrlInput);
      requestSelectFolder(folder);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível vincular a pasta informada.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmPending = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.type === 'unlink') {
      onUpdateDriveConfig(undefined);
      setShowPicker(true);
      setSuccessMsg('Vinculação do Google Drive removida desta obra.');
    } else if (pendingConfirm.type === 'replace') {
      applyLinkedFolder(pendingConfirm.folder);
    }
    setPendingConfirm(null);
  };

  const safeFolderUrl = sanitizeDriveExternalUrl(currentConfig?.folderUrl);
  const emailMismatch =
    Boolean(currentConfig?.enabled) &&
    Boolean(currentConfig?.accountEmail) &&
    Boolean(authSnap.userEmail) &&
    currentConfig!.accountEmail.toLowerCase() !== authSnap.userEmail!.toLowerCase();

  return (
    <section
      id={sectionId}
      className={`rounded-2xl border border-slate-200 bg-white scroll-mt-20 ${
        compact ? 'p-5' : 'p-6'
      }`}
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <HardDrive className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                Google Drive Exclusivo da Obra
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  currentConfig?.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {currentConfig?.enabled ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Pasta Vinculada
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3 w-3" />
                    Não Vinculado
                  </>
                )}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Todas as fotos inseridas em <strong className="text-slate-900">{project.nome}</strong> são armazenadas exclusivamente no Google Drive vinculado pelo usuário gestor — nunca no banco de dados do app.
            </p>
          </div>
        </div>

        {/* Google Session Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {authSnap.accessToken && authSnap.userEmail ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[180px]">{authSnap.userEmail}</span>
              </span>
              {isGestor && (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Trocar conta
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                title="Desconectar sessão Google do navegador"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              compact
              loading={signingIn}
              onClick={() => void handleGoogleSignIn()}
              label="Sign in with Google"
            />
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-600 hover:text-red-800 shrink-0"
            aria-label="Fechar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 shrink-0"
            aria-label="Fechar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Linked Folder Summary */}
      {currentConfig?.enabled ? (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              <Folder className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  Pasta vinculada: {currentConfig.folderName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Conta Google vinculada:{' '}
                  <strong className="text-slate-900">
                    {currentConfig.accountEmail || 'Conta do gestor'}
                  </strong>
                  {currentConfig.linkedAt ? (
                    <> · Vinculada em {formatDateTimeBR(currentConfig.linkedAt)}</>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {safeFolderUrl && (
                <a
                  href={safeFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                >
                  Abrir Pasta
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {isGestor && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowPicker((v) => !v)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    {showPicker ? 'Ocultar Seleção' : 'Alterar Pasta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ type: 'unlink' })}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
                  >
                    <Unlink className="h-3 w-3" />
                    Desvincular
                  </button>
                </>
              )}
            </div>
          </div>

          {emailMismatch && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span>
                Sessão atual ({authSnap.userEmail}) é diferente da conta vinculada à obra ({currentConfig.accountEmail}).
              </span>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                className="font-semibold text-amber-950 underline hover:no-underline"
              >
                Entrar com a conta correta
              </button>
            </div>
          )}

          {!authSnap.accessToken && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
              <span>
                Conecte a conta Google ({currentConfig.accountEmail || 'autorizada'}) nesta sessão para enviar ou visualizar fotos desta obra.
              </span>
              <GoogleSignInButton
                compact
                loading={signingIn}
                onClick={() => void handleGoogleSignIn()}
                label="Conectar Google"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          {isGestor ? (
            <p>
              <strong>Obra sem Google Drive vinculado:</strong> conecte sua conta Google abaixo e crie ou selecione uma pasta exclusiva para esta obra. Enquanto não houver pasta vinculada, o envio de fotos fica bloqueado para garantir que nenhuma imagem seja gravada no banco de dados.
            </p>
          ) : (
            <p>
              Esta obra ainda não possui uma pasta do Google Drive vinculada pelo usuário gestor. Apenas o gestor pode vincular o Google Drive exclusivo desta obra.
            </p>
          )}
        </div>
      )}

      {/* Gestor Folder Setup / Picker */}
      {isGestor && showPicker && authSnap.accessToken && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Create Dedicated Folder + Link by URL */}
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateFolderAndLink}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <FolderPlus className="h-4 w-4 text-blue-700" />
                    Criar nova pasta no Google Drive para esta obra
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      required
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder={`MaisObra - ${project.nome}`}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      {busyAction ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderPlus className="h-3.5 w-3.5" />
                      )}
                      Criar e Vincular
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={handleLinkByUrlOrId}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Link2 className="h-4 w-4 text-blue-700" />
                    Ou cole o link / ID de uma pasta existente
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={folderUrlInput}
                      onChange={(e) => setFolderUrlInput(e.target.value)}
                      placeholder="https://drive.google.com/drive/folders/..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !folderUrlInput.trim()}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      Vincular Link
                    </button>
                  </div>
                </form>
              </div>

              {/* Pick Existing Folder from User's Drive */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Folder className="h-4 w-4 text-blue-700" />
                    Selecionar pasta existente no seu Drive
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadFolders(searchTerm)}
                    disabled={loadingFolders}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingFolders ? 'animate-spin' : ''}`} />
                    Atualizar
                  </button>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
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
                      placeholder="Buscar pasta no Drive..."
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadFolders(searchTerm)}
                    disabled={loadingFolders}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Buscar
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {loadingFolders ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                      Carregando pastas do seu Google Drive...
                    </div>
                  ) : folders.length === 0 ? (
                    <div className="py-6 px-3 text-center text-xs text-slate-500">
                      Nenhuma pasta encontrada. Crie uma nova pasta ao lado para esta obra.
                    </div>
                  ) : (
                    folders.map((folder) => {
                      const isLinked = currentConfig?.folderId === folder.id;
                      return (
                        <div
                          key={folder.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Folder className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            <span className="truncate font-medium text-slate-800">
                              {folder.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => requestSelectFolder(folder)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                              isLinked
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-blue-700 text-white hover:bg-blue-800'
                            }`}
                          >
                            {isLinked ? 'Vinculada' : 'Vincular'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Unlink / Replace */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-amber-50 p-2 text-amber-700 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {pendingConfirm.type === 'unlink'
                    ? 'Desvincular Google Drive da obra?'
                    : 'Substituir pasta do Google Drive?'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {pendingConfirm.type === 'unlink'
                    ? `Tem certeza que deseja desvincular a pasta "${currentConfig?.folderName}" da obra "${project.nome}"? As fotos já enviadas permanecem no seu Drive, mas novos envios de fotos ficarão bloqueados até vincular outra pasta.`
                    : `Deseja alterar a pasta vinculada de "${currentConfig?.folderName}" para "${pendingConfirm.folder.name}" na obra "${project.nome}"?`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPending}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  pendingConfirm.type === 'unlink'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {pendingConfirm.type === 'unlink' ? 'Desvincular Pasta' : 'Confirmar Pasta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
