import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  FileSignature,
  FileSpreadsheet,
  LayoutDashboard,
  ListTree,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  Send,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { useObraStore } from './store/useObraStore';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { PermissionKey, TabId } from './types';
import { DashboardView } from './components/DashboardView';
import { ViabilidadeView } from './components/ViabilidadeView';
import { ResumoView } from './components/ResumoView';
import { CronogramaView } from './components/CronogramaView';
import { DiarioView } from './components/DiarioView';
import { ColaboradoresView } from './components/ColaboradoresView';
import { FotosView } from './components/FotosView';
import { AssinaturasView } from './components/AssinaturasView';
import { FinanceiroView } from './components/FinanceiroView';
import { ComprasFornecedoresView } from './components/ComprasFornecedoresView';
import { OrcamentosPropostasView } from './components/OrcamentosPropostasView';
import { EstoqueView } from './components/EstoqueView';
import { PerdasView } from './components/PerdasView';
import { PermissoesView } from './components/PermissoesView';
import { ConfiguracoesView } from './components/ConfiguracoesView';
import { VisitantePortalView } from './components/VisitantePortalView';
import { LoginView } from './components/LoginView';
import { BrandMark } from './components/BrandMark';
import { ProjectModal } from './components/ProjectModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { GaleriaObraModal } from './components/GaleriaObraModal';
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
  { id: 'viabilidade', icon: TrendingUp, permission: 'verFinanceiro' },
  { id: 'resumo', icon: PieChart, permission: 'verDashboard' },
  { id: 'visitante_portal', icon: Send, permission: 'verDashboard' },
  { id: 'cronograma', icon: Calendar, permission: 'verCronograma' },
  { id: 'diario', icon: ClipboardList, permission: 'registrarDiario' },
  { id: 'colaboradores', icon: Users, permission: 'gerenciarEquipe' },
  { id: 'fotos', icon: Camera, permission: 'verFotos' },
  { id: 'assinaturas', icon: FileSignature, permission: 'assinarDocumentos' },
  { id: 'financeiro', icon: DollarSign, permission: 'verFinanceiro' },
  { id: 'compras', icon: ShoppingCart, permission: 'verCompras' },
  { id: 'orcamentos', icon: FileSpreadsheet, permission: 'verCompras' },
  { id: 'estoque', icon: Package, permission: 'gerenciarEstoque' },
  { id: 'perdas', icon: BarChart3, permission: 'registrarPerdas' },
  { id: 'permissoes', icon: Shield, permission: 'gerenciarPermissoes' },
  { id: 'configuracoes', icon: Settings, permission: 'verDashboard' },
];

