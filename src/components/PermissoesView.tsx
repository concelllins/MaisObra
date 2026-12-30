import React, { useState } from 'react';
import { Bell, Check, Lock, RotateCcw, Shield, Smartphone, UserCheck } from 'lucide-react';
import {
  ObraProject,
  PermissionKey,
  PushPreferences,
  RolePermissions,
  UserRole,
} from '../types';

interface PermissoesViewProps {
  project: ObraProject;
  activeRole: UserRole;
  permissions: RolePermissions;
  onTogglePermission: (role: UserRole, perm: PermissionKey) => void;
  onToggleGestorOnlyDiario: (enabled: boolean) => void;
  onResetPermissions: () => void;
  onUpdatePushPrefs: (patch: Partial<PushPreferences>) => void;
  onTestPush: (title: string, body: string) => void;
  embedded?: boolean;
}

const PERMISSION_LABELS: { key: PermissionKey; label: string; desc: string }[] = [
  { key: 'verDashboard', label: 'Visualizar Painel Geral', desc: 'KPIs e resumo de avanço' },
  { key: 'verCronograma', label: 'Ver Cronograma', desc: 'Linha do tempo e prazos das etapas' },
  { key: 'editarEtapas', label: 'Editar Etapas & Metragens', desc: 'Criar etapas e apontar m² executados' },
  { key: 'verFinanceiro', label: 'Visualizar Financeiro', desc: 'Custos, orçamento e gráficos de desempenho' },
  { key: 'lancarFinanceiro', label: 'Lançar Despesas & Medições', desc: 'Inserir e alterar lançamentos financeiros' },
  { key: 'verCompras', label: 'Ver Relatórios de Compras', desc: 'Pedidos, notas fiscais e cotações' },
  { key: 'gerenciarFornecedores', label: 'Gerenciar Fornecedores', desc: 'Cadastrar e contatar fornecedores' },
  {
    key: 'gerenciarEstoque',
    label: 'Movimentar Estoque',
    desc: 'Cadastrar materiais e registrar entradas (Construtor consome apenas pelo Diário se autorizado)',
  },
  {
    key: 'registrarDiario',
    label: 'Registrar Diário de Obra',
    desc: 'Lançar novos RDOs e dar baixa de estoque pelo diário (alteração e exclusão exclusivas do Gestor)',
  },
  { key: 'registrarPerdas', label: 'Registrar Perdas & Retrabalhos', desc: 'Apontar desperdícios e ações corretivas' },
  { key: 'verFotos', label: 'Ver Relatórios Fotográficos', desc: 'Acessar galeria e imprimir relatórios' },
  { key: 'enviarRelatorios', label: 'Enviar Relatórios & Fotos', desc: 'Fazer upload e disparar entregas automáticas' },
  { key: 'assinarDocumentos', label: 'Assinatura Digital', desc: 'Assinar medições e termos de entrega' },
  {
    key: 'gerenciarEquipe',
    label: 'Funcionários & Prestadores',
    desc: 'Cadastrar equipe, modalidades (contratado/diarista/empreita), horários e faltas',
  },
  {
    key: 'verClassificados',
    label: 'Classificados',
    desc: 'Visualizar anúncios e serviços publicados nos Classificados',
  },
  {
    key: 'editarOrcamentos',
    label: 'Editar Orçamentos & Propostas',
    desc: 'Autoriza o Construtor a editar, incluir ou excluir orçamentos e propostas',
  },
  { key: 'gerenciarPermissoes', label: 'Gerenciar Portais & Permissões', desc: 'Alterar matriz de acesso por perfil' },
];

const ROLES: { id: UserRole; title: string; subtitle: string }[] = [
  {
    id: 'gestor',
    title: 'Portal do Gestor',
    subtitle: 'Engenheiro / Coordenador com visão completa, múltiplas obras e gestão de acessos',
  },
  {
    id: 'construtor',
    title: 'Portal do Construtor',
    subtitle: 'Mestre de Obras / Equipe de Campo vinculado à obra, focado em execução, RDO e estoque',
  },
  {
    id: 'cliente',
    title: 'Portal do Cliente',
    subtitle: 'Proprietário / Investidor vinculado à obra, focado em transparência, fotos e aprovações',
  },
  {
    id: 'visitante',
    title: 'Portal do Visitante',
    subtitle: 'Visão panorâmica de metragem/andamento e envio de propostas, orçamentos e fotos com CNPJ',
  },
];

