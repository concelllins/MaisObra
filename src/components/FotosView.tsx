import React, { useState } from 'react';
import {
  Camera,
  Check,
  FileSignature,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AutoReportConfig,
  DocumentoAssinatura,
  FotoRelatorio,
  ObraProject,
  UnitMeasure,
} from '../types';
import { FIELD_PHOTO_PRESETS } from '../store/useObraStore';
import { formatDateBR, formatDateTimeBR, formatNumber, todayISO } from '../utils/format';
import { computePhysicalProgress } from '../utils/viability';
import { deleteDriveFile, extractDriveFileId, isDrivePhotoRef } from '../lib/googleDrive';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';

interface FotosViewProps {
  project: ObraProject;
  canUpload: boolean;
  canSendReports: boolean;
  onAddFoto: (foto: Omit<FotoRelatorio, 'id'>) => void;
  onDeleteFoto: (id: string) => void;
  onUpdateAutoConfig: (patch: Partial<AutoReportConfig>) => void;
  onOpenWhatsApp: (message: string) => void;
  onRequestSignature: (doc: Omit<DocumentoAssinatura, 'id'>) => void;
}

export const FotosView: React.FC<FotosViewProps> = ({
  project,
  canUpload,
  canSendReports,
  onAddFoto,
  onDeleteFoto,
  onUpdateAutoConfig,
  onOpenWhatsApp,
  onRequestSignature,
}) => {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [reportPreviewOpen, setReportPreviewOpen] = useState(false);
  const [deliverySavedToast, setDeliverySavedToast] = useState(false);

  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [etapaId, setEtapaId] = useState('');
  const [metragemApontada, setMetragemApontada] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('m²');
  const [imageUrl, setImageUrl] = useState(FIELD_PHOTO_PRESETS[0].url);
  const [autor, setAutor] = useState(project.responsavelTecnico || 'Equipe de Campo');
  const [deleteTarget, setDeleteTarget] = useState<FotoRelatorio | null>(null);
  const [deleting, setDeleting] = useState(false);

  const driveUpload = useDrivePhotoUpload(project);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setImageUrl(first.refUrl);
      }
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
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveFoto = (e: React.FormEvent) => {
    e.preventDefault();
    onAddFoto({
      dataHora: new Date().toISOString(),
      etapaId,
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      metragemApontada: Math.max(0, Number(metragemApontada) || 0),
      unidade,
      imageUrl,
      autor: autor.trim() || 'Campo',
    });
    setTitulo('');
    setDescricao('');
    setMetragemApontada('');
    setUploadModalOpen(false);
  };

  const getStageName = (id: string) =>
    project.etapas.find((e) => e.id === id)?.nome || 'Geral da Obra';

  const avancoFisico = computePhysicalProgress(project.etapas);
  const etapasConcluidas = project.etapas.filter((e) => e.status === 'concluida').length;

  const reportWhatsAppMessage = `*Relatório Fotográfico Automatizado — ${project.nome}*
Data de emissão: ${formatDateBR(todayISO())}
Total de registros fotográficos: ${project.fotos.length}
Avanço físico geral: ${formatNumber(avancoFisico, 1)}% (${etapasConcluidas}/${project.etapas.length} etapas concluídas)
Último registro: ${project.fotos[0]?.titulo || 'Sem registros'}
Acesse o portal para visualizar o relatório completo e assinar digitalmente.`;

  const handleTriggerAutomatedDelivery = () => {
    setDeliverySavedToast(true);
    setTimeout(() => setDeliverySavedToast(false), 3000);
    if (project.autoReportConfig.exigirAssinaturaDigital) {
      onRequestSignature({
        titulo: `Relatório Fotográfico Automatizado (${formatDateBR(todayISO())})`,
        tipo: 'Relatório Fotográfico',
        criadoEm: todayISO(),
        etapaId: project.fotos[0]?.etapaId || '',
        resumo: `${project.fotos.length} registros fotográficos compilados automaticamente com avanço físico de ${formatNumber(avancoFisico, 1)}% (${etapasConcluidas}/${project.etapas.length} etapas concluídas).`,
        valorReferencia: 0,
        metragemReferencia: 0,
        unidadeReferencia: 'vb',
        provedor: 'Assinatura Nativa MaisObra',
        status: 'pendente',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Relatórios Fotográficos Automatizados
          </h1>
          <p className="text-xs text-slate-500">
            Registros de campo com data/hora, etapa, metragem apontada e entrega automática programada
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReportPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Gerar Relatório Compilado
          </button>
          {canUpload && (
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Foto
            </button>
          )}
        </div>
      </div>

      {/* Automated Delivery Bar */}
      <section id="sec-fotos-auto" className="rounded-xl border border-slate-200 bg-white p-5 scroll-mt-20">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Entrega Automatizada de Relatórios
            </h2>
            <p className="text-xs text-slate-500">
              Compila fotos, metragens e envia automaticamente para o Portal do Cliente, WhatsApp e fila de assinatura
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={project.autoReportConfig.frequencia}
              disabled={!canSendReports}
              onChange={(e) =>
                onUpdateAutoConfig({
                  frequencia: e.target.value as AutoReportConfig['frequencia'],
                })
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="semanal">Entrega Semanal</option>
              <option value="quinzenal">Entrega Quinzenal</option>
              <option value="mensal">Entrega Mensal</option>
              <option value="por_etapa">Ao Concluir Etapa</option>
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={project.autoReportConfig.exigirAssinaturaDigital}
                disabled={!canSendReports}
                onChange={(e) =>
                  onUpdateAutoConfig({ exigirAssinaturaDigital: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Incluir Assinatura Digital
            </label>

            {canSendReports && (
              <button
                type="button"
                onClick={handleTriggerAutomatedDelivery}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {deliverySavedToast ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Relatório Entregue & Enviado p/ Assinatura
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Disparar Entrega Agora
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Photo Grid */}
      {project.fotos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <Camera className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">Nenhuma foto registrada na obra</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Envie fotos do canteiro pelo celular ou computador vinculando à etapa e metragem apontada para gerar o relatório fotográfico automático.
          </p>
          {canUpload && (
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Adicionar Primeira Foto
            </button>
          )}
        </div>
      ) : (
        <div id="sec-fotos-galeria" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 scroll-mt-20">
          {project.fotos.map((foto) => (
            <article
              key={foto.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                <DriveImage
                  src={foto.imageUrl}
                  alt={foto.titulo}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-medium text-blue-700 truncate">
                      {getStageName(foto.etapaId)}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatDateTimeBR(foto.dataHora)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{foto.titulo}</h3>
                  {foto.descricao && (
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{foto.descricao}</p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="font-mono font-medium text-slate-800 tabular-nums">
                    Apontado: {formatNumber(foto.metragemApontada)} {foto.unidade}
                  </span>
                  {canUpload && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(foto)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Excluir foto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Upload Photo Modal */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Registrar Foto no Relatório
              </h3>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFoto} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Enviar imagem para o Google Drive da obra
                </label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={driveUpload.uploading}
                  onChange={handleFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-100"
                />
                {driveUpload.uploading && (
                  <p className="mt-1 text-[11px] font-medium text-blue-700">
                    Enviando foto para o Google Drive da obra...
                  </p>
                )}
                {driveUpload.uploadError && (
                  <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {driveUpload.uploadError}
                  </div>
                )}
                <div className="mt-2">
                  <span className="text-[11px] text-slate-500 block mb-1.5">
                    Ou selecione um registro de campo rápido:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {FIELD_PHOTO_PRESETS.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setImageUrl(preset.url)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                          imageUrl === preset.url
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="aspect-[16/9] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <DriveImage
                  src={imageUrl}
                  alt="Pré-visualização do registro"
                  className="h-full w-full object-cover"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Título do Registro *
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Concretagem da laje térreo / Levantamento alvenaria"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Etapa</label>
                  <select
                    value={etapaId}
                    onChange={(e) => setEtapaId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Geral da Obra</option>
                    {project.etapas.map((etp) => (
                      <option key={etp.id} value={etp.id}>
                        {etp.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Metragem Apontada
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metragemApontada}
                    onChange={(e) => setMetragemApontada(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={unidade}
                    onChange={(e) => setUnidade(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {(['m²', 'm³', 'm', 'un', 'vb'] as UnitMeasure[]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição Técnica
                </label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Detalhes de execução, conferência de prumo/nível, observações..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Autor</label>
                <input
                  type="text"
                  value={autor}
                  onChange={(e) => setAutor(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Salvar Foto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Compiled Automated Report Preview Modal (Printable) */}
      {reportPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Relatório Fotográfico Automatizado
                </h3>
                <p className="text-xs text-slate-500">
                  Pronto para impressão em PDF, envio por WhatsApp ou assinatura digital
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(reportWhatsAppMessage)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRequestSignature({
                      titulo: `Relatório Fotográfico ${formatDateBR(todayISO())}`,
                      tipo: 'Relatório Fotográfico',
                      criadoEm: todayISO(),
                      etapaId: '',
                      resumo: `Relatório compilado com ${project.fotos.length} fotos de acompanhamento · Avanço físico: ${formatNumber(avancoFisico, 1)}%.`,
                      valorReferencia: 0,
                      metragemReferencia: 0,
                      unidadeReferencia: 'vb',
                      provedor: 'Assinatura Nativa MaisObra',
                      status: 'pendente',
                    });
                    setReportPreviewOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <FileSignature className="h-3.5 w-3.5" />
                  Solicitar Assinatura
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / Salvar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setReportPreviewOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6">
              <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-blue-700">MaisObra · Relatório Técnico</p>
                  <h2 className="text-xl font-bold text-slate-900 mt-0.5">{project.nome}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {project.endereco || 'Endereço não informado'} · Cliente:{' '}
                    {project.clienteNome || 'A definir'}
                  </p>
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums sm:text-right">
                  <p>Emissão: {formatDateBR(todayISO())}</p>
                  <p>Responsável: {project.responsavelTecnico || '—'}</p>
                  <p>Avanço Físico: {formatNumber(avancoFisico, 1)}%</p>
                </div>
              </div>

              {project.fotos.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Adicione fotos na galeria para compor este relatório automatizado.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {project.fotos.map((foto, index) => (
                    <div
                      key={foto.id}
                      className="rounded-lg border border-slate-200 overflow-hidden break-inside-avoid"
                    >
                      <DriveImage
                        src={foto.imageUrl}
                        alt={foto.titulo}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <div className="p-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            #{index + 1} · {getStageName(foto.etapaId)}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatDateTimeBR(foto.dataHora)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{foto.titulo}</p>
                        {foto.descricao && (
                          <p className="text-xs text-slate-600">{foto.descricao}</p>
                        )}
                        <p className="text-xs font-mono text-slate-700 tabular-nums pt-1">
                          Medição no local: {formatNumber(foto.metragemApontada)} {foto.unidade}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
