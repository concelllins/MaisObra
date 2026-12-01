import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  Check,
  ClipboardList,
  DollarSign,
  FileSignature,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Package,
  Plus,
  Send,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { useObraStore } from './store/useObraStore';
import { PermissionKey, TabId } from './types';
import { DashboardView } from './components/DashboardView';
import { CronogramaView } from './components/CronogramaView';
import { DiarioView } from './components/DiarioView';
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
import { ProjectModal } from './components/ProjectModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { GaleriaObraModal } from './components/GaleriaObraModal';
import { formatDateBR, formatNumber, todayISO } from './utils/format';
import { NAV_LABELS, ROLE_LABELS_I18N, UI_COPY } from './utils/i18n';

interface NavItemDef {
  id: TabId;
  icon: React.ComponentType<{ className?: string }>;
  permission: PermissionKey;
}

const NAV_ITEM_DEFS: NavItemDef[] = [
  { id: 'dashboard', icon: LayoutDashboard, permission: 'verDashboard' },
  { id: 'visitante_portal', icon: Send, permission: 'verDashboard' },
  { id: 'cronograma', icon: Calendar, permission: 'verCronograma' },
  { id: 'diario', icon: ClipboardList, permission: 'registrarDiario' },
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
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);

  const lang = store.appSettings.language;
  const copy = UI_COPY[lang];
  const roleNames = ROLE_LABELS_I18N[lang];
  const layoutMode = store.appSettings.layoutMode;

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

  const handleNavigate = (tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setAlertsOpen(false);
  };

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
            onOpenGallery={() => setGalleryOpen(true)}
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
          />
        );
      case 'cronograma':
        return (
          <CronogramaView
            project={store.activeProject}
            canEdit={store.hasPermission('editarEtapas')}
            canSeeFinance={store.hasPermission('verFinanceiro')}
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
            canRegister={store.hasPermission('registrarDiario')}
            onAddDiario={store.addDiario}
            onDeleteDiario={store.deleteDiario}
            onOpenWhatsApp={(msg) => openWhatsApp(msg)}
            onRequestSignature={(doc) => {
              store.addAssinaturaDoc(doc);
              setActiveTab('assinaturas');
            }}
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
            onAddDoc={store.addAssinaturaDoc}
            onSignDoc={store.signDocumento}
            onDeleteDoc={store.deleteAssinaturaDoc}
          />
        );
      case 'financeiro':
        return (
          <FinanceiroView
            project={store.activeProject}
            canLaunch={store.hasPermission('lancarFinanceiro')}
            onAddLancamento={store.addLancamento}
            onUpdateLancamento={store.updateLancamento}
            onDeleteLancamento={store.deleteLancamento}
          />
        );
      case 'compras':
        return (
          <ComprasFornecedoresView
            project={store.activeProject}
            fornecedores={store.fornecedores}
            activeRole={store.activeRole}
            canManageSuppliers={store.hasPermission('gerenciarFornecedores')}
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

  const SidebarBody = ({ compact = false }: { compact?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div className={`${compact ? 'p-2.5' : 'p-4'} space-y-5 overflow-y-auto`}>
        {/* Brand */}
        <div className={`flex items-center ${compact ? 'justify-center' : 'justify-between px-2'} pt-1`}>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {compact ? 'MO' : 'MaisObra'}
          </span>
          {!compact && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Active Project Selector (Gestor switches across all Obras; non-gestor is locked to linked Obra) */}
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
                onClick={() => handleNavigate(item.id)}
                title={item.label}
                className={`flex w-full items-center ${
                  compact ? 'flex-col justify-center gap-1 px-1.5 py-2 text-[10px]' : 'gap-2.5 px-3 py-2 text-xs'
                } rounded-lg font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className={compact ? 'truncate max-w-full' : 'truncate'}>
                  {compact ? item.shortLabel : item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* User Footer & Logout (Isolated Portals — no portal switcher) */}
      {!compact ? (
        <div className="border-t border-slate-200 p-4 space-y-3">
          {store.activeUserProfile.nome && (
            <button
              type="button"
              onClick={() => handleNavigate('configuracoes')}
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

  if (!store.loggedInRole) {
    return (
      <div
        data-theme={store.appSettings.themeMode}
        data-accent={store.appSettings.accentColor}
        data-font={store.appSettings.fontFamily}
        className="maisobra-shell min-h-screen bg-slate-50 text-slate-900"
      >
        <LoginView
          projectName={store.activeProject.nome}
          projects={store.allProjects}
          gestorAccount={store.gestorAccount}
          language={lang}
          onChangeLanguage={(language) => store.updateAppSettings({ language })}
          onLogin={store.login}
        />
      </div>
    );
  }

  return (
    <div
      data-theme={store.appSettings.themeMode}
      data-accent={store.appSettings.accentColor}
      data-font={store.appSettings.fontFamily}
      data-layout={layoutMode}
      className={`maisobra-shell min-h-screen bg-slate-50 text-slate-900 ${
        mobilePreview ? 'flex items-center justify-center bg-slate-200 p-4' : ''
      }`}
    >
      <div
        className={
          mobilePreview
            ? 'relative flex h-[844px] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-slate-300 bg-slate-50 shadow-2xl'
            : 'flex min-h-screen'
        }
      >
        {/* Desktop Sidebar (for 'sidebar' or 'compact' layout modes) */}
        {!mobilePreview && layoutMode !== 'topbar' && (
          <aside
            className={`no-print hidden shrink-0 lg:block sticky top-0 h-screen ${
              layoutMode === 'compact' ? 'w-20' : 'w-64'
            }`}
          >
            <SidebarBody compact={layoutMode === 'compact'} />
          </aside>
        )}

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full">
              <SidebarBody />
            </div>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`rounded-lg p-2 text-slate-600 hover:bg-slate-100 ${
                  mobilePreview ? 'inline-flex' : 'inline-flex lg:hidden'
                }`}
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              {layoutMode === 'topbar' && !mobilePreview && (
                <span className="hidden lg:inline font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap mr-1">
                  MaisObra
                </span>
              )}

              <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                {layoutMode === 'topbar' && !mobilePreview && store.loggedInRole === 'gestor' ? (
                  <select
                    value={store.activeProjectId}
                    onChange={(e) => store.setActiveProjectId(e.target.value)}
                    className="hidden sm:inline rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:outline-none max-w-[190px]"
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
                <span aria-hidden="true">·</span>
                <span className="text-blue-700 font-medium whitespace-nowrap shrink-0">
                  {store.activeUserProfile.nome
                    ? `${store.activeUserProfile.nome} (${roleNames[store.activeRole]})`
                    : roleNames[store.activeRole]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Mobile App View Toggle (Desktop only) */}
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
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-50">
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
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

          {/* Horizontal Topbar Navigation (when layoutMode === 'topbar') */}
          {!mobilePreview && layoutMode === 'topbar' && (
            <nav
              aria-label="Navegação superior"
              className="no-print hidden lg:flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-6 py-2"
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
          )}

          {/* Main Scrollable Viewport */}
          <main className={`flex-1 overflow-y-auto p-4 sm:p-6 ${mobilePreview ? 'pb-20' : 'pb-20 md:pb-8'}`}>
            <div className="mx-auto max-w-7xl">{renderContent()}</div>
          </main>

          {/* Compact Mobile Bottom Navigation Bar */}
          <nav
            aria-label="Navegação rápida mobile"
            className={`no-print border-t border-slate-200 bg-white px-2 py-1.5 ${
              mobilePreview
                ? 'sticky bottom-0 z-30 flex items-center justify-around'
                : 'fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around md:hidden'
            }`}
          >
            {visibleNavItems.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const active = currentTabItem.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[10px] font-medium ${
                    active ? 'text-blue-700' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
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
