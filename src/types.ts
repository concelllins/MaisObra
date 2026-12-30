export type UserRole = 'gestor' | 'construtor' | 'cliente' | 'visitante';

export type PermissionKey =
  | 'verDashboard'
  | 'verCronograma'
  | 'editarEtapas'
  | 'verFinanceiro'
  | 'lancarFinanceiro'
  | 'verCompras'
  | 'gerenciarFornecedores'
  | 'gerenciarEstoque'
  | 'registrarDiario'
  | 'registrarPerdas'
  | 'verFotos'
  | 'enviarRelatorios'
  | 'assinarDocumentos'
  | 'gerenciarEquipe'
  | 'verClassificados'
  | 'editarOrcamentos'
  | 'gerenciarPermissoes';

export type RolePermissions = Record<UserRole, Record<PermissionKey, boolean>>;

export type TabId =
  | 'dashboard'
  | 'viabilidade'
  | 'resumo'
  | 'cronograma'
  | 'diario'
  | 'colaboradores'
  | 'fotos'
  | 'assinaturas'
  | 'financeiro'
  | 'compras'
  | 'fornecedores'
  | 'orcamentos'
  | 'requisicoes'
  | 'estoque'
  | 'perdas'
  | 'permissoes'
  | 'classificados'
  | 'visitante_portal'
  | 'planos'
  | 'configuracoes';

export type AppLanguage = 'pt' | 'en' | 'es';
export type ThemeMode = 'light' | 'dark';
export type AccentColor = 'blue' | 'emerald' | 'amber' | 'violet' | 'rose';
export type FontOption = 'jakarta' | 'inter' | 'outfit' | 'space' | 'lora';
export type DeviceType = 'mobile' | 'tablet' | 'desktop';
export type LayoutMode = 'auto' | 'sidebar' | 'compact' | 'topbar';

export interface UserProfile {
  nome: string;
  email: string;
  telefone: string;
  cpf?: string;
  cargo: string;
  documentoProfissional: string;
  empresa: string;
  avatarUrl?: string;
}

export interface AuthAccount {
  role: UserRole;
  username: string;
  cpfCnpj?: string;
  password: string;
  ativo: boolean;
  expiraEm?: string;
  observacoes?: string;
}

export interface ProjectAccounts {
  construtor: AuthAccount;
  cliente: AuthAccount;
  visitante: AuthAccount;
}

export interface ProjectProfiles {
  construtor: UserProfile;
  cliente: UserProfile;
  visitante: UserProfile;
}

export interface VisitanteEmpresaCadastro {
  razaoSocial: string;
  cnpj: string;
  responsavel: string;
  telefone: string;
  email: string;
  especialidade: string;
  cidade: string;
  observacoes: string;
  atualizadoEm?: string;
}

export type VisitanteEnvioTipo =
  | 'proposta'
  | 'orcamento'
  | 'foto_produto'
  | 'foto_servico_acabado';

export type VisitanteEnvioStatus = 'recebida' | 'em_analise' | 'aprovada' | 'recusada';

export interface VisitanteEnvioAssinatura {
  habilitada: boolean;
  status: 'pendente' | 'assinado';
  provedor:
    | 'Assinatura Nativa MaisObra'
    | 'ICP-Brasil / Gov.br'
    | 'Clicksign'
    | 'DocuSign';
  assinaturaDocId?: string;
  assinanteNome?: string;
  assinanteDocumento?: string;
  assinantePerfil?: UserRole;
  assinadoEm?: string;
  assinaturaDataUrl?: string;
  hashVerificacao?: string;
}

export interface VisitanteEnvioItem {
  id: string;
  tipo: VisitanteEnvioTipo;
  categoria?: string;
  titulo: string;
  descricao: string;
  etapaId?: string;
  valorProposto?: number;
  prazoEntrega?: string;
  condicoesPagamento?: string;
  arquivoNome?: string;
  arquivoDataUrl?: string;
  fotosUrls?: string[];
  empresaSnapshot: VisitanteEmpresaCadastro;
  status?: VisitanteEnvioStatus;
  observacoesGestor?: string;
  assinaturaDigital?: VisitanteEnvioAssinatura;
  criadoEm: string;
}

