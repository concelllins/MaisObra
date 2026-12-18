import React, { useEffect, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Download,
  Eye,
  FileSignature,
  FileText,
  ImagePlus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ObraProject,
  VisitanteEmpresaCadastro,
  VisitanteEnvioItem,
  VisitanteEnvioTipo,
} from '../types';
import { PROPOSTA_CATEGORIAS } from '../utils/categories';
import { formatCurrency, formatDateBR } from '../utils/format';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import {
  buildDriveFileViewUrl,
  deleteDriveFile,
  extractDriveFileId,
  getDriveAccessToken,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal, DriveDeleteConfirmModal } from './DrivePhotoDialogs';

interface VisitantePortalViewProps {
  project: ObraProject;
  onUpdateEmpresa: (data: VisitanteEmpresaCadastro) => void;
  onAddEnvio: (item: Omit<VisitanteEnvioItem, 'id' | 'criadoEm'>) => VisitanteEnvioItem;
  onDeleteEnvio: (id: string) => void;
}

const ENVIO_TIPO_LABELS: Record<VisitanteEnvioTipo, string> = {
  proposta: 'Proposta Comercial',
  orcamento: 'Orçamento',
  foto_produto: 'Fotos de Produto',
  foto_servico_acabado: 'Fotos de Serviço Acabado',
};

