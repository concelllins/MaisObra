import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Bug,
  Building2,
  Compass,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  HardHat,
  Home,
  Lock,
  Moon,
  Ruler,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { AppLanguage, AuthAccount, DeviceType, ObraProject, ThemeMode, UserRole } from '../types';
import { COVER_IMAGE_URL } from '../store/useObraStore';
import { ROLE_LABELS_I18N, UI_COPY } from '../utils/i18n';
import { BrandMark } from './BrandMark';

const HERO_ARCHITECTURE_IMAGE = './src/assets/images/hero_login_architecture_1796146627711.jpg';

const LOGIN_HERO_COPY: Record<
  AppLanguage,
  {
    eyebrow: string;
    headline: string;
    subtext: string;
    portalContext: string;
    pillars: { title: string; desc: string }[];
    hintsToggleHide: string;
    hintsToggleShow: string;
    footerLine: string;
    userPlaceholder: string;
  }
> = {
  pt: {
    eyebrow: 'Gestão Executiva de Canteiro · Portais Isolados',
    headline: 'Engenharia, custos e acompanhamento em um único padrão visual.',
    subtext:
      'Cada obra opera com credenciais independentes para Gestor, Construtor, Cliente e Visitante autorizado.',
    portalContext: 'Acesso Restrito por Obra',
    pillars: [
      {
        title: 'Cronograma & Metragem',
        desc: 'Medições físicas por etapa e histórico diário de campo.',
      },
      {
        title: 'Compras, NFs & Propostas',
        desc: 'Notas fiscais, recibos, romaneios e orçamentos por categoria.',
      },
      {
        title: 'Portal do Visitante & Classificados',
        desc: 'Envio de propostas com CNPJ e publicação de terrenos e imóveis.',
      },
    ],
    hintsToggleHide: 'Ocultar credenciais iniciais',
    hintsToggleShow: 'Acessos iniciais padrão (altere em Configurações)',
    footerLine: 'MaisObra · Controle Isolado por Empreendimento',
    userPlaceholder: 'Digite seu usuário ou e-mail',
  },
  en: {
    eyebrow: 'Executive Site Management · Isolated Portals',
    headline: 'Engineering, costs, and field tracking in one cohesive standard.',
    subtext:
      'Every project operates with dedicated credentials for Manager, Builder, Client, and authorized Visitors.',
    portalContext: 'Project-Isolated Access',
    pillars: [
      {
        title: 'Schedule & Measurements',
        desc: 'Stage-level physical progress and daily site logs.',
      },
      {
        title: 'Purchases, Invoices & Quotes',
        desc: 'Invoices, receipts, packing slips, and categorized proposals.',
      },
      {
        title: 'Visitor Portal & Classifieds',
        desc: 'Panoramic view, proposals with company ID, and property/land listings.',
      },
    ],
    hintsToggleHide: 'Hide initial credentials',
    hintsToggleShow: 'Default initial credentials (update in Settings)',
    footerLine: 'MaisObra · Project-Isolated Portals',
    userPlaceholder: 'Enter your username or email',
  },
  es: {
    eyebrow: 'Gestión Ejecutiva de Obra · Portales Aislados',
    headline: 'Ingeniería, costos y seguimiento de campo en un solo estándar.',
    subtext:
      'Cada obra opera con credenciales independientes para Gestor, Constructor, Cliente y Visitante autorizado.',
    portalContext: 'Acceso Aislado por Obra',
    pillars: [
      {
        title: 'Cronograma y Metraje',
        desc: 'Avance físico por etapa y diario de obra en tiempo real.',
      },
      {
        title: 'Compras, Facturas y Propuestas',
        desc: 'Facturas, recibos, remitos y presupuestos por categoría.',
      },
      {
        title: 'Portal del Visitante y Clasificados',
        desc: 'Vista panorámica, envío de propuestas y publicación de terrenos o casas.',
      },
    ],
    hintsToggleHide: 'Ocultar credenciales iniciales',
    hintsToggleShow: 'Accesos iniciales estándar (cambiar en Configuración)',
    footerLine: 'MaisObra · Control Aislado por Obra',
    userPlaceholder: 'Ingrese su usuario o correo',
  },
};

const ROLE_SELECTOR_COPY: Record<
  AppLanguage,
  {
    selectorLabel: string;
    enterAsPrefix: string;
    descriptions: Record<UserRole, string>;
  }