export type ClassificadoCategoria =
  | 'terreno'
  | 'casa_reforma'
  | 'casa_construcao'
  | 'servico'
  | 'compra_contrato';

export type ClassificadoRegiao =
  | 'Norte'
  | 'Nordeste'
  | 'Centro-Oeste'
  | 'Sudeste'
  | 'Sul';

export type ClassificadoStatus = 'disponivel' | 'reservado' | 'vendido' | 'pausado';

export type ClassificadoAuthorRole = UserRole | 'anunciante';

export interface AnuncianteAccount {
  id: string;
  nome: string;
  empresa?: string;
  email: string;
  telefone: string;
  password: string;
  criadoEm: string;
}

export interface AnuncianteSession {
  accountId: string;
  loggedInAt: string;
}

export interface ClassificadoAvaliacao {
  id: string;
  classificadoId: string;
  autorId: string;
  autorNome: string;
  autorPerfil: UserRole | 'anunciante';
  estrelas: 1 | 2 | 3 | 4 | 5;
  comentario: string;
  criadoEm: string;
  atualizadoEm?: string;
}

export interface ClassificadoItem {
  id: string;
  categoria: ClassificadoCategoria;
  titulo: string;
  descricao: string;
  preco: number;
  areaTerrenoM2: number;
  areaConstruidaM2?: number;
  cidade: string;
  estado?: string;
  regiao?: ClassificadoRegiao;
  bairro: string;
  endereco?: string;
  latitude?: number;
  longitude?: number;
  quartos?: number;
  banheiros?: number;
  vagas?: number;
  percentualObra?: number;
  situacaoDocumental?: string;
  servicoEspecialidade?: string;
  portfolioUrl?: string;
  aceitaPermuta?: boolean;
  propostaPermuta?: string;
  aceitaFinanciamento?: boolean;
  fotosUrls: string[];
  videosUrls?: string[];
  anuncianteNome: string;
  anuncianteEmpresa?: string;
  anuncianteTelefone: string;
  anuncianteEmail?: string;
  anunciantePerfil: ClassificadoAuthorRole;
  anuncianteId?: string;
  ownerWorkspaceId?: string;
  googleDriveFolderUrl?: string;
  obraOrigemId?: string;
  obraOrigemNome?: string;
  status: ClassificadoStatus;
  destaque?: boolean;
  emAlta?: boolean;
  avaliacoes?: ClassificadoAvaliacao[];
  criadoEm: string;
  atualizadoEm?: string;
}

export type ClassificadosPlanTier = 'basico' | 'destaque';

export interface VisitantePremiumSubscription {
  ativo: boolean;
  status: SubscriptionStatus;
  planTier?: ClassificadosPlanTier;
  precoMensal: number;
  maxAnuncios?: number;
  maxDestaques?: number;
  currentPeriodEnd?: string;
  billingProvider?: 'asaas' | 'mercadopago' | 'stripe' | 'manual';
  lastPaymentAt?: string;
  updatedAt: string;
}

export interface BugReportItem {
  id: string;
  categoria: 'visual' | 'dados_sync' | 'calculo' | 'performance' | 'outro';
  tela: string;
  titulo: string;
  descricao: string;
  contato?: string;
  autorPerfil: UserRole;
  autorNome?: string;
  contextoTecnico: string;
  criadoEm: string;
}

export interface SuporteMensagemItem {
  id: string;
  autorNome: string;
  autorPerfil: UserRole;
  assunto?: string;
  texto: string;
  criadoEm: string;
  lida?: boolean;
}

export type OfflineChatCategoria = 'geral' | 'obra' | 'material' | 'urgente' | 'turno';

export interface OfflineChatMensagemItem {
  id: string;
  autorNome: string;
  autorPerfil: UserRole;
  categoria: OfflineChatCategoria;
  texto: string;
  criadoEm: string;
  offlineCriado: boolean;
}

export interface AdSlotConfig {
  ativo: boolean;
  badgeLabel?: string;
  titulo: string;
  descricao: string;
  ctaLabel: string;
  linkUrl: string;
  imageDataUrl?: string;
}

