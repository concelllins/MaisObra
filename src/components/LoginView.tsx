import React, { useState } from 'react';
import {
  ArrowLeft,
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
  IdCard,
  Lock,
  Moon,
  Phone,
  Ruler,
  ShieldCheck,
  Sun,
  Tag,
  User,
} from 'lucide-react';
import { AppLanguage, AuthAccount, DeviceType, ObraProject, ThemeMode, UserRole } from '../types';
import { COVER_IMAGE_URL } from '../store/useObraStore';
import { ROLE_LABELS_I18N, UI_COPY } from '../utils/i18n';
import { BrandMark } from './BrandMark';
import { formatCpfCnpjBR, isValidCpfCnpjLength, normalizeObraCode } from '../utils/format';

const HERO_ARCHITECTURE_IMAGE = './src/assets/images/hero_login_architecture_1796146627711.jpg';

function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatCpfBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function isValidCpfClient(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== Number(digits[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === Number(digits[10]);
}

const LOGIN_HERO_COPY: Record<
  AppLanguage,
  {
    eyebrow: string;
    headline: string;
    subtext: string;
    portalContext: string;
    pillars: { title: string; desc: string }[];
    footerLine: string;
    gestorUserLabel: string;
    gestorUserPlaceholder: string;
    portalUserLabel: string;
    portalUserPlaceholder: string;
    portalNotice: string;
  }
> = {
  pt: {
    eyebrow: 'Gestão Executiva de Canteiro · Portais Isolados',
    headline: 'Engenharia, custos e acompanhamento em um único padrão visual.',
    subtext:
      'Somente o Gestor possui cadastro por e-mail, celular, CPF e senha. Construtor, Cliente e Visitante acessam com o login e a senha fornecidos pelo Gestor.',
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
    footerLine: 'MaisObra · Controle Isolado por Empreendimento',
    gestorUserLabel: 'E-mail, Celular, CPF ou Usuário',
    gestorUserPlaceholder: 'seu@email.com, (11) 99999-9999 ou CPF',
    portalUserLabel: 'CPF / CNPJ cadastrado',
    portalUserPlaceholder: '000.000.000-00 ou 00.000.000/0000-00',
    portalNotice: 'Informe o código de 5 dígitos da obra, seu CPF ou CNPJ cadastrado e a senha criada pelo Gestor.',
  },
  en: {
    eyebrow: 'Executive Site Management · Isolated Portals',
    headline: 'Engineering, costs, and field tracking in one cohesive standard.',
    subtext:
      'Only the Manager registers with email, phone, CPF, and password. Builder, Client, and Visitor sign in strictly with the login and password assigned by the Manager.',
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
    footerLine: 'MaisObra · Project-Isolated Portals',
    gestorUserLabel: 'Email, Phone, CPF or Username',
    gestorUserPlaceholder: 'you@email.com, phone or CPF',
    portalUserLabel: 'Manager-assigned login',
    portalUserPlaceholder: 'Enter the login provided by the manager',
    portalNotice: 'Access uses strictly the login and password defined by this project Manager.',
  },
  es: {
    eyebrow: 'Gestión Ejecutiva de Obra · Portales Aislados',
    headline: 'Ingeniería, costos y seguimiento de campo en un solo estándar.',
    subtext:
      'Solo el Gestor se registra con correo, celular, CPF y contraseña. Constructor, Cliente y Visitante ingresan únicamente con el usuario y la contraseña definidos por el Gestor.',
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
    footerLine: 'MaisObra · Control Aislado por Obra',
    gestorUserLabel: 'Correo, Celular, CPF o Usuario',
    gestorUserPlaceholder: 'correo@empresa.com, celular o CPF',
    portalUserLabel: 'Usuario asignado por el Gestor',
    portalUserPlaceholder: 'Ingrese el usuario entregado por el gestor',
    portalNotice: 'Acceso exclusivo con el usuario y la contraseña elegidos por el Gestor de esta obra.',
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
      gestor: 'Acesso completo com e-mail, celular, CPF ou usuário e senha.',
      construtor: 'Entre com o código de 5 dígitos da obra, CPF/CNPJ e senha criados pelo Gestor.',
      cliente: 'Entre com o código de 5 dígitos da obra, CPF/CNPJ e senha criados pelo Gestor.',
      visitante: 'Entre com o código de 5 dígitos da obra, CPF/CNPJ e senha criados pelo Gestor.',
    },
  },
  en: {
    selectorLabel: 'Select your access profile',
    enterAsPrefix: 'Sign in as',
    descriptions: {
      gestor: 'Full access with email, phone, CPF, or username and password.',
      construtor: 'Use only the login and password assigned by the project Manager.',
      cliente: 'Use only the login and password assigned by the project Manager.',
      visitante: 'Use only the login and password assigned by the project Manager.',
    },
  },
  es: {
    selectorLabel: 'Seleccione su perfil de acceso',
    enterAsPrefix: 'Ingresar como',
    descriptions: {
      gestor: 'Acceso completo con correo, celular, CPF o usuario y contraseña.',
      construtor: 'Use solo el usuario y la contraseña proporcionados por el Gestor.',
      cliente: 'Use solo el usuario y la contraseña proporcionados por el Gestor.',
      visitante: 'Use solo el usuario y la contraseña proporcionados por el Gestor.',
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
    expectedRole?: UserRole,
    obraCode?: string
  ) => Promise<{ ok: boolean; error?: string; role?: UserRole; projectId?: string }>;
  onRegister?: (
    fullName: string,
    email: string,
    password: string,
    extra?: { telefone?: string; cpf?: string }
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  onLoginAnunciante?: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRegisterAnunciante?: (input: {
    nome: string;
    empresa?: string;
    email: string;
    telefone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOpenBugReport?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  language,
  themeMode = 'light',
  deviceType = 'desktop',
  orientation = 'landscape',
  viewportWidth = 1440,
  onToggleTheme,
  onChangeLanguage,
  onLogin,
  onRegister,
  onLoginAnunciante,
  onRegisterAnunciante,
  onOpenBugReport,
}) => {
  const copy = UI_COPY[language];
  const heroCopy = LOGIN_HERO_COPY[language];
  const roleLabels = ROLE_LABELS_I18N[language];
  const selectorCopy = ROLE_SELECTOR_COPY[language];

  const [portalMode, setPortalMode] = useState<'obra' | 'anunciante'>('obra');
  const [selectedRole, setSelectedRole] = useState<UserRole>('gestor');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [obraCode, setObraCode] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [heroSrc, setHeroSrc] = useState(HERO_ARCHITECTURE_IMAGE);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMsg('');
    setSuccessMsg('');
    if (role !== 'gestor') {
      if (mode === 'register') setMode('login');
      setIdentifier((prev) => (prev ? formatCpfCnpjBR(prev) : ''));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (portalMode === 'anunciante') {
      setLoading(true);
      try {
        if (mode === 'register' && onRegisterAnunciante) {
          const res = await onRegisterAnunciante({
            nome: fullName,
            empresa,
            email: identifier,
            telefone,
            password,
          });
          if (!res.ok) {
            setErrorMsg(res.error || 'Não foi possível criar a conta de anunciante.');
          }
        } else if (onLoginAnunciante) {
          const res = await onLoginAnunciante(identifier, password);
          if (!res.ok) {
            setErrorMsg(res.error || 'Falha ao entrar no Portal do Anunciante.');
          }
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register' && onRegister && selectedRole === 'gestor') {
      const phoneDigits = telefone.replace(/\D/g, '');
      if (phoneDigits.length < 10) {
        setErrorMsg('Informe um número de celular válido com DDD.');
        return;
      }
      if (!isValidCpfClient(cpf)) {
        setErrorMsg('Informe um CPF válido (11 dígitos).');
        return;
      }
    }

    if (mode === 'login' && selectedRole !== 'gestor') {
      if (normalizeObraCode(obraCode).length !== 5) {
        setErrorMsg('Informe o código da obra com 5 dígitos.');
        return;
      }
      if (!isValidCpfCnpjLength(identifier)) {
        setErrorMsg('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'register' && onRegister && selectedRole === 'gestor') {
        const res = await onRegister(fullName, identifier, password, {
          telefone: telefone.trim(),
          cpf: cpf.trim(),
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'Não foi possível criar a conta.');
        } else if (res.needsEmailConfirm) {
          setSuccessMsg(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro antes de entrar.'
          );
          setMode('login');
        }
      } else {
        const res = await onLogin(
          identifier,
          password,
          selectedRole,
          selectedRole !== 'gestor' ? normalizeObraCode(obraCode) : undefined
        );
        if (!res.ok) {
          setErrorMsg(res.error || 'Falha ao entrar.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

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
              ? 'max-w-[400px]'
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

          {portalMode === 'anunciante' ? (
            <>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('obra');
                    setMode('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar aos Portais da Obra
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-violet-700">
                  <Tag className="h-3 w-3" />
                  Portal Separado · Classificados
                </div>
                <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 text-balance">
                  {mode === 'register'
                    ? 'Criar Conta de Anunciante'
                    : 'Portal do Anunciante'}
                </h1>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Acesse exclusivamente os <strong>Classificados</strong> e a{' '}
                  <strong>Prévia de Demonstração do App</strong>. Sem vínculo ou acesso às obras de gestores.
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Já tenho conta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Criar conta
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {mode === 'register' && (
                  <>
                    <div>
                      <label
                        htmlFor="anunc-nome"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Nome Completo *
                      </label>
                      <input
                        id="anunc-nome"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Seu nome completo"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="anunc-empresa"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Empresa / Anunciante / Razão Social (opcional)
                      </label>
                      <input
                        id="anunc-empresa"
                        type="text"
                        value={empresa}
                        onChange={(e) => setEmpresa(e.target.value)}
                        placeholder="Ex: Construtora / Anunciante / Prestador"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-700 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="anunc-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {mode === 'register' ? 'E-mail *' : 'E-mail ou Celular *'}
                  </label>
                  <input
                    id="anunc-email"
                    type={mode === 'register' ? 'email' : 'text'}
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={
                      mode === 'register' ? 'contato@empresa.com.br' : 'E-mail ou WhatsApp cadastrado'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-700 focus:outline-none"
                  />
                </div>

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="anunc-phone"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      WhatsApp / Celular *
                    </label>
                    <input
                      id="anunc-phone"
                      type="tel"
                      required
                      value={telefone}
                      onChange={(e) => setTelefone(formatPhoneBR(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-700 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="anunc-pass"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Senha *
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="anunc-pass"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 6 : undefined}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-700 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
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

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-violet-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <span>
                    {loading
                      ? 'Aguarde...'
                      : mode === 'register'
                        ? 'Criar Conta e Entrar nos Classificados'
                        : 'Entrar no Portal do Anunciante'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 text-balance">
                  {mode === 'register' ? 'Criar Conta de Gestor' : copy.loginTitle}
                </h1>
                <p className="text-sm text-slate-500 leading-relaxed">
                  {mode === 'register'
                    ? 'Cadastro exclusivo do Gestor com e-mail, celular, CPF e senha'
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
                {mode === 'register' && selectedRole === 'gestor' && (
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

                {mode === 'login' && selectedRole !== 'gestor' && (
                  <div>
                    <label
                      htmlFor="login-obra-code"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Código da Obra (5 dígitos) *
                    </label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-obra-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        required
                        value={obraCode}
                        onChange={(e) => {
                          setObraCode(normalizeObraCode(e.target.value));
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="Ex: 48291"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 font-mono text-sm font-semibold tracking-[0.25em] text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-user"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {mode === 'register'
                      ? 'E-mail'
                      : selectedRole === 'gestor'
                        ? heroCopy.gestorUserLabel
                        : `${heroCopy.portalUserLabel} *`}
                  </label>
                  <div className="relative">
                    {selectedRole !== 'gestor' && mode === 'login' ? (
                      <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    ) : (
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    )}
                    <input
                      id="login-user"
                      type={mode === 'register' ? 'email' : 'text'}
                      inputMode={mode === 'login' && selectedRole !== 'gestor' ? 'numeric' : undefined}
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setIdentifier(
                          mode === 'login' && selectedRole !== 'gestor'
                            ? formatCpfCnpjBR(raw)
                            : raw
                        );
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder={
                        mode === 'register'
                          ? 'nome@empresa.com.br'
                          : selectedRole === 'gestor'
                            ? heroCopy.gestorUserPlaceholder
                            : heroCopy.portalUserPlaceholder
                      }
                      className={`w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none ${
                        mode === 'login' && selectedRole !== 'gestor' ? 'tabular-nums' : ''
                      }`}
                    />
                  </div>
                </div>

                {mode === 'register' && selectedRole === 'gestor' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="login-phone"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Celular (WhatsApp)
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="login-phone"
                          type="tel"
                          required
                          value={telefone}
                          onChange={(e) => {
                            setTelefone(formatPhoneBR(e.target.value));
                            if (errorMsg) setErrorMsg('');
                          }}
                          placeholder="(11) 99999-9999"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3 py-3 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="login-cpf"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        CPF
                      </label>
                      <div className="relative">
                        <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="login-cpf"
                          type="text"
                          inputMode="numeric"
                          required
                          value={cpf}
                          onChange={(e) => {
                            setCpf(formatCpfBR(e.target.value));
                            if (errorMsg) setErrorMsg('');
                          }}
                          placeholder="000.000.000-00"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3 py-3 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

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

                {selectedRole !== 'gestor' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      {heroCopy.portalNotice}
                    </p>
                  </div>
                )}
              </form>

              {/* Dedicated Separated Card for Portal do Anunciante (Classificados) */}
              {(onLoginAnunciante || onRegisterAnunciante) && (
                <div className="mt-6 rounded-xl border border-violet-200 bg-violet-50/60 p-4 flex flex-col items-center justify-center gap-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-sm font-bold text-violet-950">
                    <Tag className="h-4 w-4 text-violet-700 shrink-0" />
                    Portal do Anunciante (Classificados)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalMode('anunciante');
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="inline-flex w-full sm:w-auto sm:min-w-[240px] items-center justify-center gap-2 rounded-xl bg-violet-700 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-800 shadow-xs whitespace-nowrap shrink-0 transition-colors"
                  >
                    Acessar Portal
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Quiet Footer */}
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
          <span>{heroCopy.footerLine}</span>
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
        </footer>
      </section>
    </div>
  );
};
