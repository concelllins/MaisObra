import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  HardDrive,
  Loader2,
  PackageCheck,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ObraProject,
  RequisicaoAnexo,
  RequisicaoAnexoTipo,
  RequisicaoItem,
  UnitMeasure,
} from '../types';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { formatCurrency, formatNumber, todayISO } from '../utils/format';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

export interface ReceiveRequisicaoPayload {
  estoqueItemId?: string;
  materialNome?: string;
  unidade?: UnitMeasure;
  quantidadeRecebida: number;
  custoUnitarioPago?: number;
  etapaId?: string;
  observacao?: string;
  dataRecebimento?: string;
  anexos?: RequisicaoAnexo[];
}

interface ReceberRequisicaoModalProps {
  project: ObraProject;
  requisicao: RequisicaoItem | null;
  actorName: string;
  isGestor: boolean;
  hidePrices?: boolean;
  onClose: () => void;
  onConfirm: (id: string, payload: ReceiveRequisicaoPayload) => void;
}

const UNITS: UnitMeasure[] = ['sc', 'un', 'm³', 'm²', 'm', 'kg', 'L'];

const ANEXO_TIPO_LABELS: Record<RequisicaoAnexoTipo, string> = {
  nota_fiscal: 'Nota Fiscal',
  romaneio: 'Romaneio',
  outro: 'Outro Comprovante',
};

const isImageFile = (file: File) =>
  file.type.startsWith('image/') ||
  /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/i.test(file.name);

