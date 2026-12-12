import React, { useEffect, useState } from 'react';
import {
  Bug,
  Check,
  Copy,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { BugReportItem, UserRole } from '../types';
import { formatDateTimeBR } from '../utils/format';

interface BugReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTabLabel: string;
  activeRole: UserRole;
  userName?: string;
  projectName?: string;
  bugReports: BugReportItem[];
  onAddBugReport: (report: Omit<BugReportItem, 'id' | 'criadoEm'>) => BugReportItem;
  onDeleteBugReport: (id: string) => void;
  onOpenWhatsApp?: (message?: string, phone?: string, label?: string) => void;
}

const CATEGORIA_OPTIONS: {
  id: BugReportItem['categoria'];
  label: string;
}[] = [
  { id: 'visual', label: 'Visual / Layout' },
  { id: 'dados_sync', label: 'Dados / Sincronização' },
  { id: 'calculo', label: 'Cálculos / Valores' },
  { id: 'performance', label: 'Lentidão / Travamento' },
  { id: 'outro', label: 'Outro erro' },
];

export const BugReportModal: React.FC<BugReportModalProps> = ({
  isOpen,
  onClose,
  activeTabLabel,
  activeRole,
  userName,
  projectName,
  bugReports,
  onAddBugReport,
  onDeleteBugReport,
  onOpenWhatsApp,
}) => {
  const [categoria, setCategoria] = useState<BugReportItem['categoria']>('visual');
  const [tela, setTela] = useState(activeTabLabel || 'Tela Inicial');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [contato, setContato] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTela(activeTabLabel || 'Tela Inicial');
      setSavedNotice(false);
    }
  }, [isOpen, activeTabLabel]);

  if (!isOpen) return null;

  const buildTechnicalContext = () => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Desconhecido';
    const viewport =
      typeof window !== 'undefined'
        ? `${window.innerWidth}x${window.innerHeight}`
        : 'N/A';
    return `Tela: ${tela} · Perfil: ${activeRole}${
      projectName ? ` · Obra: ${projectName}` : ''
    } · Viewport: ${viewport} · UA: ${ua.slice(0, 120)}`;
  };

  const formatReportText = (r: BugReportItem) =>
    `*Relato de Bug / Erro — MaisObra*\n` +
    `• Categoria: ${CATEGORIA_OPTIONS.find((c) => c.id === r.categoria)?.label || r.categoria}\n` +
    `• Tela afetada: ${r.tela}\n` +
    `• Título: ${r.titulo}\n` +
    `• Descrição: ${r.descricao}\n` +
    (r.contato ? `• Contato: ${r.contato}\n` : '') +
    `• Contexto: ${r.contextoTecnico}\n` +
    `• Data: ${formatDateTimeBR(r.criadoEm)}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !descricao.trim()) return;
    onAddBugReport({
      categoria,
      tela: tela.trim() || 'Tela Inicial',
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      contato: contato.trim() || undefined,
      autorPerfil: activeRole,
      autorNome: userName?.trim() || undefined,
      contextoTecnico: buildTechnicalContext(),
    });
    setTitulo('');
    setDescricao('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3500);
  };

  const handleCopyReport = async (report: BugReportItem) => {
    try {
      await navigator.clipboard.writeText(formatReportText(report));
      setCopiedId(report.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-700 border border-red-100">
              <Bug className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Reportar Bug ou Erro do App
              </h2>
              <p className="text-xs text-slate-500">
                Descreva o problema encontrado para correção rápida.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tipo de Problema *
                </label>
                <select
                  value={categoria}
                  onChange={(e) =>
                    setCategoria(e.target.value as BugReportItem['categoria'])
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {CATEGORIA_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tela / Aba Afetada *
                </label>
                <input
                  type="text"
                  required
                  value={tela}
                  onChange={(e) => setTela(e.target.value)}
                  placeholder="Ex: Painel Geral, Diário de Obra..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Resumo do Erro *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex: Botão não salva quando clico em confirmar"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                O que aconteceu e como reproduzir *
              </label>
              <textarea
                required
                rows={3}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Explique o que você estava fazendo, o que esperava que acontecesse e o erro exibido..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Seu WhatsApp ou E-mail (opcional)
              </label>
              <input
                type="text"
                value={contato}
                onChange={(e) => setContato(e.target.value)}
                placeholder="Para retorno do suporte técnico"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {savedNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <Check className="h-4 w-4 shrink-0" />
                Relato registrado com diagnóstico automático! Você pode copiá-lo ou enviá-lo pelo WhatsApp abaixo.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
              >
                <Send className="h-3.5 w-3.5" />
                Registrar Relato
              </button>
            </div>
          </form>

          {/* Registered Bug Reports */}
          {bugReports.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Relatos Registrados ({bugReports.length})
              </h3>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {bugReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {rep.titulo}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rep.tela} ·{' '}
                          {CATEGORIA_OPTIONS.find((c) => c.id === rep.categoria)?.label} ·{' '}
                          {formatDateTimeBR(rep.criadoEm)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyReport(rep)}
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-slate-900"
                          title="Copiar resumo técnico"
                        >
                          {copiedId === rep.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {onOpenWhatsApp && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWhatsApp(
                                formatReportText(rep),
                                '',
                                'Suporte Técnico MaisObra'
                              )
                            }
                            className="rounded-md bg-emerald-700 p-1.5 text-white hover:bg-emerald-800"
                            title="Enviar relato pelo WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteBugReport(rep.id)}
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          title="Excluir relato"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2">{rep.descricao}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