export function App() {
  const store = useObraStore();
  const deviceProfile = useDeviceProfile();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [primaryMinimized, setPrimaryMinimized] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [activeTopicByTab, setActiveTopicByTab] = useState<Partial<Record<TabId, string>>>({});
  const [navSignal, setNavSignal] = useState<{ tab: TabId; signal: NavSignal } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileDrawerStep, setMobileDrawerStep] = useState<'primary' | 'topics'>('primary');
  const [mobilePreview, setMobilePreview] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);

  const lang = store.appSettings.language;
  const copy = UI_COPY[lang];
  const roleNames = ROLE_LABELS_I18N[lang];
  const layoutMode = store.appSettings.layoutMode;

  const effectiveDevice = mobilePreview ? 'mobile' : deviceProfile.deviceType;
  const resolvedLayout: 'mobile_app' | 'sidebar' | 'compact' | 'topbar' = useMemo(() => {
    if (effectiveDevice === 'mobile') return 'mobile_app';
    if (layoutMode === 'auto') {
      if (effectiveDevice === 'tablet') {
        return deviceProfile.orientation === 'landscape' && deviceProfile.width >= 1080
          ? 'sidebar'
          : 'compact';
      }
      return 'sidebar';
    }
    return layoutMode;
  }, [effectiveDevice, layoutMode, deviceProfile.orientation, deviceProfile.width]);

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
  }>({
    open: false,
    message: '',
    phone: '',
    label: '',
  });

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
        .filter((item) =>
          item.id === 'dashboard' || item.id === 'visitante_portal' || item.id === 'configuracoes'
        )
        .map((item) =>
          item.id === 'dashboard'
            ? { ...item, label: 'Visão Panorâmica', shortLabel: 'Panorâmica' }
            : item
        );
    }

    return navItems.filter((item) => {
      if (item.id === 'visitante_portal') {
        return false;
      }
      if (item.id === 'diario') {
        return store.hasPermission('registrarDiario') || store.activeRole === 'cliente';
      }
      if (item.id === 'permissoes') {
        return store.hasPermission('gerenciarPermissoes') || store.activeRole === 'gestor';
      }
      if (item.id === 'configuracoes') {
        return true;
      }
      return store.hasPermission(item.permission);
    });
  }, [navItems, store]);

  const currentTabItem =
    visibleNavItems.find((i) => i.id === activeTab) ?? visibleNavItems[0] ?? navItems[0];

  const topicGroups = useMemo(
    () =>
      getTabTopics({
        tab: currentTabItem.id,
        project: store.activeProject,
        activeRole: store.activeRole,
        canSeeFinance: store.hasPermission('verFinanceiro'),
        canManageSuppliers: store.hasPermission('gerenciarFornecedores'),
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

  const openWhatsApp = (message?: string, phone?: string, label?: string) => {
    const defaultMsg =
      message ||
      `Atualização da obra *${store.activeProject.nome}* (${formatDateBR(todayISO())}):\nEtapas registradas: ${store.activeProject.etapas.length}\nMetragem executada: ${formatNumber(
        store.activeProject.etapas.reduce((acc, e) => acc + e.metragemExecutada, 0)
      )}`;
    setWaModal({
      open: true,
      message: defaultMsg,
      phone: phone ?? store.activeProject.clienteWhatsapp ?? '',
      label: label ?? (store.activeProject.clienteNome || 'Contato da Obra'),
    });
  };

  const handleNavigate = (tab: TabId, options?: { fromDrawer?: boolean }) => {
    const switchingTab = tab !== activeTab;
    setActiveTab(tab);
    setTopicsOpen((prev) => (switchingTab ? true : !prev ? true : prev));
    setAlertsOpen(false);
    if (options?.fromDrawer) {
      const nextTopics = getTabTopics({
        tab,
        project: store.activeProject,
        activeRole: store.activeRole,
        canSeeFinance: store.hasPermission('verFinanceiro'),
        canManageSuppliers: store.hasPermission('gerenciarFornecedores'),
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
            alerts={store.criticalAlerts}
            canSeeFinance={store.hasPermission('verFinanceiro')}
            canEditStages={store.hasPermission('editarEtapas')}
            onNavigate={handleNavigate}
            onEditProject={() => setProjectModal({ open: true, mode: 'edit' })}
            onUpdateCover={(capaUrl) => store.updateProjectDetails({ capaUrl })}
            onUpdateProjectDetails={store.updateProjectDetails}
            onOpenGallery={() => setGalleryOpen(true)}
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
          />
        );
      case 'viabilidade':
        return (
          <ViabilidadeView
            project={store.activeProject}
            canEdit={
              store.activeRole === 'gestor' ||
              store.hasPermission('lancarFinanceiro') ||
              store.hasPermission('editarEtapas')
            }
            navSignal={activeNavSignal}
            onUpdateViabilidade={store.updateViabilidadeConfig}
            onUpdateProjectDetails={store.updateProjectDetails}
            onUpdateEtapa={store.updateEtapa}
            onEditProject={() => setProjectModal({ open: true, mode: 'edit' })}
            onNavigate={handleNavigate}
          />
        );
      case 'resumo':
        return (
          <ResumoView
            project={store.activeProject}
            canSeeFinance={store.hasPermission('verFinanceiro')}
            canEdit={store.hasPermission('registrarDiario') || store.hasPermission('editarEtapas')}
            onNavigate={handleNavigate}
            onAddDiaParado={store.addDiaParado}
            onDeleteDiaParado={store.deleteDiaParado}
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
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.diario}
            onAddDiario={store.addDiario}
            onUpdateDiario={store.updateDiario}
            onDeleteDiario={store.deleteDiario}
            onToggleGestorOnlyEdit={(enabled) =>
              store.updateProjectDetails({ apenasGestorEditaDiario: enabled })
            }
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
            onRequestSignature={(doc) => {
              store.addAssinaturaDoc(doc);
              setActiveTab('assinaturas');
            }}
          />
        );
      case 'colaboradores':
        return (
          <ColaboradoresView
            project={store.activeProject}
            canManage={store.hasPermission('gerenciarEquipe')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.colaboradores}
            onAddColaborador={store.addColaborador}
            onUpdateColaborador={store.updateColaborador}
            onDeleteColaborador={store.deleteColaborador}
            onAddFalta={store.addColaboradorFalta}
            onDeleteFalta={store.deleteColaboradorFalta}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          />
        );
      case 'fotos':
        return (
          <FotosView
            project={store.activeProject}
            canUpload={store.hasPermission('enviarRelatorios') || store.hasPermission('registrarDiario')}
            canSendReports={store.hasPermission('enviarRelatorios')}
            onAddFoto={store.addFoto}
            onDeleteFoto={store.deleteFoto}
            onUpdateAutoConfig={store.updateAutoReportConfig}
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
            onRequestSignature={(doc) => {
              store.addAssinaturaDoc(doc);
              setActiveTab('assinaturas');
            }}
          />
        );
      case 'assinaturas':
        return (
          <AssinaturasView
            project={store.activeProject}
            activeRole={store.activeRole}
            canSign={store.hasPermission('assinarDocumentos')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.assinaturas}
            onAddDoc={store.addAssinaturaDoc}
            onSignDoc={store.signDocumento}
            onDeleteDoc={store.deleteAssinaturaDoc}
          />
        );
      case 'financeiro':
        return (
          <FinanceiroView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            canLaunch={store.hasPermission('lancarFinanceiro')}
            canEditParams={store.hasPermission('editarEtapas')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.financeiro}
            onAddLancamento={store.addLancamento}
            onUpdateLancamento={store.updateLancamento}
            onDeleteLancamento={store.deleteLancamento}
            onUpdateProjectDetails={store.updateProjectDetails}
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
            onDeleteFornecedor={store.deleteFornecedor}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          />
        );
      case 'orcamentos':
        return (
          <OrcamentosPropostasView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            canManage={store.activeRole === 'gestor' || store.activeRole === 'construtor'}
            canManageSuppliers={store.hasPermission('gerenciarFornecedores')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.orcamentos}
            onAddEnvio={store.addVisitanteEnvio}
            onUpdateEnvio={store.updateVisitanteEnvio}
            onDeleteEnvio={store.deleteVisitanteEnvio}
            onAddFornecedor={store.addFornecedor}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          />
        );
      case 'estoque':
        return (
          <EstoqueView
            project={store.activeProject}
            canManage={store.hasPermission('gerenciarEstoque')}
            navSignal={activeNavSignal}
            onTopicSync={topicSyncHandlers.estoque}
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
      case 'permissoes':
        return (
          <PermissoesView
            project={store.activeProject}
            activeRole={store.activeRole}
            permissions={store.permissions}
            onTogglePermission={store.togglePermission}
            onToggleGestorOnlyDiario={(enabled) =>
              store.updateProjectDetails({ apenasGestorEditaDiario: enabled })
            }
            onResetPermissions={store.resetPermissions}
            onUpdatePushPrefs={store.updatePushPreferences}
            onTestPush={store.triggerBrowserPush}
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
            onOpenFullProjectEdit={() => setProjectModal({ open: true, mode: 'edit' })}
            onOpenWhatsApp={(msg, phone, label) => openWhatsApp(msg, phone, label)}
          />
        );
    }
  };

  const effectivePrimaryMinimized =
    resolvedLayout === 'compact' ? true : primaryMinimized;

  const getMetaToneClass = (tone?: TopicItem['metaTone'], active?: boolean) => {
    if (active) return 'text-blue-700';
    switch (tone) {
      case 'emerald':
        return 'text-emerald-700';
      case 'red':
        return 'text-red-600';
      case 'amber':
        return 'text-amber-700';
      case 'blue':
        return 'text-blue-700';
      default:
        return 'text-slate-500';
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
        <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
          <div className="flex flex-col h-full overflow-hidden">
            <div className="border-b border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileDrawerStep('primary')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-blue-700" />
                  Menu principal
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  aria-label="Fechar menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Tópicos de</p>
                <p className="font-display text-base font-bold text-slate-900 truncate">
                  {currentTabItem.label}
                </p>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Tópicos da aba">
              {topicGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-2 text-[11px] font-semibold text-slate-400">
                    {group.heading}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((topic) => {
                      const active = activeTopicItem?.id === topic.id;
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => handleSelectTopic(topic, true)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
                            active
                              ? 'border border-blue-200 bg-blue-50 font-semibold text-blue-700'
                              : 'border border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <span className="truncate">{topic.label}</span>
                          {topic.meta && (
                            <span
                              className={`font-mono text-[11px] tabular-nums shrink-0 ${getMetaToneClass(
                                topic.metaTone,
                                active
                              )}`}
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
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
        <div className={`${compact ? 'p-2' : 'p-4'} space-y-4 overflow-y-auto`}>
          {/* Brand + Minimize / Expand Toggle */}
          <div className={`flex items-center ${compact ? 'flex-col gap-2' : 'justify-between px-1'} pt-1`}>
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7 shrink-0" />
              {!compact && (
                <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                  MaisObra
                </span>
              )}
            </div>

            {!inDrawer && resolvedLayout !== 'compact' && (
              <button
                type="button"
                onClick={() => setPrimaryMinimized((v) => !v)}
                title={compact ? 'Expandir menu principal' : 'Minimizar menu principal'}
                aria-label={compact ? 'Expandir menu principal' : 'Minimizar menu principal'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 shrink-0"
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Active Project Selector */}
          {!compact && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <span className="block text-[11px] font-medium text-slate-500">
                {copy.selectedProject}
              </span>
              {store.loggedInRole === 'gestor' ? (
                <>
                  <select
                    id="project-select"
                    value={store.activeProjectId}
                    onChange={(e) => store.setActiveProjectId(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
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
                      setProjectModal({ open: true, mode: 'create' });
                    }}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" />
                    {copy.newProject}
                  </button>
                </>
              ) : (
                <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {store.activeProject.nome}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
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
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id, { fromDrawer: inDrawer })}
                  title={item.label}
                  className={`flex w-full items-center ${
                    compact
                      ? 'justify-center p-2.5'
                      : 'justify-between gap-2.5 px-3 py-2 text-xs'
                  } rounded-lg font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </span>
                  {!compact && (
                    <ChevronRight
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-white/80' : 'text-slate-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer & Logout */}
        {!compact ? (
          <div className="border-t border-slate-200 p-4 space-y-3">
            {store.activeUserProfile.nome && (
              <button
                type="button"
                onClick={() => handleNavigate('configuracoes', { fromDrawer: inDrawer })}
                className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left hover:bg-slate-100"
              >
                <div className="h-7 w-7 shrink-0 overflow-hidden rounded-md bg-slate-200 flex items-center justify-center">
                  {store.activeUserProfile.avatarUrl ? (
                    <img
                      src={store.activeUserProfile.avatarUrl}
                      alt={store.activeUserProfile.nome}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-3.5 w-3.5 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {store.activeUserProfile.nome}
                  </p>
                  <p className="truncate text-[10px] text-slate-500">
                    {store.activeUserProfile.cargo || roleNames[store.activeRole]}
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={store.logout}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              {copy.logoutBtn}
            </button>
          </div>
        ) : (
          <div className="border-t border-slate-200 p-2 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleNavigate('configuracoes')}
              title={store.activeUserProfile.nome || roleNames[store.activeRole]}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 overflow-hidden"
            >
              {store.activeUserProfile.avatarUrl ? (
                <img
                  src={store.activeUserProfile.avatarUrl}
                  alt={store.activeUserProfile.nome}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={store.logout}
              title={copy.logoutBtn}
              className="flex h-8 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const SecondaryTopicsPanel = () => (
    <aside
      aria-label={`Tópicos de ${currentTabItem.label}`}
      className="no-print flex h-screen w-60 shrink-0 sticky top-0 flex-col border-r border-slate-200 bg-slate-50/70"
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-slate-500">Tópicos</p>
          <h2 className="font-display text-sm font-bold text-slate-900 truncate">
            {currentTabItem.label}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setTopicsOpen(false)}
          title="Recolher aba de tópicos"
          aria-label="Recolher aba de tópicos"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {topicGroups.map((group) => (
          <div key={group.heading} className="space-y-1">
            <p className="px-2 text-[11px] font-semibold text-slate-400">
              {group.heading}
            </p>
            <div className="space-y-0.5">
              {group.items.map((topic) => {
                const active = activeTopicItem?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic)}
                    title={topic.label}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors min-h-[34px] ${
                      active
                        ? 'border border-blue-200 bg-white font-semibold text-blue-700 shadow-xs'
                        : 'border border-transparent text-slate-700 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{topic.label}</span>
                    {topic.meta && (
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${getMetaToneClass(
                          topic.metaTone,
                          active
                        )}`}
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
    </aside>
  );

  if (!store.loggedInRole) {
    return (
      <div
        data-theme={store.appSettings.themeMode}
        data-accent={store.appSettings.accentColor}
        data-font={store.appSettings.fontFamily}
        data-device={effectiveDevice}
        className="maisobra-shell min-h-dvh bg-slate-50 text-slate-900"
      >
        <LoginView
          projects={store.allProjects}
          gestorAccount={store.gestorAccount}
          language={lang}
          themeMode={store.appSettings.themeMode}
          deviceType={deviceProfile.deviceType}
          orientation={deviceProfile.orientation}
          onToggleTheme={() =>
            store.updateAppSettings({
              themeMode: store.appSettings.themeMode === 'dark' ? 'light' : 'dark',
            })
          }
          onChangeLanguage={(language) => store.updateAppSettings({ language })}
          onLogin={store.login}
          onRegister={store.registerSupabaseAccount}
        />
      </div>
    );
  }

  return (
    <div
      data-theme={store.appSettings.themeMode}
      data-accent={store.appSettings.accentColor}
      data-font={store.appSettings.fontFamily}
      data-layout={resolvedLayout}
      data-device={effectiveDevice}
      className={`maisobra-shell min-h-dvh bg-slate-50 text-slate-900 ${
        mobilePreview ? 'flex items-center justify-center bg-slate-200 p-4' : ''
      }`}
    >
      <div
        className={
          mobilePreview
            ? 'relative flex h-[844px] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-slate-300 bg-slate-50 shadow-2xl'
            : 'flex min-h-dvh w-full'
        }
      >
        {/* Adaptive Sidebar Rail (PC & Tablet in 'sidebar' or 'compact' framing) */}
        {!mobilePreview && (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') && (
          <div className="no-print flex shrink-0">
            <aside
              className={`shrink-0 sticky top-0 h-screen transition-all duration-150 ${
                effectivePrimaryMinimized ? 'w-16' : 'w-60'
              }`}
            >
              <SidebarBody compact={effectivePrimaryMinimized} />
            </aside>
            {topicsOpen && topicGroups.length > 0 && <SecondaryTopicsPanel />}
          </div>
        )}

        {/* Drawer Sidebar (Mobile App & Topbar Menu Trigger) */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full">
              <SidebarBody inDrawer />
            </div>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-5 lg:px-6 safe-pt">
            <div className="flex items-center gap-2.5 min-w-0">
              {(effectiveDevice === 'mobile' || resolvedLayout === 'topbar') && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerStep('primary');
                    setMobileMenuOpen(true);
                  }}
                  className={`rounded-lg p-2 text-slate-600 hover:bg-slate-100 ${
                    resolvedLayout === 'topbar' && effectiveDevice !== 'mobile' ? 'lg:hidden' : 'inline-flex'
                  }`}
                  aria-label="Abrir menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}

              {!mobilePreview &&
                (resolvedLayout === 'sidebar' || resolvedLayout === 'compact') &&
                !topicsOpen &&
                topicGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTopicsOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    title="Abrir tópicos desta aba"
                  >
                    <ListTree className="h-3.5 w-3.5 text-blue-700" />
                    <span className="hidden sm:inline">Tópicos</span>
                  </button>
                )}

              {(resolvedLayout === 'topbar' || effectiveDevice === 'mobile') && (
                <div className="inline-flex items-center gap-2 mr-0.5 shrink-0">
                  <BrandMark className="h-6 w-6 shrink-0" />
                  {effectiveDevice !== 'mobile' && (
                    <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                      MaisObra
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                {resolvedLayout === 'topbar' &&
                effectiveDevice !== 'mobile' &&
                store.loggedInRole === 'gestor' ? (
                  <select
                    value={store.activeProjectId}
                    onChange={(e) => store.setActiveProjectId(e.target.value)}
                    className="hidden sm:inline rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:outline-none max-w-[200px]"
                  >
                    {store.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                        {p.arquivada ? ` (${copy.archivedBadge})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="hidden sm:inline font-medium text-slate-900 truncate max-w-[180px]">
                    {store.activeProject.nome}
                  </span>
                )}
                <span className="hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-slate-800 truncate">
                  {currentTabItem.label}
                </span>
                {activeTopicItem && (
                  <>
                    <span className="hidden lg:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="hidden lg:inline text-slate-600 truncate max-w-[220px]">
                      {activeTopicItem.label}
                    </span>
                  </>
                )}
                <span className="hidden md:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline text-blue-700 font-medium whitespace-nowrap shrink-0">
                  {store.activeUserProfile.nome
                    ? `${store.activeUserProfile.nome} (${roleNames[store.activeRole]})`
                    : roleNames[store.activeRole]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Mobile App Preview Toggle (Visible only on PC / Desktop) */}
              {deviceProfile.deviceType === 'desktop' && (
                <button
                  type="button"
                  onClick={() => setMobilePreview((v) => !v)}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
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
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAlertsOpen((o) => !o)}
                    className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                    aria-label={copy.criticalNotifications}
                  >
                    <Bell className="h-4 w-4" />
                    {unreadAlerts.length > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                        {unreadAlerts.length}
                      </span>
                    )}
                  </button>

                  {alertsOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white shadow-xl z-50">
                      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                        <span className="text-xs font-semibold text-slate-900">
                          {copy.criticalNotifications} ({store.criticalAlerts.length})
                        </span>
                        {unreadAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              store.markAllAlertsRead(store.criticalAlerts.map((a) => a.id))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800"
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
                          store.criticalAlerts.map((alert) => (
                            <button
                              key={alert.id}
                              type="button"
                              onClick={() => {
                                store.markAlertRead(alert.id);
                                handleNavigate(alert.modulo);
                              }}
                              className={`flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-slate-50 ${
                                alert.lida ? 'opacity-65' : ''
                              }`}
                            >
                              <AlertTriangle
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  alert.severidade === 'critico'
                                    ? 'text-red-600'
                                    : alert.severidade === 'atencao'
                                      ? 'text-amber-600'
                                      : 'text-blue-600'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-slate-900">
                                  {alert.titulo}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                                  {alert.mensagem}
                                </p>
                              </div>
                            </button>
                          ))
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>

              {/* Sign Out Button in Topbar/Mobile */}
              <button
                type="button"
                onClick={store.logout}
                title={copy.logoutBtn}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{copy.logoutBtn}</span>
              </button>
            </div>
          </header>

          {/* Horizontal Topbar Navigation (PC / Tablet when resolvedLayout === 'topbar') */}
          {!mobilePreview && resolvedLayout === 'topbar' && effectiveDevice !== 'mobile' && (
            <div className="no-print border-b border-slate-200 bg-white">
              <nav
                aria-label="Navegação superior"
                className="flex items-center gap-1 overflow-x-auto px-4 lg:px-6 py-2"
              >
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = currentTabItem.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>
              {flatTopics.length > 0 && (
                <nav
                  aria-label={`Tópicos de ${currentTabItem.label}`}
                  className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/70 px-4 lg:px-6 py-1.5"
                >
                  <span className="text-[11px] font-medium text-slate-400 pr-1 whitespace-nowrap shrink-0">
                    {currentTabItem.shortLabel}:
                  </span>
                  {flatTopics.map((topic) => {
                    const active = activeTopicItem?.id === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => handleSelectTopic(topic)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border border-blue-200 bg-white font-semibold text-blue-700'
                            : 'text-slate-600 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        <span>{topic.shortLabel || topic.label}</span>
                        {topic.meta && (
                          <span
                            className={`font-mono text-[10px] tabular-nums ${getMetaToneClass(
                              topic.metaTone,
                              active
                            )}`}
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

          {/* Mobile Quick Topics Sub-Bar (1-tap jump to stages/sections on smartphone) */}
          {effectiveDevice === 'mobile' && flatTopics.length > 1 && (
            <nav
              aria-label={`Tópicos de ${currentTabItem.label}`}
              className="no-print flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2"
            >
              {flatTopics.map((topic) => {
                const active = activeTopicItem?.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border border-blue-200 bg-blue-50 font-semibold text-blue-700'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <span>{topic.shortLabel || topic.label}</span>
                    {topic.meta && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${getMetaToneClass(
                          topic.metaTone,
                          active
                        )}`}
                      >
                        {topic.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Main Scrollable Viewport — 100% framed per device */}
          <main
            className={`flex-1 overflow-y-auto ${
              effectiveDevice === 'mobile'
                ? 'px-3 py-3 pb-24'
                : effectiveDevice === 'tablet'
                  ? 'px-4 py-4 md:px-5 md:py-5 pb-8'
                  : 'px-5 py-5 lg:px-7 lg:py-6 pb-8'
            }`}
          >
            <div
              className={
                effectiveDevice === 'desktop' ? 'mx-auto w-full max-w-[1680px]' : 'w-full'
              }
            >
              {renderContent()}
            </div>
          </main>

          {/* Dedicated Smartphone Bottom Navigation Bar */}
          {effectiveDevice === 'mobile' && (
            <nav
              aria-label="Navegação rápida mobile"
              className={`no-print border-t border-slate-200 bg-white px-1.5 pt-1.5 safe-pb ${
                mobilePreview
                  ? 'sticky bottom-0 z-30 flex items-center justify-around'
                  : 'fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around'
              }`}
            >
              {visibleNavItems.slice(0, 4).map((item) => {
                const Icon = item.icon;
                const active = currentTabItem.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-medium ${
                      active ? 'text-blue-700 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate max-w-[68px]">{item.shortLabel}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerStep('primary');
                  setMobileMenuOpen(true);
                }}
                className="flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-medium text-slate-600"
              >
                <Menu className="h-4 w-4" />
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
        presets={[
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
    </div>
  );
}

export default App;
