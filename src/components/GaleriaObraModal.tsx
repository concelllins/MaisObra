import React, { useRef, useState } from 'react';
import { Check, Images, Star, Trash2, Upload, X, ZoomIn } from 'lucide-react';
import { GaleriaFotoItem, ObraProject } from '../types';
import { formatDateTimeBR } from '../utils/format';
import { deleteDriveFile, extractDriveFileId, isDrivePhotoRef } from '../lib/googleDrive';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';

interface GaleriaObraModalProps {
  isOpen: boolean;
  project: ObraProject;
  canEdit: boolean;
  onClose: () => void;
  onAddFoto: (foto: Omit<GaleriaFotoItem, 'id'>) => void;
  onDeleteFoto: (id: string) => void;
  onSetAsCover: (imageUrl: string) => void;
}

export const GaleriaObraModal: React.FC<GaleriaObraModalProps> = ({
  isOpen,
  project,
  canEdit,
  onClose,
  onAddFoto,
  onDeleteFoto,
  onSetAsCover,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tituloInput, setTituloInput] = useState('');
  const [zoomFoto, setZoomFoto] = useState<GaleriaFotoItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GaleriaFotoItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const driveUpload = useDrivePhotoUpload(project);

  if (!isOpen) return null;

  const fotos = project.galeriaFotos || [];

  const handleUploadFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const customCaption = tituloInput.trim();
    void driveUpload.uploadFiles(files, (results) => {
      results.forEach((res) => {
        const cleanName = res.name.replace(/\.[^/.]+$/, '');
        onAddFoto({
          dataHora: new Date().toISOString(),
          titulo: customCaption || cleanName || 'Foto da obra',
          descricao: '',
          imageUrl: res.refUrl,
        });
      });
      setTituloInput('');
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const fileId = extractDriveFileId(deleteTarget.imageUrl);
      if (fileId) {
        await deleteDriveFile(fileId).catch(() => undefined);
      }
      onDeleteFoto(deleteTarget.id);
      if (zoomFoto?.id === deleteTarget.id) setZoomFoto(null);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="galeria-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Images className="h-5 w-5 text-blue-700" />
            <div>
              <h2 id="galeria-modal-title" className="text-base font-semibold text-slate-900">
                Galeria de Fotos da Obra — {project.nome}
              </h2>
              <p className="text-xs text-slate-500">
                Fotos armazenadas exclusivamente no Google Drive vinculado desta obra (nunca no banco do app)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar galeria"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Upload Bar */}
        {canEdit && (
          <div className="space-y-2 border-b border-slate-100 bg-slate-50 px-6 py-3.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={tituloInput}
                onChange={(e) => setTituloInput(e.target.value)}
                placeholder="Legenda opcional antes de enviar (ex: Fachada frontal, Área gourmet...)"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadFiles}
                className="hidden"
              />
              <button
                type="button"
                disabled={driveUpload.uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                {driveUpload.uploading ? 'Enviando ao Drive...' : 'Adicionar Fotos à Galeria'}
              </button>
            </div>

            {driveUpload.uploadError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {driveUpload.uploadError}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {fotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Images className="h-10 w-10 text-slate-300 mb-3" />
              <p className="text-sm font-semibold text-slate-900">
                Nenhuma foto adicionada à galeria da obra
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Envie fotos gerais do terreno, fachada, evolução visual ou detalhes do projeto diretamente para a pasta do Google Drive da obra.
              </p>
              {canEdit && (
                <button
                  type="button"
                  disabled={driveUpload.uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Enviar Primeiras Fotos
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fotos.map((foto) => {
                const isCover = project.capaUrl === foto.imageUrl;
                return (
                  <article
                    key={foto.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col"
                  >
                    <div className="group relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      <DriveImage
                        src={foto.imageUrl}
                        alt={foto.titulo}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <button
                        type="button"
                        onClick={() => setZoomFoto(foto)}
                        className="absolute right-2 top-2 rounded-lg bg-slate-900/70 p-1.5 text-white opacity-90 hover:bg-slate-900"
                        title="Ampliar foto"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {foto.titulo}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatDateTimeBR(foto.dataHora)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => onSetAsCover(foto.imageUrl)}
                            disabled={isCover}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              isCover
                                ? 'text-emerald-700'
                                : 'text-blue-700 hover:text-blue-800'
                            }`}
                          >
                            {isCover ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Capa atual
                              </>
                            ) : (
                              <>
                                <Star className="h-3.5 w-3.5" /> Usar como capa
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {isCover ? 'Capa do painel' : 'Foto da obra'}
                          </span>
                        )}

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(foto)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Remover da galeria"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Zoom */}
      {zoomFoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setZoomFoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomFoto(null)}
              className="absolute right-3 top-3 z-10 rounded-lg bg-slate-900/75 p-2 text-white hover:bg-slate-900"
              aria-label="Fechar visualização"
            >
              <X className="h-4 w-4" />
            </button>
            <DriveImage
              src={zoomFoto.imageUrl}
              alt={zoomFoto.titulo}
              className="max-h-[80vh] min-h-[260px] min-w-[300px] w-auto object-contain bg-slate-900"
            />
            <div className="flex items-center justify-between px-4 py-3 text-xs">
              <span className="font-semibold text-slate-900">{zoomFoto.titulo}</span>
              <span className="font-mono text-slate-500 tabular-nums">
                {formatDateTimeBR(zoomFoto.dataHora)}
              </span>
            </div>
          </div>
        </div>
      )}

      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={project.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />

      <DriveDeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        itemLabel={deleteTarget?.titulo || 'esta foto'}
        isDriveStored={isDrivePhotoRef(deleteTarget?.imageUrl)}
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
