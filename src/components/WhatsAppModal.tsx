import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import { buildWhatsAppUrl, formatCurrency, formatNumber } from '../utils/format';
import {
  canSharePdfFile,
  GeneratedPdfAttachment,
  sharePdfFile,
  SummaryPdfPreviewData,
  triggerPdfDownload,
} from '../utils/summaryPdf';

interface WhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPhone?: string;
  defaultRecipientLabel?: string;
  defaultMessage: string;
  presets?: { label: string; phone: string }[];
  pdfAttachment?: GeneratedPdfAttachment | null;
  pdfAutoDownloaded?: boolean;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const PdfSheetPreview: React.FC<{ data: SummaryPdfPreviewData }> = ({ data }) => {
  const pctClamped = Math.max(0, Math.min(100, data.avancoFisico));

  return (
    <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-300 bg-white shadow-inner">
      {/* Header Banner */}
      <div className="flex items-start justify-between gap-3 bg-slate-900 px-4 py-3.5 text-white border-b-2 border-emerald-500">
        <div className="min-w-0">
          <p className="text-[9px] font-bold tracking-wider text-emerald-400">
            MAISOBRA · RESUMO EXECUTIVO DA OBRA
          </p>
          <h4 className="mt-0.5 truncate text-sm font-bold text-white">{data.nome}</h4>
          <p className="truncate text-[10px] text-slate-300">
            {data.endereco}
            {data.clienteNome ? ` · Cliente: ${data.clienteNome}` : ''}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-300">
            Prazo: {data.prazoGeral} | Emitido em {data.emittedStr}
          </p>
        </div>
        {data.codigoObra && (
          <div className="shrink-0 rounded-md bg-slate-800 px-2.5 py-1.5 text-center">
            <p className="text-[8px] font-bold tracking-wider text-slate-400">CÓDIGO DA OBRA</p>
            <p className="font-mono text-xs font-bold text-white">{data.codigoObra}</p>
          </div>
        )}
      </div>

      <div className="space-y-4 p-4 text-slate-900">
        {/* Indicadores Gerais */}
        <div>
          <p className="border-b border-slate-200 pb-1 text-[11px] font-bold text-slate-900">
            Indicadores Gerais
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 border-l-4 border-l-emerald-500 bg-slate-50 p-2">
              <p className="text-[9px] font-bold uppercase text-slate-500">Avanço Físico Total</p>
              <p className="text-sm font-bold tabular-nums">{formatNumber(data.avancoFisico, 1)}%</p>
              <p className="text-[9px] text-slate-600">
                {data.etapasConcluidas} de {data.etapasTotal} etapas concluídas
              </p>
            </div>
            <div className="rounded-md border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 p-2">
              <p className="text-[9px] font-bold uppercase text-slate-500">Metragem do Imóvel</p>
              <p className="text-sm font-bold tabular-nums">{formatNumber(data.metragemImovel)} m²</p>
              <p className="text-[9px] text-slate-600">{data.fotosCount} foto(s) registrada(s)</p>
            </div>
            <div
              className={`rounded-md border border-slate-200 border-l-4 bg-slate-50 p-2 ${
                data.etapasAtrasadas > 0 ? 'border-l-red-600' : 'border-l-slate-500'
              }`}
            >
              <p className="text-[9px] font-bold uppercase text-slate-500">Status das Etapas</p>
              <p className="text-sm font-bold tabular-nums">{data.etapasTotal} etapa(s)</p>
              <p className="text-[9px] text-slate-600">
                {data.etapasEmAndamento} em andamento · {data.etapasAtrasadas} em atenção
              </p>
            </div>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${pctClamped}%` }}
            />
          </div>
        </div>

        {/* Financeiro */}
        {data.canSeeFinance ? (
          <div>
            <p className="border-b border-slate-200 pb-1 text-[11px] font-bold text-slate-900">
              Resumo Financeiro da Obra
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-md border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Valor Total Previsto</p>
                <p className="text-xs font-bold tabular-nums">
                  {formatCurrency(data.valorTotalPrevistoImovel)}
                </p>
                <p className="text-[9px] text-slate-600">
                  {data.valorPorM2Acabado > 0
                    ? `m² acabado: ${formatCurrency(data.valorPorM2Acabado)}/m²`
                    : 'Orçamento base previsto'}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 border-l-4 border-l-slate-900 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Custo Total da Obra</p>
                <p className="text-xs font-bold tabular-nums">
                  {formatCurrency(data.custoTotalDaObra)}
                </p>
                <p className="text-[9px] text-slate-600">
                  {data.totalPrejuizo > 0
                    ? `Inclui prejuízo: ${formatCurrency(data.totalPrejuizo)}`
                    : 'Sem prejuízos extras'}
                </p>
              </div>
              <div
                className={`rounded-md border border-slate-200 border-l-4 bg-slate-50 p-2 ${
                  data.excedenteValorPrevisto > 0 ? 'border-l-red-600' : 'border-l-emerald-500'
                }`}
              >
                <p className="text-[9px] font-bold uppercase text-slate-500">Custo Total Efetivo</p>
                <p className="text-xs font-bold tabular-nums">
                  {formatCurrency(data.custoTotalEfetivo)}
                </p>
                <p className="text-[9px] text-slate-600">
                  {data.excedenteValorPrevisto > 0
                    ? `Excedente: +${formatCurrency(data.excedenteValorPrevisto)}`
                    : 'Dentro do valor previsto'}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 border-l-4 border-l-emerald-500 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Valores Pagos</p>
                <p className="text-xs font-bold tabular-nums">{formatCurrency(data.totalPago)}</p>
                <p className="text-[9px] text-slate-600">
                  {formatNumber(data.pctPago, 1)}% do previsto
                </p>
              </div>
              <div className="rounded-md border border-slate-200 border-l-4 border-l-amber-600 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Em Aberto</p>
                <p className="text-xs font-bold tabular-nums">{formatCurrency(data.totalEmAberto)}</p>
                <p className="text-[9px] text-slate-600">Lançamentos pendentes</p>
              </div>
              <div className="rounded-md border border-slate-200 border-l-4 border-l-slate-500 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Restante p/ Término</p>
                <p className="text-xs font-bold tabular-nums">
                  {formatCurrency(data.valorRestanteObra)}
                </p>
                <p className="text-[9px] text-slate-600">
                  {data.valorM2MoContrato > 0
                    ? `M.O. contrato: ${formatCurrency(data.valorM2MoContrato)}/m²`
                    : 'Saldo a executar'}
                </p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-md border border-slate-200 border-l-4 border-l-red-600 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Perdas &amp; Retrabalhos</p>
                <p className="text-xs font-bold tabular-nums">{formatCurrency(data.totalPerdas)}</p>
                <p className="text-[9px] text-slate-600">{data.perdasCount} registro(s)</p>
              </div>
              <div className="rounded-md border border-slate-200 border-l-4 border-l-sky-500 bg-slate-50 p-2">
                <p className="text-[9px] font-bold uppercase text-slate-500">Estoque em Obra</p>
                <p className="text-xs font-bold tabular-nums">{formatCurrency(data.valorEstoque)}</p>
                <p className="text-[9px] text-slate-600">{data.estoqueCount} item(ns)</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md border border-slate-200 border-l-4 border-l-red-600 bg-slate-50 p-2">
              <p className="text-[9px] font-bold uppercase text-slate-500">Perdas &amp; Retrabalhos</p>
              <p className="text-xs font-bold">{data.perdasCount} registro(s)</p>
            </div>
            <div className="rounded-md border border-slate-200 border-l-4 border-l-sky-500 bg-slate-50 p-2">
              <p className="text-[9px] font-bold uppercase text-slate-500">Estoque em Obra</p>
              <p className="text-xs font-bold">{data.estoqueCount} item(ns)</p>
            </div>
          </div>
        )}

        {/* Etapas */}
        <div>
          <p className="border-b border-slate-200 pb-1 text-[11px] font-bold text-slate-900">
            Etapas da Obra ({data.etapasTotal})
          </p>
          {data.etapasRows.length === 0 ? (
            <p className="py-2 text-[10px] italic text-slate-500">
              Nenhuma etapa cadastrada até o momento.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-[10px]">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-2 py-1 font-bold">Etapa</th>
                    <th className="px-2 py-1 font-bold">Status</th>
                    <th className="px-2 py-1 font-bold">Prazo</th>
                    <th className="px-2 py-1 text-right font-bold">Avanço</th>
                    <th className="px-2 py-1 font-bold">Prev./Exec.</th>
                    {data.canSeeFinance && (
                      <th className="px-2 py-1 text-right font-bold">Custo Efet.</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.etapasRows.map((row, idx) => (
                    <tr key={`${row.nome}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                      <td className="px-2 py-1 font-medium text-slate-900">{row.nome}</td>
                      <td
                        className={`px-2 py-1 font-medium ${
                          row.statusText === 'Concluída'
                            ? 'text-emerald-700'
                            : row.statusText === 'Atrasada'
                              ? 'text-red-600'
                              : row.statusText === 'Em andamento'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {row.statusText}
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap text-slate-600">{row.prazo}</td>
                      <td className="px-2 py-1 text-right font-bold tabular-nums">
                        {formatNumber(row.pct, 0)}%
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap text-slate-600">{row.medicao}</td>
                      {data.canSeeFinance && (
                        <td className="px-2 py-1 text-right whitespace-nowrap font-medium tabular-nums">
                          {formatCurrency(row.custoEtapa)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1.5 text-[9px] italic text-slate-500">
                Obs.: Os apontamentos de metragem das etapas não são acumulativos entre si.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  isOpen,
  onClose,
  defaultPhone = '',
  defaultRecipientLabel = '',
  defaultMessage,
  presets = [],
  pdfAttachment = null,
  pdfAutoDownloaded = false,
}) => {
  const [phone, setPhone] = useState(defaultPhone);
  const [message, setMessage] = useState(defaultMessage);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(pdfAutoDownloaded);
  const [showPreview, setShowPreview] = useState(false);
  const [shareNote, setShareNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPhone(defaultPhone);
      setMessage(defaultMessage);
      setCopied(false);
      setDownloaded(pdfAutoDownloaded);
      setShowPreview(false);
      setShareNote('');
    }
  }, [isOpen, defaultPhone, defaultMessage, pdfAutoDownloaded]);

  if (!isOpen) return null;

  const waUrl = buildWhatsAppUrl(phone, message);
  const nativeShareAvailable = Boolean(pdfAttachment && canSharePdfFile(pdfAttachment.file));
  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfAttachment) return;
    triggerPdfDownload(pdfAttachment);
    setDownloaded(true);
    setShareNote(
      'PDF salvo no seu dispositivo! Agora clique em "Abrir no WhatsApp" e anexe o arquivo (clipe).'
    );
  };

  const handleDownloadAndOpen = () => {
    if (pdfAttachment) {
      triggerPdfDownload(pdfAttachment);
      setDownloaded(true);
      setShareNote(
        'PDF baixado! Ao abrir o WhatsApp, anexe o arquivo baixado na conversa (ícone de clipe ou arrastando o arquivo).'
      );
    }
  };

  const handleSharePdf = async () => {
    if (!pdfAttachment) return;
    setShareNote('');
    const result = await sharePdfFile(pdfAttachment, 'Resumo da Obra — MaisObra', message);
    if (result === 'shared') {
      onClose();
    } else if (result === 'unsupported') {
      triggerPdfDownload(pdfAttachment);
      setDownloaded(true);
      setShareNote(
        'Este navegador não enviou o arquivo direto. O PDF foi baixado — anexe-o na conversa do WhatsApp.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 id="wa-modal-title" className="text-base font-semibold text-slate-900">
                {pdfAttachment ? 'Enviar Resumo em PDF via WhatsApp' : 'Enviar via WhatsApp'}
              </h3>
              {defaultRecipientLabel && (
                <p className="text-xs text-slate-500">Destinatário: {defaultRecipientLabel}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar janela"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6">
          {pdfAttachment && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      Resumo em PDF pronto ({formatFileSize(pdfAttachment.blob.size)})
                    </p>
                    <p className="text-[11px] font-mono text-slate-600 truncate">
                      {pdfAttachment.fileName}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-emerald-900">
                      {isMobileDevice && nativeShareAvailable
                        ? 'No celular, toque em "Enviar PDF no WhatsApp" para enviar o arquivo anexado diretamente.'
                        : 'O WhatsApp não permite anexar arquivos automaticamente pelo link. Baixe o PDF (ou use Compartilhar) e anexe na conversa aberta.'}
                    </p>
                    {shareNote && (
                      <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                        {shareNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPreview ? 'Ocultar prévia' : 'Visualizar PDF'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  {downloaded ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  {downloaded ? 'Baixar PDF novamente' : 'Baixar PDF'}
                </button>
                {nativeShareAvailable && (
                  <button
                    type="button"
                    onClick={() => void handleSharePdf()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    {isMobileDevice ? 'Enviar PDF no WhatsApp' : 'Compartilhar PDF'}
                  </button>
                )}
              </div>

              {showPreview && <PdfSheetPreview data={pdfAttachment.previewData} />}
            </div>
          )}

          {presets.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                Contatos da obra
              </label>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPhone(preset.phone)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      phone === preset.phone && preset.phone
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label} {preset.phone ? `· ${preset.phone}` : '· Sem número'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="wa-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
              Telefone / WhatsApp (com DDD)
            </label>
            <input
              id="wa-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex: (11) 99999-9999"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-msg" className="mb-1.5 block text-xs font-medium text-slate-700">
              Mensagem formatada
            </label>
            <textarea
              id="wa-msg"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 rounded-b-xl shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copiado' : 'Copiar texto'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              Fechar
            </button>
            {pdfAttachment && isMobileDevice && nativeShareAvailable ? (
              <button
                type="button"
                onClick={() => void handleSharePdf()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Enviar PDF no WhatsApp</span>
              </button>
            ) : (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (pdfAttachment) {
                    handleDownloadAndOpen();
                  } else {
                    onClose();
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <span>{pdfAttachment ? 'Baixar PDF e abrir WhatsApp' : 'Abrir no WhatsApp'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
