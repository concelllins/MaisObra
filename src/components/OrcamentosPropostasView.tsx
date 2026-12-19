import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eraser,
  FileSignature,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  DocumentoAssinatura,
  Fornecedor,
  ObraProject,
  UserRole,
  VisitanteEmpresaCadastro,
  VisitanteEnvioAssinatura,
  VisitanteEnvioItem,
  VisitanteEnvioStatus,
  VisitanteEnvioTipo,
} from '../types';
import { PROPOSTA_CATEGORIAS } from '../utils/categories';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  generateSignatureHash,
  todayISO,
} from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import { AssinaturasView } from './AssinaturasView';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  buildDriveFileViewUrl,
  extractDriveFileId,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

interface OrcamentosPropostasViewProps {
  project: ObraProject;
  fornecedores: Fornecedor[];
  activeRole: UserRole;
  canManage: boolean;
  canManageSuppliers: boolean;
  canSign: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddEnvio: (item: Omit<VisitanteEnvioItem, 'id' | 'criadoEm'>) => VisitanteEnvioItem;
  onUpdateEnvio: (id: string, patch: Partial<VisitanteEnvioItem>) => void;
  onDeleteEnvio: (id: string) => void;
  onAddFornecedor: (forn: Omit<Fornecedor, 'id'>) => void;
  onAddSignatureDoc: (doc: Omit<DocumentoAssinatura, 'id'>) => DocumentoAssinatura | void;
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
  onDeleteSignatureDoc: (id: string) => void;
  onOpenWhatsApp: (message: string, phone?: string, label?: string) => void;
  signatureLocked?: boolean;
  onRequestSignatureUpgrade?: () => void;
}

const SIGNATURE_PROVIDERS: DocumentoAssinatura['provedor'][] = [
  'Assinatura Nativa MaisObra',
  'ICP-Brasil / Gov.br',
  'Clicksign',
  'DocuSign',
];

const TIPO_LABELS: Record<VisitanteEnvioTipo, string> = {
  proposta: 'Proposta Comercial',
  orcamento: 'Orçamento',
  foto_produto: 'Foto de Produto',
  foto_servico_acabado: 'Serviço Acabado',
};

const STATUS_META: Record<
  VisitanteEnvioStatus,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  recebida: {
    label: 'Recebida',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    borderClass: 'border-blue-200',
  },
  em_analise: {
    label: 'Em Análise',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
  },
  aprovada: {
    label: 'Aprovada',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
  },
  recusada: {
    label: 'Recusada',
    textClass: 'text-red-700',
    bgClass: 'bg-red-50',
    borderClass: 'border-red-200',
  },
};