export const PermissoesView: React.FC<PermissoesViewProps> = ({
  project,
  activeRole,
  permissions,
  onTogglePermission,
  onToggleGestorOnlyDiario,
  onResetPermissions,
  onUpdatePushPrefs,
  onTestPush,
  embedded = false,
}) => {
  const [pushStatusMsg, setPushStatusMsg] = useState('');
  const gestorOnlyDiario = project.apenasGestorEditaDiario !== false;

  const handleEnableBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushStatusMsg('Navegador atual não suporta notificações push nativas.');
      return;
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      onUpdatePushPrefs({ browserEnabled: true });
      setPushStatusMsg('Notificações Push ativadas neste dispositivo.');
      onTestPush(
        `MaisObra · ${project.nome}`,
        'Notificações push críticas ativadas para atualizações do projeto.'
      );
    } else {
      onUpdatePushPrefs({ browserEnabled: false });
      setPushStatusMsg('Permissão de notificação negada no navegador.');
    }
  };

  return (
    <div className="space-y-6">
      <div
        className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${
          embedded ? 'rounded-xl border border-slate-200 bg-white p-6' : ''
        }`}
      >
        <div className="flex items-start gap-2.5">
          {embedded && <Shield className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />}
          <div>
            {embedded ? (
              <h2 className="text-sm font-semibold text-slate-900">
                Portais de Acesso, Permissões &amp; Push
              </h2>
            ) : (
              <h1 className="text-xl font-bold text-slate-900">
                Portais de Acesso, Permissões &amp; Push
              </h1>
            )}
            <p className="text-xs text-slate-500">
              Cada perfil entra exclusivamente por seu próprio login e senha vinculados à obra. Configure abaixo o escopo de permissões e notificações críticas.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetPermissions}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restaurar Padrão
        </button>
      </div>

      {/* Isolated Portals Overview Cards */}
      <section id="sec-perm-portais" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 scroll-mt-20">
        {ROLES.map((role) => {
          const isCurrent = activeRole === role.id;
          return (
            <div
              key={role.id}
              className={`rounded-xl border p-5 text-left ${
                isCurrent
                  ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <UserCheck className={`h-4 w-4 ${isCurrent ? 'text-blue-700' : 'text-slate-400'}`} />
                  {role.title}
                </span>
                {isCurrent && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                    <Check className="h-3.5 w-3.5" /> Seu Acesso
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{role.subtitle}</p>
            </div>
          );
        })}
      </section>

      {/* Granular Permissions Matrix */}
      <section id="sec-perm-matriz" className="overflow-hidden rounded-xl border border-slate-200 bg-white scroll-mt-20">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Matriz de Permissões Personalizável por Perfil
            </h2>
          </div>
          <span className="text-xs text-slate-500">Alterações aplicadas em tempo real</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="px-6 py-3 font-semibold">Funcionalidade / Módulo</th>
                <th className="px-4 py-3 font-semibold text-center">Gestor</th>
                <th className="px-4 py-3 font-semibold text-center">Construtor</th>
                <th className="px-4 py-3 font-semibold text-center">Cliente</th>
                <th className="px-4 py-3 font-semibold text-center">Visitante</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_LABELS.map((item) => (
                <tr key={item.key} className="hover:bg-slate-50">
                  <td className="px-6 py-3">
                    <p className="font-medium text-slate-900">{item.label}</p>
                    <p className="text-[11px] text-slate-500">{item.desc}</p>
                  </td>
                  {(['gestor', 'construtor', 'cliente', 'visitante'] as UserRole[]).map((role) => {
                    const checked = permissions[role][item.key];
                    const locked = role === 'gestor' && item.key === 'gerenciarPermissoes';
                    return (
                      <td key={role} className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => onTogglePermission(role, item.key)}
                          aria-label={`${item.label} para ${role}`}
                          className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 disabled:opacity-50"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Apenas o Gestor pode alterar apontamentos do Diário de Obra
              </p>
              <p className="text-[11px] text-slate-500">
                Quando ativado, outros perfis com permissão de Diário podem registrar novos dias, mas somente o Gestor consegue editar ou excluir apontamentos já lançados na obra {project.nome}.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 shrink-0 self-start sm:self-auto">
            <input
              type="checkbox"
              checked={gestorOnlyDiario}
              disabled={activeRole !== 'gestor'}
              onChange={(e) => onToggleGestorOnlyDiario(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 disabled:opacity-50"
            />
            <span className="whitespace-nowrap">
              {gestorOnlyDiario ? 'Ativado (Somente Gestor)' : 'Desativado'}
            </span>
          </label>
        </div>
      </section>

      {/* Push Notifications Configuration */}
      <section id="sec-perm-push" className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 scroll-mt-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <Bell className="mt-0.5 h-5 w-5 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Notificações Push para Atualizações Críticas
              </h2>
              <p className="text-xs text-slate-500">
                Alertas automáticos na web e dispositivos móveis para a obra {project.nome}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleEnableBrowserPush}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Smartphone className="h-3.5 w-3.5" />
            {project.pushPreferences.browserEnabled
              ? 'Testar Push neste Dispositivo'
              : 'Ativar Push no Dispositivo'}
          </button>
        </div>

        {pushStatusMsg && (
          <p className="text-xs font-medium text-blue-700">{pushStatusMsg}</p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              { key: 'alertaEtapaAtrasada', label: 'Etapas com prazo vencido ou atraso' },
              { key: 'alertaEstoqueMinimo', label: 'Estoque abaixo do saldo mínimo' },
              { key: 'alertaDesvioFinanceiro', label: 'Desvio acima do orçamento previsto' },
              { key: 'alertaPerdaRetrabalho', label: 'Novas perdas ou retrabalhos em aberto' },
              { key: 'alertaAssinaturaPendente', label: 'Documentos aguardando assinatura digital' },
            ] as const
          ).map((pref) => (
            <label
              key={pref.key}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-xs text-slate-800 cursor-pointer hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={project.pushPreferences[pref.key]}
                onChange={(e) => onUpdatePushPrefs({ [pref.key]: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>{pref.label}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
