import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eraser,
  Eye,
  FileText,
  Info,
  MapPin,
  PackageCheck,
  Paperclip,
  PenTool,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Fornecedor,
  ObraProject,
  RequisicaoAnexo,
  RequisicaoAssinatura,
  RequisicaoItem,
  RequisicaoStatus,
  UnitMeasure,
  UserRole,
} from '../types';
import {
  formatCurrency,
  formatDateBR,
  formatNumber,
  generateSignatureHash,
} from '../utils/format';
import {
  buildDriveFileViewUrl,
  extractDriveFileId,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { NavSignal } from '../utils/navTopics';
import { DriveImage } from './DriveImage';
import {
  ReceberRequisicaoModal,
  ReceiveRequisicaoPayload,
} from './ReceberRequisicaoModal';

interface RequisicoesViewProps {
  project: ObraProject;
  fornecedores: Fornecedor[];
  activeRole: UserRole;
  actorName: string;
  canManage: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onNavigateToEstoque: () => void;
  onAddRequisicao: (input: {
    material: string;
    descricao: string;
    tipoSugerido?: string;
    quantidade: number;
    unidade: UnitMeasure;
    etapaId: string;
    destino: string;
    fornecedorSugerido?: string;
    precoUnitarioSugerido?: number;
    precoUnitarioPago?: number;
    estoqueItemId?: string;
  }) => RequisicaoItem;
  onUpdateRequisicao: (
    id: string,
    patch: Partial<
      Pick<
        RequisicaoItem,
        | 'material'
        | 'descricao'
        | 'tipoSugerido'
        | 'quantidade'
        | 'unidade'
        | 'etapaId'
        | 'destino'
        | 'fornecedorSugerido'
        | 'precoUnitarioSugerido'
        | 'precoUnitarioPago'
        | 'fornecedorAprovado'
        | 'observacaoGestor'
        | 'estoqueItemId'
      >
    > & { exigirNovaAssinatura?: boolean }
  ) => void;
  onSignRequisicao: (id: string, assinatura: RequisicaoAssinatura) => void;
  onApproveRequisicao: (
    id: string,
    payload: {
      precoUnitarioPago?: number;
      fornecedorAprovado?: string;
      observacaoGestor?: string;
    }
  ) => void;
  onRejectRequisicao: (id: string, motivo: string) => void;
  onReceiveRequisicao: (id: string, payload: ReceiveRequisicaoPayload) => void;
  onDeleteRequisicao: (id: string) => void;
}

const UNITS: UnitMeasure[] = ['sc', 'un', 'm³', 'm²', 'm', 'kg', 'L'];

const STATUS_META: Record<
  RequisicaoStatus,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  rascunho: {
    label: 'Aguard. Assinatura',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: PenTool,
  },
  pendente_aprovacao: {
    label: 'Aguard. Aprovação',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
    icon: Clock,
  },
  aprovada: {
    label: 'Pendente no Estoque',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
    icon: PackageCheck,
  },
  recebida: {
    label: 'Recebida no Estoque',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: CheckCircle2,
  },
  recusada: {
    label: 'Recusada',
    className: 'border-red-200 bg-red-50 text-red-700',
    icon: XCircle,
  },
};

