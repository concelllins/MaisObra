import React, { useState } from 'react';
import { AlertTriangle, HardDrive, Trash2, X } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DriveAuthPromptModalProps {
  isOpen: boolean;
  projectName: string;
  expectedAccountEmail?: string;
  pendingFileCount: number;
  errorMsg?: string | null;
  onSignInAndUpload: () => Promise<void>;
  onCancel: () => void;
}

export const DriveAuthPromptModal: React.FC<DriveAuthPromptModalProps> = ({
  isOpen,
  projectName,
  expectedAccountEmail,
  pendingFileCount,
  errorMsg,
  onSignInAndUpload,
  onCancel,
}) => {
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleClick = async () => {
    setBusy(true);
    try {
      await onSignInAndUpload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Conectar Google Drive da Obra
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Para enviar{' '}
            <strong className="text-slate-900">
              {pendingFileCount} {pendingFileCount === 1 ? 'foto' : 'fotos'}
            </strong>{' '}
            diretamente para o Google Drive da obra{' '}
            <strong className="text-slate-900">{projectName}</strong> (sem gravar imagens no banco de dados do app), entre com a conta Google vinculada
            {expectedAccountEmail ? ` (${expectedAccountEmail})` : ''}.
          </p>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <GoogleSignInButton
              compact
              loading={busy}
              onClick={() => void handleClick()}
              label="Sign in with Google"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface DriveDeleteConfirmModalProps {
  isOpen: boolean;
  itemLabel: string;
  isDriveStored: boolean;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export const DriveDeleteConfirmModal: React.FC<DriveDeleteConfirmModalProps> = ({
  isOpen,
  itemLabel,
  isDriveStored,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-4 w-4" />
            <h3 className="text-sm font-bold text-slate-900">Confirmar Exclusão de Foto</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Deseja remover <strong className="text-slate-900">{itemLabel}</strong>?
            {isDriveStored
              ? ' Se a sua conta Google estiver conectada, o arquivo também será removido da pasta vinculada no Google Drive.'
              : ''}
          </p>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {busy ? 'Excluindo...' : 'Confirmar Exclusão'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