export interface AppSettings {
  language: AppLanguage;
  themeMode: ThemeMode;
  accentColor: AccentColor;
  fontFamily: FontOption;
  layoutMode: LayoutMode;
  propagandaHorizontal?: AdSlotConfig;
  propagandaHorizontal2?: AdSlotConfig;
  propagandaHorizontal3?: AdSlotConfig;
  propagandaHorizontal4?: AdSlotConfig;
  propagandaVertical?: AdSlotConfig;
  propagandaVertical2?: AdSlotConfig;
  propagandaFornecedores1?: AdSlotConfig;
  propagandaFornecedores2?: AdSlotConfig;
  propagandaVertical3?: AdSlotConfig;
  propagandaVertical4?: AdSlotConfig;
  propagandaClassificados5?: AdSlotConfig;
  propagandaClassificados6?: AdSlotConfig;
  propagandaClassificados7?: AdSlotConfig;
  propagandaClassificados8?: AdSlotConfig;
}

export type UnitMeasure = 'm²' | 'm³' | 'm' | 'un' | 'vb' | 'kg' | 'sc' | 'L';

export type StageStatus = 'nao_iniciada' | 'em_andamento' | 'concluida' | 'atrasada';

export interface EtapaSemanaLog {
  id: string;
  semanaLabel: string;
  dataRegistro: string;
  avancoAdicionado: number;
  observacao: string;
}

export interface Etapa {
  id: string;
  nome: string;
  unidade: UnitMeasure;
  metragemPrevista: number;
  metragemExecutada: number;
  valorOrcado: number;
  valorMaoDeObra?: number;
  valorMaterial?: number;
  valorOutrosCustos?: number;
  valorMaoDeObraEfetivo?: number;
  valorMaterialEfetivo?: number;
  tempoPrevistoDias?: number;
  tempoEfetivoDias?: number;
  percentualOrcamento?: number;
  dataInicio: string;
  dataFim: string;
  dataRealInicio?: string;
  dataRealFim?: string;
  andamentoSemanal?: EtapaSemanaLog[];
  responsavel: string;
  status: StageStatus;
}

export type FinanceCategory =
  | 'Materiais'
  | 'Mão de Obra'
  | 'Equipamentos'
  | 'Serviços Terceiros'
  | 'Projetos e Taxas'
  | 'Outros';

export type FinanceType = 'despesa' | 'medicao' | 'aporte';

export interface LancamentoFinanceiro {
  id: string;
  data: string;
  tipo: FinanceType;
  categoria: FinanceCategory;
  etapaId: string;
  descricao: string;
  valor: number;
  status: 'pago' | 'previsto' | 'atrasado';
}

export type FornecedorOrigem = 'manual' | 'anunciante';

export interface Fornecedor {
  id: string;
  nome: string;
  documento: string;
  categoria: string;
  whatsapp: string;
  email: string;
  cidade: string;
  observacoes: string;
  origem?: FornecedorOrigem;
  isAnunciantePagante?: boolean;
  ownerId?: string;
  ownerWorkspaceId?: string;
  anuncianteId?: string;
  anunciantePerfil?: ClassificadoAuthorRole;
  estado?: string;
  regiao?: ClassificadoRegiao;
  siteUrl?: string;
  logoUrl?: string;
  fotoTipo?: 'empresa' | 'logo' | 'prestador';
  googleDriveFolderUrl?: string;
  especialidades?: string[];
  statusAnuncio?: 'ativo' | 'pausado';
  planoAnunciante?: string;
  destaque?: boolean;
  criadoEm?: string;
  atualizadoEm?: string;
}

export type DocumentoCompraTipo = 'nota_fiscal' | 'recibo' | 'romaneio';

export interface DocumentoCompraAnexo {
  id: string;
  tipo: DocumentoCompraTipo;
  numero: string;
  descricao: string;
  compraId?: string;
  fornecedorId?: string;
  arquivoNome?: string;
  arquivoDataUrl?: string;
  dataEmissao: string;
  adicionadoPorPerfil: UserRole;
  adicionadoEm: string;
}