export const OrcamentosPropostasView: React.FC<OrcamentosPropostasViewProps> = ({
  project,
  fornecedores,
  activeRole,
  canManage,
  canManageSuppliers,
  canSign,
  navSignal,
  onTopicSync,
  onAddEnvio,
  onUpdateEnvio,
  onDeleteEnvio,
  onAddFornecedor,
  onAddSignatureDoc,
  onSignDoc,
  onDeleteSignatureDoc,
  onOpenWhatsApp,
  signatureLocked = false,
  onRequestSignatureUpgrade,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [tipoFilter, setTipoFilter] = useState<'todos' | VisitanteEnvioTipo>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | VisitanteEnvioStatus>('todos');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);

  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.type === 'tipo') {
      setTipoFilter(navSignal.value as 'todos' | VisitanteEnvioTipo);
      setStatusFilter('todos');
      setSelectedItemId(null);
    } else if (navSignal.type === 'status') {
      setStatusFilter(navSignal.value as 'todos' | VisitanteEnvioStatus);
      setTipoFilter('todos');
      setSelectedItemId(null);
    }
  }, [navSignal?.seq]);

  useEffect(() => {
    if (!onTopicSync) return;
    if (statusFilter !== 'todos') {
      onTopicSync(`status:${statusFilter}`);
    } else {
      onTopicSync(`tipo:${tipoFilter}`);
    }
  }, [tipoFilter, statusFilter, onTopicSync]);

  // Manual creation modal (for Gestor/Construtor to add quotes received externally)
  const [createOpen, setCreateOpen] = useState(false);
  const [mTipo, setMTipo] = useState<VisitanteEnvioTipo>('orcamento');
  const [mCategoria, setMCategoria] = useState(PROPOSTA_CATEGORIAS[0]);
  const [mTitulo, setMTitulo] = useState('');
  const [mDescricao, setMDescricao] = useState('');
  const [mEtapaId, setMEtapaId] = useState('');
  const [mValor, setMValor] = useState('');
  const [mPrazo, setMPrazo] = useState('');
  const [mCondicoes, setMCondicoes] = useState('');
  const [mRazaoSocial, setMRazaoSocial] = useState('');
  const [mCnpj, setMCnpj] = useState('');
  const [mResponsavel, setMResponsavel] = useState('');
  const [mTelefone, setMTelefone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mArquivoNome, setMArquivoNome] = useState('');
  const [mArquivoDataUrl, setMArquivoDataUrl] = useState('');
  const [mAssinaturaHabilitada, setMAssinaturaHabilitada] = useState(false);
  const [mAssinaturaProvedor, setMAssinaturaProvedor] =
    useState<DocumentoAssinatura['provedor']>('Assinatura Nativa MaisObra');

  // Optional per-proposal digital signature pad modal
  const [signingItem, setSigningItem] = useState<VisitanteEnvioItem | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sigIsDrawing, setSigIsDrawing] = useState(false);
  const [sigHasStroke, setSigHasStroke] = useState(false);
  const [sigNome, setSigNome] = useState('');
  const [sigDocumento, setSigDocumento] = useState('');
  const [sigProvedor, setSigProvedor] =
    useState<DocumentoAssinatura['provedor']>('Assinatura Nativa MaisObra');
  const [sigSyncRegistry, setSigSyncRegistry] = useState(true);

  const driveUpload = useDrivePhotoUpload(project);

  const allItems = project.visitanteEnvios || [];

  const getResolvedSignature = (item: VisitanteEnvioItem): VisitanteEnvioAssinatura | null => {
    const sig = item.assinaturaDigital;
    const linkedDoc = sig?.assinaturaDocId
      ? project.assinaturas.find((d) => d.id === sig.assinaturaDocId)
      : undefined;
    if (linkedDoc && linkedDoc.status === 'assinado' && sig?.status !== 'assinado') {
      return {
        habilitada: true,
        status: 'assinado',
        provedor: linkedDoc.provedor,
        assinaturaDocId: linkedDoc.id,
        assinanteNome: linkedDoc.assinanteNome,
        assinanteDocumento: linkedDoc.assinanteDocumento,
        assinantePerfil: linkedDoc.assinantePerfil,
        assinadoEm: linkedDoc.assinadoEm,
        assinaturaDataUrl: linkedDoc.assinaturaDataUrl,
        hashVerificacao: linkedDoc.hashVerificacao,
      };
    }
    return sig || null;
  };

  const getItemCategory = (item: VisitanteEnvioItem): string => {
    const raw = item.categoria?.trim() || item.empresaSnapshot?.especialidade?.trim();
    return raw || 'Outros / Geral';
  };

  const getItemStatus = (item: VisitanteEnvioItem): VisitanteEnvioStatus =>
    item.status || 'recebida';

  const getEtapaName = (etapaId?: string) => {
    if (!etapaId) return 'Geral / Múltiplas etapas';
    return project.etapas.find((e) => e.id === etapaId)?.nome || 'Etapa não encontrada';
  };

  const selectedItem = useMemo(
    () => allItems.find((i) => i.id === selectedItemId) || null,
    [allItems, selectedItemId]
  );

  useEffect(() => {
    if (selectedItem) {
      setNotesDraft(selectedItem.observacoesGestor || '');
      setNotesSaved(false);
    }
  }, [selectedItem?.id]);

  useEffect(() => {
    if (signingItem && sigCanvasRef.current) {
      const ctx = sigCanvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height);
      }
      setSigHasStroke(false);
      setSigNome(
        activeRole === 'cliente'
          ? project.clienteNome || ''
          : project.responsavelTecnico || ''
      );
      setSigDocumento('');
      setSigProvedor(
        signingItem.assinaturaDigital?.provedor || 'Assinatura Nativa MaisObra'
      );
      setSigSyncRegistry(true);
    }
  }, [signingItem, activeRole, project.clienteNome, project.responsavelTecnico]);

  const getSigPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getSigPointerPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setSigIsDrawing(true);
    setSigHasStroke(true);
  };

  const drawSig = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sigIsDrawing) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getSigPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endSigDraw = () => {
    setSigIsDrawing(false);
  };

  const clearSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      setSigHasStroke(false);
    }
  };

  const handleSendProposalToQueue = (
    item: VisitanteEnvioItem,
    provedor: DocumentoAssinatura['provedor'] = item.assinaturaDigital?.provedor ||
      'Assinatura Nativa MaisObra'
  ) => {
    const existingDoc = item.assinaturaDigital?.assinaturaDocId
      ? project.assinaturas.find((d) => d.id === item.assinaturaDigital?.assinaturaDocId)
      : undefined;

    let docId = existingDoc?.id;
    if (!docId) {
      const created = onAddSignatureDoc({
        titulo: `${TIPO_LABELS[item.tipo]}: ${item.titulo}`,
        tipo: 'Orçamento / Proposta Comercial',
        criadoEm: todayISO(),
        etapaId: item.etapaId || '',
        resumo: [
          item.empresaSnapshot.razaoSocial
            ? `Empresa: ${item.empresaSnapshot.razaoSocial}`
            : '',
          item.descricao,
        ]
          .filter(Boolean)
          .join(' — '),
        valorReferencia: item.valorProposto || 0,
        metragemReferencia: 0,
        unidadeReferencia: 'vb',
        provedor,
        status: 'pendente',
      });
      if (created && typeof created === 'object' && 'id' in created) {
        docId = created.id;
      }
    }

    onUpdateEnvio(item.id, {
      assinaturaDigital: {
        ...(item.assinaturaDigital || { status: 'pendente' }),
        habilitada: true,
        status: item.assinaturaDigital?.status || 'pendente',
        provedor,
        assinaturaDocId: docId || item.assinaturaDigital?.assinaturaDocId,
      },
    });
  };

  const handleConfirmProposalSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingItem || !sigCanvasRef.current || !sigHasStroke) return;
    const dataUrl = sigCanvasRef.current.toDataURL('image/png');
    const nowIso = new Date().toISOString();
    const hash = await generateSignatureHash(
      `${signingItem.id}|${sigNome}|${sigDocumento}|${nowIso}`
    );

    let linkedDocId = signingItem.assinaturaDigital?.assinaturaDocId;
    if (sigSyncRegistry) {
      const existingDoc = linkedDocId
        ? project.assinaturas.find((d) => d.id === linkedDocId)
        : undefined;
      if (!existingDoc) {
        const created = onAddSignatureDoc({
          titulo: `${TIPO_LABELS[signingItem.tipo]}: ${signingItem.titulo}`,
          tipo: 'Orçamento / Proposta Comercial',
          criadoEm: todayISO(),
          etapaId: signingItem.etapaId || '',
          resumo: [
            signingItem.empresaSnapshot.razaoSocial
              ? `Empresa: ${signingItem.empresaSnapshot.razaoSocial}`
              : '',
            signingItem.descricao,
          ]
            .filter(Boolean)
            .join(' — '),
          valorReferencia: signingItem.valorProposto || 0,
          metragemReferencia: 0,
          unidadeReferencia: 'vb',
          provedor: sigProvedor,
          status: 'pendente',
        });
        if (created && typeof created === 'object' && 'id' in created) {
          linkedDocId = created.id;
        }
      }
      if (linkedDocId) {
        onSignDoc(linkedDocId, {
          assinanteNome: sigNome.trim(),
          assinanteDocumento: sigDocumento.trim(),
          assinantePerfil: activeRole,
          assinaturaDataUrl: dataUrl,
          hashVerificacao: hash,
        });
      }
    }

    onUpdateEnvio(signingItem.id, {
      assinaturaDigital: {
        habilitada: true,
        status: 'assinado',
        provedor: sigProvedor,
        assinaturaDocId: linkedDocId,
        assinanteNome: sigNome.trim(),
        assinanteDocumento: sigDocumento.trim(),
        assinantePerfil: activeRole,
        assinadoEm: nowIso,
        assinaturaDataUrl: dataUrl,
        hashVerificacao: hash,
      },
    });
    setSigningItem(null);
  };

  // Distinct categories present in current items
  const categoryStats = useMemo(() => {
    const map = new Map<string, { count: number; totalValue: number }>();
    allItems.forEach((item) => {
      const cat = getItemCategory(item);
      const curr = map.get(cat) || { count: 0, totalValue: 0 };
      map.set(cat, {
        count: curr.count + 1,
        totalValue: curr.totalValue + (item.valorProposto || 0),
      });
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allItems.filter((item) => {
      const cat = getItemCategory(item);
      const status = getItemStatus(item);
      if (selectedCategory !== 'todas' && cat !== selectedCategory) return false;
      if (tipoFilter !== 'todos' && item.tipo !== tipoFilter) return false;
      if (statusFilter !== 'todos' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.titulo.toLowerCase().includes(q) ||
        item.descricao.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        item.empresaSnapshot.razaoSocial.toLowerCase().includes(q) ||
        item.empresaSnapshot.cnpj.toLowerCase().includes(q) ||
        item.empresaSnapshot.responsavel.toLowerCase().includes(q)
      );
    });
  }, [allItems, searchTerm, selectedCategory, tipoFilter, statusFilter]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, VisitanteEnvioItem[]>();
    filteredItems.forEach((item) => {
      const cat = getItemCategory(item);
      const list = map.get(cat) || [];
      list.push(item);
      map.set(cat, list);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [filteredItems]);

  const kpis = useMemo(() => {
    const totalCount = allItems.length;
    const aprovadasCount = allItems.filter((i) => getItemStatus(i) === 'aprovada').length;
    const emAnaliseCount = allItems.filter(
      (i) => getItemStatus(i) === 'em_analise' || getItemStatus(i) === 'recebida'
    ).length;
    const valorTotal = allItems.reduce((acc, i) => acc + (i.valorProposto || 0), 0);
    return { totalCount, aprovadasCount, emAnaliseCount, valorTotal };
  }, [allItems]);

  const isCompanyAlreadySupplier = (emp: VisitanteEmpresaCadastro) => {
    const cleanDoc = emp.cnpj.replace(/\D/g, '');
    const cleanName = emp.razaoSocial.trim().toLowerCase();
    return fornecedores.some(
      (f) =>
        (cleanDoc && f.documento.replace(/\D/g, '') === cleanDoc) ||
        (cleanName && f.nome.trim().toLowerCase() === cleanName)
    );
  };

  const handleImportSupplier = (emp: VisitanteEmpresaCadastro, cat: string) => {
    if ((!emp.razaoSocial && !emp.cnpj) || isCompanyAlreadySupplier(emp)) return;
    onAddFornecedor({
      nome: emp.razaoSocial || emp.responsavel || 'Proponente',
      documento: emp.cnpj,
      categoria: cat || emp.especialidade || 'Propostas / Orçamentos',
      whatsapp: emp.telefone,
      email: emp.email,
      cidade: emp.cidade,
      observacoes: emp.observacoes || 'Importado da aba Orçamentos / Propostas',
    });
  };

  const handleManualFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/i.test(file.name);
    if (isImage) {
      void driveUpload.uploadFiles([file], (results) => {
        const first = results[0];
        if (first) {
          setMArquivoNome(file.name);
          setMArquivoDataUrl(first.refUrl);
        }
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMArquivoNome(file.name);
        setMArquivoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddEnvio({
      tipo: mTipo,
      categoria: mCategoria,
      titulo: mTitulo.trim(),
      descricao: mDescricao.trim(),
      etapaId: mEtapaId || undefined,
      valorProposto: Math.max(0, Number(mValor) || 0) || undefined,
      prazoEntrega: mPrazo.trim() || undefined,
      condicoesPagamento: mCondicoes.trim() || undefined,
      arquivoNome: mArquivoNome || undefined,
      arquivoDataUrl: mArquivoDataUrl || undefined,
      status: 'recebida',
      assinaturaDigital: mAssinaturaHabilitada
        ? {
            habilitada: true,
            status: 'pendente',
            provedor: mAssinaturaProvedor,
          }
        : undefined,
      empresaSnapshot: {
        razaoSocial: mRazaoSocial.trim(),
        cnpj: mCnpj.trim(),
        responsavel: mResponsavel.trim(),
        telefone: mTelefone.trim(),
        email: mEmail.trim(),
        especialidade: mCategoria,
        cidade: '',
        observacoes: '',
      },
    });
    setMTitulo('');
    setMDescricao('');
    setMEtapaId('');
    setMValor('');
    setMPrazo('');
    setMCondicoes('');
    setMRazaoSocial('');
    setMCnpj('');
    setMResponsavel('');
    setMTelefone('');
    setMEmail('');
    setMArquivoNome('');
    setMArquivoDataUrl('');
    setMAssinaturaHabilitada(false);
    setMAssinaturaProvedor('Assinatura Nativa MaisObra');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Orçamentos & Propostas Recebidas
          </h1>
          <p className="text-xs text-slate-500">
            Todos os orçamentos, propostas comerciais e portfólios recebidos na obra {project.nome}, organizados por categoria. Clique em qualquer item para ver o detalhamento completo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (signatureLocked) {
                onRequestSignatureUpgrade?.();
                return;
              }
              document
                .getElementById('sec-orc-assinaturas')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              signatureLocked
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {signatureLocked ? (
              <Lock className="h-3.5 w-3.5 text-amber-600" />
            ) : (
              <FileSignature className="h-3.5 w-3.5 text-blue-700" />
            )}
            Assinatura Digital ({project.assinaturas.length})
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Orçamento / Proposta
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs text-slate-500">Propostas & Orçamentos</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {kpis.totalCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {categoryStats.length} categoria(s) ativa(s)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs text-slate-500">Aguardando / Em Análise</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {kpis.emAnaliseCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Pendentes de decisão</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs text-slate-500">Propostas Aprovadas</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {kpis.aprovadasCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Selecionadas para a obra</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs text-slate-500">Soma dos Valores Recebidos</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(kpis.valorTotal)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Considerando itens com valor</p>
        </div>
      </section>

      {/* Filters & Category Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, empresa, CNPJ ou categoria..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value as 'todos' | VisitanteEnvioTipo)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todos">Todos os tipos</option>
              <option value="proposta">Proposta Comercial</option>
              <option value="orcamento">Orçamento</option>
              <option value="foto_produto">Foto de Produto</option>
              <option value="foto_servico_acabado">Serviço Acabado</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todos' | VisitanteEnvioStatus)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="todos">Todos os status</option>
              <option value="recebida">Recebida</option>
              <option value="em_analise">Em Análise</option>
              <option value="aprovada">Aprovada</option>
              <option value="recusada">Recusada</option>
            </select>
          </div>
        </div>

        {/* Category Tabs */}
        {categoryStats.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setSelectedCategory('todas')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === 'todas'
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Todas as Categorias ({allItems.length})
            </button>
            {categoryStats.map(([cat, stat]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {cat} ({stat.count})
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Grouped Proposals by Category */}
      {groupedByCategory.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <FileSpreadsheet className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">
            Nenhum orçamento ou proposta encontrada
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Os orçamentos e propostas enviados pelo Portal do Visitante ou cadastrados manualmente aparecerão aqui separados por categoria.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Primeiro Orçamento / Proposta
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByCategory.map(([categoryName, items]) => {
            const categoryTotal = items.reduce((acc, i) => acc + (i.valorProposto || 0), 0);
            return (
              <section
                key={categoryName}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {/* Category Section Header */}
                <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-4 w-4 text-blue-700 shrink-0" />
                    <h2 className="text-sm font-bold text-slate-900">{categoryName}</h2>
                    <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      ({items.length} {items.length === 1 ? 'item' : 'itens'})
                    </span>
                  </div>
                  {categoryTotal > 0 && (
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      Total da categoria: {formatCurrency(categoryTotal)}
                    </span>
                  )}
                </div>

                {/* Clickable Proposals List inside Category */}
                <div className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const status = getItemStatus(item);
                    const statusInfo = STATUS_META[status];
                    const attachmentsCount =
                      (item.arquivoDataUrl ? 1 : 0) + (item.fotosUrls?.length || 0);
                    const resolvedSig = getResolvedSignature(item);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedItemId(item.id)}
                        className="flex w-full flex-col gap-3 px-5 py-4 text-left transition-colors hover:bg-blue-50/40 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${statusInfo.bgClass} ${statusInfo.borderClass} ${statusInfo.textClass}`}
                            >
                              {statusInfo.label}
                            </span>
                            <span className="font-semibold text-blue-700">
                              {TIPO_LABELS[item.tipo]}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-semibold text-slate-900">{item.titulo}</span>
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2">{item.descricao}</p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="h-3 w-3 text-slate-400" />
                              <strong className="text-slate-700">
                                {item.empresaSnapshot.razaoSocial || 'Proponente sem razão social'}
                              </strong>
                            </span>
                            {item.empresaSnapshot.cnpj && (
                              <span className="font-mono tabular-nums">
                                CNPJ: {item.empresaSnapshot.cnpj}
                              </span>
                            )}
                            {item.etapaId && <span>Etapa: {getEtapaName(item.etapaId)}</span>}
                            {item.prazoEntrega && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {item.prazoEntrega}
                              </span>
                            )}
                            <span className="font-mono tabular-nums">
                              {formatDateBR(item.criadoEm.split('T')[0])}
                            </span>
                            {attachmentsCount > 0 && (
                              <span className="font-medium text-blue-700">
                                {attachmentsCount} anexo(s)
                              </span>
                            )}
                            {resolvedSig?.status === 'assinado' ? (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <ShieldCheck className="h-3 w-3" />
                                Assinado digitalmente
                              </span>
                            ) : resolvedSig?.habilitada ? (
                              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                <FileSignature className="h-3 w-3" />
                                Assinatura pendente (opcional)
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end shrink-0">
                          {typeof item.valorProposto === 'number' && item.valorProposto > 0 ? (
                            <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                              {formatCurrency(item.valorProposto)}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">
                              Portfólio / Sem valor
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-blue-700">
                            Ver detalhamento →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Assinatura Digital & Aprovações integrada em Orçamentos & Propostas */}
      <section id="sec-orc-assinaturas" className="scroll-mt-20 pt-2">
        <AssinaturasView
          embedded
          project={project}
          activeRole={activeRole}
          canSign={canSign}
          onAddDoc={onAddSignatureDoc}
          onSignDoc={onSignDoc}
          onDeleteDoc={onDeleteSignatureDoc}
          signatureLocked={signatureLocked}
          onRequestUpgrade={onRequestSignatureUpgrade}
        />
      </section>

      {/* Modal: Detalhamento Completo da Proposta */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS_META[getItemStatus(selectedItem)].bgClass
                    } ${STATUS_META[getItemStatus(selectedItem)].borderClass} ${
                      STATUS_META[getItemStatus(selectedItem)].textClass
                    }`}
                  >
                    {STATUS_META[getItemStatus(selectedItem)].label}
                  </span>
                  <span className="font-semibold text-blue-700">
                    {TIPO_LABELS[selectedItem.tipo]}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    <Tag className="h-3 w-3" />
                    {getItemCategory(selectedItem)}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-slate-500 tabular-nums">
                    <Calendar className="h-3 w-3" />
                    {formatDateBR(selectedItem.criadoEm.split('T')[0])}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">{selectedItem.titulo}</h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                aria-label="Fechar detalhamento"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-6 space-y-6">
              {/* Commercial Terms Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-[11px] text-slate-500">Valor Proposto</span>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                    {typeof selectedItem.valorProposto === 'number' &&
                    selectedItem.valorProposto > 0
                      ? formatCurrency(selectedItem.valorProposto)
                      : 'Não informado'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-[11px] text-slate-500">Prazo de Entrega</span>
                  <p className="mt-1 text-xs font-semibold text-slate-900">
                    {selectedItem.prazoEntrega || 'A combinar'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-[11px] text-slate-500">Condições de Pagamento</span>
                  <p className="mt-1 text-xs font-semibold text-slate-900">
                    {selectedItem.condicoesPagamento || 'Não informado'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-[11px] text-slate-500">Etapa Vinculada</span>
                  <p className="mt-1 text-xs font-semibold text-slate-900 truncate">
                    {getEtapaName(selectedItem.etapaId)}
                  </p>
                </div>
              </div>

              {/* Description / Scope */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Descrição & Especificações da Proposta
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {selectedItem.descricao}
                </p>
              </div>

              {/* Proponent Company Details */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-700" />
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Dados da Empresa Proponente
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedItem.empresaSnapshot.telefone && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWhatsApp(
                            `Olá ${
                              selectedItem.empresaSnapshot.responsavel ||
                              selectedItem.empresaSnapshot.razaoSocial
                            }, sobre a proposta "${selectedItem.titulo}" para a obra *${
                              project.nome
                            }*:`,
                            selectedItem.empresaSnapshot.telefone,
                            selectedItem.empresaSnapshot.razaoSocial
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Chamar no WhatsApp
                      </button>
                    )}

                    {canManageSuppliers &&
                      (selectedItem.empresaSnapshot.razaoSocial ||
                        selectedItem.empresaSnapshot.cnpj) && (
                        <button
                          type="button"
                          disabled={isCompanyAlreadySupplier(selectedItem.empresaSnapshot)}
                          onClick={() =>
                            handleImportSupplier(
                              selectedItem.empresaSnapshot,
                              getItemCategory(selectedItem)
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                        >
                          {isCompanyAlreadySupplier(selectedItem.empresaSnapshot) ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Fornecedor Cadastrado
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" /> Cadastrar Fornecedor
                            </>
                          )}
                        </button>
                      )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">Razão Social</span>
                    <p className="font-semibold text-slate-900">
                      {selectedItem.empresaSnapshot.razaoSocial || 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">CNPJ</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums">
                      {selectedItem.empresaSnapshot.cnpj || 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Responsável / Contato</span>
                    <p className="font-semibold text-slate-900">
                      {selectedItem.empresaSnapshot.responsavel || 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">WhatsApp / Telefone</span>
                    <p className="font-mono text-slate-800 tabular-nums">
                      {selectedItem.empresaSnapshot.telefone || 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">E-mail</span>
                    <p className="text-slate-800">
                      {selectedItem.empresaSnapshot.email || 'Não informado'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Cidade / Especialidade</span>
                    <p className="text-slate-800">
                      {[
                        selectedItem.empresaSnapshot.cidade,
                        selectedItem.empresaSnapshot.especialidade,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Não informado'}
                    </p>
                  </div>
                </div>

                {selectedItem.empresaSnapshot.observacoes && (
                  <p className="border-t border-slate-200 pt-2 text-xs text-slate-600">
                    {selectedItem.empresaSnapshot.observacoes}
                  </p>
                )}
              </div>

              {/* Attachments & Photos */}
              {(selectedItem.arquivoDataUrl ||
                (selectedItem.fotosUrls && selectedItem.fotosUrls.length > 0)) && (
                <div className="space-y-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Documentos & Fotos Anexadas
                  </h4>

                  {selectedItem.arquivoDataUrl && (() => {
                    const isDriveFile = isDrivePhotoRef(selectedItem.arquivoDataUrl);
                    const fid = extractDriveFileId(selectedItem.arquivoDataUrl);
                    const safeDriveHref = fid
                      ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(fid))
                      : null;
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <FileText className="h-4 w-4 text-blue-700" />
                            {selectedItem.arquivoNome || 'Documento anexo'}
                          </span>
                          {isDriveFile && safeDriveHref ? (
                            <a
                              href={safeDriveHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Abrir no Drive
                            </a>
                          ) : (
                            <a
                              href={selectedItem.arquivoDataUrl}
                              download={selectedItem.arquivoNome || 'proposta-obra'}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Baixar Arquivo
                            </a>
                          )}
                        </div>
                        {selectedItem.arquivoDataUrl.startsWith('data:application/pdf') ? (
                          <iframe
                            src={selectedItem.arquivoDataUrl}
                            title={selectedItem.arquivoNome || 'Proposta PDF'}
                            className="h-[45vh] w-full rounded-lg border border-slate-200 bg-white"
                          />
                        ) : (
                          <DriveImage
                            src={selectedItem.arquivoDataUrl}
                            alt={selectedItem.titulo}
                            className="max-h-[45vh] w-full rounded-lg border border-slate-200 object-contain"
                          />
                        )}
                      </div>
                    );
                  })()}

                  {selectedItem.fotosUrls && selectedItem.fotosUrls.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {selectedItem.fotosUrls.map((url, idx) => (
                        <div
                          key={idx}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                        >
                          <DriveImage
                            src={url}
                            alt={`${selectedItem.titulo} ${idx + 1}`}
                            className="h-56 w-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Assinatura Digital Opcional da Proposta / Orçamento */}
              {(() => {
                const resolvedSig = getResolvedSignature(selectedItem);
                const linkedExists = Boolean(
                  resolvedSig?.assinaturaDocId &&
                    project.assinaturas.some((d) => d.id === resolvedSig.assinaturaDocId)
                );

                return (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-start gap-2">
                        <FileSignature className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
                        <div>
                          <h4 className="text-xs font-semibold text-slate-900">
                            Assinatura Digital (Opcional)
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Opcionalmente formalize a aprovação deste orçamento ou proposta com assinatura digital e hash SHA-256
                          </p>
                        </div>
                      </div>

                      {resolvedSig?.status === 'assinado' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Assinada Digitalmente
                        </span>
                      ) : resolvedSig?.habilitada ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0">
                          <Clock className="h-3.5 w-3.5" />
                          Aguardando Assinatura
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400 shrink-0">
                          Não solicitada
                        </span>
                      )}
                    </div>

                    {resolvedSig?.status === 'assinado' && resolvedSig.assinaturaDataUrl ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <ShieldCheck className="h-4 w-4" />
                            Autenticado via {resolvedSig.provedor}
                          </div>
                          {resolvedSig.hashVerificacao && (
                            <span className="font-mono text-[11px] text-emerald-700 tabular-nums break-all">
                              SHA-256: {resolvedSig.hashVerificacao}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3.5">
                            <img
                              src={resolvedSig.assinaturaDataUrl}
                              alt={`Assinatura de ${resolvedSig.assinanteNome || 'Signatário'}`}
                              className="h-14 w-36 rounded border border-emerald-200 bg-white object-contain p-1 shrink-0"
                            />
                            <div className="text-xs text-slate-700">
                              <p className="font-semibold text-slate-900">
                                {resolvedSig.assinanteNome}
                              </p>
                              <p className="text-slate-600">
                                Doc: {resolvedSig.assinanteDocumento} · Perfil:{' '}
                                {resolvedSig.assinantePerfil}
                              </p>
                              {resolvedSig.assinadoEm && (
                                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  Em {formatDateTimeBR(resolvedSig.assinadoEm)}
                                </p>
                              )}
                            </div>
                          </div>

                          {canManage && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateEnvio(selectedItem.id, {
                                  assinaturaDigital: undefined,
                                })
                              }
                              className="self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Remover Assinatura
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-600">
                          {resolvedSig?.habilitada
                            ? `Solicitação opcional ativa (${resolvedSig.provedor}). Pode ser assinada agora ou permanecer sem assinatura.`
                            : 'Nenhuma assinatura digital exigida para este item. Utilize os botões ao lado caso deseje assinar ou solicitar assinatura.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {canSign && (
                            <button
                              type="button"
                              onClick={() => {
                                if (signatureLocked) {
                                  onRequestSignatureUpgrade?.();
                                  return;
                                }
                                setSigningItem(selectedItem);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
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
                              {signatureLocked ? 'Assinatura (Plano Prata+)' : 'Assinar Agora (Opcional)'}
                            </button>
                          )}

                          {canManage && !resolvedSig?.habilitada && (
                            <button
                              type="button"
                              onClick={() => {
                                if (signatureLocked) {
                                  onRequestSignatureUpgrade?.();
                                  return;
                                }
                                onUpdateEnvio(selectedItem.id, {
                                  assinaturaDigital: {
                                    habilitada: true,
                                    status: 'pendente',
                                    provedor: 'Assinatura Nativa MaisObra',
                                  },
                                });
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {signatureLocked && <Lock className="h-3 w-3 text-amber-600" />}
                              Habilitar Opção de Assinatura
                            </button>
                          )}

                          {canManage && resolvedSig?.habilitada && !linkedExists && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSendProposalToQueue(selectedItem, resolvedSig.provedor)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                            >
                              Enviar p/ Fila de Assinaturas
                            </button>
                          )}

                          {canManage && resolvedSig?.habilitada && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateEnvio(selectedItem.id, {
                                  assinaturaDigital: undefined,
                                })
                              }
                              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                            >
                              Dispensar Assinatura
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Evaluation & Management Controls */}
              {canManage && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        Avaliação & Classificação da Proposta
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Atualize o status, ajuste a categoria ou registre notas internas da equipe
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'recebida', label: 'Recebida', icon: FileText },
                          { id: 'em_analise', label: 'Em Análise', icon: Clock },
                          { id: 'aprovada', label: 'Aprovar', icon: CheckCircle2 },
                          { id: 'recusada', label: 'Recusar', icon: XCircle },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = getItemStatus(selectedItem) === opt.id;
                        const meta = STATUS_META[opt.id];
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateEnvio(selectedItem.id, { status: opt.id })}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? `${meta.bgClass} ${meta.borderClass} ${meta.textClass}`
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Categoria
                      </label>
                      <select
                        value={getItemCategory(selectedItem)}
                        onChange={(e) =>
                          onUpdateEnvio(selectedItem.id, { categoria: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {!PROPOSTA_CATEGORIAS.includes(getItemCategory(selectedItem)) && (
                          <option value={getItemCategory(selectedItem)}>
                            {getItemCategory(selectedItem)}
                          </option>
                        )}
                        {PROPOSTA_CATEGORIAS.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Parecer / Observações Internas da Obra
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                          placeholder="Ex: Melhor custo-benefício, aguardar visita técnica..."
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateEnvio(selectedItem.id, { observacoesGestor: notesDraft.trim() });
                            setNotesSaved(true);
                            setTimeout(() => setNotesSaved(false), 2000);
                          }}
                          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          {notesSaved ? 'Salvo' : 'Salvar Nota'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              {canManage ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEnvio(selectedItem.id);
                    setSelectedItemId(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir Proposta
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registrar Orçamento / Proposta Manualmente */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Registrar Orçamento ou Proposta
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo *</label>
                  <select
                    value={mTipo}
                    onChange={(e) => setMTipo(e.target.value as VisitanteEnvioTipo)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="orcamento">Orçamento</option>
                    <option value="proposta">Proposta Comercial</option>
                    <option value="foto_produto">Foto de Produto</option>
                    <option value="foto_servico_acabado">Serviço Acabado</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Categoria *
                  </label>
                  <select
                    value={mCategoria}
                    onChange={(e) => setMCategoria(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {PROPOSTA_CATEGORIAS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Título / Assunto *
                  </label>
                  <input
                    type="text"
                    required
                    value={mTitulo}
                    onChange={(e) => setMTitulo(e.target.value)}
                    placeholder="Ex: Esquadrias de Alumínio Linha Suprema"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Etapa da Obra (opcional)
                  </label>
                  <select
                    value={mEtapaId}
                    onChange={(e) => setMEtapaId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Geral / Múltiplas etapas</option>
                    {project.etapas.map((etp) => (
                      <option key={etp.id} value={etp.id}>
                        {etp.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Valor Proposto (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={mValor}
                    onChange={(e) => setMValor(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Prazo de Entrega
                  </label>
                  <input
                    type="text"
                    value={mPrazo}
                    onChange={(e) => setMPrazo(e.target.value)}
                    placeholder="Ex: 25 dias úteis"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Condições de Pagamento
                  </label>
                  <input
                    type="text"
                    value={mCondicoes}
                    onChange={(e) => setMCondicoes(e.target.value)}
                    placeholder="Ex: 30% + 2x"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição / Itens Inclusos *
                </label>
                <textarea
                  rows={3}
                  required
                  value={mDescricao}
                  onChange={(e) => setMDescricao(e.target.value)}
                  placeholder="Detalhe especificações, metragens, materiais e garantias..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-100 pt-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Empresa / Fornecedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={mRazaoSocial}
                    onChange={(e) => setMRazaoSocial(e.target.value)}
                    placeholder="Razão Social ou Nome"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CNPJ / CPF
                  </label>
                  <input
                    type="text"
                    value={mCnpj}
                    onChange={(e) => setMCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Responsável / Vendedor
                  </label>
                  <input
                    type="text"
                    value={mResponsavel}
                    onChange={(e) => setMResponsavel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    WhatsApp / Telefone
                  </label>
                  <input
                    type="tel"
                    value={mTelefone}
                    onChange={(e) => setMTelefone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Anexar PDF / Imagem do Orçamento (opcional · Imagens vão para o Google Drive)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-slate-500" />
                  <span className="truncate">
                    {driveUpload.uploading
                      ? 'Enviando ao Google Drive...'
                      : mArquivoNome || 'Selecionar PDF ou imagem...'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={driveUpload.uploading}
                    className="sr-only"
                    onChange={handleManualFile}
                  />
                </label>
                {driveUpload.uploadError && (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                    {driveUpload.uploadError}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mAssinaturaHabilitada}
                    onChange={(e) => {
                      if (signatureLocked) {
                        onRequestSignatureUpgrade?.();
                        return;
                      }
                      setMAssinaturaHabilitada(e.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      {signatureLocked && <Lock className="h-3 w-3 text-amber-600" />}
                      Habilitar opção de assinatura digital neste orçamento / proposta (opcional)
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {signatureLocked
                        ? 'Disponível a partir do Plano Prata (R$ 149,90/mês)'
                        : 'Permite formalizar a aprovação por assinatura eletrônica diretamente neste item'}
                    </span>
                  </div>
                </label>

                {mAssinaturaHabilitada && (
                  <div className="pl-6">
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Provedor de Assinatura
                    </label>
                    <select
                      value={mAssinaturaProvedor}
                      onChange={(e) =>
                        setMAssinaturaProvedor(e.target.value as DocumentoAssinatura['provedor'])
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      {SIGNATURE_PROVIDERS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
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
                  Salvar Orçamento / Proposta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Assinatura Digital Opcional do Orçamento / Proposta */}
      {signingItem && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="min-w-0 pr-3">
                <h3 className="text-base font-semibold text-slate-900">
                  Assinar {TIPO_LABELS[signingItem.tipo]}
                </h3>
                <p className="text-xs text-slate-500 truncate">{signingItem.titulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setSigningItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmProposalSignature} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Integração / Provedor
                </label>
                <select
                  value={sigProvedor}
                  onChange={(e) =>
                    setSigProvedor(e.target.value as DocumentoAssinatura['provedor'])
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {SIGNATURE_PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome Completo do Signatário *
                  </label>
                  <input
                    type="text"
                    required
                    value={sigNome}
                    onChange={(e) => setSigNome(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    CPF / CNPJ / CREA *
                  </label>
                  <input
                    type="text"
                    required
                    value={sigDocumento}
                    onChange={(e) => setSigDocumento(e.target.value)}
                    placeholder="000.000.000-00 ou CREA"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Desenhe sua assinatura abaixo *
                  </label>
                  <button
                    type="button"
                    onClick={clearSigCanvas}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                </div>
                <canvas
                  ref={sigCanvasRef}
                  width={460}
                  height={160}
                  onPointerDown={startSigDraw}
                  onPointerMove={drawSig}
                  onPointerUp={endSigDraw}
                  onPointerLeave={endSigDraw}
                  className="w-full touch-none rounded-lg border border-slate-300 bg-white cursor-crosshair"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sigSyncRegistry}
                  onChange={(e) => setSigSyncRegistry(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Registrar cópia autenticada também na lista geral de Assinaturas Digitais
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSigningItem(null)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!sigHasStroke}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirmar e Autenticar Assinatura
                </button>
              </div>
            </form>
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
    </div>
  );
};
