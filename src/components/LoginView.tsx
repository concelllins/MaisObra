import React, { useState } from 'react';
import { Eye, EyeOff, Globe, Lock, ShieldCheck, User } from 'lucide-react';
import { AppLanguage, AuthAccount, ObraProject, UserRole } from '../types';
import { COVER_IMAGE_URL } from '../store/useObraStore';
import { ROLE_LABELS_I18N, UI_COPY } from '../utils/i18n';

interface LoginViewProps {
  projectName: string;
  projects: ObraProject[];
  gestorAccount: AuthAccount;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onLogin: (
    identifier: string,
    password: string
  ) => { ok: boolean; error?: string; role?: UserRole; projectId?: string };
}

export const LoginView: React.FC<LoginViewProps> = ({
  projectName,
  projects,
  gestorAccount,
  language,
  onChangeLanguage,
  onLogin,
}) => {
  const copy = UI_COPY[language];
  const roleLabels = ROLE_LABELS_I18N[language];

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showInitialHints, setShowInitialHints] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLogin(identifier, password);
    if (!res.ok) {
      setErrorMsg(res.error || 'Falha ao entrar.');
    } else {
      setErrorMsg('');
    }
  };

  // Show only initial factory-default accounts (password === '123' & active)
  // for onboarding. Once a password is changed or configured by the Gestor, it stays private.
  const firstProject = projects[0];
  const defaultHints: { role: UserRole; label: string; username: string; password: string }[] = [];
  if (gestorAccount.ativo && gestorAccount.password === '123') {
    defaultHints.push({
      role: 'gestor',
      label: roleLabels.gestor,
      username: gestorAccount.username,
      password: gestorAccount.password,
    });
  }
  if (firstProject) {
    (['construtor', 'cliente'] as const).forEach((r) => {
      const acc = firstProject.projectAccounts?.[r];
      if (acc && acc.ativo && acc.password === '123') {
        defaultHints.push({
          role: r,
          label: `${roleLabels[r]} (${firstProject.nome})`,
          username: acc.username,
          password: acc.password,
        });
      }
    });
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">
            MaisObra
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium text-slate-500 truncate max-w-[220px]">
            {projectName}
          </span>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <Globe className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
          {(['pt', 'en', 'es'] as AppLanguage[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onChangeLanguage(l)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold uppercase transition-colors ${
                language === l
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Main Login Card */}
      <div className="mx-auto my-8 grid w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:grid-cols-12">
        {/* Left Architectural Visual */}
        <div className="relative hidden lg:block lg:col-span-6 bg-slate-900">
          <img
            src={COVER_IMAGE_URL}
            alt="MaisObra Gestão de Obras"
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-slate-900/20" />
          <div className="absolute bottom-8 left-8 right-8 text-white space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-blue-300">
              MaisObra SaaS
            </p>
            <h2 className="font-display text-2xl font-bold leading-snug">
              Acessos individuais por obra para Gestor, Construtor, Cliente e Visitante.
            </h2>
            <p className="text-xs text-slate-300">
              Entre com seu usuário e senha vinculados à sua obra ou portal autorizado.
            </p>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="p-6 sm:p-10 lg:col-span-6 flex flex-col justify-center space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">{copy.loginTitle}</h1>
            <p className="mt-1 text-xs text-slate-500">{copy.loginSubtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-user"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                {copy.loginUserLabel}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Digite seu usuário ou e-mail"
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-pass"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                {copy.loginPassLabel}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-pass"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-10 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
            >
              {copy.loginSubmitBtn}
            </button>
          </form>

          {defaultHints.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowInitialHints((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
                {showInitialHints
                  ? 'Ocultar acessos iniciais'
                  : 'Ver acessos iniciais padrão (altere em Configurações)'}
              </button>

              {showInitialHints && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {defaultHints.map((hint) => (
                    <button
                      key={`${hint.role}_${hint.username}`}
                      type="button"
                      onClick={() => {
                        setIdentifier(hint.username);
                        setPassword(hint.password);
                        setErrorMsg('');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 transition-colors"
                    >
                      <p className="text-xs font-semibold text-slate-900 truncate">{hint.label}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {hint.username} / {hint.password}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        MaisObra · Portais Isolados por Obra
      </p>
    </div>
  );
};
