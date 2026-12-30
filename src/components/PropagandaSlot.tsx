import React, { useRef, useState } from 'react';
import {
  Edit3,
  ExternalLink,
  ImagePlus,
  Megaphone,
  Trash2,
  X,
} from 'lucide-react';
import { AdSlotConfig, ObraProject } from '../types';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

interface PropagandaSlotProps {
  variant: 'horizontal' | 'vertical';
  project?: ObraProject;
  ad?: AdSlotConfig;
  canEdit: boolean;
  slotLabel?: string;
  onSave?: (next: AdSlotConfig) => void;
}

const DEFAULT_HORIZONTAL: AdSlotConfig = {
  ativo: true,
  badgeLabel: 'Publicidade',
  titulo: 'Espaço para Propaganda Horizontal',
  descricao:
    'Divulgue parceiros, fornecedores da construção ou avisos estratégicos (recomendado: 1200×160 px).',
  ctaLabel: 'Saiba mais',
  linkUrl: '',
  imageDataUrl: '',
};

const DEFAULT_VERTICAL: AdSlotConfig = {
  ativo: true,
  badgeLabel: 'Publicidade',
  titulo: 'Espaço Vertical',
  descricao: 'Anúncio lateral para parceiros e serviços (recomendado: 240×320 px).',
  ctaLabel: 'Ver detalhes',
  linkUrl: '',
  imageDataUrl: '',
};