> = {
  pt: {
    selectorLabel: 'Selecione seu perfil de acesso',
    enterAsPrefix: 'Entrar como',
    descriptions: {
      gestor: 'Controle completo das obras, finanças, compras, equipe e portais.',
      construtor: 'Cronograma, diário de obra, fotos, estoque e compras da sua obra.',
      cliente: 'Acompanhamento da sua obra, fotos, financeiro e assinaturas.',
      visitante: 'Visão panorâmica, envio de propostas e postagem nos Classificados (terrenos e casas).',
    },
  },
  en: {
    selectorLabel: 'Select your access profile',
    enterAsPrefix: 'Sign in as',
    descriptions: {
      gestor: 'Full control over projects, finances, purchases, team, and portals.',
      construtor: 'Schedule, daily site log, photos, inventory, and site purchases.',
      cliente: 'Track your project progress, photos, budget, and digital signatures.',
      visitante: 'Panoramic view, proposals, and Classifieds (land & houses).',
    },
  },
  es: {
    selectorLabel: 'Seleccione su perfil de acceso',
    enterAsPrefix: 'Ingresar como',
    descriptions: {
      gestor: 'Control total de obras, finanzas, compras, equipo y portales.',
      construtor: 'Cronograma, diario de obra, fotos, inventario y compras de su obra.',
      cliente: 'Seguimiento de su obra, fotos, finanzas y firmas digitales.',
      visitante: 'Vista panorámica, propuestas y Clasificados (terrenos y casas).',
    },
  },
};