export const ReceberRequisicaoModal: React.FC<ReceberRequisicaoModalProps> = ({
  project,
  requisicao,
  actorName,
  isGestor,
  hidePrices = false,
  onClose,
  onConfirm,
}) => {
  const driveUpload = useDrivePhotoUpload(project);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedEstoqueId, setSelectedEstoqueId] = useState('');
  const [materialNome, setMaterialNome] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('un');
  const [quantidadeRecebida, setQuantidadeRecebida] = useState('');
  const [custoUnitarioPago, setCustoUnitarioPago] = useState('');
  const [etapaId, setEtapaId] = useState('');
  const [dataRecebimento, setDataRecebimento] = useState(todayISO());
  const [observacao, setObservacao] = useState('');
  const [anexoTipo, setAnexoTipo] = useState<RequisicaoAnexoTipo>('nota_fiscal');
  const [anexos, setAnexos] = useState<RequisicaoAnexo[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!requisicao) return;
    const matchById = requisicao.estoqueItemId
      ? project.estoque.find((e) => e.id === requisicao.estoqueItemId)
      : undefined;
    const matchByName = !matchById
      ? project.estoque.find(
          (e) => e.material.trim().toLowerCase() === requisicao.material.trim().toLowerCase()
        )
      : undefined;
    const matched = matchById || matchByName;

    setSelectedEstoqueId(matched?.id || '');
    setMaterialNome(matched?.material || requisicao.material);
    setUnidade(matched?.unidade || requisicao.unidade);
    setQuantidadeRecebida(String(requisicao.quantidade));
    const unitPrice = requisicao.precoUnitarioPago ?? requisicao.precoUnitarioSugerido ?? '';
    setCustoUnitarioPago(unitPrice === '' ? '' : String(unitPrice));
    setEtapaId(requisicao.etapaId || '');
    setDataRecebimento(todayISO());
    setObservacao('');
    setAnexoTipo('nota_fiscal');
    setAnexos([]);
    setFileError(null);
    driveUpload.clearUploadError();
  }, [requisicao, project.estoque]);

  if (!requisicao) return null;

  const qtyNum = Math.max(0, Number(quantidadeRecebida) || 0);
  const unitPaidNum = Math.max(0, Number(custoUnitarioPago) || 0);
  const totalPaid = qtyNum * unitPaidNum;

  const handleSelectEstoqueItem = (itemId: string) => {
    setSelectedEstoqueId(itemId);
    if (!itemId) {
      setMaterialNome(requisicao.material);
      setUnidade(requisicao.unidade);
      return;
    }
    const found = project.estoque.find((e) => e.id === itemId);
    if (found) {
      setMaterialNome(found.material);
      setUnidade(found.unidade);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const imageFiles: File[] = [];
    const otherFiles: File[] = [];

    for (const file of files) {
      if (isImageFile(file)) {
        imageFiles.push(file);
      } else if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        if (file.size > 4 * 1024 * 1024) {
          setFileError('Arquivos PDF devem ter no máximo 4 MB.');
          continue;
        }
        otherFiles.push(file);
      } else {
        setFileError('Anexe apenas imagens (JPG, PNG, WEBP) ou arquivos PDF.');
      }
    }

    if (imageFiles.length > 0) {
      void driveUpload.uploadFiles(imageFiles, (results) => {
        const now = new Date().toISOString();
        const created: RequisicaoAnexo[] = results.map((res, idx) => ({
          id: `anx_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          nome: imageFiles[idx]?.name || `Comprovante-${idx + 1}`,
          url: res.refUrl,
          tipo: anexoTipo,
          enviadoEm: now,
          enviadoPor: actorName,
        }));
        setAnexos((prev) => [...prev, ...created]);
      });
    }

    otherFiles.forEach((pdf) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAnexos((prev) => [
            ...prev,
            {
              id: `anx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              nome: pdf.name,
              url: reader.result as string,
              tipo: anexoTipo,
              enviadoEm: new Date().toISOString(),
              enviadoPor: actorName,
            },
          ]);
        }
      };
      reader.readAsDataURL(pdf);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0) return;

    onConfirm(requisicao.id, {
      estoqueItemId: selectedEstoqueId || undefined,
      materialNome: materialNome.trim() || requisicao.material,
      unidade,
      quantidadeRecebida: qtyNum,
      custoUnitarioPago: hidePrices || custoUnitarioPago === '' ? undefined : unitPaidNum,
      etapaId,
      observacao: observacao.trim(),
      dataRecebimento,
      anexos,
    });
    onClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <PackageCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Dar Entrada no Estoque · {requisicao.numero}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Confirme o recebimento do material e anexe a Nota Fiscal ou Romaneio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
            {/* Summary banner */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{requisicao.material}</span>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  Pedido: {formatNumber(requisicao.quantidade)} {requisicao.unidade}
                </span>
              </div>
              {requisicao.destino && (
                <p className="text-slate-600">
                  Destino: <span className="font-medium text-slate-800">{requisicao.destino}</span>
                </p>
              )}
              {(requisicao.fornecedorAprovado || requisicao.fornecedorSugerido) && (
                <p className="text-slate-600">
                  Fornecedor:{' '}
                  <span className="font-medium text-slate-800">
                    {requisicao.fornecedorAprovado || requisicao.fornecedorSugerido}
                  </span>
                </p>
              )}
            </div>

            {/* Stock Item Link */}
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Vincular ao Item de Estoque
                </label>
                <select
                  value={selectedEstoqueId}
                  onChange={(e) => handleSelectEstoqueItem(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">
                    + Criar novo item no estoque automaticamente
                  </option>
                  {project.estoque.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.material} (Saldo atual: {formatNumber(item.quantidadeAtual)} {item.unidade})
                    </option>
                  ))}
                </select>
              </div>

              {!selectedEstoqueId && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Nome no Estoque *
                    </label>
                    <input
                      type="text"
                      required
                      value={materialNome}
                      onChange={(e) => setMaterialNome(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                    <select
                      value={unidade}
                      onChange={(e) => setUnidade(e.target.value as UnitMeasure)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Qty, Price, Date */}
            <div className={`grid grid-cols-1 gap-3 ${hidePrices ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Qtd. Recebida ({unidade}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={quantidadeRecebida}
                  onChange={(e) => setQuantidadeRecebida(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              {!hidePrices && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Preço Unit. Pago (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!isGestor && typeof requisicao.precoUnitarioPago === 'number'}
                    value={custoUnitarioPago}
                    onChange={(e) => setCustoUnitarioPago(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Data do Recebimento
                </label>
                <input
                  type="date"
                  value={dataRecebimento}
                  onChange={(e) => setDataRecebimento(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {!hidePrices && totalPaid > 0 && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs">
                <span className="font-medium text-emerald-800">Valor total da entrada:</span>
                <span className="font-mono font-bold text-emerald-900 tabular-nums">
                  {formatCurrency(totalPaid)}
                </span>
              </div>
            )}

            {/* Stage & Notes */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Etapa de Destino
                </label>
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
                  Observação do Recebimento
                </label>
                <input
                  type="text"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Nº NF, motorista, conferência..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Attach NF / Romaneio */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Paperclip className="h-3.5 w-3.5 text-blue-700" />
                  Anexar Nota Fiscal ou Romaneio
                </div>
                <select
                  value={anexoTipo}
                  onChange={(e) => setAnexoTipo(e.target.value as RequisicaoAnexoTipo)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="nota_fiscal">Nota Fiscal</option>
                  <option value="romaneio">Romaneio</option>
                  <option value="outro">Outro Comprovante</option>
                </select>
              </div>

              <p className="text-[11px] text-slate-500">
                Fotos são salvas na pasta do Google Drive da obra (quando vinculada); arquivos PDF até 4 MB ficam anexados ao registro.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={driveUpload.uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  {driveUpload.uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-blue-700" />
                  )}
                  {driveUpload.uploading
                    ? 'Enviando arquivo...'
                    : `Selecionar ${ANEXO_TIPO_LABELS[anexoTipo]}`}
                </button>
                {!driveUpload.isDriveConfigured && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                    <HardDrive className="h-3 w-3" />
                    Google Drive não vinculado (somente PDF ou vincule o Drive p/ fotos)
                  </span>
                )}
              </div>

              {(fileError || driveUpload.uploadError) && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {fileError || driveUpload.uploadError}
                </div>
              )}

              {anexos.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {anexos.map((anx) => (
                    <li
                      key={anx.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                        <span className="truncate font-medium text-slate-800">{anx.nome}</span>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {ANEXO_TIPO_LABELS[anx.tipo]}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAnexos((prev) => prev.filter((item) => item.id !== anx.id))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Remover anexo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={qtyNum <= 0 || driveUpload.uploading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirmar Recebimento e Dar Entrada
              </button>
            </div>
          </form>
        </div>
      </div>

      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={project.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />
    </>
  );
};
