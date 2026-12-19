import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Lock,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CompraItem,
  DocumentoCompraAnexo,
  DocumentoCompraTipo,
  Fornecedor,
  ObraProject,
  UnitMeasure,
  UserRole,
  VisitanteEmpresaCadastro,
  VisitanteEnvioItem,
  VisitanteEnvioTipo,
} from '../types';
import {
  downloadCSV,
  formatCurrency,
  formatDateBR,
  formatNumber,
  todayISO,
} from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  buildDriveFileViewUrl,
  extractDriveFileId,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

interface ComprasFornecedoresViewProps {
  project: ObraProject;
  fornecedores: Fornecedor[];
  activeRole: UserRole;
  canManageSuppliers: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onAddCompra: (compra: Omit<CompraItem, 'id'>) => CompraItem;
  onUpdateCompra: (id: string, patch: Partial<CompraItem>) => void;
  onDeleteCompra: (id: string) => void;
  onAddDocumentoCompra: (doc: Omit<DocumentoCompraAnexo, 'id' | 'adicionadoEm'>) => DocumentoCompraAnexo;
  onDeleteDocumentoCompra: (id: string) => void;
  onAddFornecedor: (forn: Omit<Fornecedor, 'id'>) => void;
  onDeleteFornecedor: (id: string) => void;
  onOpenWhatsApp: (message: string, phone?: string, label?: string) => void;
  visitorPortalLocked?: boolean;
  onRequestVisitorUpgrade?: () => void;
}

const UNITS: UnitMeasure[] = ['un', 'sc', 'm³', 'm²', 'm', 'kg', 'L', 'vb'];

const ROLE_LABELS: Record<UserRole, string> = {
  gestor: 'Gestor',
  construtor: 'Construtor',
  cliente: 'Cliente',
  visitante: 'Visitante',
};

const DOC_TYPE_LABELS: Record<DocumentoCompraTipo, string> = {
  nota_fiscal: 'Nota Fiscal',
  recibo: 'Recibo',
  romaneio: 'Romaneio',
};

const VISITOR_ENVIO_LABELS: Record<VisitanteEnvioTipo, string> = {
  proposta: 'Proposta Comercial',
  orcamento: 'Orçamento',
  foto_produto: 'Fotos de Produto',
  foto_servico_acabado: 'Serviço Acabado',
};

