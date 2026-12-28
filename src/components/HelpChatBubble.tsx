import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { AppLanguage, TabId, UserRole } from '../types';

export interface HelpNavigationTarget {
  label: string;
  tab: TabId;
  sectionId?: string;
  hub?: 'geral' | 'financeiro' | 'viabilidade' | 'resumo';
}

interface HelpMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: HelpNavigationTarget[];
  isError?: boolean;
  retryPrompt?: string;
}

interface HelpChatBubbleProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  activeRole: UserRole;
  activeTab: TabId | 'login';
  activeTabLabel: string;
  projectName?: string;
  language: AppLanguage;
  availableTabs: TabId[];
  onNavigate?: (target: HelpNavigationTarget) => void;
  mobileBottomOffset?: boolean;
}

function getStarterQuestions(isLoggedIn: boolean, role: UserRole): string[] {
  if (!isLoggedIn) {
    return [
      'Como entro com o código de 5 dígitos?',
      'Como funciona o login por CPF/CNPJ?',
      'Quem pode criar conta de gestor?',
    ];
  }
  if (role === 'gestor') {
    return [
      'Onde cadastro acesso de cliente ou visitante?',
      'Onde encontro o código de 5 dígitos da obra?',
      'Como altero tema, cores e fontes?',
      'Onde vejo o financeiro e os custos?',
    ];
  }
  if (role === 'construtor') {
    return [
      'Como edito uma etapa do cronograma?',
      'Onde registro diário e faltas da equipe?',
      'Onde acompanho estoque e requisições?',
    ];
  }
  if (role === 'cliente') {
    return [
      'Onde acompanho o avanço físico da obra?',
      'Onde vejo o financeiro e recebimentos?',
      'Onde assino documentos ou propostas?',
    ];
  }
  return [
    'Onde envio minha proposta ou fotos?',
    'O que posso ver nos Classificados?',
    'Onde mudo tema ou idioma?',
  ];
}

function buildWelcomeText(isLoggedIn: boolean, activeTabLabel: string): string {
  if (!isLoggedIn) {
    return 'Olá! Posso tirar dúvidas sobre como acessar o MaisObra, o código da obra de 5 dígitos, perfis e funções do aplicativo.';
  }
  return `Olá! Você está em "${activeTabLabel}". Pergunte qualquer dúvida sobre o MaisObra ou me diga o que procura que eu levo você direto até a função.`;
}

export const HelpChatBubble: React.FC<HelpChatBubbleProps> = ({
  isOpen,
  onClose,
  isLoggedIn,
  activeRole,
  activeTab,
  activeTabLabel,
  projectName,
  language,
  availableTabs,
  onNavigate,
  mobileBottomOffset = false,
}) => {
  const [messages, setMessages] = useState<HelpMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const starters = useMemo(
    () => getStarterQuestions(isLoggedIn, activeRole),
    [isLoggedIn, activeRole]
  );

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  if (!isOpen) return null;

  const sendQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    const userMsg: HelpMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages
      .filter((m) => !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/help/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          context: {
            isLoggedIn,
            activeRole,
            activeTab,
            activeTabLabel,
            projectName,
            language,
            availableTabs,
          },
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        answer?: string;
        suggestions?: HelpNavigationTarget[];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text:
              data.error ||
              'Não foi possível obter resposta agora. Tente novamente em instantes.',
            isError: true,
            retryPrompt: trimmed,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.answer!,
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.',
          isError: true,
          retryPrompt: trimmed,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleReset = () => {
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  return (
    <div
      className={`fixed right-3 left-3 sm:left-auto sm:right-4 z-[60] sm:w-[375px] max-w-full flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden ${
        mobileBottomOffset ? 'bottom-20 sm:bottom-4' : 'bottom-4'
      }`}
      style={{ maxHeight: 'min(74vh, 560px)' }}
      role="dialog"
      aria-label="Chat de Ajuda MaisObra"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
            <HelpCircle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate">
              Ajuda MaisObra
            </p>
            <p className="text-[11px] text-slate-300 leading-tight truncate">
              Tire dúvidas e localize funções
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              title="Limpar conversa"
              aria-label="Limpar conversa"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Desativar ajuda"
            aria-label="Desativar ajuda"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50 px-3.5 py-3 space-y-3">
        {/* Welcome bubble */}
        <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed shadow-xs">
          {buildWelcomeText(isLoggedIn, activeTabLabel)}
        </div>

        {/* Starter questions */}
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {starters.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendQuestion(q)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Chat history */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-xs ${
                msg.role === 'user'
                  ? 'rounded-tr-sm bg-slate-900 text-white'
                  : msg.isError
                    ? 'rounded-tl-sm border border-red-200 bg-red-50 text-red-800'
                    : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
              }`}
            >
              {msg.text}
            </div>

            {/* Retry button on error */}
            {msg.isError && msg.retryPrompt && (
              <button
                type="button"
                onClick={() => void sendQuestion(msg.retryPrompt!)}
                className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Tentar novamente
              </button>
            )}

            {/* Navigation shortcuts */}
            {msg.role === 'assistant' &&
              msg.suggestions &&
              msg.suggestions.length > 0 &&
              onNavigate && (
                <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                  {msg.suggestions.map((sug, idx) => (
                    <button
                      key={`${msg.id}_sug_${idx}`}
                      type="button"
                      onClick={() => onNavigate(sug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 hover:border-emerald-300 transition-colors"
                    >
                      <span>{sug.label}</span>
                      <ArrowRight className="h-3 w-3 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
          </div>
        ))}

        {/* Loading indicator */}
        {loading && (
          <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 w-fit shadow-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
            <span>Buscando resposta...</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte sobre uma função ou onde fica..."
          maxLength={1500}
          disabled={loading}
          className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Enviar dúvida"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