export interface CompraItem {
  id: string;
  data: string;
  fornecedorId: string;
  etapaId: string;
  material: string;
  unidade: UnitMeasure;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  notaFiscal: string;
  tipoComprovante?: DocumentoCompraTipo;
  status: 'cotacao' | 'aprovado' | 'entregue' | 'pago';
  estoqueItemId?: string;
  alimentarEstoque?: boolean;
  estoqueAlimentado?: boolean;
}

export interface DiarioEntry {
  id: string;
  data: string;
  etapaId: string;
  etapaIds?: string[];
  climaManha: 'Ensolarado' | 'Nublado' | 'Chuvoso';
  climaTarde: 'Ensolarado' | 'Nublado' | 'Chuvoso';
  efetivoProprio: number;
  efetivoTerceiro: number;
  metragemDia: number;
  unidadeDia: UnitMeasure;
  atividades: string;
  ocorrencias: string;
  responsavel: string;
  fotoIds: string[];
  criadoPor?: UserRole;
  editadoPor?: UserRole;
  editadoEm?: string;
}

export type ColaboradorModalidade = 'contratado' | 'diarista' | 'empreita';

export type ColaboradorStatus = 'ativo' | 'inativo';

export type ColaboradorPeriodicidade = 'mensal' | 'quinzenal' | 'semanal' | 'por_etapa';

export type ColaboradorLancamentoTipo = 'pagamento' | 'bonus' | 'desconto';

export interface ColaboradorPagamento {
  id: string;
  data: string;
  tipo?: ColaboradorLancamentoTipo;
  valor: number;
  periodicidade: ColaboradorPeriodicidade;
  referencia?: string;
  observacao?: string;
  criadoEm: string;
}

export interface ColaboradorFalta {
  id: string;
  data: string;
  periodo: 'dia_inteiro' | 'meio_periodo';
  motivo: string;
}

export interface DiarioFaltaManual {
  id: string;
  data: string;
  nome: string;
  funcao?: string;
  periodo: 'dia_inteiro' | 'meio_periodo';
  motivo: string;
  criadoPor?: UserRole;
  criadoEm: string;
}

export interface ColaboradorItem {
  id: string;
  nome: string;
  funcao: string;
  modalidade: ColaboradorModalidade;
  dataInicio: string;
  horarioEntrada: string;
  horarioSaida: string;
  horarioIntervalo: string;
  diasTrabalho: string[];
  etapaId?: string;
  telefone?: string;
  documento?: string;
  valorReferencia?: number;
  periodicidadePagamento?: ColaboradorPeriodicidade;
  pagamentos?: ColaboradorPagamento[];
  observacoes?: string;
  fotoUrl?: string;
  status: ColaboradorStatus;
  faltas: ColaboradorFalta[];
  criadoEm: string;
}

export type DiaParadoCategoria =
  | 'Chuva / Clima'
  | 'Falta de Material'
  | 'Aguardando Projeto / Liberação'
  | 'Feriado / Folga'
  | 'Manutenção / Equipamento'
  | 'Outro';

export interface DiaParadoItem {
  id: string;
  data: string;
  categoria: DiaParadoCategoria;
  motivo: string;
  etapaId?: string;
  criadoEm: string;
}

export interface FotoRelatorio {
  id: string;
  dataHora: string;
  etapaId: string;
  titulo: string;
  descricao: string;
  metragemApontada: number;
  unidade: UnitMeasure;
  imageUrl: string;
  autor: string;
}

export interface GaleriaFotoItem {
  id: string;
  dataHora: string;
  titulo: string;
  descricao: string;
  imageUrl: string;
}

export interface EstoqueMovimento {
  id: string;
  data: string;
  tipo: 'entrada' | 'saida';
  quantidade: number;
  etapaId: string;
  observacao: string;
  requisicaoId?: string;
  requisicaoNumero?: string;
  anexoUrl?: string;
  anexoNome?: string;
  custoUnitario?: number;
  responsavel?: string;
}

export interface EstoqueItem {
  id: string;
  material: string;
  unidade: UnitMeasure;
  quantidadeAtual: number;
  estoqueMinimo: number;
  custoUnitario: number;
  movimentos: EstoqueMovimento[];
}

export type RequisicaoStatus =
  | 'rascunho'
  | 'pendente_aprovacao'
  | 'aprovada'
  | 'recusada'
  | 'recebida';

