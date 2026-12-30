import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Bug,
  Calendar,
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  Headphones,
  HelpCircle,
  LayoutDashboard,
  ListTree,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Send,
  Settings,
  ShoppingCart,
  Smartphone,
  Store,
  Tag,
  User,
  Users,
  X,
} from 'lucide-react';
import { useObraStore } from './store/useObraStore';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { computePhysicalProgress } from './utils/viability';
import { PermissionKey, TabId } from './types';
import { DashboardView } from './components/DashboardView';
import { FinanceiroView } from './components/FinanceiroView';
import { CronogramaView } from './components/CronogramaView';
import { DiarioView } from './components/DiarioView';
import { ColaboradoresView } from './components/ColaboradoresView';
import { ComprasFornecedoresView } from './components/ComprasFornecedoresView';
import { FornecedoresView } from './components/FornecedoresView';
import { OrcamentosPropostasView } from './components/OrcamentosPropostasView';
import { RequisicoesView } from './components/RequisicoesView';
import { EstoqueView } from './components/EstoqueView';
import { PerdasView } from './components/PerdasView';
import { ClassificadosView } from './components/ClassificadosView';
import { AnunciantePortalView } from './components/AnunciantePortalView';
import { ConfiguracoesView } from './components/ConfiguracoesView';
import { VisitantePortalView } from './components/VisitantePortalView';
import { LoginView } from './components/LoginView';
import { BrandMark } from './components/BrandMark';
import { ProjectModal } from './components/ProjectModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { GeneratedPdfAttachment } from './utils/summaryPdf';
import { GaleriaObraModal } from './components/GaleriaObraModal';
import { BugReportModal } from './components/BugReportModal';
import { SuporteModal } from './components/SuporteModal';
import { HelpChatBubble, HelpNavigationTarget } from './components/HelpChatBubble';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallBanner';
import { PropagandaSlot } from './components/PropagandaSlot';
import { DriveImage } from './components/DriveImage';
import { SubscriptionGuard } from './components/SubscriptionGuard';
import { PricingPage } from './components/PricingPage';
import { UpgradeModal } from './components/UpgradeModal';
import { checkCanCreateOrActivateProject, PaidPlanTier } from './config/plans';
import { ensureDriveAuthListener } from './lib/googleDrive';
import { formatDateBR, formatNumber, todayISO } from './utils/format';
import { NAV_LABELS, ROLE_LABELS_I18N, UI_COPY } from './utils/i18n';
import { getTabTopics, NavSignal, TopicItem } from './utils/navTopics';

interface NavItemDef {
  id: TabId;
  icon: React.ComponentType<{ className?: string }>;
  permission: PermissionKey;
}

const NAV_ITEM_DEFS: NavItemDef[] = [
  { id: 'dashboard', icon: LayoutDashboard, permission: 'verDashboard' },
  { id: 'financeiro', icon: DollarSign, permission: 'verFinanceiro' },
  { id: 'visitante_portal', icon: Send, permission: 'verDashboard' },
  { id: 'cronograma', icon: Calendar, permission: 'verCronograma' },
  { id: 'diario', icon: ClipboardList, permission: 'registrarDiario' },
  { id: 'colaboradores', icon: Users, permission: 'gerenciarEquipe' },
  { id: 'compras', icon: ShoppingCart, permission: 'verCompras' },
  { id: 'fornecedores', icon: Store, permission: 'verDashboard' },
  { id: 'orcamentos', icon: FileSpreadsheet, permission: 'verCompras' },
  { id: 'requisicoes', icon: ClipboardCheck, permission: 'gerenciarEstoque' },
  { id: 'estoque', icon: Package, permission: 'gerenciarEstoque' },
  { id: 'perdas', icon: BarChart3, permission: 'registrarPerdas' },
  { id: 'classificados', icon: Tag, permission: 'verClassificados' },
  { id: 'planos', icon: CreditCard, permission: 'verDashboard' },
  { id: 'configuracoes', icon: Settings, permission: 'verDashboard' },
];

