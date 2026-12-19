import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eraser,
  FileSignature,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DocumentoAssinatura, ObraProject, UnitMeasure, UserRole } from '../types';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatNumber,
  generateSignatureHash,
  todayISO,
} from '../utils/format';
import { NavSignal } from '../utils/navTopics';

interface AssinaturasViewProps {
  project: ObraProject;
  activeRole: UserRole;
  canSign: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddDoc: (doc: Omit<DocumentoAssinatura, 'id'>) => void;
  onSignDoc: (
    id: string,
    payload: {
      assinanteNome: string;
      assinanteDocumento: string;
      assinantePerfil: UserRole;
      assinaturaDataUrl: string;
      hashVerificacao: string;
    }
  ) => void;
  onDeleteDoc: (id: string) => void;
  embedded?: boolean;
  signatureLocked?: boolean;
  onRequestUpgrade?: () => void;
}

const PROVIDERS: DocumentoAssinatura['provedor'][] = [
  'Assinatura Nativa MaisObra',
  'ICP-Brasil / Gov.br',
  'Clicksign',
  'DocuSign',
];

export const AssinaturasView: React.FC<AssinaturasViewProps> = ({
  project,
  activeRole,
  canSign,
  navSignal,
  onTopicSync,
  onAddDoc,
  onSignDoc,
  onDeleteDoc,
  embedded = false,
  signatureLocked = false,
  onRequestUpgrade,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [signingDoc, setSigningDoc] = useState<DocumentoAssinatura | null>(null);
  const [statusFilter, setStatusFilter] = useState<'todos' | 'pendente' | 'assinado'>('todos');

  useEffect(() => {
    if (embedded || !navSignal || navSignal.type !== 'status') return;
    if (navSignal.value === 'todos' || navSignal.value === 'pendente' || navSignal.value === 'assinado') {
      setStatusFilter(navSignal.value);
    }
  }, [embedded, navSignal?.seq]);

  useEffect(() => {
    if (!embedded) {
      onTopicSync?.(`status:${statusFilter}`);
    }
  }, [embedded, statusFilter, onTopicSync]);

  // Create form
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<DocumentoAssinatura['tipo']>('Boletim de Medição');
  const [etapaId, setEtapaId] = useState('');
  const [resumo, setResumo] = useState('');
  const [valorReferencia, setValorReferencia] = useState('');
  const [metragemReferencia, setMetragemReferencia] = useState('');
  const [unidadeReferencia, setUnidadeReferencia] = useState<UnitMeasure>('m²');
  const [provedor, setProvedor] =
    useState<DocumentoAssinatura['provedor']>('Assinatura Nativa MaisObra');

  // Sign pad state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [assinanteNome, setAssinanteNome] = useState('');
  const [assinanteDocumento, setAssinanteDocumento] = useState('');

  useEffect(() => {
    if (signingDoc && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      setHasStroke(false);
      setAssinanteNome(
        activeRole === 'cliente'
          ? project.clienteNome || ''
          : project.responsavelTecnico || ''
      );
      setAssinanteDocumento('');
    }
  }, [signingDoc, activeRole, project]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStroke(true);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      setHasStroke(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddDoc({
      titulo: titulo.trim(),
      tipo,
      criadoEm: todayISO(),
      etapaId,
      resumo: resumo.trim(),
      valorReferencia: Math.max(0, Number(valorReferencia) || 0),
      metragemReferencia: Math.max(0, Number(metragemReferencia) || 0),
      unidadeReferencia,
      provedor,
      status: 'pendente',
    });
    setTitulo('');
    setResumo('');
    setValorReferencia('');
    setMetragemReferencia('');
    setCreateOpen(false);
  };

  const handleConfirmSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingDoc || !canvasRef.current || !hasStroke) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const hash = await generateSignatureHash(
      `${signingDoc.id}|${assinanteNome}|${assinanteDocumento}|${new Date().toISOString()}`
    );
    onSignDoc(signingDoc.id, {
      assinanteNome: assinanteNome.trim(),
      assinanteDocumento: assinanteDocumento.trim(),
      assinantePerfil: activeRole,
      assinaturaDataUrl: dataUrl,
      hashVerificacao: hash,
    });
    setSigningDoc(null);
  };

  const getStageName = (id: string) =>
    project.etapas.find((e) => e.id === id)?.nome || 'Geral da Obra';

  const pendentesCount = project.assinaturas.filter((d) => d.status === 'pendente').length;
  const assinadosCount = project.assinaturas.filter((d) => d.status === 'assinado').length;

  return (
    <div className="space-y-6">
      <div
        className={`flex flex-col gap-4 ${
          embedded ? 'rounded-xl border border-slate-200 bg-white p-6' : ''
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            {embedded && <FileSignature className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />}
            <div>
              {embedded ? (
                <h2 className="text-base font-bold text-slate-900">
                  Assinatura Digital &amp; Aprovações
                </h2>
              ) : (
                <h1 className="text-xl font-bold text-slate-900">
                  Assinatura Digital &amp; Aprovações
                </h1>
              )}
              <p className="text-xs text-slate-500">
                Integração com ICP-Brasil, Gov.br, Clicksign, DocuSign e assinatura eletrônica nativa com hash SHA-256
              </p>
            </div>
          </div>

          {canSign && (
            <button
              type="button"
              onClick={() => {
                if (signatureLocked) {
                  onRequestUpgrade?.();
                  return;
                }
                setCreateOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto ${
                signatureLocked
                  ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {signatureLocked ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {signatureLocked ? 'Assinatura Digital (Plano Prata+)' : 'Novo Documento p/ Assinatura'}
            </button>
          )}
        </div>

        {signatureLocked && (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Módulo <strong>Assinatura Digital</strong> bloqueado no Plano Bronze. Faça upgrade para o <strong>Plano Prata</strong> para assinar documentos com hash SHA-256.
              </span>
            </div>
            {onRequestUpgrade && (
              <button
                type="button"
                onClick={onRequestUpgrade}
                className="shrink-0 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                Liberar Recurso
              </button>
            )}
          </div>
        )}

        {embedded && project.assinaturas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            {(
              [
                { id: 'todos', label: `Todos (${project.assinaturas.length})` },
                { id: 'pendente', label: `Pendentes (${pendentesCount})` },
                { id: 'assinado', label: `Assinados (${assinadosCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {project.assinaturas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <FileSignature className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">
            Nenhum documento enviado para assinatura
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Crie boletins de medição, termos de entrega de etapa ou envie relatórios fotográficos para assinatura digital do cliente e responsável técnico.
          </p>
          {canSign && (
            <button
              type="button"
              onClick={() => {
                if (signatureLocked) {
                  onRequestUpgrade?.();
                  return;
                }
                setCreateOpen(true);
              }}
              className={`mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
                signatureLocked
                  ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {signatureLocked ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {signatureLocked ? 'Desbloquear Assinatura Digital' : 'Emitir Primeiro Documento'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {project.assinaturas
            .filter((d) => statusFilter === 'todos' || d.status === statusFilter)
            .map((doc) => (
            <article
              key={doc.id}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-blue-700">{doc.tipo}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.provedor}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateBR(doc.criadoEm)}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">{doc.titulo}</h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      doc.status === 'assinado' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {doc.status === 'assinado' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                    {doc.status === 'assinado' ? 'Assinado' : 'Pendente'}
                  </span>
                </div>

                {doc.resumo && <p className="text-xs text-slate-600">{doc.resumo}</p>}

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-700 tabular-nums pt-1">
                  <span>Etapa: {getStageName(doc.etapaId)}</span>
                  {doc.metragemReferencia > 0 && (
                    <span>
                      Medição: {formatNumber(doc.metragemReferencia)} {doc.unidadeReferencia}
                    </span>
                  )}
                  {doc.valorReferencia > 0 && (
                    <span>Valor: {formatCurrency(doc.valorReferencia)}</span>
                  )}
                </div>
              </div>

              {doc.status === 'assinado' && doc.assinaturaDataUrl ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="h-4 w-4" />
                      Autenticado digitalmente
                    </div>
                    <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                      SHA-256: {doc.hashVerificacao}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <img
                      src={doc.assinaturaDataUrl}
                      alt={`Assinatura de ${doc.assinanteNome}`}
                      className="h-14 w-36 rounded border border-emerald-200 bg-white object-contain p-1"
                    />
                    <div className="text-xs text-slate-700">
                      <p className="font-semibold">{doc.assinanteNome}</p>
                      <p className="text-slate-500">
                        Doc: {doc.assinanteDocumento} · Perfil: {doc.assinantePerfil}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        Em {formatDateTimeBR(doc.assinadoEm || '')}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  {canSign ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (signatureLocked) {
                          onRequestUpgrade?.();
                          return;
                        }
                        setSigningDoc(doc);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                        signatureLocked
                          ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      {signatureLocked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <FileSignature className="h-3.5 w-3.5" />
                      )}
                      {signatureLocked ? 'Bloqueado no Plano Bronze' : 'Assinar Documento Agora'}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Sem permissão de assinatura</span>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteDoc(doc.id)}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Remover documento"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Create Document Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Novo Documento para Assinatura Digital
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Título *</label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Boletim de Medição #01 — Fundação"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value as DocumentoAssinatura['tipo'])}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Boletim de Medição">Boletim de Medição</option>
                    <option value="Orçamento / Proposta Comercial">
                      Orçamento / Proposta Comercial
                    </option>
                    <option value="Relatório Fotográfico">Relatório Fotográfico</option>
                    <option value="Diário de Obra">Diário de Obra</option>
                    <option value="Termo de Entrega">Termo de Entrega</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Integração / Provedor
                  </label>
                  <select
                    value={provedor}
                    onChange={(e) =>
                      setProvedor(e.target.value as DocumentoAssinatura['provedor'])
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Metragem Ref.
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metragemReferencia}
                    onChange={(e) => setMetragemReferencia(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={unidadeReferencia}
                    onChange={(e) => setUnidadeReferencia(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {(['m²', 'm³', 'm', 'un', 'vb'] as UnitMeasure[]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Valor Ref. (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorReferencia}
                    onChange={(e) => setValorReferencia(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição / Escopo para Aprovação
                </label>
                <textarea
                  rows={2}
                  value={resumo}
                  onChange={(e) => setResumo(e.target.value)}
                  placeholder="Detalhe os itens medidos ou serviços entregues..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Gerar Documento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signature Pad Modal */}
      {signingDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Assinar Digitalmente</h3>
                <p className="text-xs text-slate-500">
                  {signingDoc.titulo} · {signingDoc.provedor}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSigningDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSignature} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome Completo do Signatário *
                  </label>
                  <input
                    type="text"
                    required
                    value={assinanteNome}
                    onChange={(e) => setAssinanteNome(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CPF / CREA / CAU *
                  </label>
                  <input
                    type="text"
                    required
                    value={assinanteDocumento}
                    onChange={(e) => setAssinanteDocumento(e.target.value)}
                    placeholder="000.000.000-00 ou CREA"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Desenhe sua assinatura no quadro abaixo *
                  </label>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={460}
                  height={160}
                  onPointerDown={startDraw}
                  onPointerMove={draw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className="w-full touch-none rounded-lg border border-slate-300 bg-white cursor-crosshair"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSigningDoc(null)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!hasStroke}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirmar e Autenticar Assinatura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