export type RequisicaoAnexoTipo = 'nota_fiscal' | 'romaneio' | 'outro';

export interface RequisicaoAnexo {
  id: string;
  nome: string;
  url: string;
  tipo: RequisicaoAnexoTipo;
  enviadoEm: string;
  enviadoPor: string;
}

export interface RequisicaoAssinatura {
  nome: string;
  perfil: UserRole;
  documento?: string;
  assinadoEm: string;
  assinaturaDataUrl: string;
  hashVerificacao: string;
}

export interface RequisicaoItem {
  id: string;
  numero: string;
  criadoEm: string;
  atualizadoEm: string;
  criadoPorNome: string;
  criadoPorRole: UserRole;
  material: string;
  descricao: string;
  tipoSugerido?: string;
  quantidade: number;
  unidade: UnitMeasure;
  etapaId: string;
  destino: string;
  fornecedorSugerido?: string;
  precoUnitarioSugerido?: number;
  precoTotalSugerido?: number;
  precoUnitarioPago?: number;
  precoTotalPago?: number;
  fornecedorAprovado?: string;
  observacaoGestor?: string;
  estoqueItemId?: string;
  assinaturaRequisitor?: RequisicaoAssinatura;
  status: RequisicaoStatus;
  aprovadoPorNome?: string;
  aprovadoEm?: string;
  motivoRecusa?: string;
  recebidoPorNome?: string;
  recebidoPorRole?: UserRole;
  recebidoEm?: string;
  quantidadeRecebida?: number;
  observacaoRecebimento?: string;
  anexosRecebimento?: RequisicaoAnexo[];
}

export type PerdaTipo = 'perda_material' | 'retrabalho';

export type CausaRaiz =
  | 'Erro de execução'
  | 'Material defeituoso'
  | 'Falha de projeto'
  | 'Armazenamento inadequado'
  | 'Intempérie climática'
  | 'Outro';

export type PerdaStatus = 'aberta' | 'em_andamento' | 'resolvida';

export interface PerdaRetrabalho {
  id: string;
  data: string;
  tipo: PerdaTipo;
  etapaId: string;
  descricao: string;
  quantidade: number;
  unidade: UnitMeasure;
  custoEstimado: number;
  causaRaiz: CausaRaiz;
  acaoCorretiva: string;
  status: PerdaStatus;
}

export interface DocumentoAssinatura {
  id: string;
  titulo: string;
  tipo:
    | 'Relatório Fotográfico'
    | 'Boletim de Medição'
    | 'Diário de Obra'
    | 'Termo de Entrega'
    | 'Orçamento / Proposta Comercial';
  criadoEm: string;
  etapaId: string;
  resumo: string;
  valorReferencia: number;
  metragemReferencia: number;
  unidadeReferencia: UnitMeasure;
  provedor: 'Assinatura Nativa MaisObra' | 'ICP-Brasil / Gov.br' | 'Clicksign' | 'DocuSign';
  status: 'pendente' | 'assinado';
  assinanteNome?: string;
  assinanteDocumento?: string;
  assinantePerfil?: UserRole;
  assinadoEm?: string;
  assinaturaDataUrl?: string;
  hashVerificacao?: string;
}

export interface AutoReportConfig {
  ativo: boolean;
  frequencia: 'semanal' | 'quinzenal' | 'mensal' | 'por_etapa';
  diaEnvio: string;
  enviarWhatsApp: boolean;
  enviarPortalCliente: boolean;
  exigirAssinaturaDigital: boolean;
}

export interface PushPreferences {
  browserEnabled: boolean;
  alertaEtapaAtrasada: boolean;
  alertaEstoqueMinimo: boolean;
  alertaDesvioFinanceiro: boolean;
  alertaPerdaRetrabalho: boolean;
  alertaAssinaturaPendente: boolean;
}

export interface CriticalAlert {
  id: string;
  titulo: string;
  mensagem: string;
  severidade: 'critico' | 'atencao' | 'info';
  modulo: TabId;
  timestamp: string;
  lida: boolean;
}