interface LoginViewProps {
  projects: ObraProject[];
  gestorAccount: AuthAccount;
  language: AppLanguage;
  themeMode?: ThemeMode;
  deviceType?: DeviceType;
  orientation?: 'portrait' | 'landscape';
  viewportWidth?: number;
  onToggleTheme?: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onLogin: (
    identifier: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<{ ok: boolean; error?: string; role?: UserRole; projectId?: string }>;
  onRegister?: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  onOpenBugReport?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  projects,
  language,
  themeMode = 'light',
  deviceType = 'desktop',
  orientation = 'landscape',
  viewportWidth = 1440,
  onToggleTheme,
  onChangeLanguage,
  onLogin,
  onRegister,
  onOpenBugReport,
}) => {
  const copy = UI_COPY[language];
  const heroCopy = LOGIN_HERO_COPY[language];
  const roleLabels = ROLE_LABELS_I18N[language];
  const selectorCopy = ROLE_SELECTOR_COPY[language];

  const [selectedRole, setSelectedRole] = useState<UserRole>('gestor');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showInitialHints, setShowInitialHints] = useState(false);
  const [heroSrc, setHeroSrc] = useState(HERO_ARCHITECTURE_IMAGE);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMsg('');
    setSuccessMsg('');
    setShowInitialHints(false);
    if (role !== 'gestor' && mode === 'register') {
      setMode('login');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      if (mode === 'register' && onRegister) {
        const res = await onRegister(fullName, identifier, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Não foi possível criar a conta.');
        } else if (res.needsEmailConfirm) {
          setSuccessMsg(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro antes de entrar.'
          );
          setMode('login');
        }
      } else {
        const res = await onLogin(identifier, password, selectedRole);
        if (!res.ok) {
          setErrorMsg(res.error || 'Falha ao entrar.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Show only factory-default onboarding credentials for non-gestor portals
  const firstProject = projects[0];
  const allDefaultHints: { role: UserRole; label: string; username: string; password: string }[] = [];
  if (firstProject) {
    (['construtor', 'cliente', 'visitante'] as const).forEach((r) => {
      const acc = firstProject.projectAccounts?.[r];
      if (acc && acc.ativo && acc.password === '123') {
        allDefaultHints.push({
          role: r,
          label: roleLabels[r],
          username: acc.username,
          password: acc.password,
        });
      }
    });
  }
  const defaultHints =
    selectedRole === 'gestor' ? [] : allDefaultHints.filter((h) => h.role === selectedRole);

  const roleChoices: {
    id: UserRole;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'gestor', label: roleLabels.gestor, icon: Briefcase },
    { id: 'construtor', label: roleLabels.construtor, icon: HardHat },
    { id: 'cliente', label: roleLabels.cliente, icon: Home },
    { id: 'visitante', label: roleLabels.visitante, icon: Compass },
  ];

  const pillarIcons = [Ruler, FileSpreadsheet, Building2];
  const useSplitLayout =
    viewportWidth >= 980 &&
    (deviceType === 'desktop' || (deviceType === 'tablet' && orientation === 'landscape'));

  return (
    <div
      className={`min-h-dvh bg-white ${
        useSplitLayout ? 'grid grid-cols-12' : 'flex flex-col'
      }`}
    >
      {/* Left Architectural Showcase (Desktop & Landscape Tablet) */}
      <section
        className={`relative flex-col justify-between overflow-hidden bg-[#0b1220] p-8 xl:p-14 ${
          useSplitLayout ? 'flex col-span-6 xl:col-span-7' : 'hidden'
        }`}
      >
        <img
          src={heroSrc}
          alt="MaisObra — Gestão Executiva de Obras"
          referrerPolicy="no-referrer"
          onError={() => {
            if (heroSrc !== COVER_IMAGE_URL) setHeroSrc(COVER_IMAGE_URL);
          }}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/35"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-slate-950/60 via-transparent to-transparent"
          aria-hidden="true"
        />

        {/* Top Brand Lockup */}
        <header className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0" inverted />
            <span className="font-display text-xl font-bold tracking-tight text-white">
              MaisObra
            </span>
          </div>
        </header>

        {/* Bottom Editorial Story & 3 Pillars */}
        <div className="relative z-10 max-w-2xl space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-slate-300">
              {heroCopy.eyebrow}
            </p>
            <h2 className="font-display text-2xl xl:text-[38px] font-bold tracking-tight text-white leading-[1.14] text-balance">
              {heroCopy.headline}
            </h2>
            <p className="text-sm text-slate-200/90 max-w-xl leading-relaxed">
              {heroCopy.subtext}
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 border-t border-white/15 pt-6">
            {heroCopy.pillars.map((pillar, idx) => {
              const Icon = pillarIcons[idx];
              return (
                <div key={pillar.title} className="space-y-1.5">
                  <div className="flex items-center gap-2 text-white">
                    <Icon className="h-4 w-4 text-slate-300 shrink-0" />
                    <span className="text-xs font-semibold tracking-tight">{pillar.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300/85">{pillar.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right / Single-Column Access Surface */}
      <section
        className={`flex min-h-dvh flex-col justify-between bg-white safe-pt safe-pb ${
          useSplitLayout
            ? 'col-span-6 xl:col-span-5 px-8 py-8 xl:px-14'
            : deviceType === 'tablet'
              ? 'flex-1 px-8 py-6'
              : 'flex-1 px-3 min-[360px]:px-4 py-3 min-[360px]:py-4 sm:px-6'
        }`}
      >
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between gap-1.5 min-[360px]:gap-3">
          <div className={`flex items-center gap-2 min-[360px]:gap-2.5 min-w-0 ${useSplitLayout ? 'hidden' : 'flex'}`}>
            <BrandMark className="h-6 w-6 min-[360px]:h-7 min-[360px]:w-7 shrink-0" />
            <span className="font-display text-base min-[360px]:text-lg font-bold tracking-tight text-slate-900 truncate">
              MaisObra
            </span>
          </div>

          <div
            className={`items-center gap-2 text-xs font-medium text-slate-500 ${
              useSplitLayout ? 'inline-flex' : 'hidden'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
            <span>{heroCopy.portalContext}</span>
          </div>

          <div className="flex items-center gap-1 min-[360px]:gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={themeMode === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
                title={themeMode === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
                className="inline-flex h-9 w-9 min-[360px]:h-10 min-[360px]:w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                {themeMode === 'dark' ? (
                  <Sun className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                ) : (
                  <Moon className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                )}
              </button>
            )}

            <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <Globe className="hidden min-[340px]:inline ml-1.5 mr-0.5 min-[360px]:mr-1 h-3.5 w-3.5 text-slate-400" />
              {(['pt', 'en', 'es'] as AppLanguage[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onChangeLanguage(l)}
                  className={`min-h-[34px] min-[360px]:min-h-[36px] sm:min-h-0 rounded-md px-1.5 min-[360px]:px-2.5 sm:px-2 py-1 text-[11px] font-semibold uppercase transition-colors ${
                    language === l
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center Sign-In Form */}
        <div
          className={`mx-auto my-auto w-full py-3 min-[360px]:py-6 ${
            useSplitLayout
              ? 'max-w-[390px]'
              : deviceType === 'tablet'
                ? 'max-w-lg'
                : 'max-w-md'
          }`}
        >
          {/* Architectural Preview on Mobile & Portrait Tablet */}
          {!useSplitLayout && !(deviceType === 'mobile' && orientation === 'landscape') && (
            <div
              className={`relative mb-4 min-[360px]:mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 ${
                deviceType === 'tablet' ? 'h-52' : 'h-28 min-[380px]:h-36'
              }`}
            >
              <img
                src={heroSrc}
                alt="MaisObra — Gestão Executiva de Obras"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (heroSrc !== COVER_IMAGE_URL) setHeroSrc(COVER_IMAGE_URL);
                }}
                className="h-full w-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute bottom-3.5 left-4 right-4 text-white">
                <p className="text-[11px] text-slate-300">{heroCopy.portalContext}</p>
                <p className="text-sm sm:text-base font-semibold truncate">MaisObra</p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 text-balance">
              {mode === 'register' ? 'Criar Conta de Gestor' : copy.loginTitle}
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              {mode === 'register'
                ? 'Cadastre seu e-mail e senha para gerenciar suas obras com sincronização na nuvem'
                : copy.loginSubtitle}
            </p>
          </div>

          {/* 4-Profile Portal Selector Buttons */}
          <div className="mt-6 space-y-2.5">
            <span className="block text-xs font-semibold text-slate-700">
              {selectorCopy.selectorLabel}
            </span>
            <div className="grid grid-cols-1 min-[300px]:grid-cols-2 sm:grid-cols-4 gap-2">
              {roleChoices.map((choice) => {
                const Icon = choice.icon;
                const active = selectedRole === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => handleSelectRole(choice.id)}
                    aria-pressed={active}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-800 ring-1 ring-blue-700'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-500'}`} />
                    <span className="text-xs font-semibold whitespace-nowrap">{choice.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {selectorCopy.descriptions[selectedRole]}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="login-fullname"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Nome Completo
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="login-user"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {mode === 'register' ? 'E-mail' : copy.loginUserLabel}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-user"
                  type={mode === 'register' ? 'email' : 'text'}
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={mode === 'register' ? 'nome@empresa.com.br' : heroCopy.userPlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-pass"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {copy.loginPassLabel}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-pass"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 6 : undefined}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <span>
                {loading
                  ? 'Aguarde...'
                  : mode === 'register'
                    ? 'Criar Conta e Acessar'
                    : `${selectorCopy.enterAsPrefix} ${roleLabels[selectedRole]}`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {onRegister && selectedRole === 'gestor' && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode((m) => (m === 'login' ? 'register' : 'login'));
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800"
                >
                  {mode === 'login'
                    ? 'Primeiro acesso? Criar conta de Gestor'
                    : 'Já possui conta? Entrar no portal'}
                </button>
              </div>
            )}
          </form>

          {selectedRole !== 'gestor' && defaultHints.length > 0 && (
            <div className="mt-7 border-t border-slate-100 pt-5 space-y-3">
              <button
                type="button"
                onClick={() => setShowInitialHints((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                {showInitialHints ? heroCopy.hintsToggleHide : heroCopy.hintsToggleShow}
              </button>

              {showInitialHints && (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                  {defaultHints.map((hint) => (
                    <button
                      key={`${hint.role}_${hint.username}`}
                      type="button"
                      onClick={() => {
                        setIdentifier(hint.username);
                        setPassword(hint.password);
                        setErrorMsg('');
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-white"
                    >
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {hint.label}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {hint.username} · {hint.password}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quiet Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
          <span>{heroCopy.footerLine}</span>
          <div className="flex items-center gap-3">
            {onOpenBugReport && (
              <button
                type="button"
                onClick={onOpenBugReport}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                title="Reportar bug ou erro do aplicativo"
              >
                <Bug className="h-3 w-3 text-red-600 shrink-0" />
                <span>Reportar Bug / Erro</span>
              </button>
            )}
            <span className="hidden sm:inline text-slate-500">{heroCopy.portalContext}</span>
          </div>
        </footer>
      </section>
    </div>
  );
};