export const VisitantePortalView: React.FC<VisitantePortalViewProps> = ({
  project,
  onUpdateEmpresa,
  onAddEnvio,
  onDeleteEnvio,
}) => {
  const emp = project.visitanteEmpresa;

  // Cadastro da Empresa (CNPJ)
  const [razaoSocial, setRazaoSocial] = useState(emp.razaoSocial);
  const [cnpj, setCnpj] = useState(emp.cnpj);
  const [responsavel, setResponsavel] = useState(emp.responsavel);
  const [telefone, setTelefone] = useState(emp.telefone);
  const [email, setEmail] = useState(emp.email);
  const [especialidade, setEspecialidade] = useState(emp.especialidade);
  const [cidade, setCidade] = useState(emp.cidade);
  const [empObs, setEmpObs] = useState(emp.observacoes);
  const [empresaSaved, setEmpresaSaved] = useState(false);

  // Envio de Propostas / Orçamentos / Fotos
  const [tipo, setTipo] = useState<VisitanteEnvioTipo>('proposta');
  const [categoria, setCategoria] = useState(PROPOSTA_CATEGORIAS[0]);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [etapaId, setEtapaId] = useState('');
  const [valorProposto, setValorProposto] = useState('');
  const [prazoEntrega, setPrazoEntrega] = useState('');
  const [condicoesPagamento, setCondicoesPagamento] = useState('');
  const [arquivoNome, setArquivoNome] = useState('');
  const [arquivoDataUrl, setArquivoDataUrl] = useState('');
  const [fotosUrls, setFotosUrls] = useState<string[]>([]);
  const [solicitarAssinatura, setSolicitarAssinatura] = useState(false);
  const [envioSaved, setEnvioSaved] = useState(false);
  const [previewItem, setPreviewItem] = useState<VisitanteEnvioItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'draftPhoto'; index: number; url: string }
    | { kind: 'envio'; item: VisitanteEnvioItem }
    | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const driveUpload = useDrivePhotoUpload(project);

  useEffect(() => {
    setRazaoSocial(emp.razaoSocial);
    setCnpj(emp.cnpj);
    setResponsavel(emp.responsavel);
    setTelefone(emp.telefone);
    setEmail(emp.email);
    setEspecialidade(emp.especialidade);
    setCidade(emp.cidade);
    setEmpObs(emp.observacoes);
  }, [emp]);

  const buildSnapshot = (): VisitanteEmpresaCadastro => ({
    razaoSocial: razaoSocial.trim(),
    cnpj: cnpj.trim(),
    responsavel: responsavel.trim(),
    telefone: telefone.trim(),
    email: email.trim(),
    especialidade: especialidade.trim(),
    cidade: cidade.trim(),
    observacoes: empObs.trim(),
  });

  const handleSaveEmpresa = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateEmpresa(buildSnapshot());
    setEmpresaSaved(true);
    setTimeout(() => setEmpresaSaved(false), 2500);
  };

  const isImageFile = (file: File) =>
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|bmp|heic|heif|svg)$/i.test(file.name);

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (isImageFile(file)) {
      void driveUpload.uploadFiles([file], (results) => {
        const first = results[0];
        if (first) {
          setArquivoNome(file.name);
          setArquivoDataUrl(first.refUrl);
        }
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setArquivoNome(file.name);
        setArquivoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter(isImageFile);
    e.target.value = '';
    if (files.length === 0) return;
    void driveUpload.uploadFiles(files, (results) => {
      setFotosUrls((prev) => [...prev, ...results.map((r) => r.refUrl)]);
    });
  };

  const handleRequestRemoveDraftPhoto = (idx: number, url: string) => {
    if (isDrivePhotoRef(url)) {
      setDeleteConfirm({ kind: 'draftPhoto', index: idx, url });
      return;
    }
    setFotosUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRequestDeleteEnvio = (item: VisitanteEnvioItem) => {
    const hasDriveFiles =
      isDrivePhotoRef(item.arquivoDataUrl) ||
      Boolean(item.fotosUrls?.some((u) => isDrivePhotoRef(u)));
    if (hasDriveFiles) {
      setDeleteConfirm({ kind: 'envio', item });
      return;
    }
    onDeleteEnvio(item.id);
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    setDeleteBusy(true);
    try {
      const refs: string[] = [];
      if (deleteConfirm.kind === 'draftPhoto') {
        refs.push(deleteConfirm.url);
      } else {
        if (deleteConfirm.item.arquivoDataUrl) refs.push(deleteConfirm.item.arquivoDataUrl);
        if (deleteConfirm.item.fotosUrls) refs.push(...deleteConfirm.item.fotosUrls);
      }
      if (getDriveAccessToken()) {
        for (const ref of refs) {
          const fid = extractDriveFileId(ref);
          if (fid) {
            try {
              await deleteDriveFile(fid);
            } catch {
              // Still remove app reference cleanly if Drive file is inaccessible or deleted
            }
          }
        }
      }
      if (deleteConfirm.kind === 'draftPhoto') {
        setFotosUrls((prev) => prev.filter((_, i) => i !== deleteConfirm.index));
      } else {
        onDeleteEnvio(deleteConfirm.item.id);
      }
      setDeleteConfirm(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleSubmitEnvio = (e: React.FormEvent) => {
    e.preventDefault();
    const snapshot = buildSnapshot();
    // Auto-save company info if filled
    if (snapshot.razaoSocial || snapshot.cnpj) {
      onUpdateEmpresa(snapshot);
    }

    onAddEnvio({
      tipo,
      categoria,
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      etapaId: etapaId || undefined,
      valorProposto:
        tipo === 'proposta' || tipo === 'orcamento'
          ? Math.max(0, Number(valorProposto) || 0)
          : undefined,
      prazoEntrega: prazoEntrega.trim() || undefined,
      condicoesPagamento: condicoesPagamento.trim() || undefined,
      arquivoNome: arquivoNome || undefined,
      arquivoDataUrl: arquivoDataUrl || undefined,
      fotosUrls: fotosUrls.length > 0 ? fotosUrls : undefined,
      assinaturaDigital:
        (tipo === 'proposta' || tipo === 'orcamento') && solicitarAssinatura
          ? {
              habilitada: true,
              status: 'pendente',
              provedor: 'Assinatura Nativa MaisObra',
            }
          : undefined,
      empresaSnapshot: snapshot,
    });

    setTitulo('');
    setDescricao('');
    setEtapaId('');
    setValorProposto('');
    setPrazoEntrega('');
    setCondicoesPagamento('');
    setArquivoNome('');
    setArquivoDataUrl('');
    setFotosUrls([]);
    setSolicitarAssinatura(false);
    setEnvioSaved(true);
    setTimeout(() => setEnvioSaved(false), 2500);
  };

  const envios = project.visitanteEnvios || [];
  const isFinancialDoc = tipo === 'proposta' || tipo === 'orcamento';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Cadastro da Empresa & Envio de Propostas / Portfólio
        </h1>
        <p className="text-xs text-slate-500">
          Cadastre os dados da sua empresa com CNPJ e envie propostas, orçamentos, fotos de produtos e serviços acabados para o gestor da obra {project.nome}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Card 1: Cadastro da Empresa (CNPJ) */}
        <section id="sec-visit-empresa" className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5 scroll-mt-20">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Building2 className="h-5 w-5 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Dados da Empresa (CNPJ)
              </h2>
              <p className="text-xs text-slate-500">
                Estes dados acompanham automaticamente suas propostas e fotos
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveEmpresa} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Razão Social / Nome da Empresa *
              </label>
              <input
                type="text"
                required
                value={razaoSocial}
                onChange={(e) => setRazaoSocial(e.target.value)}
                placeholder="Ex: Esquadrias & Vidros Modelo Ltda"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">CNPJ *</label>
                <input
                  type="text"
                  required
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Segmento / Especialidade
                </label>
                <input
                  type="text"
                  value={especialidade}
                  onChange={(e) => setEspecialidade(e.target.value)}
                  placeholder="Ex: Esquadrias, Marmoraria..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Responsável / Contato *
                </label>
                <input
                  type="text"
                  required
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  placeholder="Nome do representante"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  WhatsApp / Telefone *
                </label>
                <input
                  type="tel"
                  required
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(00) 00000-0000"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="comercial@empresa.com.br"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cidade / UF</label>
                <input
                  type="text"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Ex: São Paulo / SP"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Apresentação / Observações da Empresa
              </label>
              <textarea
                rows={2}
                value={empObs}
                onChange={(e) => setEmpObs(e.target.value)}
                placeholder="Diferenciais técnicos, garantias, certificações..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {empresaSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" /> Cadastro da empresa salvo
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {emp.cnpj ? `CNPJ ativo: ${emp.cnpj}` : 'Preencha seus dados empresariais'}
                </span>
              )}
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Salvar Cadastro
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Enviar Proposta, Orçamento, Fotos de Produto ou Serviço Acabado */}
        <section id="sec-visit-envio" className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7 scroll-mt-20">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Send className="h-5 w-5 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Novo Envio para a Obra
              </h2>
              <p className="text-xs text-slate-500">
                Selecione o tipo de conteúdo e anexe arquivo PDF ou fotos
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitEnvio} className="mt-4 space-y-4">
            {/* Tipo selector */}
            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: 'proposta', label: 'Proposta', icon: FileText },
                  { id: 'orcamento', label: 'Orçamento', icon: FileText },
                  { id: 'foto_produto', label: 'Foto de Produto', icon: ImagePlus },
                  { id: 'foto_servico_acabado', label: 'Serviço Acabado', icon: Camera },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = tipo === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTipo(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Título / Assunto *
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder={
                    isFinancialDoc
                      ? 'Ex: Orçamento Esquadrias Linha Gold'
                      : 'Ex: Portfólio Fachada ACM / Porcelanato'
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categoria *
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {PROPOSTA_CATEGORIAS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Etapa relacionada (opcional)
                </label>
                <select
                  value={etapaId}
                  onChange={(e) => setEtapaId(e.target.value)}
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

            {isFinancialDoc && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Valor Proposto (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorProposto}
                    onChange={(e) => setValorProposto(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Prazo de Entrega / Execução
                  </label>
                  <input
                    type="text"
                    value={prazoEntrega}
                    onChange={(e) => setPrazoEntrega(e.target.value)}
                    placeholder="Ex: 20 dias úteis"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Condições de Pagamento
                  </label>
                  <input
                    type="text"
                    value={condicoesPagamento}
                    onChange={(e) => setCondicoesPagamento(e.target.value)}
                    placeholder="Ex: 30% sinal + 2x"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Descrição / Especificações *
              </label>
              <textarea
                rows={3}
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Detalhe itens inclusos, marcas, especificações técnicas, garantias ou detalhes do serviço executado..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Anexar Proposta / Orçamento (PDF ou Imagem)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-100">
                  <Upload className="h-4 w-4 shrink-0 text-slate-500" />
                  <span className="truncate">
                    {driveUpload.uploading
                      ? 'Enviando ao Google Drive...'
                      : arquivoNome || 'Selecionar PDF ou imagem...'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={driveUpload.uploading}
                    className="sr-only"
                    onChange={handleAttachFile}
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Fotos (Produtos ou Serviços Acabados · Google Drive)
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-100">
                  <Camera className="h-4 w-4 shrink-0 text-slate-500" />
                  <span className="truncate">
                    {driveUpload.uploading
                      ? 'Enviando ao Google Drive...'
                      : fotosUrls.length > 0
                        ? `${fotosUrls.length} foto(s) no Google Drive`
                        : 'Adicionar fotos ao Google Drive...'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={driveUpload.uploading}
                    className="sr-only"
                    onChange={handleUploadPhotos}
                  />
                </label>
              </div>
            </div>

            {driveUpload.uploadError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {driveUpload.uploadError}
              </div>
            )}

            {fotosUrls.length > 0 && (
              <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2 sm:grid-cols-6">
                {fotosUrls.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                  >
                    <DriveImage
                      src={url}
                      alt={`Anexo ${idx + 1}`}
                      compactFallback
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRequestRemoveDraftPhoto(idx, url)}
                      className="absolute right-1 top-1 rounded bg-slate-900/75 p-0.5 text-white hover:bg-red-600"
                      aria-label="Remover foto"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {isFinancialDoc && (
              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={solicitarAssinatura}
                  onChange={(e) => setSolicitarAssinatura(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <div>
                  <span className="block text-xs font-semibold text-slate-800">
                    Solicitar assinatura digital neste orçamento / proposta (opcional)
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Caso aprovado, o gestor ou cliente poderá formalizar via assinatura digital
                  </span>
                </div>
              </label>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              {envioSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" /> Enviado para análise do Gestor
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {razaoSocial
                    ? `Empresa: ${razaoSocial}${cnpj ? ` · CNPJ ${cnpj}` : ''}`
                    : 'Dica: preencha Razão Social e CNPJ ao lado'}
                </span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                Enviar {ENVIO_TIPO_LABELS[tipo]}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Lista de Envios do Visitante */}
      <section id="sec-visit-historico" className="rounded-xl border border-slate-200 bg-white overflow-hidden scroll-mt-20">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Meus Envios Registrados ({envios.length})
            </h2>
            <p className="text-xs text-slate-500">
              Propostas, orçamentos e portfólio enviados para {project.nome}
            </p>
          </div>
        </div>

        {envios.length === 0 ? (
          <div className="py-10 px-6 text-center text-xs text-slate-500">
            Nenhum envio registrado ainda. Utilize o formulário acima para enviar propostas, orçamentos ou fotos.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {envios.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-blue-700">
                      {ENVIO_TIPO_LABELS[item.tipo]}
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
                  <p className="text-[11px] text-slate-500">
                    {item.empresaSnapshot.razaoSocial || 'Empresa não informada'}
                    {item.empresaSnapshot.cnpj ? ` · CNPJ ${item.empresaSnapshot.cnpj}` : ''}
                    {item.prazoEntrega ? ` · Prazo: ${item.prazoEntrega}` : ''}
                    {item.fotosUrls && item.fotosUrls.length > 0
                      ? ` · ${item.fotosUrls.length} foto(s)`
                      : ''}
                    {item.arquivoNome ? ` · Arquivo: ${item.arquivoNome}` : ''}
                    {item.assinaturaDigital?.status === 'assinado' ? (
                      <span className="ml-2 inline-flex items-center gap-1 font-medium text-emerald-700">
                        <ShieldCheck className="h-3 w-3" /> Assinado digitalmente
                      </span>
                    ) : item.assinaturaDigital?.habilitada ? (
                      <span className="ml-2 inline-flex items-center gap-1 font-medium text-amber-700">
                        <FileSignature className="h-3 w-3" /> Assinatura solicitada (opcional)
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(item.arquivoDataUrl || (item.fotosUrls && item.fotosUrls.length > 0)) && (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Ver Anexos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRequestDeleteEnvio(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Remover envio"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {ENVIO_TIPO_LABELS[previewItem.tipo]} · {previewItem.titulo}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewItem.empresaSnapshot.razaoSocial}
                  {previewItem.empresaSnapshot.cnpj ? ` · CNPJ ${previewItem.empresaSnapshot.cnpj}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {previewItem.arquivoDataUrl && (() => {
                const isDriveFile = isDrivePhotoRef(previewItem.arquivoDataUrl);
                const driveFileId = extractDriveFileId(previewItem.arquivoDataUrl);
                const safeDriveHref = driveFileId
                  ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(driveFileId))
                  : null;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        Documento: {previewItem.arquivoNome}
                      </span>
                      {isDriveFile && safeDriveHref ? (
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
                          href={previewItem.arquivoDataUrl}
                          download={previewItem.arquivoNome || 'documento-visitante'}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Baixar
                        </a>
                      )}
                    </div>
                    {previewItem.arquivoDataUrl.startsWith('data:application/pdf') ? (
                      <iframe
                        src={previewItem.arquivoDataUrl}
                        title={previewItem.arquivoNome || 'Anexo PDF'}
                        className="h-[45vh] w-full rounded border border-slate-200"
                      />
                    ) : (
                      <DriveImage
                        src={previewItem.arquivoDataUrl}
                        alt={previewItem.titulo}
                        className="max-h-[45vh] w-full rounded border border-slate-200 object-contain"
                      />
                    )}
                  </div>
                );
              })()}

              {previewItem.fotosUrls && previewItem.fotosUrls.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {previewItem.fotosUrls.map((url, idx) => (
                    <DriveImage
                      key={idx}
                      src={url}
                      alt={`${previewItem.titulo} ${idx + 1}`}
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

      <DriveDeleteConfirmModal
        isOpen={Boolean(deleteConfirm)}
        itemLabel={
          deleteConfirm?.kind === 'draftPhoto'
            ? `a foto ${deleteConfirm.index + 1}`
            : deleteConfirm?.item.titulo || 'este envio'
        }
        isDriveStored={Boolean(deleteConfirm)}
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteBusy && setDeleteConfirm(null)}
      />
    </div>
  );
};
