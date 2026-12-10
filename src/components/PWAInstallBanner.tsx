import React, { useState } from 'react';
import { Download, PlusSquare, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, canShowInstallUI, promptInstall } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (!canShowInstallUI || isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Instalar Aplicativo</span>
        </button>
      ) : variant === 'card' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>Instalar MaisObra no dispositivo</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Instalar aplicativo MaisObra"
          aria-label="Instalar aplicativo MaisObra"
          className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 shadow-xs transition-colors"
        >
          <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0" />
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      )}

      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosGuideOpen(false);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="ios-install-title" className="text-base font-bold text-slate-900">
                  Instalar MaisObra no iPhone / iPad
                </h3>
                <p className="text-xs text-slate-500">
                  Acesso em tela cheia direto da sua Tela de Início
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Fechar instruções de instalação"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-sm text-slate-700">
              <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-700 font-mono text-xs font-bold text-white">
                  1
                </span>
                <p className="text-xs leading-relaxed">
                  Abra este endereço no navegador <strong>Safari</strong> e toque no botão{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Share className="inline h-3.5 w-3.5 text-blue-700" /> Compartilhar
                  </span>{' '}
                  na barra do navegador.
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-700 font-mono text-xs font-bold text-white">
                  2
                </span>
                <p className="text-xs leading-relaxed">
                  Role as opções e toque em{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <PlusSquare className="inline h-3.5 w-3.5 text-blue-700" /> Adicionar à Tela de Início
                  </span>
                  .
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-700 font-mono text-xs font-bold text-white">
                  3
                </span>
                <p className="text-xs leading-relaxed">
                  Confirme tocando em <strong>Adicionar</strong> para abrir o MaisObra em modo aplicativo.
                </p>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(false)}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const online = useOnlineStatus();

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <span>
        Sem conexão com a internet. Recursos de rede e sincronização em nuvem serão retomados quando a conexão voltar.
      </span>
    </div>
  );
};