function sanitizeAdUrl(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

export const PropagandaSlot: React.FC<PropagandaSlotProps> = ({
  variant,
  project,
  ad,
  canEdit,
  slotLabel,
  onSave,
}) => {
  const baseDefault =
    variant === 'horizontal'
      ? {
          ...DEFAULT_HORIZONTAL,
          ...(slotLabel ? { titulo: `Espaço para ${slotLabel}` } : {}),
        }
      : {
          ...DEFAULT_VERTICAL,
          ...(slotLabel ? { titulo: `Espaço para ${slotLabel}` } : {}),
        };
  const resolved: AdSlotConfig = {
    ...baseDefault,
    ...(ad || {}),
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<AdSlotConfig>(resolved);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const fallbackProject = project ?? ({ nome: 'Obra', googleDriveConfig: undefined } as ObraProject);
  const driveUpload = useDrivePhotoUpload(fallbackProject);

  const openEditor = () => {
    setDraft({ ...resolved });
    setLocalError(null);
    driveUpload.clearUploadError();
    setModalOpen(true);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    if (!project) {
      setLocalError('Selecione uma obra com Google Drive vinculado antes de enviar imagens.');
      return;
    }
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setDraft((prev) => ({ ...prev, imageDataUrl: first.refUrl }));
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave?.({
      ativo: draft.ativo,
      badgeLabel: draft.badgeLabel?.trim() || 'Publicidade',
      titulo: draft.titulo.trim() || baseDefault.titulo,
      descricao: draft.descricao.trim(),
      ctaLabel: draft.ctaLabel.trim() || baseDefault.ctaLabel,
      linkUrl: draft.linkUrl.trim(),
      imageDataUrl: draft.imageDataUrl || '',
    });
    setModalOpen(false);
  };

  const safeHref = sanitizeAdUrl(resolved.linkUrl);

  const editModal = modalOpen ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Configurar propaganda ${variant === 'horizontal' ? 'horizontal' : 'vertical'}`}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-white text-slate-900 shadow-2xl">
        <div className="maisobra-rail border-b-accent flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2 text-white">
            <Megaphone className="h-4 w-4 text-blue-400" />
            <div>
              <h3 className="font-display text-sm font-bold">
                {variant === 'horizontal'
                  ? `Configurar ${slotLabel || 'Banner Horizontal'}`
                  : `Configurar ${slotLabel || 'Propaganda Vertical'} (Abas Laterais)`}
              </h3>
              <p className="text-[11px] text-slate-300">
                {variant === 'horizontal'
                  ? 'Tamanho recomendado: 728×90 px ou 1200×160 px'
                  : 'Tamanho recomendado: 240×320 px ou 300×400 px'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
            <span>Exibir campo de propaganda</span>
            <input
              type="checkbox"
              checked={draft.ativo}
              onChange={(e) => setDraft((prev) => ({ ...prev, ativo: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
          </label>

          {/* Image Upload */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Arte / Banner de Imagem (opcional)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImagePick}
              className="hidden"
            />
            {draft.imageDataUrl ? (
              <div className="space-y-2">
                <DriveImage
                  src={draft.imageDataUrl}
                  alt="Prévia do banner de propaganda"
                  className={`w-full rounded-xl border border-slate-200 object-cover ${
                    variant === 'horizontal' ? 'h-24' : 'h-48'
                  }`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={driveUpload.uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {driveUpload.uploading ? 'Enviando...' : 'Trocar imagem'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, imageDataUrl: '' }))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover imagem
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={driveUpload.uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-semibold text-slate-700 hover:border-blue-600 hover:bg-blue-50/40 disabled:opacity-60 transition-colors"
              >
                <ImagePlus className="h-4 w-4 text-blue-700" />
                {driveUpload.uploading
                  ? 'Enviando para o Google Drive...'
                  : `Enviar imagem de propaganda (${variant === 'horizontal' ? 'Horizontal' : 'Vertical'})`}
              </button>
            )}
            {(localError || driveUpload.uploadError) && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {localError || driveUpload.uploadError}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Etiqueta (ex: Publicidade)
              </label>
              <input
                type="text"
                value={draft.badgeLabel || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, badgeLabel: e.target.value }))}
                placeholder="Publicidade"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Texto do Botão (CTA)
              </label>
              <input
                type="text"
                value={draft.ctaLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, ctaLabel: e.target.value }))}
                placeholder="Saiba mais"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Título da Propaganda
            </label>
            <input
              type="text"
              value={draft.titulo}
              onChange={(e) => setDraft((prev) => ({ ...prev, titulo: e.target.value }))}
              placeholder="Nome do anunciante ou oferta"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Descrição / Chamada
            </label>
            <textarea
              rows={2}
              value={draft.descricao}
              onChange={(e) => setDraft((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Mensagem curta do anúncio..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Link de Destino (URL opcional)
            </label>
            <input
              type="text"
              value={draft.linkUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, linkUrl: e.target.value }))}
              placeholder="https://seusite.com.br"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Salvar Propaganda
            </button>
          </div>
        </form>
      </div>
      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={fallbackProject.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />
    </div>
  ) : null;

  if (!resolved.ativo) {
    if (!canEdit) return null;
    return (
      <>
        <button
          type="button"
          onClick={openEditor}
          className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-900/60 px-3 py-1.5 text-[11px] font-medium text-slate-400 hover:border-slate-500 hover:text-slate-200 transition-colors"
        >
          <span className="truncate">
            {slotLabel
              ? `${slotLabel} oculto`
              : `Propaganda ${variant === 'horizontal' ? 'horizontal' : 'vertical'} oculta`}
          </span>
          <span className="font-semibold text-blue-300 shrink-0">Configurar</span>
        </button>
        {editModal}
      </>
    );
  }

  if (variant === 'horizontal') {
    return (
      <>
        <div
          aria-label="Espaço para propaganda horizontal"
          className="relative overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d1629] text-white"
        >
          {resolved.imageDataUrl ? (
            <div className="relative">
              {safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block group"
                >
                  <DriveImage
                    src={resolved.imageDataUrl}
                    alt={resolved.titulo}
                    className="h-[78px] sm:h-[92px] w-full object-cover transition-opacity group-hover:opacity-95"
                  />
                </a>
              ) : (
                <DriveImage
                  src={resolved.imageDataUrl}
                  alt={resolved.titulo}
                  className="h-[78px] sm:h-[92px] w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute left-2.5 top-2 flex items-center gap-1.5">
                <span className="rounded bg-slate-950/85 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-blue-300 backdrop-blur-xs">
                  {resolved.badgeLabel || 'Publicidade'}
                </span>
              </div>
              {canEdit && onSave && (
                <button
                  type="button"
                  onClick={openEditor}
                  className="absolute right-2.5 top-2 inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  <Edit3 className="h-3 w-3" />
                  Editar
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-950/70 text-blue-300">
                  <Megaphone className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-blue-950/90 border border-blue-700/50 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-blue-300">
                      {resolved.badgeLabel || 'Publicidade'}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                      {resolved.titulo}
                    </span>
                  </div>
                  {resolved.descricao && (
                    <p className="mt-0.5 text-[11px] sm:text-xs text-slate-300 line-clamp-2">
                      {resolved.descricao}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {safeHref && (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
                  >
                    <span>{resolved.ctaLabel || 'Saiba mais'}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {canEdit && onSave && (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-blue-300" />
                    {slotLabel ? `Configurar ${slotLabel}` : 'Configurar Banner'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        {editModal}
      </>
    );
  }

  // Vertical layout (inside Secondary Lateral Topics Panel)
  return (
    <>
      <div
        aria-label="Espaço para propaganda vertical"
        className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d1629] text-white"
      >
        {resolved.imageDataUrl ? (
          <div className="relative flex flex-col">
            {safeHref ? (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="block group"
              >
                <DriveImage
                  src={resolved.imageDataUrl}
                  alt={resolved.titulo}
                  className="h-44 w-full object-cover transition-opacity group-hover:opacity-95"
                />
              </a>
            ) : (
              <DriveImage
                src={resolved.imageDataUrl}
                alt={resolved.titulo}
                className="h-44 w-full object-cover"
              />
            )}
            <span className="pointer-events-none absolute left-2 top-2 rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-300">
              {resolved.badgeLabel || 'Publicidade'}
            </span>
            {canEdit && onSave && (
              <button
                type="button"
                onClick={openEditor}
                className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-slate-600 bg-slate-950/90 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-800"
              >
                <Edit3 className="h-3 w-3" />
                Editar
              </button>
            )}
          </div>
        ) : (
          <div className="flex min-h-[168px] flex-col justify-between gap-2.5 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="rounded bg-blue-950/90 border border-blue-700/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-300">
                  {resolved.badgeLabel || 'Publicidade'}
                </span>
                {canEdit && onSave && (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                    title={`Configurar ${slotLabel || 'propaganda vertical'}`}
                  >
                    <Edit3 className="h-2.5 w-2.5 text-blue-300" />
                    Editar
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-950/70 text-blue-300">
                  <Megaphone className="h-4 w-4" />
                </span>
                <p className="text-xs font-bold leading-snug text-white line-clamp-2">
                  {resolved.titulo}
                </p>
              </div>

              {resolved.descricao && (
                <p className="text-[11px] leading-relaxed text-slate-300 line-clamp-3">
                  {resolved.descricao}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-1">
              {safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-500 transition-colors"
                >
                  <span className="truncate">{resolved.ctaLabel || 'Ver detalhes'}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                canEdit &&
                onSave && (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                    Inserir Banner Vertical
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </div>
      {editModal}
    </>
  );
};
