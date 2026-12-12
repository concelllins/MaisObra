import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headphones,
  MessageCircle,
  MessageSquare,
  Phone,
  Search,
  Send,
  Settings,
  Trash2,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ObraProject,
  OfflineChatCategoria,
  OfflineChatMensagemItem,
  SuporteMensagemItem,
  UserProfile,
  UserRole,
} from '../types';
import { buildWhatsAppUrl, formatDateTimeBR } from '../utils/format';

interface SuporteModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ObraProject;
  activeRole: UserRole;
  activeUserProfile: UserProfile;
  gestorProfile: UserProfile;
  offlineChatMessages: OfflineChatMensagemItem[];
  onAddSuporteMensagem: (
    msg: Omit<SuporteMensagemItem, 'id' | 'criadoEm'>
  ) => SuporteMensagemItem;
  onDeleteSuporteMensagem: (id: string) => void;
  onAddOfflineChatMensagem: (
    msg: Omit<OfflineChatMensagemItem, 'id' | 'criadoEm'>
  ) => OfflineChatMensagemItem;
  onDeleteOfflineChatMensagem: (id: string) => void;
  onClearOfflineChatMensagens: () => void;
  onUpdateGestorPhone: (telefone: string) => void;
  onOpenWhatsAppModal: (message?: string, phone?: string, label?: string) => void;
  onNavigateToConfigGestor: () => void;
}

const ROLE_DISPLAY: Record<UserRole, string> = {
  gestor: 'Gestor',
  construtor: 'Construtor',
  cliente: 'Cliente',
  visitante: 'Visitante',
};

const OFFLINE_CAT_LABEL: Record<OfflineChatCategoria, string> = {
  geral: 'Geral',
  obra: 'Andamento / Obra',
  material: 'Material / Estoque',
  urgente: 'Urgente',
  turno: 'Recado de Turno',
};

const GESTOR_ASSUNTOS = [
  'Dúvida Geral',
  'Cronograma / Obra',
  'Financeiro / Compras',
  'Acesso / Permissões',
  'Urgente',
];