export function App() {
  const store = useObraStore();
  const deviceProfile = useDeviceProfile();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [primaryMinimized, setPrimaryMinimized] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(true);
  const [activeTopicByTab, setActiveTopicByTab] = useState<Partial<Record<TabId, string>>>({});
  const [navSignal, setNavSignal] = useState<{ tab: TabId; signal: NavSignal } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileDrawerStep, setMobileDrawerStep] = useState<'primary' | 'topics'>('primary');
  const [mobilePreview, setMobilePreview] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [suporteOpen, setSuporteOpen] = useState(false);
  const [highlightedPlan, setHighlightedPlan] = useState<PaidPlanTier | null>(null);

  const lang = store.appSettings.language;
  const copy = UI_COPY[lang];
  const roleNames = ROLE_LABELS_I18N[lang];

  useEffect(() => {
    ensureDriveAuthListener();
  }, []);

  const effectiveDevice = mobilePreview ? 'mobile' : deviceProfile.deviceType;
  const resolvedLayout = useMemo<'mobile_app' | 'sidebar' | 'compact' | 'topbar'>(() => {
    if (effectiveDevice === 'mobile' || (!mobilePreview && deviceProfile.width < 768)) {
      return 'mobile_app';
    }
    if (effectiveDevice === 'tablet' || deviceProfile.width < 1320) {
      return 'compact';
    }
    return 'sidebar';
  }, [effectiveDevice, mobilePreview, deviceProfile.width]);

  // Modals
  const [projectModal, setProjectModal] = useState<{ open: boolean; mode: 'create' | 'edit' }>({
    open: false,
    mode: 'edit',
  });
  const [waModal, setWaModal] = useState<{
    open: boolean;
    message: string;
    phone: string;
    label: string;
    pdfAttachment?: GeneratedPdfAttachment | null;
    pdfAutoDownloaded?: boolean;
  }>({
    open: false,
    message: '',
    phone: '',
    label: '',
    pdfAttachment: null,
    pdfAutoDownloaded: false,
  });
  const [classificadosSearchHint, setClassificadosSearchHint] = useState('');

  const navItems = useMemo(() => {
    return NAV_ITEM_DEFS.map((def) => ({
      ...def,
      label: NAV_LABELS[lang][def.id].label,
      shortLabel: NAV_LABELS[lang][def.id].short,
    }));
  }, [lang]);

  const visibleNavItems = useMemo(() => {
    if (store.activeRole === 'visitante') {
      return navItems
        .filter(
          (item) =>
            item.id === 'dashboard' ||
            item.id === 'visitante_portal' ||
            item.id === 'fornecedores' ||
            item.id === 'configuracoes'
        )
        .map((item) =>
          item.id === 'dashboard'
            ? { ...item, label: 'Visão Panorâmica', shortLabel: 'Panorâmica' }
            : item
        );
    }

    if (store.activeRole === 'construtor') {
      const construtorAllowed: TabId[] = [
        'diario',
        'fornecedores',
        'orcamentos',
        'requisicoes',
        'estoque',
        'configuracoes',
      ];
      if (store.hasPermission('verCronograma')) {
        construtorAllowed.unshift('cronograma');
      }
      if (store.hasPermission('gerenciarEquipe')) {
        const diarioIdx = construtorAllowed.indexOf('diario');
        construtorAllowed.splice(diarioIdx >= 0 ? diarioIdx + 1 : 0, 0, 'colaboradores');
      }
      if (store.hasPermission('verCompras')) {
        const fornIdx = construtorAllowed.indexOf('fornecedores');
        construtorAllowed.splice(fornIdx >= 0 ? fornIdx : construtorAllowed.length, 0, 'compras');
      }
      if (store.hasPermission('verClassificados')) {
        const cfgIdx = construtorAllowed.indexOf('configuracoes');
        construtorAllowed.splice(cfgIdx >= 0 ? cfgIdx : construtorAllowed.length, 0, 'classificados');
      }
      return navItems.filter((item) => construtorAllowed.includes(item.id));
    }

    return navItems.filter((item) => {
      if (item.id === 'visitante_portal' || item.id === 'planos') {
        return false;
      }
      if (item.id === 'diario') {
        return store.hasPermission('registrarDiario') || store.activeRole === 'cliente';
      }
      if (item.id === 'orcamentos') {
        return store.hasPermission('verCompras') || store.hasPermission('assinarDocumentos');
      }
      if (item.id === 'fornecedores' || item.id === 'configuracoes') {
        return true;
      }
      if (item.id === 'classificados') {
        return store.hasPermission('verClassificados');
      }
      return store.hasPermission(item.permission);
    });
  }, [navItems, store]);

  const currentTabItem =
    activeTab === 'planos'
      ? navItems.find((i) => i.id === 'planos') ?? visibleNavItems[0] ?? navItems[0]
      : visibleNavItems.find((i) => i.id === activeTab) ?? visibleNavItems[0] ?? navItems[0];

  const topicGroups = useMemo(
    () =>
      getTabTopics({
        tab: currentTabItem.id,
        project: store.activeProject,
        activeRole: store.activeRole,
        canSeeFinance: store.hasPermission('verFinanceiro'),
        canManageSuppliers: store.hasPermission('gerenciarFornecedores'),
        canManagePermissions:
          store.hasPermission('gerenciarPermissoes') || store.activeRole === 'gestor',
        classificados: store.classificados,
        fornecedores: store.fornecedores,
        fornecedorAnunciantes: store.fornecedorAnunciantes,
      }),
    [currentTabItem.id, store.activeProject, store.activeRole, store]
  );

  const flatTopics = useMemo(
    () => topicGroups.flatMap((g) => g.items),
    [topicGroups]
  );

  const activeTopicId =
    activeTopicByTab[currentTabItem.id] ?? flatTopics[0]?.id ?? '';

  const activeTopicItem = useMemo(
    () => flatTopics.find((t) => t.id === activeTopicId) ?? flatTopics[0] ?? null,
    [flatTopics, activeTopicId]
  );

  const unreadAlerts = store.criticalAlerts.filter((a) => !a.lida);

  const openWhatsApp = (
    message?: string,
    phone?: string,
    label?: string,
    pdfAttachment?: GeneratedPdfAttachment | null,
    pdfAutoDownloaded?: boolean
  ) => {
    const etapas = store.activeProject.etapas;
    const concluidas = etapas.filter((e) => e.status === 'concluida').length;
    const avanco = computePhysicalProgress(etapas);
    const defaultMsg =
      message ||
      `Atualização da obra *${store.activeProject.nome}* (${formatDateBR(todayISO())}):\nEtapas concluídas: ${concluidas} de ${etapas.length}\nAvanço físico geral: ${formatNumber(avanco, 1)}%`;
    setWaModal({
      open: true,
      message: defaultMsg,
      phone: phone ?? store.activeProject.clienteWhatsapp ?? '',
      label: label ?? (store.activeProject.clienteNome || 'Contato da Obra'),
      pdfAttachment: pdfAttachment ?? null,
      pdfAutoDownloaded: Boolean(pdfAutoDownloaded),
    });
  };

  const handleNavigate = (tab: TabId, options?: { fromDrawer?: boolean }) => {
    if (tab === 'assinaturas' && !store.hasFeature('assinatura_digital')) {
      store.openFeatureUpgradeModal('assinatura_digital');
      setMobileMenuOpen(false);
      return;
    }
    if (
      tab === 'visitante_portal' &&
      store.activeRole !== 'visitante' &&
      !store.hasFeature('visitante_portal')
    ) {
      store.openFeatureUpgradeModal('visitante_portal');
      setMobileMenuOpen(false);
      return;
    }
    if (store.activeRole === 'visitante' && tab === 'classificados') {
      setMobileMenuOpen(false);
      return;
    }
    if (store.activeRole === 'construtor') {
      if (tab === 'cronograma' && !store.hasPermission('verCronograma')) {
        setMobileMenuOpen(false);
        return;
      }
      if (tab === 'colaboradores' && !store.hasPermission('gerenciarEquipe')) {
        setMobileMenuOpen(false);
        return;
      }
      if (tab === 'compras' && !store.hasPermission('verCompras')) {
        setMobileMenuOpen(false);
        return;
      }
      if (tab === 'classificados' && !store.hasPermission('verClassificados')) {
        setMobileMenuOpen(false);
        return;
      }
    }

    const isHubModule = tab === 'viabilidade' || tab === 'resumo';
    const targetTab: TabId = isHubModule
      ? 'dashboard'
      : tab === 'permissoes'
        ? 'configuracoes'
        : tab === 'assinaturas'
          ? 'orcamentos'
          : tab === 'fotos'
            ? 'dashboard'
            : tab;
    setActiveTab(targetTab);
    setTopicsOpen(true);
    setAlertsOpen(false);

    if (isHubModule) {
      const targetHub =
        tab === 'viabilidade' &&
        (!store.hasPermission('verFinanceiro') || store.activeRole === 'cliente')
          ? 'geral'
          : tab;
      setActiveTopicByTab((prev) => ({ ...prev, dashboard: `hub:${targetHub}` }));
      setNavSignal((prev) => ({
        tab: 'dashboard',
        signal: {
          seq: (prev?.signal.seq ?? 0) + 1,
          type: 'hub',
          value: targetHub,
        },
      }));
    } else if (tab === 'permissoes') {
      setActiveTopicByTab((prev) => ({ ...prev, configuracoes: 'sec:sec-cfg-permissoes' }));
      window.setTimeout(() => {
        document
          .getElementById('sec-cfg-permissoes')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else if (tab === 'assinaturas') {
      setActiveTopicByTab((prev) => ({ ...prev, orcamentos: 'sec:sec-orc-assinaturas' }));
      window.setTimeout(() => {
        document
          .getElementById('sec-orc-assinaturas')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }

    if (options?.fromDrawer) {
      const nextTopics = getTabTopics({
        tab: targetTab,
        project: store.activeProject,
        activeRole: store.activeRole,
        canSeeFinance: store.hasPermission('verFinanceiro'),
        canManageSuppliers: store.hasPermission('gerenciarFornecedores'),
        canManagePermissions:
          store.hasPermission('gerenciarPermissoes') || store.activeRole === 'gestor',
        classificados: store.classificados,
        fornecedores: store.fornecedores,
        fornecedorAnunciantes: store.fornecedorAnunciantes,
      }).flatMap((g) => g.items);
      if (nextTopics.length > 0) {
        setMobileDrawerStep('topics');
      } else {
        setMobileMenuOpen(false);
      }
    } else {
      setMobileMenuOpen(false);
    }
  };

  const handleHelpNavigate = (target: HelpNavigationTarget) => {
    handleNavigate(target.tab);
    if (target.tab === 'dashboard' && target.hub) {
      setActiveTopicByTab((prev) => ({ ...prev, dashboard: `hub:${target.hub}` }));
      setNavSignal((prev) => ({
        tab: 'dashboard',
        signal: {
          seq: (prev?.signal.seq ?? 0) + 1,
          type: 'hub',
          value: target.hub!,
        },
      }));
    }
    if (target.sectionId) {
      setActiveTopicByTab((prev) => ({ ...prev, [target.tab]: `sec:${target.sectionId}` }));
      window.setTimeout(() => {
        document
          .getElementById(target.sectionId!)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    if (resolvedLayout === 'mobile_app') {
      setHelpOpen(false);
    }
  };

  const handleSelectTopic = (topic: TopicItem, closeDrawer = false) => {
    const tab = currentTabItem.id;
    setActiveTopicByTab((prev) => ({ ...prev, [tab]: topic.id }));
    setNavSignal((prev) => ({
      tab,
      signal: {
        seq: (prev?.signal.seq ?? 0) + 1,
        type: topic.actionType,
        value: topic.actionValue,
        sectionId: topic.sectionId,
      },
    }));
    if (topic.sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(topic.sectionId!);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
    } else {
      window.setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 30);
    }
    if (closeDrawer) {
      setMobileMenuOpen(false);
    }
  };

  const syncTopicForTab = useCallback((tab: TabId, topicId: string) => {
    setActiveTopicByTab((prev) => {
      if (prev[tab] === topicId) return prev;
      return { ...prev, [tab]: topicId };
    });
  }, []);

  const topicSyncHandlers = useMemo(() => {
    const map = {} as Record<TabId, (topicId: string) => void>;
    NAV_ITEM_DEFS.forEach((def) => {
      map[def.id] = (topicId: string) => syncTopicForTab(def.id, topicId);
    });
    return map;
  }, [syncTopicForTab]);

  const activeNavSignal = navSignal?.tab === currentTabItem.id ? navSignal.signal : null;

  const renderContent = () => {
    const tab = currentTabItem.id;
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardView
            project={store.activeProject}
            activeRole={store.activeRole}
            gestorUsername={store.gestorAccount.username}
            alerts={store.criticalAlerts}
            canSeeFinance={store.hasPermission('verFinanceiro')}
            canEditStages={store.hasPermission('editarEtapas')}
            fornecedores={store.fornecedores}
            canLaunchFinance={store.hasPermission('lancarFinanceiro')}
            canEditViabilidade={
              store.activeRole === 'gestor' ||
              store.hasPermission('lancarFinanceiro') ||
              store.hasPermission('editarEtapas')
            }
            canEditResumo={
              store.hasPermission('registrarDiario') || store.hasPermission('editarEtapas')
            }
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.dashboard}
            onNavigate={handleNavigate}
            onEditProject={() => setProjectModal({ open: true, mode: 'edit' })}
            onUpdateCover={(capaUrl) => store.updateProjectDetails({ capaUrl })}
            onUpdateProjectDetails={store.updateProjectDetails}
            onUpdateGoogleDrive={store.updateProjectGoogleDrive}
            onOpenGallery={() => setGalleryOpen(true)}
            onOpenWhatsApp={(msg, pdf, autoDownloaded) =>
              openWhatsApp(msg, undefined, undefined, pdf, autoDownloaded)
            }
            onAddLancamento={store.addLancamento}
            onUpdateLancamento={store.updateLancamento}
            onDeleteLancamento={store.deleteLancamento}
            onUpdateViabilidade={store.updateViabilidadeConfig}
            onUpdateEtapa={store.updateEtapa}
            onAddDiaParado={store.addDiaParado}
            onDeleteDiaParado={store.deleteDiaParado}
            horizontalAd={store.appSettings.propagandaHorizontal}
            onSaveHorizontalAd={(propagandaHorizontal) =>
              store.updateAppSettings({ propagandaHorizontal })
            }
            horizontalAd2={store.appSettings.propagandaHorizontal2}
            onSaveHorizontalAd2={(propagandaHorizontal2) =>
              store.updateAppSettings({ propagandaHorizontal2 })
            }
            signatureLocked={!store.hasFeature('assinatura_digital')}
            onRequestSignatureUpgrade={() => store.openFeatureUpgradeModal('assinatura_digital')}
          />
        );
      case 'financeiro':
        return (
          <FinanceiroView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            activeRole={store.activeRole}
            canLaunch={store.hasPermission('lancarFinanceiro')}
            canEditParams={store.hasPermission('editarEtapas')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.financeiro}
            onNavigate={handleNavigate}
            onAddLancamento={store.addLancamento}
            onUpdateLancamento={store.updateLancamento}
            onDeleteLancamento={store.deleteLancamento}
            onUpdateProjectDetails={store.updateProjectDetails}
          />
        );
      case 'cronograma':
        return (
          <CronogramaView
            project={store.activeProject}
            canEdit={store.hasPermission('editarEtapas')}
            canSeeFinance={store.hasPermission('verFinanceiro')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.cronograma}
            onAddEtapa={store.addEtapa}
            onUpdateEtapa={store.updateEtapa}
            onDeleteEtapa={store.deleteEtapa}
            onMoveEtapa={store.moveEtapa}
            onLoadStandardEtapas={store.loadStandardHighEndEtapas}
          />
        );
      case 'diario':
        return (
          <DiarioView
            project={store.activeProject}
            activeRole={store.activeRole}
            canRegister={store.hasPermission('registrarDiario')}
            canManageEquipe={store.hasPermission('gerenciarEquipe')}
            canConsumeEstoque={
              store.activeRole === 'construtor'
                ? store.hasPermission('registrarDiario')
                : store.hasPermission('gerenciarEstoque') || store.hasPermission('registrarDiario')
            }
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.diario}
            onAddDiario={store.addDiario}
            onUpdateDiario={store.updateDiario}
            onDeleteDiario={store.deleteDiario}
            onAddColaborador={store.addColaborador}
            onAddColaboradorFalta={store.addColaboradorFalta}
            onDeleteColaboradorFalta={store.deleteColaboradorFalta}
            onAddDiarioFaltaManual={store.addDiarioFaltaManual}
            onDeleteDiarioFaltaManual={store.deleteDiarioFaltaManual}
            onConsumeEstoque={store.moveEstoque}
            onDeleteEstoqueMovimento={store.deleteEstoqueMovimento}
            onNavigateToEstoque={() => setActiveTab('estoque')}
            onToggleGestorOnlyEdit={(enabled) =>
              store.updateProjectDetails({ apenasGestorEditaDiario: enabled })
            }
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
            signatureLocked={!store.hasFeature('assinatura_digital')}
            onRequestSignatureUpgrade={() => store.openFeatureUpgradeModal('assinatura_digital')}
            onRequestSignature={(doc) => {
              if (!store.hasFeature('assinatura_digital')) {
                store.openFeatureUpgradeModal('assinatura_digital');
                return;
              }
              store.addAssinaturaDoc(doc);
              handleNavigate('assinaturas');
            }}
          />
        );
      case 'colaboradores':
        return (
          <ColaboradoresView
            project={store.activeProject}
            canManage={store.hasPermission('gerenciarEquipe')}
            isGestor={store.activeRole === 'gestor'}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.colaboradores}
            onAddColaborador={store.addColaborador}
            onUpdateColaborador={store.updateColaborador}
            onDeleteColaborador={store.deleteColaborador}
            onAddFalta={store.addColaboradorFalta}
            onDeleteFalta={store.deleteColaboradorFalta}
            onAddPagamento={store.addColaboradorPagamento}
            onDeletePagamento={store.deleteColaboradorPagamento}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          />
        );
      case 'compras':
        return (
          <ComprasFornecedoresView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            activeRole={store.activeRole}
            canManageSuppliers={store.hasPermission('gerenciarFornecedores')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.compras}
            onAddCompra={store.addCompra}
            onUpdateCompra={store.updateCompra}
            onDeleteCompra={store.deleteCompra}
            onAddDocumentoCompra={store.addDocumentoCompra}
            onDeleteDocumentoCompra={store.deleteDocumentoCompra}
            onAddFornecedor={store.addFornecedor}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
            visitorPortalLocked={!store.hasFeature('visitante_portal')}
            onRequestVisitorUpgrade={() => store.openFeatureUpgradeModal('visitante_portal')}
          />
        );
      case 'fornecedores':
        return (
          <FornecedoresView
            project={store.activeProject}
            activeRole={store.activeRole}
            userProfile={store.activeUserProfile}
            fornecedoresManuais={store.fornecedores}
            fornecedorAnunciantes={store.fornecedorAnunciantes}
            classificados={store.classificados}
            canPublishAnunciante={store.canPublishFornecedorAnunciante}
            activeAdvertiserKey={store.activeAdvertiserKey}
            supabaseUserId={store.supabaseUserId}
            fornecedorDriveConfig={store.fornecedorDriveConfig}
            fornecedorPremium={store.fornecedorPremium}
            isFornecedorPremiumActive={store.isFornecedorPremiumActive}
            onUpdateFornecedorDriveConfig={store.updateFornecedorDriveConfig}
            onActivateFornecedorPremium={store.activateFornecedorPremium}
            onCancelFornecedorPremium={store.cancelFornecedorPremium}
            onOpenClassificados={
              store.activeRole === 'visitante' ||
              (store.activeRole === 'construtor' && !store.hasPermission('verClassificados'))
                ? undefined
                : (hint) => {
                    setClassificadosSearchHint(hint || '');
                    setActiveTab('classificados');
                  }
            }
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.fornecedores}
            onAddManual={store.addFornecedor}
            onUpdateManual={store.updateFornecedor}
            onDeleteManual={store.deleteFornecedor}
            onAddAnunciante={store.addFornecedorAnunciante}
            onUpdateAnunciante={store.updateFornecedorAnunciante}
            onDeleteAnunciante={store.deleteFornecedorAnunciante}
            onRequestUpgrade={() => store.openFeatureUpgradeModal('classificados')}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
            fornecedorAd1={store.appSettings.propagandaFornecedores1}
            fornecedorAd2={store.appSettings.propagandaFornecedores2}
            onSaveFornecedorAd1={(propagandaFornecedores1) =>
              store.updateAppSettings({ propagandaFornecedores1 })
            }
            onSaveFornecedorAd2={(propagandaFornecedores2) =>
              store.updateAppSettings({ propagandaFornecedores2 })
            }
          />
        );
      case 'orcamentos':
        return (
          <OrcamentosPropostasView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            activeRole={store.activeRole}
            canManage={
              store.activeRole === 'gestor' || store.hasPermission('editarOrcamentos')
            }
            canManageSuppliers={store.hasPermission('gerenciarFornecedores')}
            canSign={store.hasPermission('assinarDocumentos')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.orcamentos}
            onAddEnvio={store.addVisitanteEnvio}
            onUpdateEnvio={store.updateVisitanteEnvio}
            onDeleteEnvio={store.deleteVisitanteEnvio}
            onAddFornecedor={store.addFornecedor}
            onAddSignatureDoc={store.addAssinaturaDoc}
            onSignDoc={store.signDocumento}
            onDeleteSignatureDoc={store.deleteAssinaturaDoc}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
            signatureLocked={!store.hasFeature('assinatura_digital')}
            onRequestSignatureUpgrade={() => store.openFeatureUpgradeModal('assinatura_digital')}
          />
        );
      case 'requisicoes':
        return (
          <RequisicoesView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            activeRole={store.activeRole}
            actorName={store.activeUserProfile.nome || roleNames[store.activeRole]}
            canManage={store.hasPermission('gerenciarEstoque')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.requisicoes}
            onNavigateToEstoque={() => setActiveTab('estoque')}
            onAddRequisicao={store.addRequisicao}
            onUpdateRequisicao={store.updateRequisicao}
            onSignRequisicao={store.signRequisicao}
            onApproveRequisicao={store.approveRequisicao}
            onRejectRequisicao={store.rejectRequisicao}
            onReceiveRequisicao={store.receiveRequisicaoToEstoque}
            onDeleteRequisicao={store.deleteRequisicao}
          />
        );
      case 'estoque':
        return (
          <EstoqueView
            project={store.activeProject}
            activeRole={store.activeRole}
            actorName={store.activeUserProfile.nome || roleNames[store.activeRole]}
            canManage={store.hasPermission('gerenciarEstoque')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.estoque}
            onNavigateToRequisicoes={() => setActiveTab('requisicoes')}
            onReceiveRequisicao={store.receiveRequisicaoToEstoque}
            onAddItem={store.addEstoqueItem}
            onMoveItem={store.moveEstoque}
            onDeleteItem={store.deleteEstoqueItem}
          />
        );
      case 'perdas':
        return (
          <PerdasView
            project={store.activeProject}
            canRegister={store.hasPermission('registrarPerdas')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.perdas}
            onAddPerda={store.addPerda}
            onUpdateStatus={store.updatePerdaStatus}
            onToggleStatus={store.togglePerdaStatus}
            onDeletePerda={store.deletePerda}
          />
        );
      case 'visitante_portal':
        return (
          <VisitantePortalView
            project={store.activeProject}
            onUpdateEmpresa={store.updateVisitanteEmpresa}
            onAddEnvio={store.addVisitanteEnvio}
            onDeleteEnvio={store.deleteVisitanteEnvio}
          />
        );
      case 'classificados':
        return (
          <ClassificadosView
            project={store.activeProject}
            activeRole={store.activeRole}
            userProfile={store.activeUserProfile}
            classificados={store.classificados}
            canPublish={store.canPublishClassificados}
            activeAdvertiserKey={store.activeAdvertiserKey}
            classificadosDriveConfig={store.classificadosDriveConfig}
            visitantePremium={store.visitantePremium}
            isVisitantePremiumActive={store.isVisitantePremiumActive}
            onUpdateClassificadosDriveConfig={store.updateClassificadosDriveConfig}
            onActivateVisitantePremium={store.activateVisitantePremium}
            onCancelVisitantePremium={store.cancelVisitantePremium}
            onRequestPlanUpgrade={() => store.openFeatureUpgradeModal('classificados')}
            initialSearchTerm={classificadosSearchHint}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.classificados}
            onAddClassificado={store.addClassificado}
            onUpdateClassificado={store.updateClassificado}
            onDeleteClassificado={store.deleteClassificado}
            currentReviewerId={`${store.supabaseUserId || store.activeProject.id}:${store.activeRole}:${(store.activeUserProfile.email || store.activeUserProfile.nome || store.activeRole).toLowerCase().trim()}`}
            onSaveAvaliacao={store.saveClassificadoAvaliacao}
            onDeleteAvaliacao={store.deleteClassificadoAvaliacao}
            onUpdateVisitanteAccount={(patch) =>
              store.updateProjectAuthAccount('visitante', patch)
            }
            onOpenConfigVisitante={() => {
              setActiveTab('configuracoes');
              setTopicsOpen(true);
              setActiveTopicByTab((prev) => ({
                ...prev,
                configuracoes: 'sec:sec-cfg-visitante',
              }));
              window.setTimeout(() => {
                document
                  .getElementById('sec-cfg-visitante')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
            visitorPortalLocked={!store.hasFeature('visitante_portal')}
            onRequestVisitorUpgrade={() => store.openFeatureUpgradeModal('visitante_portal')}
            bannerAd5={store.appSettings.propagandaClassificados5}
            bannerAd6={store.appSettings.propagandaClassificados6}
            bannerAd7={store.appSettings.propagandaClassificados7}
            bannerAd8={store.appSettings.propagandaClassificados8}
            onSaveBannerAd5={(propagandaClassificados5) =>
              store.updateAppSettings({ propagandaClassificados5 })
            }
            onSaveBannerAd6={(propagandaClassificados6) =>
              store.updateAppSettings({ propagandaClassificados6 })
            }
            onSaveBannerAd7={(propagandaClassificados7) =>
              store.updateAppSettings({ propagandaClassificados7 })
            }
            onSaveBannerAd8={(propagandaClassificados8) =>
              store.updateAppSettings({ propagandaClassificados8 })
            }
          />
        );
      case 'planos':
        return (
          <PricingPage
            subscription={store.subscription}
            usage={store.usageCounts}
            highlightedTier={highlightedPlan}
            customerEmail={store.gestorProfile.email}
            onBack={() => handleNavigate('configuracoes')}
            onActivatePlan={(tier, options) => {
              store.activatePlanTier(tier, options);
              setHighlightedPlan(null);
            }}
            onSimulateStatus={store.updateSubscriptionStatus}
          />
        );
      case 'configuracoes':
        return (
          <ConfiguracoesView
            project={store.activeProject}
            projects={store.projects}
            activeRole={store.activeRole}
            loggedInRole={store.loggedInRole ?? store.activeRole}
            userProfile={store.activeUserProfile}
            activeAuthAccount={store.activeAuthAccount}
            gestorAccount={store.gestorAccount}
            appSettings={store.appSettings}
            deviceProfile={deviceProfile}
            supabaseStatus={store.supabaseStatus}
            onTestSupabase={store.refreshSupabaseHealth}
            onSyncSupabaseNow={store.syncNowToSupabase}
            onSupabaseLogin={store.login}
            onSupabaseRegister={store.registerSupabaseAccount}
            onUpdateUserProfile={store.updateUserProfile}
            onChangeOwnPassword={store.changeOwnPassword}
            onUpdateGestorAccount={store.updateGestorAccount}
            onUpdateProjectAuthAccount={store.updateProjectAuthAccount}
            onUpdateProjectRoleProfile={store.updateProjectRoleProfile}
            onUpdateProjectDetails={store.updateProjectDetails}
            onToggleArchiveProject={store.toggleArchiveProject}
            onDeleteProject={store.deleteProject}
            onSelectProject={store.setActiveProjectId}
            onUpdateAppSettings={store.updateAppSettings}
            onResetAppSettings={store.resetAppSettings}
            onUpdateGoogleDrive={store.updateProjectGoogleDrive}
            onOpenFullProjectEdit={() => setProjectModal({ open: true, mode: 'edit' })}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
            onOpenSuporte={() => setSuporteOpen(true)}
            permissions={store.permissions}
            canManagePermissions={store.hasPermission('gerenciarPermissoes')}
            onTogglePermission={store.togglePermission}
            onToggleGestorOnlyDiario={(enabled) =>
              store.updateProjectDetails({ apenasGestorEditaDiario: enabled })
            }
            onResetPermissions={store.resetPermissions}
            onUpdatePushPrefs={store.updatePushPreferences}
            onTestPush={store.triggerBrowserPush}
            subscription={store.subscription}
            usageCounts={store.usageCounts}
            teamMembers={store.teamMembers}
            visitorPortalLocked={!store.hasFeature('visitante_portal')}
            onRequestVisitorUpgrade={() => store.openFeatureUpgradeModal('visitante_portal')}
            onOpenPricing={() => {
              setHighlightedPlan(null);
              handleNavigate('planos');
            }}
            onEnableFullAccess={store.enableDeveloperFullAccess}
            onDisableFullAccess={store.disableDeveloperFullAccess}
            onActivatePlanTier={(tier) => {
              store.activatePlanTier(tier, { provider: 'manual', periodDays: 30 });
            }}
            onAddTeamMemberInvite={store.addTeamMemberInvite}
            onToggleTeamMemberActive={store.toggleTeamMemberActive}
            onRemoveTeamMemberInvite={store.removeTeamMemberInvite}
          />
        );
    }
  };

  const effectivePrimaryMinimized =
    resolvedLayout === 'compact' ? true : primaryMinimized;

  const getMetaToneClass = (tone?: TopicItem['metaTone'], active?: boolean) => {
    if (active) return 'text-white/95 font-semibold';
    switch (tone) {
      case 'emerald':
        return 'text-emerald-300';
      case 'red':
        return 'text-red-300';
      case 'amber':
        return 'text-amber-300';
      case 'blue':
        return 'text-blue-300';
      default:
        return 'text-slate-300';
    }
  };

  const SidebarBody = ({
    compact = false,
    inDrawer = false,
  }: {
    compact?: boolean;
    inDrawer?: boolean;
  }) => {
    const showDrawerTopics = inDrawer && mobileDrawerStep === 'topics' && topicGroups.length > 0;

    if (showDrawerTopics) {
      return (
        <div className="maisobra-rail flex h-full flex-col justify-between border-r">
          <div className="flex h-full flex-col overflow-hidden">
            <div className="border-b border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileDrawerStep('primary')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Menu principal
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label="Fechar menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-300">Tópicos de</p>
                <p className="font-display text-base font-bold text-white truncate">
                  {currentTabItem.label}
                </p>
              </div>
            </div>

            <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4" aria-label="Tópicos da aba">
              {topicGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    {group.heading}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((topic) => {
                      const active = activeTopicItem?.id === topic.id;
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => handleSelectTopic(topic, true)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
                            active
                              ? 'bg-blue-700 font-semibold text-white shadow-sm'
                              : 'text-slate-200 hover:bg-slate-800/90 hover:text-white'
                          }`}
                        >
                          <span className="truncate">{topic.label}</span>
                          {topic.meta && (
                            <span
                              className={`font-mono text-[11px] tabular-nums shrink-0 ${
                                active ? 'text-white/90' : 'text-slate-300'
                              }`}
                            >
                              {topic.meta}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            <div className="border-t border-slate-800 p-3 shrink-0 space-y-2.5 max-h-[46%] overflow-y-auto">
              {currentTabItem.id === 'fornecedores' ? (
                <>
                  <PropagandaSlot
                    variant="vertical"
                    project={store.activeProject}
                    slotLabel="Banner Vertical 3"
                    ad={store.appSettings.propagandaVertical3}
                    canEdit={store.activeRole === 'gestor'}
                    onSave={(propagandaVertical3) => store.updateAppSettings({ propagandaVertical3 })}
                  />
                  <PropagandaSlot
                    variant="vertical"
                    project={store.activeProject}
                    slotLabel="Banner Vertical 4"
                    ad={store.appSettings.propagandaVertical4}
                    canEdit={store.activeRole === 'gestor'}
                    onSave={(propagandaVertical4) => store.updateAppSettings({ propagandaVertical4 })}
                  />
                </>
              ) : (
                <>
                  <PropagandaSlot
                    variant="vertical"
                    project={store.activeProject}
                    slotLabel="Banner Vertical 1"
                    ad={store.appSettings.propagandaVertical}
                    canEdit={store.activeRole === 'gestor'}
                    onSave={(propagandaVertical) => store.updateAppSettings({ propagandaVertical })}
                  />
                  <PropagandaSlot
                    variant="vertical"
                    project={store.activeProject}
                    slotLabel="Banner Vertical 2"
                    ad={store.appSettings.propagandaVertical2}
                    canEdit={store.activeRole === 'gestor'}
                    onSave={(propagandaVertical2) => store.updateAppSettings({ propagandaVertical2 })}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="maisobra-rail flex h-full flex-col justify-between border-r">
        <div className={`${compact ? 'p-2.5' : 'p-4'} space-y-4 overflow-y-auto`}>
          {/* Brand + Minimize / Expand Toggle */}
          <div className={`flex items-center ${compact ? 'flex-col gap-2.5' : 'justify-between px-1'} pt-1`}>
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-8 w-8 shrink-0" />
              {!compact && (
                <div className="leading-none">
                  <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap block">
                    MaisObra
                  </span>
                  <span className="text-[10px] font-medium text-slate-300 tracking-wide whitespace-nowrap">
                    Gestão Executiva
                  </span>
                </div>
              )}
            </div>

            {!inDrawer && resolvedLayout !== 'compact' && (
              <button
                type="button"
                onClick={() => setPrimaryMinimized((v) => !v)}
                title={compact ? 'Expandir menu principal' : 'Minimizar menu principal'}
                aria-label={compact ? 'Expandir menu principal' : 'Minimizar menu principal'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 hover:text-white transition-colors shrink-0"
              >
                {compact ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}

            {inDrawer && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Active Project Selector */}
          {!compact && (
            <div className="maisobra-rail-surface space-y-2 rounded-xl border p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                {copy.selectedProject}
              </span>
              {store.loggedInRole === 'gestor' ? (
                <>
                  <select
                    id="project-select"
                    value={store.activeProjectId}
                    onChange={(e) => store.setActiveProjectId(e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-2 text-xs font-semibold text-white focus:border-blue-400 focus:outline-none"
                  >
                    {store.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                        {p.arquivada ? ` (${copy.archivedBadge})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      const gate = checkCanCreateOrActivateProject(
                        store.subscription,
                        store.allProjects,
                        'create'
                      );
                      if (!gate.allowed) {
                        store.openUpgradeModal(gate.upgrade);
                        return;
                      }
                      setProjectModal({ open: true, mode: 'create' });
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-700 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {copy.newProject}
                  </button>
                </>
              ) : (
                <div className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-2">
                  <p className="truncate text-xs font-semibold text-white">
                    {store.activeProject.nome}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-300">
                    Acesso exclusivo: {roleNames[store.activeRole]}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Navigation Links */}
          <nav className="space-y-1" aria-label="Navegação principal">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = currentTabItem.id === item.id;
              const isLocked = false;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id, { fromDrawer: inDrawer })}
                  title={isLocked ? `${item.label} (Bloqueado no plano atual)` : item.label}
                  className={`group flex w-full items-center ${
                    compact
                      ? 'justify-center p-2.5'
                      : 'justify-between gap-2.5 px-3 py-2.5 text-xs'
                  } rounded-xl font-medium transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white font-semibold shadow-sm'
                      : isLocked
                        ? 'text-slate-400 hover:bg-slate-800/70 hover:text-amber-200'
                        : 'text-slate-200 hover:bg-slate-800/85 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        active
                          ? 'text-white'
                          : isLocked
                            ? 'text-amber-400/90'
                            : 'text-slate-300 group-hover:text-white'
                      }`}
                    />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </span>
                  {!compact &&
                    (isLocked ? (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <ChevronRight
                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                          active
                            ? 'text-white translate-x-0.5'
                            : 'text-slate-400 opacity-60 group-hover:opacity-100'
                        }`}
                      />
                    ))}
                </button>
              );
            })}

          </nav>
        </div>

        {/* Support & Logout */}
        {!compact ? (
          <div className="border-t border-slate-800 p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSuporteOpen(true);
              }}
              title="Chat / Suporte · Chat do Gestor, WhatsApp & Chat Offline"
              className={`group flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                suporteOpen
                  ? 'border-emerald-600 bg-emerald-700 text-white font-semibold shadow-sm'
                  : 'maisobra-rail-surface text-slate-200 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Headphones
                  className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                    suporteOpen ? 'text-white' : 'text-emerald-400 group-hover:text-white'
                  }`}
                />
                <span className="truncate">Chat / Suporte</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {(store.activeProject.suporteMensagens?.length || 0) +
                  store.offlineChatMessages.length >
                  0 && (
                  <span className="font-mono text-[10px] tabular-nums text-slate-300">
                    {(store.activeProject.suporteMensagens?.length || 0) +
                      store.offlineChatMessages.length}
                  </span>
                )}
                <ChevronRight
                  className={`h-3.5 w-3.5 transition-opacity ${
                    suporteOpen
                      ? 'text-white opacity-100'
                      : 'text-slate-400 opacity-60 group-hover:opacity-100'
                  }`}
                />
              </span>
            </button>

            <PWAInstallButton variant="sidebar" />

            <button
              type="button"
              onClick={store.logout}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              {copy.logoutBtn}
            </button>
          </div>
        ) : (
          <div className="border-t border-slate-800 p-2 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSuporteOpen(true);
              }}
              title="Chat / Suporte · Chat do Gestor, WhatsApp & Chat Offline"
              aria-label="Chat / Suporte"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                suporteOpen
                  ? 'border-emerald-600 bg-emerald-700 text-white'
                  : 'border-slate-700 bg-slate-800 text-emerald-400 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <Headphones className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={store.logout}
              title={copy.logoutBtn}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const LateralTopicsPanel = () => (
    <div className="maisobra-rail-surface flex h-full flex-col border-r border-slate-800">
      <div className="border-b border-slate-800 px-3.5 py-3.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <ListTree className="h-4 w-4 text-blue-400 shrink-0" />
          <p className="font-display text-sm font-bold text-white truncate">
            {currentTabItem.label}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTopicsOpen(false)}
          title="Ocultar painel lateral de tópicos"
          aria-label="Ocultar painel lateral de tópicos"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white shrink-0 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <nav
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4"
        aria-label={`Tópicos de ${currentTabItem.label}`}
      >
        {topicGroups.map((group) => (
          <div key={group.heading} className="space-y-1">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {group.heading}
            </p>
            <div className="space-y-1">
              {group.items.map((topic) => {
                const active = activeTopicItem?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic)}
                    title={topic.label}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-all duration-150 ${
                      active
                        ? 'bg-blue-700 font-semibold text-white shadow-sm'
                        : 'text-slate-200 hover:bg-slate-800/90 hover:text-white'
                    }`}
                  >
                    <span className="truncate">{topic.label}</span>
                    {topic.meta && (
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          active ? 'text-white/95 font-semibold' : getMetaToneClass(topic.metaTone, false)
                        }`}
                      >
                        {topic.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Campos Verticais de Propaganda nas abas laterais secundárias */}
      <div className="border-t border-slate-800 p-3 shrink-0 space-y-2.5 max-h-[46%] overflow-y-auto">
        {currentTabItem.id === 'fornecedores' ? (
          <>
            <PropagandaSlot
              variant="vertical"
              project={store.activeProject}
              slotLabel="Banner Vertical 3"
              ad={store.appSettings.propagandaVertical3}
              canEdit={store.activeRole === 'gestor'}
              onSave={(propagandaVertical3) => store.updateAppSettings({ propagandaVertical3 })}
            />
            <PropagandaSlot
              variant="vertical"
              project={store.activeProject}
              slotLabel="Banner Vertical 4"
              ad={store.appSettings.propagandaVertical4}
              canEdit={store.activeRole === 'gestor'}
              onSave={(propagandaVertical4) => store.updateAppSettings({ propagandaVertical4 })}
            />
          </>
        ) : (
          <>
            <PropagandaSlot
              variant="vertical"
              project={store.activeProject}
              slotLabel="Banner Vertical 1"
              ad={store.appSettings.propagandaVertical}
              canEdit={store.activeRole === 'gestor'}
              onSave={(propagandaVertical) => store.updateAppSettings({ propagandaVertical })}
            />
            <PropagandaSlot
              variant="vertical"
              project={store.activeProject}
              slotLabel="Banner Vertical 2"
              ad={store.appSettings.propagandaVertical2}
              canEdit={store.activeRole === 'gestor'}
              onSave={(propagandaVertical2) => store.updateAppSettings({ propagandaVertical2 })}
            />
          </>
        )}
      </div>
    </div>
  );

  if (store.isAnunciantePortal && store.activeAnuncianteAccount) {
    return (
      <div
        data-theme={store.appSettings.themeMode}
        data-accent={store.appSettings.accentColor}
        data-font={store.appSettings.fontFamily}
        data-device={effectiveDevice}
        data-orientation={deviceProfile.orientation}
        data-res-tier={deviceProfile.resolutionTier}
        className="maisobra-shell min-h-dvh bg-[#eef2f7] text-slate-900"
      >
        <OfflineBanner />
        <AnunciantePortalView
          account={store.activeAnuncianteAccount}
          placeholderProject={store.activeProject}
          classificados={store.classificados}
          activeAdvertiserKey={store.activeAdvertiserKey}
          classificadosDriveConfig={store.classificadosDriveConfig}
          visitantePremium={store.visitantePremium}
          isPremiumActive={store.isVisitantePremiumActive}
          onUpdateClassificadosDriveConfig={store.updateClassificadosDriveConfig}
          onActivatePremium={store.activateVisitantePremium}
          onCancelPremium={store.cancelVisitantePremium}
          onAddClassificado={store.addClassificado}
          onUpdateClassificado={store.updateClassificado}
          onDeleteClassificado={store.deleteClassificado}
          onSaveAvaliacao={store.saveClassificadoAvaliacao}
          onDeleteAvaliacao={store.deleteClassificadoAvaliacao}
          fornecedorAnunciantes={store.fornecedorAnunciantes}
          fornecedorDriveConfig={store.fornecedorDriveConfig}
          fornecedorPremium={store.fornecedorPremium}
          isFornecedorPremiumActive={store.isFornecedorPremiumActive}
          canPublishFornecedorAnunciante={store.canPublishFornecedorAnunciante}
          supabaseUserId={store.supabaseUserId}
          onUpdateFornecedorDriveConfig={store.updateFornecedorDriveConfig}
          onActivateFornecedorPremium={store.activateFornecedorPremium}
          onCancelFornecedorPremium={store.cancelFornecedorPremium}
          onAddFornecedorAnunciante={store.addFornecedorAnunciante}
          onUpdateFornecedorAnunciante={store.updateFornecedorAnunciante}
          onDeleteFornecedorAnunciante={store.deleteFornecedorAnunciante}
          onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          onLogout={store.logoutAnunciante}
          classificadosBanner5={store.appSettings.propagandaClassificados5}
          classificadosBanner6={store.appSettings.propagandaClassificados6}
          classificadosBanner7={store.appSettings.propagandaClassificados7}
          classificadosBanner8={store.appSettings.propagandaClassificados8}
        />
        <WhatsAppModal
          isOpen={waModal.open}
          onClose={() => setWaModal((m) => ({ ...m, open: false }))}
          defaultPhone={waModal.phone}
          defaultRecipientLabel={waModal.label}
          defaultMessage={waModal.message}
        />
      </div>
    );
  }

  if (!store.loggedInRole) {
    return (
      <div
        data-theme={store.appSettings.themeMode}
        data-accent={store.appSettings.accentColor}
        data-font={store.appSettings.fontFamily}
        data-device={effectiveDevice}
        data-orientation={deviceProfile.orientation}
        data-res-tier={deviceProfile.resolutionTier}
        className="maisobra-shell min-h-dvh bg-[#eef2f7] text-slate-900"
      >
        <OfflineBanner />
        <LoginView
          projects={store.allProjects}
          gestorAccount={store.gestorAccount}
          language={lang}
          themeMode={store.appSettings.themeMode}
          deviceType={deviceProfile.deviceType}
          orientation={deviceProfile.orientation}
          viewportWidth={deviceProfile.width}
          onToggleTheme={() =>
            store.updateAppSettings({
              themeMode: store.appSettings.themeMode === 'dark' ? 'light' : 'dark',
            })
          }
          onChangeLanguage={(language) => store.updateAppSettings({ language })}
          onLogin={store.login}
          onRegister={store.registerSupabaseAccount}
          onLoginAnunciante={store.loginAnunciante}
          onRegisterAnunciante={store.registerAnunciante}
          onOpenBugReport={() => setBugModalOpen(true)}
        />
        <BugReportModal
          isOpen={bugModalOpen}
          onClose={() => setBugModalOpen(false)}
          activeTabLabel="Tela Inicial (Login)"
          activeRole={store.activeRole}
          userName={store.activeUserProfile.nome}
          projectName={store.activeProject.nome}
          bugReports={store.bugReports}
          onAddBugReport={store.addBugReport}
          onDeleteBugReport={store.deleteBugReport}
        />
      </div>
    );
  }

  const showLateralTopicsRail =
    !mobilePreview &&
    (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') &&
    topicsOpen &&
    flatTopics.length > 0 &&
    deviceProfile.width >= 1024;

  const showQuickTopicsStrip =
    (effectiveDevice === 'mobile' ||
      (!mobilePreview &&
        (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') &&
        deviceProfile.width < 1024)) &&
    flatTopics.length > 1;

  return (
    <SubscriptionGuard
      subscription={store.subscription}
      projects={store.allProjects}
      usage={store.usageCounts}
      currentRole={store.loggedInRole ?? store.activeRole}
      customerEmail={store.gestorProfile.email}
      onReactivatePlan={(tier, options) => {
        store.activatePlanTier(tier, options);
      }}
      onOpenPricing={() => {
        setHighlightedPlan(null);
        handleNavigate('planos');
      }}
      onLogout={store.logout}
    >
      <div
        data-theme={store.appSettings.themeMode}
        data-accent={store.appSettings.accentColor}
        data-font={store.appSettings.fontFamily}
        data-layout={resolvedLayout}
        data-device={effectiveDevice}
        data-orientation={deviceProfile.orientation}
        data-res-tier={mobilePreview ? 'mobile_standard' : deviceProfile.resolutionTier}
        className={`maisobra-shell min-h-dvh bg-[#eef2f7] text-slate-900 ${
          mobilePreview ? 'flex items-center justify-center bg-slate-300 p-4' : ''
        }`}
      >
      <div
        className={
          mobilePreview
            ? 'relative flex h-[844px] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-slate-300 bg-[#eef2f7] shadow-2xl'
            : 'flex min-h-dvh w-full'
        }
      >
        {/* Adaptive Obsidian Sidebar Rail + Secondary Lateral Topics Panel */}
        {!mobilePreview && (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') && (
          <div className="no-print flex shrink-0">
            <aside
              className={`shrink-0 sticky top-0 h-dvh transition-[width] duration-200 ${
                effectivePrimaryMinimized ? 'w-[72px]' : 'w-60 xl:w-64'
              }`}
            >
              <SidebarBody compact={effectivePrimaryMinimized} />
            </aside>
            {showLateralTopicsRail && (
              <aside
                aria-label={`Painel lateral de tópicos de ${currentTabItem.label}`}
                className="shrink-0 sticky top-0 h-dvh w-48 xl:w-56 2xl:w-60 transition-[width] duration-200"
              >
                <LateralTopicsPanel />
              </aside>
            )}
          </div>
        )}

        {/* Drawer Sidebar (Mobile App & Topbar Menu Trigger) */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
              <SidebarBody inDrawer />
            </div>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header (Unified Obsidian-Slate Rail Chrome) */}
          <header
            className={`maisobra-rail border-b-accent no-print sticky top-0 z-30 flex items-center justify-between gap-1 min-[360px]:gap-1.5 sm:gap-3 px-1.5 min-[360px]:px-2 sm:px-5 lg:px-7 safe-pt shadow-sm ${
              effectiveDevice === 'mobile' && deviceProfile.orientation === 'landscape'
                ? 'min-h-[42px]'
                : 'min-h-[48px] min-[360px]:min-h-[50px] sm:min-h-[56px]'
            }`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {(effectiveDevice === 'mobile' || resolvedLayout === 'topbar') && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerStep('primary');
                    setMobileMenuOpen(true);
                  }}
                  className={`min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800/90 p-1.5 sm:p-2 text-slate-100 hover:bg-slate-700 shrink-0 ${
                    resolvedLayout === 'topbar' && effectiveDevice !== 'mobile' ? 'lg:hidden inline-flex' : 'inline-flex'
                  }`}
                  aria-label="Abrir menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}

              {(resolvedLayout === 'topbar' || effectiveDevice === 'mobile') && (
                <div
                  className={`items-center gap-2 mr-0.5 shrink-0 ${
                    effectiveDevice === 'mobile' ? 'hidden min-[360px]:inline-flex' : 'inline-flex'
                  }`}
                >
                  <BrandMark className="h-7 w-7 shrink-0" inverted />
                  {effectiveDevice !== 'mobile' && (
                    <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
                      MaisObra
                    </span>
                  )}
                </div>
              )}

              {/* Logged-in User Indicator (Left side of header, aligned with Reportar Bug) */}
              {(() => {
                const loggedRole = store.loggedInRole ?? store.activeRole;
                const loggedRoleLabel = roleNames[loggedRole];
                const loggedUserName = store.activeUserProfile.nome?.trim() || '';
                const showDistinctName =
                  Boolean(loggedUserName) &&
                  loggedUserName.toLowerCase() !== loggedRoleLabel.toLowerCase();
                const fullLabel = showDistinctName
                  ? `Usuário logado: ${loggedUserName} (${loggedRoleLabel})`
                  : `Usuário logado: ${loggedRoleLabel}`;
                return (
                  <div
                    data-testid="header-logged-user"
                    className="inline-flex min-h-[36px] min-w-0 max-w-[165px] sm:max-w-[260px] lg:max-w-[340px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2 sm:px-2.5 py-1 text-slate-100 shrink"
                    title={fullLabel}
                    aria-label={fullLabel}
                  >
                    <User
                      className={`h-3.5 w-3.5 shrink-0 ${
                        loggedRole === 'gestor'
                          ? 'text-blue-400'
                          : loggedRole === 'construtor'
                          ? 'text-amber-400'
                          : loggedRole === 'cliente'
                          ? 'text-emerald-400'
                          : 'text-purple-400'
                      }`}
                    />
                    <div className="flex items-center gap-1.5 min-w-0 text-[11px] leading-tight">
                      <span className="hidden md:inline shrink-0 text-slate-400 font-medium">
                        Usuário:
                      </span>
                      <span className="truncate font-semibold text-white">
                        {showDistinctName ? loggedUserName : loggedRoleLabel}
                      </span>
                      {showDistinctName && (
                        <span className="hidden sm:inline-block shrink-0 border-l border-slate-600 pl-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                          {loggedRoleLabel}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {!mobilePreview &&
                (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') &&
                !topicsOpen &&
                deviceProfile.width >= 1024 &&
                topicGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTopicsOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 whitespace-nowrap shrink-0"
                    title="Abrir painel lateral de tópicos desta aba"
                  >
                    <ListTree className="h-3.5 w-3.5 text-blue-400" />
                    <span className="hidden sm:inline">Tópicos</span>
                  </button>
                )}

              {resolvedLayout === 'topbar' &&
                effectiveDevice !== 'mobile' &&
                store.loggedInRole === 'gestor' && (
                  <select
                    value={store.activeProjectId}
                    onChange={(e) => store.setActiveProjectId(e.target.value)}
                    className="hidden sm:inline rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none max-w-[210px]"
                  >
                    {store.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                        {p.arquivada ? ` (${copy.archivedBadge})` : ''}
                      </option>
                    ))}
                  </select>
                )}
            </div>

            <div className="flex items-center gap-1 min-[380px]:gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden min-[360px]:inline-flex">
                <PWAInstallButton variant="header" />
              </div>

              {/* Compact App Bug / Error Report Button */}
              <button
                type="button"
                onClick={() => setBugModalOpen(true)}
                title="Reportar bug ou erro do app"
                aria-label="Reportar bug ou erro do app"
                className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-0 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <Bug className="h-3.5 w-3.5 text-red-400 shrink-0" />
                <span className="hidden lg:inline">Reportar Bug</span>
              </button>

              {/* Toggle AI Help Chat Bubble Button */}
              <button
                type="button"
                onClick={() => setHelpOpen((v) => !v)}
                aria-pressed={helpOpen}
                title={helpOpen ? 'Desativar ajuda' : 'Ativar ajuda'}
                aria-label={helpOpen ? 'Desativar ajuda' : 'Ativar ajuda'}
                className={`inline-flex min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-0 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  helpOpen
                    ? 'border-emerald-500/70 bg-emerald-600/25 text-emerald-200 hover:bg-emerald-600/35'
                    : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <HelpCircle
                  className={`h-3.5 w-3.5 shrink-0 ${
                    helpOpen ? 'text-emerald-300' : 'text-emerald-400'
                  }`}
                />
                <span className="hidden lg:inline">
                  {helpOpen ? 'Desativar Ajuda' : 'Ativar Ajuda'}
                </span>
              </button>

              {/* Mobile App Preview Toggle (Visible only on PC / Desktop) */}
              {deviceProfile.deviceType === 'desktop' && (
                <button
                  type="button"
                  onClick={() => setMobilePreview((v) => !v)}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 hover:text-white whitespace-nowrap shrink-0 transition-colors"
                  title="Alternar visualização Web / App Mobile"
                >
                  {mobilePreview ? (
                    <>
                      <Monitor className="h-3.5 w-3.5" />
                      {copy.webView}
                    </>
                  ) : (
                    <>
                      <Smartphone className="h-3.5 w-3.5" />
                      {copy.mobileView}
                    </>
                  )}
                </button>
              )}

              {/* Critical Push Notification Bell (hidden for visitante) */}
              {store.activeRole !== 'visitante' && (
                <div className="relative overflow-visible">
                  <button
                    type="button"
                    onClick={() => setAlertsOpen((o) => !o)}
                    className="relative inline-flex min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800/90 p-1.5 sm:p-2 text-slate-100 hover:bg-slate-700 hover:text-white transition-colors overflow-visible"
                    aria-label={
                      unreadAlerts.length > 0
                        ? `${copy.criticalNotifications} (${unreadAlerts.length} não lidas)`
                        : copy.criticalNotifications
                    }
                    title={
                      unreadAlerts.length > 0
                        ? `${unreadAlerts.length} ${unreadAlerts.length === 1 ? 'notificação não lida' : 'notificações não lidas'}`
                        : copy.criticalNotifications
                    }
                  >
                    <Bell className="h-4 w-4" />
                    {unreadAlerts.length > 0 && (
                      <span
                        data-testid="notification-badge"
                        className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-extrabold leading-none text-white tabular-nums ring-2 ring-slate-900 shadow-sm"
                      >
                        {unreadAlerts.length > 99 ? '99+' : unreadAlerts.length}
                      </span>
                    )}
                  </button>

                  {alertsOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl z-50 overflow-hidden">
                      <div className="maisobra-rail border-b-accent flex items-center justify-between px-4 py-3">
                        <span className="text-xs font-bold text-white">
                          {copy.criticalNotifications} ({unreadAlerts.length > 0 ? `${unreadAlerts.length}/${store.criticalAlerts.length}` : store.criticalAlerts.length})
                        </span>
                        {unreadAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              store.markAllAlertsRead(store.criticalAlerts.map((a) => a.id))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300 hover:text-white"
                          >
                            <Check className="h-3 w-3" /> {copy.markRead}
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {store.criticalAlerts.length === 0 ? (
                          <p className="p-4 text-xs text-slate-500 text-center">
                            {copy.noCriticalAlerts}
                          </p>
                        ) : (
                          store.criticalAlerts.map((alert) => {
                            const isReqAlert = alert.id.startsWith('alert_req_');
                            return (
                              <button
                                key={alert.id}
                                type="button"
                                onClick={() => {
                                  store.markAlertRead(alert.id);
                                  handleNavigate(alert.modulo);
                                  if (alert.modulo === 'estoque' && isReqAlert) {
                                    setNavSignal((prev) => ({
                                      tab: 'estoque',
                                      signal: {
                                        seq: (prev?.signal.seq ?? 0) + 1,
                                        type: 'stock',
                                        value: 'pendentes',
                                      },
                                    }));
                                  }
                                }}
                                className={`flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-slate-50 ${
                                  alert.lida ? 'opacity-65' : ''
                                }`}
                              >
                                {isReqAlert ? (
                                  <ClipboardCheck
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      alert.severidade === 'critico'
                                        ? 'text-red-600'
                                        : alert.severidade === 'atencao'
                                          ? 'text-amber-600'
                                          : 'text-blue-600'
                                    }`}
                                  />
                                ) : (
                                  <AlertTriangle
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      alert.severidade === 'critico'
                                        ? 'text-red-600'
                                        : alert.severidade === 'atencao'
                                          ? 'text-amber-600'
                                          : 'text-blue-600'
                                    }`}
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-semibold text-slate-900 truncate">
                                      {alert.titulo}
                                    </p>
                                    {!alert.lida && (
                                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                                    {alert.mensagem}
                                  </p>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* WhatsApp Integration Primary Action */}
              <button
                type="button"
                onClick={() => openWhatsApp()}
                className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-2 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 shadow-xs transition-colors"
                aria-label="Abrir WhatsApp"
              >
                <MessageCircle className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>

              {/* Sign Out Button in Topbar/Mobile */}
              <button
                type="button"
                onClick={store.logout}
                title={copy.logoutBtn}
                aria-label={copy.logoutBtn}
                className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 hover:text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden xl:inline">{copy.logoutBtn}</span>
              </button>
            </div>
          </header>

          <OfflineBanner />

          {/* Horizontal Topbar Navigation (PC / Tablet when resolvedLayout === 'topbar') */}
          {!mobilePreview && resolvedLayout === 'topbar' && effectiveDevice !== 'mobile' && (
            <div className="maisobra-rail no-print border-b border-slate-800">
              <nav
                aria-label="Navegação superior"
                className="flex items-center gap-1.5 overflow-x-auto px-4 lg:px-6 py-2"
              >
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = currentTabItem.id === item.id;
                  const isLocked = false;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-blue-700 text-white shadow-xs'
                          : isLocked
                            ? 'text-slate-400 hover:bg-slate-800 hover:text-amber-200'
                            : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.shortLabel}</span>
                      {isLocked && <Lock className="h-3 w-3 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSuporteOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    suporteOpen
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>Chat / Suporte</span>
                </button>
              </nav>
              {flatTopics.length > 0 && (
                <nav
                  aria-label={`Tópicos de ${currentTabItem.label}`}
                  className="maisobra-rail-surface flex items-center gap-1.5 overflow-x-auto border-t border-slate-800 px-4 lg:px-6 py-2"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 pr-1.5 whitespace-nowrap shrink-0">
                    {currentTabItem.shortLabel}:
                  </span>
                  {flatTopics.map((topic) => {
                    const active = activeTopicItem?.id === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => handleSelectTopic(topic)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-blue-700 font-semibold text-white shadow-xs'
                            : 'border border-slate-700 bg-slate-900 font-medium text-slate-200 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <span>{topic.shortLabel || topic.label}</span>
                        {topic.meta && (
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              active ? 'text-white/95 font-semibold' : getMetaToneClass(topic.metaTone, false)
                            }`}
                          >
                            {topic.meta}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              )}
            </div>
          )}

          {/* Quick Topics Sub-Bar (Smartphones + Portrait Tablets without side topics panel) */}
          {showQuickTopicsStrip && (
            <nav
              aria-label={`Tópicos de ${currentTabItem.label}`}
              className="maisobra-rail-surface no-print flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 px-2.5 sm:px-4 py-1.5"
            >
              {flatTopics.map((topic) => {
                const active = activeTopicItem?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-700 font-semibold text-white shadow-xs'
                        : 'border border-slate-700 bg-slate-900 font-medium text-slate-200 hover:text-white'
                    }`}
                  >
                    <span>{topic.shortLabel || topic.label}</span>
                    {topic.meta && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? 'text-white/95 font-semibold' : getMetaToneClass(topic.metaTone, false)
                        }`}
                      >
                        {topic.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Main Scrollable Viewport — 100% framed per device & resolution tier */}
          <main
            className={`flex-1 min-w-0 overflow-y-auto safe-px ${
              effectiveDevice === 'mobile'
                ? deviceProfile.orientation === 'landscape' && deviceProfile.height <= 520
                  ? 'py-2 pb-14'
                  : 'py-3 pb-20'
                : effectiveDevice === 'tablet' || deviceProfile.width < 1280
                  ? 'py-4 md:px-5 md:py-5 pb-8'
                  : 'py-5 lg:px-7 2xl:px-10 lg:py-6 pb-10'
            }`}
          >
            <div
              className={
                effectiveDevice === 'desktop'
                  ? deviceProfile.resolutionTier === 'ultrawide_4k'
                    ? 'mx-auto w-full min-w-0 max-w-[1920px] space-y-5'
                    : 'mx-auto w-full min-w-0 max-w-[1680px] space-y-5'
                  : 'w-full min-w-0 space-y-4'
              }
            >
              {/* Top Advertising Banners on non-dashboard/non-fornecedores/non-classificados tabs for Cliente, Construtor and Visitante */}
              {store.activeRole !== 'gestor' &&
                currentTabItem.id !== 'dashboard' &&
                currentTabItem.id !== 'fornecedores' &&
                currentTabItem.id !== 'classificados' &&
                (store.appSettings.propagandaHorizontal?.ativo !== false ||
                  store.appSettings.propagandaHorizontal2?.ativo !== false) && (
                  <section
                    aria-label="Banners de publicidade no topo do portal"
                    className="maisobra-rail border-b-accent no-print overflow-hidden rounded-2xl border border-slate-800 p-3 sm:p-4 shadow-sm"
                  >
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      <PropagandaSlot
                        variant="horizontal"
                        project={store.activeProject}
                        slotLabel="Banner 1"
                        ad={store.appSettings.propagandaHorizontal}
                        canEdit={false}
                      />
                      <PropagandaSlot
                        variant="horizontal"
                        project={store.activeProject}
                        slotLabel="Banner 2"
                        ad={store.appSettings.propagandaHorizontal2}
                        canEdit={false}
                      />
                    </div>
                  </section>
                )}

              {renderContent()}

              {/* Bottom Advertising Banners (all non-fornecedores/non-classificados tabs for Cliente/Construtor/Visitante; Painel Geral for Gestor to edit) */}
              {currentTabItem.id !== 'fornecedores' &&
                currentTabItem.id !== 'classificados' &&
                (store.activeRole !== 'gestor'
                  ? store.appSettings.propagandaHorizontal3?.ativo !== false ||
                    store.appSettings.propagandaHorizontal4?.ativo !== false
                  : currentTabItem.id === 'dashboard') && (
                <section
                  aria-label="Banners de publicidade no rodapé do portal"
                  className="maisobra-rail border-b-accent no-print overflow-hidden rounded-2xl border border-slate-800 p-3 sm:p-4 shadow-sm"
                >
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    <PropagandaSlot
                      variant="horizontal"
                      project={store.activeProject}
                      slotLabel="Banner Rodapé 1"
                      ad={store.appSettings.propagandaHorizontal3}
                      canEdit={store.activeRole === 'gestor'}
                      onSave={(propagandaHorizontal3) =>
                        store.updateAppSettings({ propagandaHorizontal3 })
                      }
                    />
                    <PropagandaSlot
                      variant="horizontal"
                      project={store.activeProject}
                      slotLabel="Banner Rodapé 2"
                      ad={store.appSettings.propagandaHorizontal4}
                      canEdit={store.activeRole === 'gestor'}
                      onSave={(propagandaHorizontal4) =>
                        store.updateAppSettings({ propagandaHorizontal4 })
                      }
                    />
                  </div>
                </section>
              )}
            </div>
          </main>

          {/* Dedicated Smartphone Bottom Navigation Bar (Obsidian-Slate Uniform Chrome) */}
          {effectiveDevice === 'mobile' && (
            <nav
              aria-label="Navegação rápida mobile"
              className={`maisobra-rail maisobra-mobile-nav border-t-accent no-print px-1 min-[360px]:px-1.5 pt-1 min-[360px]:pt-1.5 safe-pb shadow-[0_-2px_10px_rgba(9,13,22,0.22)] ${
                mobilePreview
                  ? 'sticky bottom-0 z-30 flex items-center justify-around gap-0.5'
                  : 'fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around gap-0.5'
              }`}
            >
              {visibleNavItems.slice(0, 4).map((item) => {
                const Icon = item.icon;
                const active = currentTabItem.id === item.id;
                const isLocked = false;
                const isLandscapeCompact =
                  !mobilePreview &&
                  deviceProfile.orientation === 'landscape' &&
                  deviceProfile.height <= 520;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`relative flex min-w-0 flex-1 items-center justify-center rounded-xl transition-colors ${
                      isLandscapeCompact
                        ? 'min-h-[38px] flex-row gap-1.5 px-1.5 text-[11px]'
                        : 'min-h-[44px] min-[360px]:min-h-[48px] flex-col gap-0.5 px-0.5 min-[360px]:px-1 text-[10px]'
                    } ${
                      active
                        ? 'bg-blue-700 text-white font-bold shadow-xs'
                        : isLocked
                          ? 'font-medium text-slate-400 hover:bg-slate-800/80 hover:text-amber-200'
                          : 'font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 min-[360px]:h-4 min-[360px]:w-4 shrink-0" />
                    <span className="truncate max-w-full">{item.shortLabel}</span>
                    {isLocked && (
                      <Lock className="absolute right-1.5 top-1 h-2.5 w-2.5 text-amber-400" />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerStep('primary');
                  setMobileMenuOpen(true);
                }}
                className={`flex min-w-0 flex-1 items-center justify-center rounded-xl font-semibold text-slate-200 hover:bg-slate-800/80 hover:text-white ${
                  !mobilePreview &&
                  deviceProfile.orientation === 'landscape' &&
                  deviceProfile.height <= 520
                    ? 'min-h-[38px] flex-row gap-1.5 px-1.5 text-[11px]'
                    : 'min-h-[44px] min-[360px]:min-h-[48px] flex-col gap-0.5 px-0.5 min-[360px]:px-1 text-[10px]'
                }`}
              >
                <Menu className="h-3.5 w-3.5 min-[360px]:h-4 min-[360px]:w-4 shrink-0" />
                <span>Menu</span>
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* Modals */}
      <ProjectModal
        isOpen={projectModal.open}
        mode={projectModal.mode}
        initialProject={projectModal.mode === 'edit' ? store.activeProject : undefined}
        onClose={() => setProjectModal((s) => ({ ...s, open: false }))}
        onSave={(data) => {
          if (projectModal.mode === 'create') {
            store.createProject(data);
          } else {
            store.updateProjectDetails(data);
          }
        }}
      />

      <WhatsAppModal
        isOpen={waModal.open}
        onClose={() => setWaModal((s) => ({ ...s, open: false }))}
        defaultPhone={waModal.phone}
        defaultRecipientLabel={waModal.label}
        defaultMessage={waModal.message}
        pdfAttachment={waModal.pdfAttachment}
        pdfAutoDownloaded={waModal.pdfAutoDownloaded}
        presets={[
          ...(store.gestorProfile.telefone
            ? [
                {
                  label: `Gestor (${store.gestorProfile.nome || 'Gestor'})`,
                  phone: store.gestorProfile.telefone,
                },
              ]
            : []),
          {
            label: `Cliente (${store.activeProject.clienteNome || 'Obra'})`,
            phone: store.activeProject.clienteWhatsapp,
          },
          {
            label: 'Mestre / Equipe',
            phone: store.activeProject.mestreWhatsapp,
          },
        ]}
      />

      <GaleriaObraModal
        isOpen={galleryOpen}
        project={store.activeProject}
        canEdit={store.hasPermission('editarEtapas') || store.hasPermission('enviarRelatorios')}
        onClose={() => setGalleryOpen(false)}
        onAddFoto={store.addGaleriaFoto}
        onDeleteFoto={store.deleteGaleriaFoto}
        onSetAsCover={(capaUrl) => store.updateProjectDetails({ capaUrl })}
      />

      <BugReportModal
        isOpen={bugModalOpen}
        onClose={() => setBugModalOpen(false)}
        activeTabLabel={currentTabItem.label}
        activeRole={store.activeRole}
        userName={store.activeUserProfile.nome}
        projectName={store.activeProject.nome}
        bugReports={store.bugReports}
        onAddBugReport={store.addBugReport}
        onDeleteBugReport={store.deleteBugReport}
        onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
      />

      <SuporteModal
        isOpen={suporteOpen}
        onClose={() => setSuporteOpen(false)}
        project={store.activeProject}
        activeRole={store.activeRole}
        activeUserProfile={store.activeUserProfile}
        gestorProfile={store.gestorProfile}
        offlineChatMessages={store.offlineChatMessages}
        onAddSuporteMensagem={store.addSuporteMensagem}
        onDeleteSuporteMensagem={store.deleteSuporteMensagem}
        onAddOfflineChatMensagem={store.addOfflineChatMensagem}
        onDeleteOfflineChatMensagem={store.deleteOfflineChatMensagem}
        onClearOfflineChatMensagens={store.clearOfflineChatMensagens}
        onUpdateGestorPhone={store.updateGestorProfilePhone}
        onOpenWhatsAppModal={(msg, phone, label) => openWhatsApp(msg, phone, label)}
        onNavigateToConfigGestor={() => {
          setActiveTab('configuracoes');
          setTopicsOpen(true);
          setActiveTopicByTab((prev) => ({
            ...prev,
            configuracoes: 'sec:sec-cfg-usuario',
          }));
          window.setTimeout(() => {
            document
              .getElementById('sec-cfg-usuario')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }}
      />

      <UpgradeModal
        prompt={store.upgradePrompt}
        currentTier={store.subscription.planTier}
        onClose={store.closeUpgradeModal}
        onGoToPricing={(recommendedPlan) => {
          store.closeUpgradeModal();
          setHighlightedPlan(recommendedPlan);
          handleNavigate('planos');
        }}
        onActivateSandboxPlan={store.activatePlanTier}
      />

      <HelpChatBubble
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        isLoggedIn={true}
        activeRole={store.activeRole}
        activeTab={currentTabItem.id}
        activeTabLabel={currentTabItem.label}
        projectName={store.activeProject.nome}
        language={lang}
        availableTabs={visibleNavItems.map((i) => i.id)}
        onNavigate={handleHelpNavigate}
        mobileBottomOffset={resolvedLayout === 'mobile_app'}
      />
      </div>
    </SubscriptionGuard>
  );
}

export default App;