export interface ViabilidadeConfig {
  metaModo: 'valor' | 'percentual';
  escopoAtivo: 'total' | 'mensal' | 'etapa';
  lucroTotalMetaValor: number;
  lucroTotalMetaPct: number;
  lucroMensalMetaValor: number;
  lucroMensalMetaPct: number;
  lucroEtapaMetaValor: Record<string, number>;
  lucroEtapaMetaPct: Record<string, number>;
  maoDeObraTotalOrcada?: number;
  maoDeObraTotalPrevista?: number;
  maoDeObraTotalPaga?: number;
  maoDeObraEtapaOrcada?: Record<string, number>;
  maoDeObraEtapaPrevista: Record<string, number>;
  maoDeObraEtapaPaga?: Record<string, number>;
  materialTotalEfetivo?: number;
  materialEtapaEfetivo?: Record<string, number>;
  outrosCustosEtapaPrevisto: Record<string, number>;
  margemMinimaViavelPct: number;
}

export interface GoogleDriveProjectConfig {
  enabled: boolean;
  folderId: string;
  folderName: string;
  folderUrl: string;
  accountEmail: string;
  accountUid?: string;
  linkedByUserKey?: string;
  linkedByRole: UserRole;
  linkedAt: string;
}

export interface ObraProject {
  id: string;
  codigoObra?: string;
  nome: string;
  endereco: string;
  clienteNome: string;
  clienteWhatsapp: string;
  mestreWhatsapp: string;
  responsavelTecnico: string;
  areaTotalPrevista: number;
  orcamentoTotalPrevisto: number;
  custosAdicionais?: number;
  aportesRecebidosManual?: number | null;
  valorPorM2Previsto?: number;
  valorM2MaoDeObraContrato?: number;
  custoEstimadoMaoDeObra?: number;
  percentualMaoDeObra?: number;
  custoEstimadoMateriais?: number;
  percentualMateriais?: number;
  outrosCustosPrevistos?: number;
  dataInicio: string;
  dataPrevisaoFim: string;
  capaUrl: string;
  etapas: Etapa[];
  financeiro: LancamentoFinanceiro[];
  compras: CompraItem[];
  documentosCompra: DocumentoCompraAnexo[];
  diarios: DiarioEntry[];
  fotos: FotoRelatorio[];
  galeriaFotos: GaleriaFotoItem[];
  estoque: EstoqueItem[];
  requisicoes?: RequisicaoItem[];
  perdas: PerdaRetrabalho[];
  assinaturas: DocumentoAssinatura[];
  colaboradores?: ColaboradorItem[];
  faltasManuaisDiario?: DiarioFaltaManual[];
  diasParados?: DiaParadoItem[];
  viabilidadeConfig?: ViabilidadeConfig;
  autoReportConfig: AutoReportConfig;
  pushPreferences: PushPreferences;
  projectAccounts: ProjectAccounts;
  projectProfiles: ProjectProfiles;
  visitanteEmpresa: VisitanteEmpresaCadastro;
  visitanteEnvios: VisitanteEnvioItem[];
  suporteMensagens?: SuporteMensagemItem[];
  apenasGestorEditaDiario?: boolean;
  arquivada?: boolean;
  arquivadaEm?: string;
  googleDriveConfig?: GoogleDriveProjectConfig;
}

export type PlanTier = 'none' | 'bronze' | 'prata' | 'ouro' | 'platinum';

export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'unpaid';

export type SubscriptionFeatureKey =
  | 'visitante_portal'
  | 'assinatura_digital'
  | 'classificados';

export type TeamInviteRole = 'gestor' | 'construtor' | 'cliente' | 'visitante';

export interface TeamMemberInvite {
  id: string;
  nome: string;
  emailOrUsername: string;
  username?: string;
  password?: string;
  telefone?: string;
  cpf?: string;
  role: TeamInviteRole;
  projetoId?: string;
  ativo: boolean;
  criadoEm: string;
}

export interface SubscriptionState {
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  maxActiveProjects: number;
  maxArchivedProjects: number;
  maxManagers: number;
  maxBuilders: number;
  maxClients: number;
  maxVisitors: number;
  currentPeriodEnd: string;
  billingProvider?: 'asaas' | 'mercadopago' | 'stripe' | 'manual';
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  lastPaymentAt?: string;
  developerFullAccess?: boolean;
  updatedAt: string;
}