export const SuporteModal: React.FC<SuporteModalProps> = ({
  isOpen,
  onClose,
  project,
  activeRole,
  activeUserProfile,
  gestorProfile,
  offlineChatMessages,
  onAddSuporteMensagem,
  onDeleteSuporteMensagem,
  onAddOfflineChatMensagem,
  onDeleteOfflineChatMensagem,
  onClearOfflineChatMensagens,
  onUpdateGestorPhone,
  onOpenWhatsAppModal,
  onNavigateToConfigGestor,
}) => {
  const [activeChannel, setActiveChannel] = useState<'gestor' | 'offline'>('gestor');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Gestor chat states
  const [gestorAssunto, setGestorAssunto] = useState('Dúvida Geral');
  const [gestorTexto, setGestorTexto] = useState('');
  const [editingGestorPhone, setEditingGestorPhone] = useState(false);
  const [quickPhoneInput, setQuickPhoneInput] = useState(gestorProfile.telefone || '');
  const [phoneSavedNotice, setPhoneSavedNotice] = useState(false);

  // Offline app chat states
  const [offlineSenderRole, setOfflineSenderRole] = useState<UserRole>(activeRole);
  const [offlineSenderName, setOfflineSenderName] = useState(
    activeUserProfile.nome || ROLE_DISPLAY[activeRole]
  );
  const [offlineCategoria, setOfflineCategoria] = useState<OfflineChatCategoria>('geral');
  const [offlineTexto, setOfflineTexto] = useState('');
  const [offlineSearch, setOfflineSearch] = useState('');
  const [offlineCatFilter, setOfflineCatFilter] = useState<'todas' | OfflineChatCategoria>('todas');
  const [confirmClearOffline, setConfirmClearOffline] = useState(false);
  const [copiedOffline, setCopiedOffline] = useState(false);

  const gestorListEndRef = useRef<HTMLDivElement | null>(null);
  const offlineListEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setQuickPhoneInput(gestorProfile.telefone || '');
      setOfflineSenderRole(activeRole);
      setOfflineSenderName(activeUserProfile.nome || ROLE_DISPLAY[activeRole]);
      setConfirmClearOffline(false);
      setPhoneSavedNotice(false);
    }
  }, [isOpen, gestorProfile.telefone, activeRole, activeUserProfile.nome]);

  const gestorMessages = useMemo(
    () => project.suporteMensagens || [],
    [project.suporteMensagens]
  );

  const filteredOfflineMessages = useMemo(() => {
    const q = offlineSearch.trim().toLowerCase();
    return offlineChatMessages.filter((m) => {
      if (offlineCatFilter !== 'todas' && m.categoria !== offlineCatFilter) return false;
      if (q) {
        const hay = `${m.autorNome} ${ROLE_DISPLAY[m.autorPerfil]} ${m.texto}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [offlineChatMessages, offlineSearch, offlineCatFilter]);

  useEffect(() => {
    if (!isOpen) return;
    if (activeChannel === 'gestor') {
      gestorListEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      offlineListEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, activeChannel, gestorMessages.length, filteredOfflineMessages.length]);

  if (!isOpen) return null;

  const gestorPhone = (gestorProfile.telefone || '').trim();
  const fallbackMestrePhone = (project.mestreWhatsapp || '').trim();
  const effectiveWhatsappPhone = gestorPhone || fallbackMestrePhone;
  const gestorDisplayName =
    gestorProfile.nome.trim() || project.responsavelTecnico.trim() || 'Gestor da Obra';

  const defaultWhatsAppMessage =
    `Olá *${gestorDisplayName}*, preciso de suporte na obra *${project.nome}* (${ROLE_DISPLAY[activeRole]}${
      activeUserProfile.nome ? ` - ${activeUserProfile.nome}` : ''
    }).`;

  const handleSaveQuickPhone = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateGestorPhone(quickPhoneInput);
    setEditingGestorPhone(false);
    setPhoneSavedNotice(true);
    window.setTimeout(() => setPhoneSavedNotice(false), 2500);
  };

  const handleSendToGestor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gestorTexto.trim()) return;
    onAddSuporteMensagem({
      autorNome: activeUserProfile.nome.trim() || ROLE_DISPLAY[activeRole],
      autorPerfil: activeRole,
      assunto: gestorAssunto,
      texto: gestorTexto.trim(),
    });
    setGestorTexto('');
  };

  const handleSendOffline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineTexto.trim()) return;
    onAddOfflineChatMensagem({
      autorNome: offlineSenderName.trim() || ROLE_DISPLAY[offlineSenderRole],
      autorPerfil: offlineSenderRole,
      categoria: offlineCategoria,
      texto: offlineTexto.trim(),
      offlineCriado: !isOnline,
    });
    setOfflineTexto('');
  };

  const handleSelectOfflineSenderRole = (role: UserRole) => {
    setOfflineSenderRole(role);
    if (role === activeRole && activeUserProfile.nome.trim()) {
      setOfflineSenderName(activeUserProfile.nome.trim());
    } else if (role === 'gestor') {
      setOfflineSenderName(gestorProfile.nome.trim() || 'Gestor');
    } else {
      const profName = project.projectProfiles?.[role]?.nome?.trim();
      setOfflineSenderName(profName || ROLE_DISPLAY[role]);
    }
  };

  const handleCopyOfflineTranscript = async () => {
    const transcript = offlineChatMessages
      .map(
        (m) =>
          `[${formatDateTimeBR(m.criadoEm)}] ${m.autorNome} (${ROLE_DISPLAY[m.autorPerfil]}) [${OFFLINE_CAT_LABEL[m.categoria]}]: ${m.texto}`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(transcript || 'Sem mensagens registradas.');
      setCopiedOffline(true);
      window.setTimeout(() => setCopiedOffline(false), 2000);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="suporte-modal-title"
    >
      <div className="flex h-[90vh] max-h-[780px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Headphones className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="suporte-modal-title" className="font-display text-base font-bold truncate">
                Chat / Suporte
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Fale com o Gestor, abra o WhatsApp cadastrado ou troque mensagens offline no app
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
            aria-label="Fechar suporte"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2-Channel Segmented Tab Switcher */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 shrink-0">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/75 p-1">
            <button
              type="button"
              onClick={() => setActiveChannel('gestor')}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                activeChannel === 'gestor'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">Chat com Gestor &amp; WhatsApp</span>
              {gestorMessages.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  ({gestorMessages.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveChannel('offline')}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                activeChannel === 'offline'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isOnline ? (
                <MessageSquare className="h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
              )}
              <span className="truncate">Chat Offline no App</span>
              {offlineChatMessages.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  ({offlineChatMessages.length})
                </span>
              )}
            </button>
          </div>
        </div>

        {/* CHANNEL 1: GESTOR WHATSAPP + DIRECT GESTOR CHAT */}
        {activeChannel === 'gestor' && (
          <div className="flex flex-1 min-h-0 flex-col">
            {/* Gestor Registered Info & WhatsApp Card */}
            <div className="border-b border-slate-200 bg-white px-5 py-4 space-y-3 shrink-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                    <span>Contato Direto do Gestor</span>
                    {gestorPhone ? (
                      <span className="text-emerald-700">· WhatsApp cadastrado</span>
                    ) : fallbackMestrePhone ? (
                      <span className="text-amber-700">· Usando WhatsApp da obra</span>
                    ) : (
                      <span className="text-slate-500">· Sem WhatsApp cadastrado</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {gestorDisplayName}
                    {gestorProfile.cargo ? (
                      <span className="font-normal text-slate-500">
                        {' '}
                        · {gestorProfile.cargo}
                      </span>
                    ) : null}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {effectiveWhatsappPhone || 'Nenhum telefone cadastrado'}
                    </span>
                    {gestorProfile.email && (
                      <span className="truncate text-slate-500">{gestorProfile.email}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {effectiveWhatsappPhone ? (
                    <a
                      href={buildWhatsAppUrl(effectiveWhatsappPhone, defaultWhatsAppMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shadow-xs transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                      WhatsApp do Gestor
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWhatsAppModal(
                        defaultWhatsAppMessage,
                        effectiveWhatsappPhone,
                        gestorDisplayName
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                    {effectiveWhatsappPhone ? 'Editar msg / WhatsApp' : 'Enviar via WhatsApp'}
                  </button>

                  {activeRole === 'gestor' && (
                    <button
                      type="button"
                      onClick={() => setEditingGestorPhone((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      {gestorPhone ? 'Alterar WhatsApp' : 'Cadastrar WhatsApp'}
                    </button>
                  )}
                </div>
              </div>

              {/* Inline quick WhatsApp registration for Gestor */}
              {activeRole === 'gestor' && editingGestorPhone && (
                <form
                  onSubmit={handleSaveQuickPhone}
                  className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3 sm:flex-row sm:items-center"
                >
                  <input
                    type="tel"
                    value={quickPhoneInput}
                    onChange={(e) => setQuickPhoneInput(e.target.value)}
                    placeholder="WhatsApp do Gestor com DDD — Ex: (11) 99999-9999"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Salvar WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateToConfigGestor();
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Abrir Configurações
                    </button>
                  </div>
                </form>
              )}

              {phoneSavedNotice && (
                <p className="text-xs font-semibold text-emerald-700">
                  WhatsApp do Gestor salvo com sucesso no cadastro!
                </p>
              )}
            </div>

            {/* Chat Messages List for Gestor */}
            <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/60 px-5 py-4 space-y-3">
              {gestorMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-8 space-y-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    Nenhuma mensagem no chat com o Gestor ainda
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm">
                    Envie uma mensagem abaixo para o Gestor da obra ({project.nome}) ou acione diretamente pelo WhatsApp cadastrado acima.
                  </p>
                </div>
              ) : (
                gestorMessages.map((msg) => {
                  const isOwn = msg.autorPerfil === activeRole;
                  const canDelete = activeRole === 'gestor' || isOwn;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                          isOwn
                            ? 'bg-blue-700 text-white rounded-br-sm'
                            : 'border border-slate-200 bg-white text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={`text-[11px] font-bold ${
                              isOwn ? 'text-blue-100' : 'text-slate-700'
                            }`}
                          >
                            {msg.autorNome} · {ROLE_DISPLAY[msg.autorPerfil]}
                            {msg.assunto ? ` · ${msg.assunto}` : ''}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteSuporteMensagem(msg.id)}
                              className={`rounded p-0.5 transition-colors ${
                                isOwn
                                  ? 'text-blue-200 hover:text-white'
                                  : 'text-slate-400 hover:text-red-600'
                              }`}
                              title="Excluir mensagem"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                          {msg.texto}
                        </p>
                        <p
                          className={`font-mono text-[10px] tabular-nums ${
                            isOwn ? 'text-blue-200' : 'text-slate-400'
                          }`}
                        >
                          {formatDateTimeBR(msg.criadoEm)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={gestorListEndRef} />
            </div>

            {/* Compose Form for Gestor Chat */}
            <form
              onSubmit={handleSendToGestor}
              className="border-t border-slate-200 bg-white p-4 space-y-2.5 shrink-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Assunto:</span>
                {GESTOR_ASSUNTOS.map((ass) => (
                  <button
                    key={ass}
                    type="button"
                    onClick={() => setGestorAssunto(ass)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      gestorAssunto === ass
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {ass}
                  </button>
                ))}
              </div>
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={gestorTexto}
                  onChange={(e) => setGestorTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendToGestor(e);
                    }
                  }}
                  placeholder={
                    activeRole === 'gestor'
                      ? 'Escreva uma resposta ou orientação para a equipe / cliente...'
                      : 'Escreva sua mensagem para o Gestor da obra...'
                  }
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!gestorTexto.trim()}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {activeRole === 'gestor' ? 'Enviar Resposta' : 'Enviar ao Gestor'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* CHANNEL 2: OFFLINE IN-APP CHAT */}
        {activeChannel === 'offline' && (
          <div className="flex flex-1 min-h-0 flex-col">
            {/* Offline Mode Info + Filters Toolbar */}
            <div className="border-b border-slate-200 bg-white px-5 py-3.5 space-y-3 shrink-0">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs">
                  {isOnline ? (
                    <Wifi className="h-4 w-4 text-emerald-700 shrink-0" />
                  ) : (
                    <WifiOff className="h-4 w-4 text-amber-600 shrink-0" />
                  )}
                  <div>
                    <span className="font-bold text-slate-900">
                      Chat Offline dentro do App
                    </span>
                    <span className="text-slate-500">
                      {' '}
                      · Troca de mensagens salva localmente no aparelho (não depende de internet)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyOfflineTranscript}
                    disabled={offlineChatMessages.length === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    {copiedOffline ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedOffline ? 'Copiado' : 'Copiar Histórico'}
                  </button>

                  {offlineChatMessages.length > 0 &&
                    (confirmClearOffline ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClearOfflineChatMensagens();
                            setConfirmClearOffline(false);
                          }}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearOffline(false)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-600"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearOffline(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Limpar
                      </button>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="relative sm:col-span-7">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={offlineSearch}
                    onChange={(e) => setOfflineSearch(e.target.value)}
                    placeholder="Buscar nas mensagens offline..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-5">
                  <select
                    value={offlineCatFilter}
                    onChange={(e) =>
                      setOfflineCatFilter(e.target.value as 'todas' | OfflineChatCategoria)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="todas">Todas as categorias ({offlineChatMessages.length})</option>
                    {(['geral', 'obra', 'material', 'turno', 'urgente'] as OfflineChatCategoria[]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {OFFLINE_CAT_LABEL[cat]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>
            </div>

            {/* Offline Messages Thread */}
            <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/60 px-5 py-4 space-y-3">
              {filteredOfflineMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-8 space-y-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {offlineChatMessages.length === 0
                      ? 'Chat offline pronto para mensagens no aparelho'
                      : 'Nenhuma mensagem encontrada para este filtro'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md">
                    Ideal para recados de turno no canteiro, solicitações rápidas entre perfis neste dispositivo e anotações sem sinal de internet.
                  </p>
                </div>
              ) : (
                filteredOfflineMessages.map((msg) => {
                  const isOwnSender = msg.autorPerfil === offlineSenderRole;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOwnSender ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                          isOwnSender
                            ? 'bg-slate-900 text-white rounded-br-sm'
                            : 'border border-slate-200 bg-white text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={`text-[11px] font-bold ${
                              isOwnSender ? 'text-slate-200' : 'text-slate-700'
                            }`}
                          >
                            {msg.autorNome} · {ROLE_DISPLAY[msg.autorPerfil]} ·{' '}
                            {OFFLINE_CAT_LABEL[msg.categoria]}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteOfflineChatMensagem(msg.id)}
                            className={`rounded p-0.5 transition-colors ${
                              isOwnSender
                                ? 'text-slate-400 hover:text-white'
                                : 'text-slate-400 hover:text-red-600'
                            }`}
                            title="Apagar mensagem"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                          {msg.texto}
                        </p>
                        <p
                          className={`font-mono text-[10px] tabular-nums ${
                            isOwnSender ? 'text-slate-400' : 'text-slate-400'
                          }`}
                        >
                          {formatDateTimeBR(msg.criadoEm)}
                          {msg.offlineCriado ? ' · Enviada offline' : ' · Salva no app'}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={offlineListEndRef} />
            </div>

            {/* Offline Compose Form with Sender Switcher */}
            <form
              onSubmit={handleSendOffline}
              className="border-t border-slate-200 bg-white p-4 space-y-2.5 shrink-0"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Perfil remetente (aparelho)
                  </label>
                  <select
                    value={offlineSenderRole}
                    onChange={(e) => handleSelectOfflineSenderRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="gestor">Gestor</option>
                    <option value="construtor">Construtor / Mestre</option>
                    <option value="cliente">Cliente</option>
                    <option value="visitante">Visitante</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Nome do remetente
                  </label>
                  <input
                    type="text"
                    value={offlineSenderName}
                    onChange={(e) => setOfflineSenderName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Categoria do recado
                  </label>
                  <select
                    value={offlineCategoria}
                    onChange={(e) =>
                      setOfflineCategoria(e.target.value as OfflineChatCategoria)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                  >
                    {(['geral', 'obra', 'material', 'turno', 'urgente'] as OfflineChatCategoria[]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {OFFLINE_CAT_LABEL[cat]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={offlineTexto}
                  onChange={(e) => setOfflineTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendOffline(e);
                    }
                  }}
                  placeholder="Escreva uma mensagem offline dentro do app..."
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!offlineTexto.trim()}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Enviar Offline</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