export const RequisicoesView: React.FC<RequisicoesViewProps> = ({
  project,
  fornecedores,
  activeRole,
  actorName,
  canManage,
  navSignal,
  onTopicSync,
  onNavigateToEstoque,
  onAddRequisicao,
  onUpdateRequisicao,
  onSignRequisicao,
  onApproveRequisicao,
  onRejectRequisicao,
  onReceiveRequisicao,
  onDeleteRequisicao,
}) => {
  const isGestor = activeRole === 'gestor';
  const canCreateOrEdit = canManage && (activeRole === 'gestor' || activeRole === 'construtor');
  const requisicoes = project.requisicoes || [];

  const [statusFilter, setStatusFilter] = useState<'todas' | RequisicaoStatus>('todas');
  const [searchTerm, setSearchTerm] = useState('');

  // Form Modal (Create / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<RequisicaoItem | null>(null);
  const [estoqueItemId, setEstoqueItemId] = useState('');
  const [material, setMaterial] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipoSugerido, setTipoSugerido] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('un');
  const [etapaId, setEtapaId] = useState('');
  const [destino, setDestino] = useState('');
  const [fornecedorSugerido, setFornecedorSugerido] = useState('');
  const [precoUnitarioSugerido, setPrecoUnitarioSugerido] = useState('');
  const [precoUnitarioPago, setPrecoUnitarioPago] = useState('');
  const [exigirNovaAssinatura, setExigirNovaAssinatura] = useState(false);

  // Signature Modal
  const [signingReq, setSigningReq] = useState<RequisicaoItem | null>(null);
  const [signerName, setSignerName] = useState(actorName);
  const [signerDoc, setSignerDoc] = useState('');
  const [hasStroke, setHasStroke] = useState(false);
  const [signingBusy, setSigningBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Gestor Approve / Reject Modal
  const [reviewReq, setReviewReq] = useState<RequisicaoItem | null>(null);
  const [reviewMode, setReviewMode] = useState<'aprovar' | 'recusar'>('aprovar');
  const [reviewPrecoUnit, setReviewPrecoUnit] = useState('');
  const [reviewFornecedor, setReviewFornecedor] = useState('');
  const [reviewObs, setReviewObs] = useState('');
  const [reviewMotivoRecusa, setReviewMotivoRecusa] = useState('');

  // Receive into Estoque Modal
  const [receivingReq, setReceivingReq] = useState<RequisicaoItem | null>(null);

  // Preview Attachment Modal
  const [previewAnexo, setPreviewAnexo] = useState<RequisicaoAnexo | null>(null);

  // Delete confirmation modal (never use window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<RequisicaoItem | null>(null);

  useEffect(() => {
    if (!navSignal || navSignal.type !== 'status') return;
    const valid: Array<'todas' | RequisicaoStatus> = [
      'todas',
      'rascunho',
      'pendente_aprovacao',
      'aprovada',
      'recebida',
      'recusada',
    ];
    if (valid.includes(navSignal.value as 'todas' | RequisicaoStatus)) {
      setStatusFilter(navSignal.value as 'todas' | RequisicaoStatus);
    }
  }, [navSignal?.seq]);

  useEffect(() => {
    onTopicSync?.(`req:${statusFilter}`);
  }, [statusFilter, onTopicSync]);

  // Initialize signature canvas
  useEffect(() => {
    if (!signingReq) return;
    setSignerName(actorName || signingReq.criadoPorNome || '');
    setSignerDoc('');
    setHasStroke(false);
    const raf = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    });
    return () => cancelAnimationFrame(raf);
  }, [signingReq, actorName]);

  const etapaNameById = useMemo(() => {
    const map = new Map<string, string>();
    project.etapas.forEach((e) => map.set(e.id, e.nome));
    return map;
  }, [project.etapas]);

  const summary = useMemo(() => {
    const aguardAprov = requisicoes.filter((r) => r.status === 'pendente_aprovacao').length;
    const pendentesEstoque = requisicoes.filter((r) => r.status === 'aprovada').length;
    const recebidas = requisicoes.filter((r) => r.status === 'recebida').length;
    const totalValorPago = requisicoes
      .filter((r) => r.status === 'aprovada' || r.status === 'recebida')
      .reduce((acc, r) => acc + (r.precoTotalPago ?? r.precoTotalSugerido ?? 0), 0);
    return { aguardAprov, pendentesEstoque, recebidas, totalValorPago };
  }, [requisicoes]);

  const filteredReqs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return requisicoes.filter((req) => {
      if (statusFilter !== 'todas' && req.status !== statusFilter) return false;
      if (!q) return true;
      const etapaNome = (etapaNameById.get(req.etapaId) || '').toLowerCase();
      return (
        req.numero.toLowerCase().includes(q) ||
        req.material.toLowerCase().includes(q) ||
        req.descricao.toLowerCase().includes(q) ||
        req.destino.toLowerCase().includes(q) ||
        etapaNome.includes(q) ||
        (req.fornecedorSugerido || '').toLowerCase().includes(q) ||
        (req.fornecedorAprovado || '').toLowerCase().includes(q) ||
        (req.tipoSugerido || '').toLowerCase().includes(q)
      );
    });
  }, [requisicoes, statusFilter, searchTerm, etapaNameById]);

  const resetForm = () => {
    setEditingReq(null);
    setEstoqueItemId('');
    setMaterial('');
    setDescricao('');
    setTipoSugerido('');
    setQuantidade('');
    setUnidade('un');
    setEtapaId('');
    setDestino('');
    setFornecedorSugerido('');
    setPrecoUnitarioSugerido('');
    setPrecoUnitarioPago('');
    setExigirNovaAssinatura(false);
  };

  const openCreateModal = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditModal = (req: RequisicaoItem) => {
    setEditingReq(req);
    setEstoqueItemId(req.estoqueItemId || '');
    setMaterial(req.material);
    setDescricao(req.descricao);
    setTipoSugerido(req.tipoSugerido || '');
    setQuantidade(String(req.quantidade));
    setUnidade(req.unidade);
    setEtapaId(req.etapaId || '');
    setDestino(req.destino);
    setFornecedorSugerido(req.fornecedorSugerido || '');
    setPrecoUnitarioSugerido(
      typeof req.precoUnitarioSugerido === 'number' ? String(req.precoUnitarioSugerido) : ''
    );
    setPrecoUnitarioPago(
      typeof req.precoUnitarioPago === 'number' ? String(req.precoUnitarioPago) : ''
    );
    setExigirNovaAssinatura(Boolean(req.assinaturaRequisitor && req.status !== 'aprovada'));
    setFormOpen(true);
  };

  const handleSelectStockItem = (id: string) => {
    setEstoqueItemId(id);
    if (!id) return;
    const item = project.estoque.find((e) => e.id === id);
    if (item) {
      setMaterial(item.material);
      setUnidade(item.unidade);
      if (!precoUnitarioSugerido && item.custoUnitario > 0) {
        setPrecoUnitarioSugerido(String(item.custoUnitario));
      }
    }
  };

  const handleSaveForm = (e: React.FormEvent, signAfter = false) => {
    e.preventDefault();
    const qty = Math.max(0.01, Number(quantidade) || 0);
    if (!material.trim() || qty <= 0) return;

    const unitSug =
      precoUnitarioSugerido.trim() === ''
        ? undefined
        : Math.max(0, Number(precoUnitarioSugerido) || 0);
    const unitPago =
      isGestor && precoUnitarioPago.trim() !== ''
        ? Math.max(0, Number(precoUnitarioPago) || 0)
        : undefined;

    if (editingReq) {
      onUpdateRequisicao(editingReq.id, {
        material,
        descricao,
        tipoSugerido,
        quantidade: qty,
        unidade,
        etapaId,
        destino,
        fornecedorSugerido,
        precoUnitarioSugerido: unitSug,
        ...(isGestor ? { precoUnitarioPago: unitPago } : {}),
        estoqueItemId: estoqueItemId || undefined,
        exigirNovaAssinatura: signAfter ? false : exigirNovaAssinatura,
      });
      const target = editingReq;
      setFormOpen(false);
      resetForm();
      if (signAfter) {
        setSigningReq(target);
      }
    } else {
      const created = onAddRequisicao({
        material,
        descricao,
        tipoSugerido,
        quantidade: qty,
        unidade,
        etapaId,
        destino,
        fornecedorSugerido,
        precoUnitarioSugerido: unitSug,
        precoUnitarioPago: unitPago,
        estoqueItemId: estoqueItemId || undefined,
      });
      setFormOpen(false);
      resetForm();
      if (signAfter) {
        setSigningReq(created);
      }
    }
  };

  // Canvas pointer helpers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirmSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingReq || !canvasRef.current || !hasStroke || !signerName.trim()) return;
    setSigningBusy(true);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const now = new Date().toISOString();
      const hash = await generateSignatureHash(
        `${signingReq.id}|${signingReq.numero}|${signingReq.material}|${signingReq.quantidade}|${signerName.trim()}|${now}`
      );
      onSignRequisicao(signingReq.id, {
        nome: signerName.trim(),
        perfil: activeRole,
        documento: signerDoc.trim() || undefined,
        assinadoEm: now,
        assinaturaDataUrl: dataUrl,
        hashVerificacao: hash,
      });
      setSigningReq(null);
    } finally {
      setSigningBusy(false);
    }
  };

  const openReviewModal = (req: RequisicaoItem, mode: 'aprovar' | 'recusar') => {
    setReviewReq(req);
    setReviewMode(mode);
    const defaultPrice = req.precoUnitarioPago ?? req.precoUnitarioSugerido;
    setReviewPrecoUnit(typeof defaultPrice === 'number' ? String(defaultPrice) : '');
    setReviewFornecedor(req.fornecedorAprovado || req.fornecedorSugerido || '');
    setReviewObs(req.observacaoGestor || '');
    setReviewMotivoRecusa('');
  };

  const handleConfirmReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewReq) return;
    if (reviewMode === 'aprovar') {
      onApproveRequisicao(reviewReq.id, {
        precoUnitarioPago:
          reviewPrecoUnit.trim() === ''
            ? undefined
            : Math.max(0, Number(reviewPrecoUnit) || 0),
        fornecedorAprovado: reviewFornecedor.trim() || undefined,
        observacaoGestor: reviewObs.trim() || undefined,
      });
    } else {
      onRejectRequisicao(reviewReq.id, reviewMotivoRecusa.trim() || 'Recusada pelo gestor.');
    }
    setReviewReq(null);
  };

  const formQtyNum = Math.max(0, Number(quantidade) || 0);
  const formSugTotal = formQtyNum * Math.max(0, Number(precoUnitarioSugerido) || 0);
  const formPaidTotal = formQtyNum * Math.max(0, Number(precoUnitarioPago) || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Requisições de Materiais</h1>
          <p className="text-xs text-slate-500">
            Solicite materiais com destino e assinatura do requisitor, aprove com o preço pago e dê entrada no Estoque com nota ou romaneio
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNavigateToEstoque}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <PackageCheck className="h-3.5 w-3.5 text-emerald-700" />
            Ver Estoque
          </button>
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Requisição
            </button>
          )}
        </div>
      </div>

      {/* Info note about Estoque independence */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-700" />
        <p className="leading-relaxed">
          Toda requisição aprovada fica automaticamente <strong>pendente de recebimento no Estoque</strong> até a entrega e conferência com Nota Fiscal ou Romaneio. A entrada direta manual no <strong>Estoque</strong> continua independente e não exige requisição.
        </p>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">Aguard. Aprovação</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {summary.aguardAprov}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">Pendentes no Estoque</span>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              summary.pendentesEstoque > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {summary.pendentesEstoque}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">Recebidas no Estoque</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {summary.recebidas}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-medium text-slate-500">Total Aprovado / Pago</span>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
            {formatCurrency(summary.totalValorPago)}
          </p>
        </div>
      </section>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todas', label: 'Todas' },
              { id: 'rascunho', label: 'Aguard. Assinatura' },
              { id: 'pendente_aprovacao', label: 'Aguard. Aprovação' },
              { id: 'aprovada', label: 'Pendentes no Estoque' },
              { id: 'recebida', label: 'Recebidas' },
              { id: 'recusada', label: 'Recusadas' },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar material, nº REQ, destino..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* List */}
      {filteredReqs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 px-6 text-center">
          <ClipboardCheck className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">
            {requisicoes.length === 0
              ? 'Nenhuma requisição registrada'
              : 'Nenhuma requisição encontrada neste filtro'}
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            {requisicoes.length === 0
              ? 'Crie o primeiro pedido de material informando quantidade, destino, sugestão de tipo/fornecedor/preço e assinatura do requisitor.'
              : 'Tente mudar o filtro de status ou limpar o termo de busca.'}
          </p>
          {canCreateOrEdit && requisicoes.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar Primeira Requisição
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReqs.map((req) => {
            const meta = STATUS_META[req.status];
            const StatusIcon = meta.icon;
            const etapaNome = req.etapaId ? etapaNameById.get(req.etapaId) : '';
            const canEditThis = canCreateOrEdit && req.status !== 'recebida';
            const canDeleteThis =
              isGestor || (activeRole === 'construtor' && req.status !== 'aprovada' && req.status !== 'recebida');

            return (
              <article
                key={req.id}
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
              >
                {/* Top Row */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700">
                        {req.numero}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.className}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Por {req.criadoPorNome} ({req.criadoPorRole === 'gestor' ? 'Gestor' : 'Construtor'}) ·{' '}
                        {formatDateBR(req.criadoEm)}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">
                      {req.material}{' '}
                      <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                        ({formatNumber(req.quantidade)} {req.unidade})
                      </span>
                    </h3>

                    {req.descricao && (
                      <p className="text-xs text-slate-600 leading-relaxed">{req.descricao}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <strong className="text-slate-800">Destino:</strong>{' '}
                        {req.destino || etapaNome || 'Geral da Obra'}
                        {req.destino && etapaNome ? ` · ${etapaNome}` : ''}
                      </span>
                      {req.tipoSugerido && (
                        <span>
                          <strong className="text-slate-800">Tipo sugerido:</strong> {req.tipoSugerido}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Prices Box */}
                  <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
                    {(req.fornecedorSugerido || typeof req.precoUnitarioSugerido === 'number') && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Sugestão
                        </span>
                        {typeof req.precoTotalSugerido === 'number' && (
                          <span className="block font-mono text-xs font-semibold text-slate-800 tabular-nums">
                            {formatCurrency(req.precoTotalSugerido)}
                          </span>
                        )}
                        {req.fornecedorSugerido && (
                          <span className="block text-[11px] text-slate-500">
                            {req.fornecedorSugerido}
                          </span>
                        )}
                      </div>
                    )}

                    {(req.fornecedorAprovado || typeof req.precoUnitarioPago === 'number') && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                          Preço Pago (Gestor)
                        </span>
                        {typeof req.precoTotalPago === 'number' && (
                          <span className="block font-mono text-xs font-bold text-emerald-900 tabular-nums">
                            {formatCurrency(req.precoTotalPago)}
                          </span>
                        )}
                        {req.fornecedorAprovado && (
                          <span className="block text-[11px] text-emerald-800">
                            {req.fornecedorAprovado}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Rejection reason */}
                {req.status === 'recusada' && req.motivoRecusa && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                    <strong>Motivo da recusa ({req.aprovadoPorNome || 'Gestor'}):</strong>{' '}
                    {req.motivoRecusa}
                  </div>
                )}

                {/* Signature & Receipt info row */}
                <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {req.assinaturaRequisitor ? (
                      <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5">
                        <img
                          src={req.assinaturaRequisitor.assinaturaDataUrl}
                          alt={`Assinatura de ${req.assinaturaRequisitor.nome}`}
                          className="h-7 w-20 rounded border border-emerald-100 bg-white object-contain"
                        />
                        <div className="leading-tight">
                          <span className="flex items-center gap-1 font-semibold text-emerald-900">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Assinada por {req.assinaturaRequisitor.nome}
                          </span>
                          <span className="block font-mono text-[10px] text-emerald-700">
                            {formatDateBR(req.assinaturaRequisitor.assinadoEm)} · Hash{' '}
                            {req.assinaturaRequisitor.hashVerificacao.slice(0, 10)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-800">
                        <PenTool className="h-3.5 w-3.5" />
                        Pendente de assinatura do requisitor
                      </span>
                    )}

                    {req.status === 'recebida' && (
                      <div className="text-xs text-slate-600">
                        <strong className="text-emerald-800">Recebida:</strong>{' '}
                        {formatNumber(req.quantidadeRecebida ?? req.quantidade)} {req.unidade} por{' '}
                        {req.recebidoPorNome}
                        {req.recebidoEm ? ` em ${formatDateBR(req.recebidoEm)}` : ''}
                      </div>
                    )}
                  </div>

                  {/* Attachments */}
                  {req.anexosRecebimento && req.anexosRecebimento.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {req.anexosRecebimento.map((anx) => {
                        const fid = extractDriveFileId(anx.url);
                        const safeHref = fid
                          ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(fid))
                          : null;
                        return (
                          <div
                            key={anx.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                          >
                            <Paperclip className="h-3 w-3 text-blue-700" />
                            <span className="max-w-[130px] truncate font-medium text-slate-700">
                              {anx.nome}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPreviewAnexo(anx)}
                              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                              title="Visualizar anexo"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                            {isDrivePhotoRef(anx.url) && safeHref ? (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                                title="Abrir no Google Drive"
                              >
                                <Download className="h-3 w-3" />
                              </a>
                            ) : (
                              <a
                                href={anx.url}
                                download={anx.nome}
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                                title="Baixar anexo"
                              >
                                <Download className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  {canEditThis && (
                    <button
                      type="button"
                      onClick={() => openEditModal(req)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  )}

                  {canCreateOrEdit &&
                    (req.status === 'rascunho' ||
                      req.status === 'recusada' ||
                      (req.status === 'pendente_aprovacao' && !req.assinaturaRequisitor)) && (
                      <button
                        type="button"
                        onClick={() => setSigningReq(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        {req.status === 'recusada' ? 'Assinar e Reenviar' : 'Assinar Requisição'}
                      </button>
                    )}

                  {isGestor && (req.status === 'pendente_aprovacao' || req.status === 'rascunho') && (
                    <>
                      <button
                        type="button"
                        onClick={() => openReviewModal(req, 'recusar')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                        Recusar
                      </button>
                      <button
                        type="button"
                        onClick={() => openReviewModal(req, 'aprovar')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        Aprovar Pedido
                      </button>
                    </>
                  )}

                  {canCreateOrEdit && req.status === 'aprovada' && (
                    <button
                      type="button"
                      onClick={() => setReceivingReq(req)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Dar Entrada no Estoque + NF/Romaneio
                    </button>
                  )}

                  {canDeleteThis && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(req)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Excluir requisição"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingReq ? `Editar Requisição ${editingReq.numero}` : 'Nova Requisição de Material'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => handleSaveForm(e, false)}
              className="overflow-y-auto p-6 space-y-4"
            >
              {project.estoque.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vincular a um item já cadastrado no Estoque (opcional)
                  </label>
                  <select
                    value={estoqueItemId}
                    onChange={(e) => handleSelectStockItem(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Selecionar manualmente / material novo</option>
                    {project.estoque.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.material} (Saldo: {formatNumber(item.quantidadeAtual)} {item.unidade})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Material solicitado *
                  </label>
                  <input
                    type="text"
                    required
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="Ex: Cimento CP-II 50kg, Vergalhão 10mm..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Etapa da Obra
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
                    Destino (onde será utilizado) *
                  </label>
                  <input
                    type="text"
                    required
                    value={destino}
                    onChange={(e) => setDestino(e.target.value)}
                    placeholder="Ex: Laje do pavimento superior, muro frontal..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição e observações
                </label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Detalhes técnicos, urgência, medidas, marca preferencial..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Suggestion Section */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  Sugestão do Requisitor (tipo, fornecedor e preço estimado)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Tipo / Especificação sugerida
                    </label>
                    <input
                      type="text"
                      value={tipoSugerido}
                      onChange={(e) => setTipoSugerido(e.target.value)}
                      placeholder="Ex: Votoran estrutural"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Fornecedor sugerido
                    </label>
                    <input
                      type="text"
                      list="req-fornecedores-list"
                      value={fornecedorSugerido}
                      onChange={(e) => setFornecedorSugerido(e.target.value)}
                      placeholder="Nome da loja / fornecedor"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <datalist id="req-fornecedores-list">
                      {fornecedores.map((f) => (
                        <option key={f.id} value={f.nome} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Preço Unit. Sugerido (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={precoUnitarioSugerido}
                      onChange={(e) => setPrecoUnitarioSugerido(e.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
                {formSugTotal > 0 && (
                  <p className="text-right font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                    Total estimado: {formatCurrency(formSugTotal)}
                  </p>
                )}
              </div>

              {/* Gestor Paid Price Override */}
              {isGestor && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-emerald-900">
                      Preço Pago Definido pelo Gestor (R$ / {unidade})
                    </label>
                    {formPaidTotal > 0 && (
                      <span className="font-mono text-xs font-bold text-emerald-900 tabular-nums">
                        Total pago: {formatCurrency(formPaidTotal)}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={precoUnitarioPago}
                    onChange={(e) => setPrecoUnitarioPago(e.target.value)}
                    placeholder="Opcional agora — pode ser definido na aprovação"
                    className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {editingReq?.assinaturaRequisitor && editingReq.status !== 'aprovada' && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={exigirNovaAssinatura}
                    onChange={(e) => setExigirNovaAssinatura(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  Solicitar nova assinatura do requisitor após salvar esta alteração
                </label>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Salvar Requisição
                </button>
                {(!editingReq || !editingReq.assinaturaRequisitor) && (
                  <button
                    type="button"
                    onClick={(e) => handleSaveForm(e as unknown as React.FormEvent, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    Salvar e Assinar
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signature Modal */}
      {signingReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Assinatura do Requisitor · {signingReq.numero}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {signingReq.material} ({formatNumber(signingReq.quantidade)} {signingReq.unidade})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSigningReq(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSignature} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome do Requisitor *
                  </label>
                  <input
                    type="text"
                    required
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CPF / Matrícula (opcional)
                  </label>
                  <input
                    type="text"
                    value={signerDoc}
                    onChange={(e) => setSignerDoc(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Desenhe sua assinatura abaixo *
                  </label>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    <Eraser className="h-3 w-3" />
                    Limpar
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={170}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full touch-none rounded-xl border border-slate-300 bg-white cursor-crosshair"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSigningReq(null)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!hasStroke || !signerName.trim() || signingBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {signingBusy ? 'Assinando...' : 'Assinar e Enviar p/ Aprovação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Gestor Approve / Reject Modal */}
      {reviewReq && isGestor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-sm font-bold text-slate-900">
                {reviewMode === 'aprovar' ? 'Aprovar Requisição' : 'Recusar Requisição'} ·{' '}
                {reviewReq.numero}
              </h3>
              <button
                type="button"
                onClick={() => setReviewReq(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReview} className="space-y-4 p-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-900">
                  {reviewReq.material} ({formatNumber(reviewReq.quantidade)} {reviewReq.unidade})
                </p>
                {reviewReq.destino && <p className="text-slate-600">Destino: {reviewReq.destino}</p>}
                {reviewReq.tipoSugerido && (
                  <p className="text-slate-600">Tipo sugerido: {reviewReq.tipoSugerido}</p>
                )}
                {typeof reviewReq.precoUnitarioSugerido === 'number' && (
                  <p className="text-slate-600">
                    Preço sugerido:{' '}
                    <strong className="font-mono">
                      {formatCurrency(reviewReq.precoUnitarioSugerido)} / {reviewReq.unidade}
                    </strong>{' '}
                    (Total: {formatCurrency(reviewReq.precoTotalSugerido || 0)})
                  </p>
                )}
              </div>

              {reviewMode === 'aprovar' ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Preço Unitário Pago (R$ / {reviewReq.unidade})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={reviewPrecoUnit}
                        onChange={(e) => setReviewPrecoUnit(e.target.value)}
                        placeholder="0,00"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Fornecedor Definido
                      </label>
                      <input
                        type="text"
                        list="req-fornecedores-review"
                        value={reviewFornecedor}
                        onChange={(e) => setReviewFornecedor(e.target.value)}
                        placeholder="Fornecedor aprovado"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                      <datalist id="req-fornecedores-review">
                        {fornecedores.map((f) => (
                          <option key={f.id} value={f.nome} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                  {reviewPrecoUnit.trim() !== '' && (
                    <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs">
                      <span className="font-medium text-emerald-800">Total pago determinado:</span>
                      <span className="font-mono font-bold text-emerald-900 tabular-nums">
                        {formatCurrency(
                          reviewReq.quantidade * Math.max(0, Number(reviewPrecoUnit) || 0)
                        )}
                      </span>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Observação do Gestor (opcional)
                    </label>
                    <input
                      type="text"
                      value={reviewObs}
                      onChange={(e) => setReviewObs(e.target.value)}
                      placeholder="Condição de pagamento, prazo de entrega..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Motivo da recusa *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reviewMotivoRecusa}
                    onChange={(e) => setReviewMotivoRecusa(e.target.value)}
                    placeholder="Explique o motivo para o requisitor ajustar ou cancelar..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-red-600 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setReviewReq(null)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                    reviewMode === 'aprovar'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {reviewMode === 'aprovar' ? (
                    <>
                      <ThumbsUp className="h-3.5 w-3.5" />
                      Aprovar e Enviar p/ Estoque
                    </>
                  ) : (
                    <>
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Confirmar Recusa
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive into Estoque Modal (Shared) */}
      <ReceberRequisicaoModal
        project={project}
        requisicao={receivingReq}
        actorName={actorName}
        isGestor={isGestor}
        onClose={() => setReceivingReq(null)}
        onConfirm={onReceiveRequisicao}
      />

      {/* Attachment Preview Modal */}
      {previewAnexo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-blue-700" />
                <span className="truncate text-sm font-semibold text-slate-900">
                  {previewAnexo.nome}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAnexo(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-auto bg-slate-900/5 p-4 flex items-center justify-center min-h-[260px]">
              {isDrivePhotoRef(previewAnexo.url) ? (
                <DriveImage
                  src={previewAnexo.url}
                  alt={previewAnexo.nome}
                  className="max-h-[65vh] w-auto rounded-lg object-contain"
                />
              ) : previewAnexo.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewAnexo.url}
                  title={previewAnexo.nome}
                  className="h-[65vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewAnexo.url}
                  alt={previewAnexo.nome}
                  className="max-h-[65vh] w-auto rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Excluir requisição {deleteTarget.numero}?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              O pedido de <strong>{deleteTarget.material}</strong> será removido da lista de requisições. Movimentações já registradas no Estoque não são apagadas.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteRequisicao(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