export const ComprasFornecedoresView: React.FC<ComprasFornecedoresViewProps> = ({
  project,
  fornecedores,
  activeRole,
  canManageSuppliers,
  navSignal,
  onTopicSync,
  onAddCompra,
  onUpdateCompra,
  onDeleteCompra,
  onAddDocumentoCompra,
  onDeleteDocumentoCompra,
  onAddFornecedor,
  onDeleteFornecedor,
  onOpenWhatsApp,
  visitorPortalLocked = false,
  onRequestVisitorUpgrade,
}) => {
  const [subTab, setSubTab] = useState<'compras' | 'fornecedores' | 'visitantes'>('compras');
  const [searchTerm, setSearchTerm] = useState('');

  React.useEffect(() => {
    if (!navSignal || navSignal.type !== 'subtab') return;
    if (navSignal.value === 'visitantes' && visitorPortalLocked) {
      onRequestVisitorUpgrade?.();
      return;
    }
    if (
      navSignal.value === 'compras' ||
      (navSignal.value === 'fornecedores' && canManageSuppliers) ||
      (navSignal.value === 'visitantes' && (activeRole === 'gestor' || activeRole === 'construtor'))
    ) {
      setSubTab(navSignal.value);
    }
  }, [navSignal?.seq, canManageSuppliers, activeRole, visitorPortalLocked, onRequestVisitorUpgrade]);

  React.useEffect(() => {
    onTopicSync?.(`sub:${subTab}`);
  }, [subTab, onTopicSync]);
  const [docFilter, setDocFilter] = useState<'todos' | DocumentoCompraTipo>('todos');
  const [compraModal, setCompraModal] = useState(false);
  const [fornModal, setFornModal] = useState(false);
  const [docModal, setDocModal] = useState<{
    open: boolean;
    mode: 'nf' | 'sem_nf';
    linkedCompraId: string;
  }>({
    open: false,
    mode: 'nf',
    linkedCompraId: '',
  });
  const [previewDoc, setPreviewDoc] = useState<DocumentoCompraAnexo | null>(null);
  const [previewVisitorEnvio, setPreviewVisitorEnvio] = useState<VisitanteEnvioItem | null>(null);

  const driveUpload = useDrivePhotoUpload(project);

  // Compra form
  const [cData, setCData] = useState(todayISO());
  const [cFornecedorId, setCFornecedorId] = useState('');
  const [cEtapaId, setCEtapaId] = useState('');
  const [cMaterial, setCMaterial] = useState('');
  const [cUnidade, setCUnidade] = useState<UnitMeasure>('un');
  const [cQuantidade, setCQuantidade] = useState('');
  const [cValorUnitario, setCValorUnitario] = useState('');
  const [cTipoComprovante, setCTipoComprovante] = useState<DocumentoCompraTipo>('nota_fiscal');
  const [cNotaFiscal, setCNotaFiscal] = useState('');
  const [cArquivoNome, setCArquivoNome] = useState('');
  const [cArquivoDataUrl, setCArquivoDataUrl] = useState('');
  const [cStatus, setCStatus] = useState<CompraItem['status']>('entregue');
  const [cEstoqueItemId, setCEstoqueItemId] = useState('');
  const [cAlimentarEstoque, setCAlimentarEstoque] = useState(true);

  // Documento form (Nota Fiscal, Recibo ou Romaneio)
  const [dTipo, setDTipo] = useState<DocumentoCompraTipo>('nota_fiscal');
  const [dNumero, setDNumero] = useState('');
  const [dDataEmissao, setDDataEmissao] = useState(todayISO());
  const [dCompraId, setDCompraId] = useState('');
  const [dFornecedorId, setDFornecedorId] = useState('');
  const [dDescricao, setDDescricao] = useState('');
  const [dArquivoNome, setDArquivoNome] = useState('');
  const [dArquivoDataUrl, setDArquivoDataUrl] = useState('');

  // Fornecedor form
  const [fNome, setFNome] = useState('');
  const [fDoc, setFDoc] = useState('');
  const [fCat, setFCat] = useState('');
  const [fWhatsApp, setFWhatsApp] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fCidade, setFCidade] = useState('');
  const [fObs, setFObs] = useState('');

  const documentosCompra = project.documentosCompra || [];
  const visitanteEnvios = project.visitanteEnvios || [];
  const canSeeVisitorSubmissions = activeRole === 'gestor' || activeRole === 'construtor';

  const isCompanyAlreadySupplier = (emp: VisitanteEmpresaCadastro) => {
    const cleanDoc = emp.cnpj.replace(/\D/g, '');
    const cleanName = emp.razaoSocial.trim().toLowerCase();
    return fornecedores.some(
      (f) =>
        (cleanDoc && f.documento.replace(/\D/g, '') === cleanDoc) ||
        (cleanName && f.nome.trim().toLowerCase() === cleanName)
    );
  };

  const handleImportVisitorCompany = (emp: VisitanteEmpresaCadastro) => {
    if (!emp.razaoSocial && !emp.cnpj) return;
    if (isCompanyAlreadySupplier(emp)) return;
    onAddFornecedor({
      nome: emp.razaoSocial || emp.responsavel || 'Empresa Visitante',
      documento: emp.cnpj,
      categoria: emp.especialidade || 'Proposta / Visitante',
      whatsapp: emp.telefone,
      email: emp.email,
      cidade: emp.cidade,
      observacoes: emp.observacoes || 'Importado via Portal do Visitante',
    });
  };

  const getFornName = (id: string) =>
    fornecedores.find((f) => f.id === id)?.nome || 'Fornecedor não vinculado';

  const getFornObj = (id: string) => fornecedores.find((f) => f.id === id);

  const getCompraLabel = (id?: string) => {
    if (!id) return '';
    const found = project.compras.find((c) => c.id === id);
    return found ? `${found.material} (${formatDateBR(found.data)})` : '';
  };

  const getDocsForCompra = (compraId: string) =>
    documentosCompra.filter((d) => d.compraId === compraId);

  const filteredCompras = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return project.compras;
    return project.compras.filter(
      (c) =>
        c.material.toLowerCase().includes(q) ||
        getFornName(c.fornecedorId).toLowerCase().includes(q) ||
        c.notaFiscal.toLowerCase().includes(q)
    );
  }, [project.compras, searchTerm, fornecedores]);

  const filteredFornecedores = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return fornecedores;
    return fornecedores.filter(
      (f) =>
        f.nome.toLowerCase().includes(q) ||
        f.categoria.toLowerCase().includes(q) ||
        f.documento.toLowerCase().includes(q)
    );
  }, [fornecedores, searchTerm]);

  const filteredVisitorEnvios = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return visitanteEnvios;
    return visitanteEnvios.filter(
      (v) =>
        v.titulo.toLowerCase().includes(q) ||
        v.descricao.toLowerCase().includes(q) ||
        v.empresaSnapshot.razaoSocial.toLowerCase().includes(q) ||
        v.empresaSnapshot.cnpj.toLowerCase().includes(q)
    );
  }, [visitanteEnvios, searchTerm]);

  const filteredDocumentos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return documentosCompra.filter((doc) => {
      if (docFilter !== 'todos' && doc.tipo !== docFilter) return false;
      if (!q) return true;
      return (
        doc.numero.toLowerCase().includes(q) ||
        doc.descricao.toLowerCase().includes(q) ||
        (doc.arquivoNome || '').toLowerCase().includes(q) ||
        getFornName(doc.fornecedorId || '').toLowerCase().includes(q) ||
        getCompraLabel(doc.compraId).toLowerCase().includes(q)
      );
    });
  }, [documentosCompra, docFilter, searchTerm, fornecedores, project.compras]);

  const docCounts = useMemo(() => {
    return {
      todos: documentosCompra.length,
      nota_fiscal: documentosCompra.filter((d) => d.tipo === 'nota_fiscal').length,
      recibo: documentosCompra.filter((d) => d.tipo === 'recibo').length,
      romaneio: documentosCompra.filter((d) => d.tipo === 'romaneio').length,
    };
  }, [documentosCompra]);

  const totalCompras = useMemo(
    () => filteredCompras.reduce((acc, c) => acc + c.valorTotal, 0),
    [filteredCompras]
  );

  const supplierSummary = useMemo(() => {
    const map = new Map<string, number>();
    project.compras.forEach((c) => {
      const name = getFornName(c.fornecedorId);
      map.set(name, (map.get(name) || 0) + c.valorTotal);
    });
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [project.compras, fornecedores]);

  const isImageFile = (file: File) =>
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/i.test(file.name);

  const handleAttachmentUpload = (file: File, cb: (name: string, url: string) => void) => {
    if (isImageFile(file)) {
      void driveUpload.uploadFiles([file], (results) => {
        const first = results[0];
        if (first) cb(file.name, first.refUrl);
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        cb(file.name, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const openDocumentoModal = (mode: 'nf' | 'sem_nf', linkedCompraId = '') => {
    const linkedCompra = project.compras.find((c) => c.id === linkedCompraId);
    setDTipo(mode === 'nf' ? 'nota_fiscal' : 'recibo');
    setDNumero('');
    setDDataEmissao(todayISO());
    setDCompraId(linkedCompraId);
    setDFornecedorId(linkedCompra?.fornecedorId || '');
    setDDescricao(linkedCompra ? `Comprovante referente a ${linkedCompra.material}` : '');
    setDArquivoNome('');
    setDArquivoDataUrl('');
    setDocModal({ open: true, mode, linkedCompraId });
  };

  const handleSaveDocumento = (e: React.FormEvent) => {
    e.preventDefault();
    onAddDocumentoCompra({
      tipo: dTipo,
      numero: dNumero.trim() || 'S/N',
      descricao: dDescricao.trim() || `${DOC_TYPE_LABELS[dTipo]} registrado na obra`,
      compraId: dCompraId || undefined,
      fornecedorId: dFornecedorId || undefined,
      arquivoNome: dArquivoNome || undefined,
      arquivoDataUrl: dArquivoDataUrl || undefined,
      dataEmissao: dDataEmissao,
      adicionadoPorPerfil: activeRole,
    });
    setDocModal({ open: false, mode: 'nf', linkedCompraId: '' });
  };

  const handleSaveCompra = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(0, Number(cQuantidade) || 0);
    const unitVal = Math.max(0, Number(cValorUnitario) || 0);
    const createdCompra = onAddCompra({
      data: cData,
      fornecedorId: cFornecedorId,
      etapaId: cEtapaId,
      material: cMaterial.trim(),
      unidade: cUnidade,
      quantidade: qty,
      valorUnitario: unitVal,
      valorTotal: qty * unitVal,
      notaFiscal: cNotaFiscal.trim(),
      tipoComprovante: cTipoComprovante,
      status: cStatus,
      estoqueItemId: cEstoqueItemId || undefined,
      alimentarEstoque: cAlimentarEstoque,
    });

    if (cArquivoDataUrl || cNotaFiscal.trim()) {
      onAddDocumentoCompra({
        tipo: cTipoComprovante,
        numero: cNotaFiscal.trim() || 'S/N',
        descricao: `Comprovante da compra: ${cMaterial.trim()}`,
        compraId: createdCompra.id,
        fornecedorId: cFornecedorId || undefined,
        arquivoNome: cArquivoNome || undefined,
        arquivoDataUrl: cArquivoDataUrl || undefined,
        dataEmissao: cData,
        adicionadoPorPerfil: activeRole,
      });
    }

    setCMaterial('');
    setCQuantidade('');
    setCValorUnitario('');
    setCNotaFiscal('');
    setCTipoComprovante('nota_fiscal');
    setCArquivoNome('');
    setCArquivoDataUrl('');
    setCEstoqueItemId('');
    setCAlimentarEstoque(true);
    setCompraModal(false);
  };

  const handleSaveFornecedor = (e: React.FormEvent) => {
    e.preventDefault();
    onAddFornecedor({
      nome: fNome.trim(),
      documento: fDoc.trim(),
      categoria: fCat.trim() || 'Materiais Gerais',
      whatsapp: fWhatsApp.trim(),
      email: fEmail.trim(),
      cidade: fCidade.trim(),
      observacoes: fObs.trim(),
    });
    setFNome('');
    setFDoc('');
    setFCat('');
    setFWhatsApp('');
    setFEmail('');
    setFCidade('');
    setFObs('');
    setFornModal(false);
  };

  const handleExportCompras = () => {
    downloadCSV(
      `relatorio-compras-${project.nome.toLowerCase().replace(/\s+/g, '-')}.csv`,
      [
        'Data',
        'Fornecedor',
        'Material',
        'Quantidade',
        'Unidade',
        'Valor Unit.',
        'Total',
        'Documento',
        'Status',
      ],
      filteredCompras.map((c) => [
        formatDateBR(c.data),
        getFornName(c.fornecedorId),
        c.material,
        c.quantidade,
        c.unidade,
        c.valorUnitario.toFixed(2).replace('.', ','),
        c.valorTotal.toFixed(2).replace('.', ','),
        c.notaFiscal
          ? `${DOC_TYPE_LABELS[c.tipoComprovante || 'nota_fiscal']} ${c.notaFiscal}`
          : '',
        c.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Relatórios de Compras & Fornecedores
          </h1>
          <p className="text-xs text-slate-500">
            Pedidos, notas fiscais, recibos, romaneios e diretório de fornecedores com contato WhatsApp · Acesso ativo: {ROLE_LABELS[activeRole]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('compras')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'compras'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Relatórios de Compras
            </button>
            <button
              type="button"
              onClick={() => setSubTab('fornecedores')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'fornecedores'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cadastro de Fornecedores ({fornecedores.length})
            </button>
            {canSeeVisitorSubmissions && (
              <button
                type="button"
                onClick={() => {
                  if (visitorPortalLocked) {
                    onRequestVisitorUpgrade?.();
                    return;
                  }
                  setSubTab('visitantes');
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'visitantes'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : visitorPortalLocked
                      ? 'text-amber-800 hover:text-amber-900'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {visitorPortalLocked && <Lock className="h-3 w-3 text-amber-600" />}
                Propostas & Fotos Visitantes ({visitanteEnvios.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Search + Action Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              subTab === 'compras'
                ? 'Buscar material, NF, recibo, romaneio ou fornecedor...'
                : subTab === 'fornecedores'
                  ? 'Buscar fornecedor, CNPJ ou categoria...'
                  : 'Buscar proposta, empresa ou CNPJ...'
            }
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'compras' && (
            <>
              <button
                type="button"
                onClick={() => openDocumentoModal('nf')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <FileText className="h-3.5 w-3.5" />
                Adicionar Nota Fiscal
              </button>
              <button
                type="button"
                onClick={() => openDocumentoModal('sem_nf')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <Receipt className="h-3.5 w-3.5" />
                Adicionar Recibo / Romaneio
              </button>
              <button
                type="button"
                onClick={handleExportCompras}
                disabled={filteredCompras.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar Relatório
              </button>
              <button
                type="button"
                onClick={() => setCompraModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Compra
              </button>
            </>
          )}

          {subTab === 'fornecedores' && canManageSuppliers && (
            <button
              type="button"
              onClick={() => setFornModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Fornecedor
            </button>
          )}
        </div>
      </div>

      {subTab === 'compras' ? (
        <>
          {project.compras.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
                <span className="text-xs text-slate-500">Total em Compras (Filtro Atual)</span>
                <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(totalCompras)}
                </p>
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  {filteredCompras.length} pedidos · {documentosCompra.length} comprovantes anexados
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
                <span className="text-xs font-semibold text-slate-700">
                  Ranking de Compras por Fornecedor
                </span>
                <div className="mt-3 space-y-2">
                  {supplierSummary.map((s) => (
                    <div key={s.name} className="flex items-center gap-3 text-xs">
                      <span className="w-40 truncate text-slate-700">{s.name}</span>
                      <div className="flex-1 h-2 rounded bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-700"
                          style={{
                            width: `${totalCompras > 0 ? (s.total / totalCompras) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(s.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {filteredCompras.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 px-6 text-center">
              <ShoppingCart className="h-10 w-10 text-slate-300 mb-3" />
              <h2 className="text-base font-semibold text-slate-900">
                Nenhuma compra registrada
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Lance pedidos de compra ou anexe diretamente Notas Fiscais, Recibos e Romaneios de entrega pelo perfil {ROLE_LABELS[activeRole]}.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompraModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Registrar Primeira Compra
                </button>
                <button
                  type="button"
                  onClick={() => openDocumentoModal('nf')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Anexar Nota Fiscal
                </button>
                <button
                  type="button"
                  onClick={() => openDocumentoModal('sem_nf')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Anexar Recibo / Romaneio
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-semibold">Data</th>
                      <th className="px-4 py-3 font-semibold">Material / Comprovante</th>
                      <th className="px-4 py-3 font-semibold">Fornecedor</th>
                      <th className="px-4 py-3 font-semibold text-right">Qtd</th>
                      <th className="px-4 py-3 font-semibold text-right">Unitário</th>
                      <th className="px-4 py-3 font-semibold text-right">Total</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCompras.map((c) => {
                      const forn = getFornObj(c.fornecedorId);
                      const attachedDocs = getDocsForCompra(c.id);
                      const primaryDocLabel = DOC_TYPE_LABELS[c.tipoComprovante || 'nota_fiscal'];
                      return (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateBR(c.data)}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{c.material}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {c.notaFiscal ? `${primaryDocLabel}: ${c.notaFiscal} · ` : ''}
                              {attachedDocs.length > 0 && (
                                <span className="font-sans font-medium text-blue-700">
                                  {attachedDocs.length} anexo(s) ·{' '}
                                </span>
                              )}
                              {c.estoqueAlimentado ? (
                                <span className="font-sans font-medium text-emerald-700">
                                  Lançado no estoque
                                </span>
                              ) : c.status === 'cotacao' ? (
                                <span className="font-sans text-slate-400">
                                  Cotação (aguarda aprovação/entrega)
                                </span>
                              ) : (
                                <span className="font-sans text-slate-400">Sem entrada automática</span>
                              )}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{getFornName(c.fornecedorId)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatNumber(c.quantidade)} {c.unidade}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatCurrency(c.valorUnitario)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrency(c.valorTotal)}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={c.status}
                              onChange={(e) =>
                                onUpdateCompra(c.id, {
                                  status: e.target.value as CompraItem['status'],
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                            >
                              <option value="cotacao">Cotação</option>
                              <option value="aprovado">Aprovado</option>
                              <option value="entregue">Entregue</option>
                              <option value="pago">Pago</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openDocumentoModal('nf', c.id)}
                                className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                                title="Adicionar Nota Fiscal a esta compra"
                              >
                                + NF
                              </button>
                              <button
                                type="button"
                                onClick={() => openDocumentoModal('sem_nf', c.id)}
                                className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                title="Adicionar Recibo ou Romaneio (sem Nota Fiscal)"
                              >
                                + Recibo/Romaneio
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWhatsApp(
                                    `Olá${forn ? ` ${forn.nome}` : ''}, referente ao pedido da obra *${project.nome}*:\nItem: ${c.material} (${formatNumber(c.quantidade)} ${c.unidade})\nValor total: ${formatCurrency(c.valorTotal)}`,
                                    forn?.whatsapp || '',
                                    forn?.nome || 'Fornecedor'
                                  )
                                }
                                className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50"
                                title="Enviar pedido via WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteCompra(c.id)}
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Excluir compra"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Notas Fiscais, Recibos e Romaneios Anexados */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Notas Fiscais, Recibos e Romaneios Anexados
                </h2>
                <p className="text-xs text-slate-500">
                  Qualquer perfil (Gestor, Construtor ou Cliente) pode anexar Notas Fiscais ou comprovar entregas com Recibo e Romaneio quando não houver NF
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
                {(
                  [
                    { id: 'todos', label: `Todos (${docCounts.todos})` },
                    { id: 'nota_fiscal', label: `Notas Fiscais (${docCounts.nota_fiscal})` },
                    { id: 'recibo', label: `Recibos (${docCounts.recibo})` },
                    { id: 'romaneio', label: `Romaneios (${docCounts.romaneio})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDocFilter(item.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      docFilter === item.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredDocumentos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
                <ClipboardCheck className="h-8 w-8 text-slate-300 mb-2" />
                <p className="text-xs font-semibold text-slate-800">
                  Nenhum comprovante anexado nesta visualização
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-md">
                  Anexe uma Nota Fiscal ou, caso a entrega não possua NF, registre um Recibo ou Romaneio assinado para manter a rastreabilidade da obra.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDocumentoModal('nf')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Adicionar Nota Fiscal
                  </button>
                  <button
                    type="button"
                    onClick={() => openDocumentoModal('sem_nf')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Adicionar Recibo / Romaneio
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDocumentos.map((doc) => {
                  const linkedCompra = getCompraLabel(doc.compraId);
                  const fornName = doc.fornecedorId ? getFornName(doc.fornecedorId) : '';
                  const typeColor =
                    doc.tipo === 'nota_fiscal'
                      ? 'text-blue-700'
                      : doc.tipo === 'recibo'
                        ? 'text-amber-700'
                        : 'text-emerald-700';

                  return (
                    <div
                      key={doc.id}
                      className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`font-semibold ${typeColor}`}>
                            {DOC_TYPE_LABELS[doc.tipo]}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            Nº {doc.numero}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {formatDateBR(doc.dataEmissao)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600">
                            Adicionado por {ROLE_LABELS[doc.adicionadoPorPerfil]}
                          </span>
                        </div>

                        <p className="text-xs font-medium text-slate-800">{doc.descricao}</p>

                        {(linkedCompra || fornName || doc.arquivoNome) && (
                          <p className="text-[11px] text-slate-500">
                            {linkedCompra ? `Compra: ${linkedCompra}` : ''}
                            {linkedCompra && fornName ? ' · ' : ''}
                            {fornName ? `Fornecedor: ${fornName}` : ''}
                            {(linkedCompra || fornName) && doc.arquivoNome ? ' · ' : ''}
                            {doc.arquivoNome ? `Arquivo: ${doc.arquivoNome}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {doc.arquivoDataUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Visualizar
                            </button>
                            {(() => {
                              const fid = extractDriveFileId(doc.arquivoDataUrl);
                              const safeDriveHref = fid
                                ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(fid))
                                : null;
                              if (isDrivePhotoRef(doc.arquivoDataUrl) && safeDriveHref) {
                                return (
                                  <a
                                    href={safeDriveHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    Abrir no Drive
                                  </a>
                                );
                              }
                              return (
                                <a
                                  href={doc.arquivoDataUrl}
                                  download={doc.arquivoNome || `${doc.tipo}-${doc.numero}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Baixar
                                </a>
                              );
                            })()}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteDocumentoCompra(doc.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir comprovante"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : subTab === 'fornecedores' ? (
        <>
          {filteredFornecedores.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
              <Building2 className="h-10 w-10 text-slate-300 mb-3" />
              <h2 className="text-base font-semibold text-slate-900">
                Nenhum fornecedor cadastrado
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Cadastre fornecedores de materiais, concretagem, locação de equipamentos e mão de obra para agilizar cotações e pedidos pelo WhatsApp.
              </p>
              {canManageSuppliers && (
                <button
                  type="button"
                  onClick={() => setFornModal(true)}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Cadastrar Primeiro Fornecedor
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredFornecedores.map((f) => (
                <article
                  key={f.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-medium text-blue-700">{f.categoria}</span>
                        <h3 className="mt-0.5 text-base font-semibold text-slate-900">{f.nome}</h3>
                      </div>
                      {canManageSuppliers && (
                        <button
                          type="button"
                          onClick={() => onDeleteFornecedor(f.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir fornecedor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p className="font-mono tabular-nums">
                        CNPJ/CPF: {f.documento || 'Não informado'}
                      </p>
                      <p>WhatsApp: {f.whatsapp || 'Não informado'}</p>
                      {f.email && <p>E-mail: {f.email}</p>}
                      {f.cidade && <p>Cidade: {f.cidade}</p>}
                      {f.observacoes && (
                        <p className="pt-1 text-slate-500">{f.observacoes}</p>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWhatsApp(
                          `Olá ${f.nome}, estamos entrando em contato referente à obra *${project.nome}* para cotação / pedido de materiais.`,
                          f.whatsapp,
                          f.nome
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Chamar no WhatsApp
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {(project.visitanteEmpresa.razaoSocial || project.visitanteEmpresa.cnpj) && (
            <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                  Empresa Visitante Cadastrada nesta Obra
                </p>
                <h2 className="text-sm font-bold text-slate-900">
                  {project.visitanteEmpresa.razaoSocial || 'Empresa sem razão social'}
                </h2>
                <p className="text-xs text-slate-600 font-mono tabular-nums">
                  CNPJ: {project.visitanteEmpresa.cnpj || 'Não informado'}
                  {project.visitanteEmpresa.especialidade
                    ? ` · ${project.visitanteEmpresa.especialidade}`
                    : ''}
                  {project.visitanteEmpresa.responsavel
                    ? ` · Contato: ${project.visitanteEmpresa.responsavel}`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {project.visitanteEmpresa.telefone && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWhatsApp(
                        `Olá ${project.visitanteEmpresa.responsavel || project.visitanteEmpresa.razaoSocial}, recebemos seu cadastro na obra *${project.nome}*.`,
                        project.visitanteEmpresa.telefone,
                        project.visitanteEmpresa.razaoSocial
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </button>
                )}
                {canManageSuppliers && (
                  <button
                    type="button"
                    disabled={isCompanyAlreadySupplier(project.visitanteEmpresa)}
                    onClick={() => handleImportVisitorCompany(project.visitanteEmpresa)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-emerald-700 disabled:opacity-90"
                  >
                    {isCompanyAlreadySupplier(project.visitanteEmpresa) ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Já Cadastrado como Fornecedor
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Cadastrar como Fornecedor
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>
          )}

          {filteredVisitorEnvios.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 px-6 text-center">
              <Send className="h-10 w-10 text-slate-300 mb-3" />
              <h2 className="text-base font-semibold text-slate-900">
                Nenhuma proposta ou foto recebida de visitantes
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Habilite o Portal do Visitante nas Configurações desta obra para que empresas enviem propostas, orçamentos, fotos de produtos e serviços acabados.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
              {filteredVisitorEnvios.map((item) => {
                const alreadySupp = isCompanyAlreadySupplier(item.empresaSnapshot);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-blue-700">
                          {VISITOR_ENVIO_LABELS[item.tipo]}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-slate-900">{item.titulo}</span>
                        {typeof item.valorProposto === 'number' && item.valorProposto > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                              {formatCurrency(item.valorProposto)}
                            </span>
                          </>
                        )}
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {formatDateBR(item.criadoEm.split('T')[0])}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">{item.descricao}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>
                          Empresa:{' '}
                          <strong className="text-slate-700">
                            {item.empresaSnapshot.razaoSocial || 'Não informada'}
                          </strong>
                        </span>
                        {item.empresaSnapshot.cnpj && (
                          <span className="font-mono tabular-nums">
                            CNPJ: {item.empresaSnapshot.cnpj}
                          </span>
                        )}
                        {item.empresaSnapshot.telefone && (
                          <span className="tabular-nums">
                            Tel: {item.empresaSnapshot.telefone}
                          </span>
                        )}
                        {item.prazoEntrega && <span>Prazo: {item.prazoEntrega}</span>}
                        {item.condicoesPagamento && (
                          <span>Pgto: {item.condicoesPagamento}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(item.arquivoDataUrl || (item.fotosUrls && item.fotosUrls.length > 0)) && (
                        <button
                          type="button"
                          onClick={() => setPreviewVisitorEnvio(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver Anexos
                        </button>
                      )}
                      {item.empresaSnapshot.telefone && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWhatsApp(
                              `Olá ${item.empresaSnapshot.responsavel || item.empresaSnapshot.razaoSocial}, sobre "${item.titulo}" enviado para a obra *${project.nome}*:`,
                              item.empresaSnapshot.telefone,
                              item.empresaSnapshot.razaoSocial
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </button>
                      )}
                      {canManageSuppliers &&
                        (item.empresaSnapshot.razaoSocial || item.empresaSnapshot.cnpj) && (
                          <button
                            type="button"
                            disabled={alreadySupp}
                            onClick={() => handleImportVisitorCompany(item.empresaSnapshot)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                          >
                            {alreadySupp ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> Fornecedor Salvo
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" /> Importar Fornecedor
                              </>
                            )}
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Adicionar Nota Fiscal / Recibo / Romaneio */}
      {docModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {docModal.mode === 'nf'
                    ? 'Adicionar Nota Fiscal'
                    : 'Adicionar Recibo ou Romaneio (Sem NF)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Registrado como: {ROLE_LABELS[activeRole]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocModal({ open: false, mode: 'nf', linkedCompraId: '' })}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDocumento} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Tipo de Documento
                </label>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'nota_fiscal', label: 'Nota Fiscal' },
                      { id: 'recibo', label: 'Recibo' },
                      { id: 'romaneio', label: 'Romaneio' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDTipo(opt.id)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        dTipo === opt.id
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Número do Documento *
                  </label>
                  <input
                    type="text"
                    required
                    value={dNumero}
                    onChange={(e) => setDNumero(e.target.value)}
                    placeholder={
                      dTipo === 'nota_fiscal'
                        ? 'Ex: NF-e 004521'
                        : dTipo === 'recibo'
                          ? 'Ex: REC-018'
                          : 'Ex: ROM-104'
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Data de Emissão *
                  </label>
                  <input
                    type="date"
                    required
                    value={dDataEmissao}
                    onChange={(e) => setDDataEmissao(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vincular à Compra (opcional)
                  </label>
                  <select
                    value={dCompraId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setDCompraId(cid);
                      const found = project.compras.find((c) => c.id === cid);
                      if (found && !dFornecedorId) {
                        setDFornecedorId(found.fornecedorId);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Documento avulso / sem vínculo</option>
                    {project.compras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.material} ({formatDateBR(c.data)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Fornecedor (opcional)
                  </label>
                  <select
                    value={dFornecedorId}
                    onChange={(e) => setDFornecedorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Selecionar fornecedor...</option>
                    {fornecedores.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição / Observações *
                </label>
                <input
                  type="text"
                  required
                  value={dDescricao}
                  onChange={(e) => setDDescricao(e.target.value)}
                  placeholder="Ex: Entrega de areia lavada e brita sem NF, romaneio conferido na portaria"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Arquivo (Foto, PDF ou Escaneamento)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-slate-500" />
                  <span className="truncate">
                    {driveUpload.uploading
                      ? 'Enviando foto ao Google Drive...'
                      : dArquivoNome
                        ? `Selecionado: ${dArquivoNome}`
                        : 'Clique para enviar PDF ou foto do comprovante'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={driveUpload.uploading}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        handleAttachmentUpload(file, (name, url) => {
                          setDArquivoNome(name);
                          setDArquivoDataUrl(url);
                        });
                      }
                    }}
                  />
                </label>
                {driveUpload.uploadError && (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                    {driveUpload.uploadError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setDocModal({ open: false, mode: 'nf', linkedCompraId: '' })}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Salvar {DOC_TYPE_LABELS[dTipo]}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Visualizar Documento Anexado */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {DOC_TYPE_LABELS[previewDoc.tipo]} Nº {previewDoc.numero}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewDoc.descricao} · {formatDateBR(previewDoc.dataEmissao)} · Por{' '}
                  {ROLE_LABELS[previewDoc.adicionadoPorPerfil]}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewDoc.arquivoDataUrl && (() => {
                  const fid = extractDriveFileId(previewDoc.arquivoDataUrl);
                  const safeDriveHref = fid
                    ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(fid))
                    : null;
                  if (isDrivePhotoRef(previewDoc.arquivoDataUrl) && safeDriveHref) {
                    return (
                      <a
                        href={safeDriveHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Abrir no Drive
                      </a>
                    );
                  }
                  return (
                    <a
                      href={previewDoc.arquivoDataUrl}
                      download={previewDoc.arquivoNome || `${previewDoc.tipo}-${previewDoc.numero}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar
                    </a>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="bg-slate-100 p-4 max-h-[75vh] overflow-auto flex items-center justify-center">
              {previewDoc.arquivoDataUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.arquivoDataUrl}
                  title={previewDoc.arquivoNome || 'Comprovante PDF'}
                  className="h-[65vh] w-full rounded border border-slate-200 bg-white"
                />
              ) : (
                <DriveImage
                  src={previewDoc.arquivoDataUrl}
                  alt={previewDoc.descricao}
                  className="max-h-[68vh] w-auto rounded object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Nova Compra Modal */}
      {compraModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Registrar Compra</h3>
              <button
                type="button"
                onClick={() => setCompraModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCompra} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Data</label>
                  <input
                    type="date"
                    required
                    value={cData}
                    onChange={(e) => setCData(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Fornecedor
                  </label>
                  <select
                    value={cFornecedorId}
                    onChange={(e) => setCFornecedorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Selecionar fornecedor...</option>
                    {fornecedores.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {project.estoque.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vincular a item já existente no estoque (opcional)
                  </label>
                  <select
                    value={cEstoqueItemId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setCEstoqueItemId(id);
                      const found = project.estoque.find((item) => item.id === id);
                      if (found) {
                        setCMaterial(found.material);
                        setCUnidade(found.unidade);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Criar novo item ou associar pelo nome...</option>
                    {project.estoque.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.material} (Saldo atual: {formatNumber(item.quantidadeAtual)} {item.unidade})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Material / Serviço *
                </label>
                <input
                  type="text"
                  required
                  value={cMaterial}
                  onChange={(e) => setCMaterial(e.target.value)}
                  placeholder="Ex: Cimento CP-II 50kg, Aço CA-50 10mm..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={cQuantidade}
                    onChange={(e) => setCQuantidade(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={cUnidade}
                    onChange={(e) => setCUnidade(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Valor Unit. (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={cValorUnitario}
                    onChange={(e) => setCValorUnitario(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Etapa</label>
                  <select
                    value={cEtapaId}
                    onChange={(e) => setCEtapaId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Geral</option>
                    {project.etapas.map((etp) => (
                      <option key={etp.id} value={etp.id}>
                        {etp.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Comprovante
                  </label>
                  <select
                    value={cTipoComprovante}
                    onChange={(e) => setCTipoComprovante(e.target.value as DocumentoCompraTipo)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="nota_fiscal">Nota Fiscal</option>
                    <option value="recibo">Recibo (sem NF)</option>
                    <option value="romaneio">Romaneio (sem NF)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={cStatus}
                    onChange={(e) => setCStatus(e.target.value as CompraItem['status'])}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="cotacao">Cotação</option>
                    <option value="aprovado">Aprovado</option>
                    <option value="entregue">Entregue</option>
                    <option value="pago">Pago</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nº {DOC_TYPE_LABELS[cTipoComprovante]}
                  </label>
                  <input
                    type="text"
                    value={cNotaFiscal}
                    onChange={(e) => setCNotaFiscal(e.target.value)}
                    placeholder={`Nº ${DOC_TYPE_LABELS[cTipoComprovante]}`}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Anexar arquivo (opcional)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate">
                      {driveUpload.uploading
                        ? 'Enviando ao Drive...'
                        : cArquivoNome || 'Enviar PDF ou foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      disabled={driveUpload.uploading}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                          handleAttachmentUpload(file, (name, url) => {
                            setCArquivoNome(name);
                            setCArquivoDataUrl(url);
                          });
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              {driveUpload.uploadError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {driveUpload.uploadError}
                </div>
              )}

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cAlimentarEstoque}
                  onChange={(e) => setCAlimentarEstoque(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>
                  <strong className="text-slate-900">Alimentar estoque automaticamente</strong>
                  <span className="block text-[11px] text-slate-500">
                    {cStatus === 'cotacao'
                      ? 'Em Cotação: dará entrada no estoque assim que o status mudar para Aprovado, Entregue ou Pago.'
                      : 'Ao salvar, soma a quantidade comprada ao saldo do estoque (ou cria o material se ainda não existir).'}
                  </span>
                </span>
              </label>

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700 tabular-nums">
                Total calculado:{' '}
                <strong>
                  {formatCurrency((Number(cQuantidade) || 0) * (Number(cValorUnitario) || 0))}
                </strong>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCompraModal(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Salvar Compra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Novo Fornecedor Modal */}
      {fornModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Cadastrar Fornecedor</h3>
              <button
                type="button"
                onClick={() => setFornModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFornecedor} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome / Razão Social *
                </label>
                <input
                  type="text"
                  required
                  value={fNome}
                  onChange={(e) => setFNome(e.target.value)}
                  placeholder="Ex: Construluz Materiais Ltda"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">CNPJ / CPF</label>
                  <input
                    type="text"
                    value={fDoc}
                    onChange={(e) => setFDoc(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Categoria</label>
                  <input
                    type="text"
                    value={fCat}
                    onChange={(e) => setFCat(e.target.value)}
                    placeholder="Concreteira, Elétrica, Aço..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">WhatsApp</label>
                  <input
                    type="tel"
                    value={fWhatsApp}
                    onChange={(e) => setFWhatsApp(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">E-mail</label>
                  <input
                    type="email"
                    value={fEmail}
                    onChange={(e) => setFEmail(e.target.value)}
                    placeholder="vendas@fornecedor.com.br"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cidade / UF</label>
                <input
                  type="text"
                  value={fCidade}
                  onChange={(e) => setFCidade(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observações / Condições de Pagamento
                </label>
                <textarea
                  rows={2}
                  value={fObs}
                  onChange={(e) => setFObs(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFornModal(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Cadastrar Fornecedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Visualizar Anexos de Visitante */}
      {previewVisitorEnvio && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {VISITOR_ENVIO_LABELS[previewVisitorEnvio.tipo]} · {previewVisitorEnvio.titulo}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewVisitorEnvio.empresaSnapshot.razaoSocial}
                  {previewVisitorEnvio.empresaSnapshot.cnpj
                    ? ` · CNPJ ${previewVisitorEnvio.empresaSnapshot.cnpj}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVisitorEnvio(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {previewVisitorEnvio.arquivoDataUrl && (() => {
                const fid = extractDriveFileId(previewVisitorEnvio.arquivoDataUrl);
                const safeDriveHref = fid
                  ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(fid))
                  : null;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        Documento: {previewVisitorEnvio.arquivoNome}
                      </span>
                      {isDrivePhotoRef(previewVisitorEnvio.arquivoDataUrl) && safeDriveHref ? (
                        <a
                          href={safeDriveHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Abrir no Drive
                        </a>
                      ) : (
                        <a
                          href={previewVisitorEnvio.arquivoDataUrl}
                          download={previewVisitorEnvio.arquivoNome || 'proposta-visitante'}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Baixar
                        </a>
                      )}
                    </div>
                    {previewVisitorEnvio.arquivoDataUrl.startsWith('data:application/pdf') ? (
                      <iframe
                        src={previewVisitorEnvio.arquivoDataUrl}
                        title={previewVisitorEnvio.arquivoNome || 'Anexo PDF'}
                        className="h-[45vh] w-full rounded border border-slate-200"
                      />
                    ) : (
                      <DriveImage
                        src={previewVisitorEnvio.arquivoDataUrl}
                        alt={previewVisitorEnvio.titulo}
                        className="max-h-[45vh] w-full rounded border border-slate-200 object-contain"
                      />
                    )}
                  </div>
                );
              })()}

              {previewVisitorEnvio.fotosUrls && previewVisitorEnvio.fotosUrls.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {previewVisitorEnvio.fotosUrls.map((url, idx) => (
                    <DriveImage
                      key={idx}
                      src={url}
                      alt={`${previewVisitorEnvio.titulo} ${idx + 1}`}
                      className="h-64 w-full rounded-lg border border-slate-200 object-cover"
                    />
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
    </div>
  );
};
