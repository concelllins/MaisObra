import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  ClipboardCheck,
  Package,
  PackageCheck,
  Paperclip,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  EstoqueItem,
  ObraProject,
  RequisicaoItem,
  UnitMeasure,
  UserRole,
} from '../types';
import {
  buildDriveFileViewUrl,
  extractDriveFileId,
  isDrivePhotoRef,
  sanitizeDriveExternalUrl,
} from '../lib/googleDrive';
import { formatCurrency, formatDateBR, formatNumber } from '../utils/format';
import { NavSignal } from '../utils/navTopics';
import {
  ReceberRequisicaoModal,
  ReceiveRequisicaoPayload,
} from './ReceberRequisicaoModal';

interface EstoqueViewProps {
  project: ObraProject;
  activeRole?: UserRole;
  actorName?: string;
  canManage: boolean;
  navSignal?: NavSignal | null;
  onTopicSync?: (topicId: string) => void;
  onNavigateToRequisicoes?: () => void;
  onReceiveRequisicao?: (id: string, payload: ReceiveRequisicaoPayload) => void;
  onAddItem: (item: Omit<EstoqueItem, 'id' | 'movimentos'>) => void;
  onMoveItem: (
    itemId: string,
    tipo: 'entrada' | 'saida',
    quantidade: number,
    etapaId: string,
    observacao: string
  ) => void;
  onDeleteItem: (id: string) => void;
}

const UNITS: UnitMeasure[] = ['sc', 'un', 'm³', 'm²', 'm', 'kg', 'L'];

export const EstoqueView: React.FC<EstoqueViewProps> = ({
  project,
  activeRole = 'gestor',
  actorName = 'Usuário',
  canManage,
  navSignal,
  onTopicSync,
  onNavigateToRequisicoes,
  onReceiveRequisicao,
  onAddItem,
  onMoveItem,
  onDeleteItem,
}) => {
  const isConstrutor = activeRole === 'construtor';
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [stockFilter, setStockFilter] = useState<'todos' | 'critico' | 'pendentes'>('todos');
  const [receivingReq, setReceivingReq] = useState<RequisicaoItem | null>(null);
  const [moveModal, setMoveModal] = useState<{
    item: EstoqueItem;
    tipo: 'entrada' | 'saida';
  } | null>(null);

  const pendingRequisicoes = useMemo(
    () => (project.requisicoes || []).filter((r) => r.status === 'aprovada'),
    [project.requisicoes]
  );

  React.useEffect(() => {
    if (!navSignal || navSignal.type !== 'stock') return;
    if (
      navSignal.value === 'todos' ||
      navSignal.value === 'critico' ||
      navSignal.value === 'pendentes'
    ) {
      setStockFilter(navSignal.value);
    }
  }, [navSignal?.seq]);

  React.useEffect(() => {
    onTopicSync?.(`stock:${stockFilter}`);
  }, [stockFilter, onTopicSync]);

  // New item form
  const [material, setMaterial] = useState('');
  const [unidade, setUnidade] = useState<UnitMeasure>('sc');
  const [quantidadeAtual, setQuantidadeAtual] = useState('');
  const [estoqueMinimo, setEstoqueMinimo] = useState('');
  const [custoUnitario, setCustoUnitario] = useState('');

  // Move form
  const [moveQtd, setMoveQtd] = useState('');
  const [moveEtapaId, setMoveEtapaId] = useState('');
  const [moveObs, setMoveObs] = useState('');

  const summary = useMemo(() => {
    const totalValor = project.estoque.reduce(
      (acc, i) => acc + i.quantidadeAtual * i.custoUnitario,
      0
    );
    const criticos = project.estoque.filter((i) => i.quantidadeAtual <= i.estoqueMinimo).length;
    return { totalValor, criticos, totalItens: project.estoque.length };
  }, [project.estoque]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    onAddItem({
      material: material.trim(),
      unidade,
      quantidadeAtual: Math.max(0, Number(quantidadeAtual) || 0),
      estoqueMinimo: Math.max(0, Number(estoqueMinimo) || 0),
      custoUnitario: isConstrutor ? 0 : Math.max(0, Number(custoUnitario) || 0),
    });
    setMaterial('');
    setQuantidadeAtual('');
    setEstoqueMinimo('');
    setCustoUnitario('');
    setNewModalOpen(false);
  };

  const handleMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveModal) return;
    if (isConstrutor && moveModal.tipo === 'saida') return;
    const qty = Math.max(0, Number(moveQtd) || 0);
    if (qty <= 0) return;
    onMoveItem(moveModal.item.id, moveModal.tipo, qty, moveEtapaId, moveObs.trim());
    setMoveQtd('');
    setMoveObs('');
    setMoveModal(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Estoque de Canteiro</h1>
          <p className="text-xs text-slate-500">
            Saldo em tempo real, entradas de compras, baixas por etapa e alertas de estoque mínimo
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateToRequisicoes && (
              <button
                type="button"
                onClick={onNavigateToRequisicoes}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-blue-700" />
                Requisições
                {pendingRequisicoes.length > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                    {pendingRequisicoes.length}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Material
            </button>
          </div>
        )}
      </div>

      {isConstrutor && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
          Você pode dar entrada de materiais que chegarem na obra e consultar saldos sem valores. O consumo (baixa) de estoque é feito exclusivamente pelo <strong>Diário de Obra</strong> quando autorizado pelo Gestor.
        </div>
      )}

      {/* Summary Strip */}
      <section className={`grid grid-cols-2 gap-4 ${isConstrutor ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Itens Cadastrados</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.totalItens}
          </p>
        </div>
        {!isConstrutor && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <span className="text-xs text-slate-500">Valor Imobilizado</span>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCurrency(summary.totalValor)}
            </p>
          </div>
        )}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs text-slate-500">Abaixo do Mínimo</span>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.criticos > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {summary.criticos}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setStockFilter((prev) => (prev === 'pendentes' ? 'todos' : 'pendentes'))
          }
          className={`rounded-xl border p-5 text-left transition-colors ${
            stockFilter === 'pendentes'
              ? 'border-amber-400 bg-amber-50/70'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="text-xs text-slate-500">Requisições Pendentes</span>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              pendingRequisicoes.length > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {pendingRequisicoes.length}
          </p>
        </button>
      </section>

      {/* Pending Approved Requisitions awaiting receipt */}
      {pendingRequisicoes.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-amber-700" />
              <h2 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                Requisições Aprovadas Pendentes de Recebimento ({pendingRequisicoes.length})
              </h2>
            </div>
            <span className="text-[11px] text-amber-800">
              Ao chegar o material, dê entrada abaixo anexando a Nota Fiscal ou Romaneio.
            </span>
          </div>
          <div className="divide-y divide-amber-100">
            {pendingRequisicoes.map((req) => (
              <div
                key={req.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between bg-white/80"
              >
                <div className="min-w-0 space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-700">{req.numero}</span>
                    <span className="font-semibold text-slate-900">{req.material}</span>
                    <span className="font-mono font-semibold text-blue-700 tabular-nums">
                      {formatNumber(req.quantidade)} {req.unidade}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Destino: <strong className="text-slate-800">{req.destino || 'Geral da Obra'}</strong>
                    {(req.fornecedorAprovado || req.fornecedorSugerido) && (
                      <> · Fornecedor: {req.fornecedorAprovado || req.fornecedorSugerido}</>
                    )}
                    {!isConstrutor && typeof req.precoTotalPago === 'number' && (
                      <> · Preço pago: {formatCurrency(req.precoTotalPago)}</>
                    )}
                    {req.aprovadoEm && <> · Aprovada em {formatDateBR(req.aprovadoEm)}</>}
                  </p>
                </div>

                {canManage && onReceiveRequisicao && (
                  <button
                    type="button"
                    onClick={() => setReceivingReq(req)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Dar Entrada + NF/Romaneio
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {stockFilter === 'pendentes' && pendingRequisicoes.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-xs text-slate-500">
          Nenhuma requisição aprovada aguardando recebimento no estoque no momento.
        </div>
      )}

      {project.estoque.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
          <Package className="h-10 w-10 text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-900">Estoque vazio</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Cadastre os materiais recebidos na obra (cimento, areia, aço, revestimentos) com saldo atual e mínimo para controle de baixas.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar Primeiro Material
            </button>
          )}
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold text-right">Saldo Atual</th>
                  <th className="px-4 py-3 font-semibold text-right">Mínimo</th>
                  {!isConstrutor && (
                    <>
                      <th className="px-4 py-3 font-semibold text-right">Custo Unit.</th>
                      <th className="px-4 py-3 font-semibold text-right">Valor em Estoque</th>
                    </>
                  )}
                  <th className="px-4 py-3 font-semibold">Situação</th>
                  {canManage && <th className="px-4 py-3 font-semibold text-right">Movimentar</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {project.estoque
                  .filter((i) =>
                    stockFilter === 'critico' ? i.quantidadeAtual <= i.estoqueMinimo : true
                  )
                  .map((item) => {
                  const isLow = item.quantidadeAtual <= item.estoqueMinimo;
                  const lastMove = item.movimentos[0];
                  const lastMoveDriveId = lastMove?.anexoUrl
                    ? extractDriveFileId(lastMove.anexoUrl)
                    : null;
                  const safeLastMoveHref = lastMoveDriveId
                    ? sanitizeDriveExternalUrl(buildDriveFileViewUrl(lastMoveDriveId))
                    : null;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{item.material}</p>
                        {lastMove && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>
                              Última mov.: {lastMove.tipo === 'entrada' ? '+' : '-'}
                              {formatNumber(lastMove.quantidade)} {item.unidade} em{' '}
                              {formatDateBR(lastMove.data)}
                            </span>
                            {lastMove.requisicaoNumero && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                                {lastMove.requisicaoNumero}
                              </span>
                            )}
                            {lastMove.anexoUrl && (
                              isDrivePhotoRef(lastMove.anexoUrl) && safeLastMoveHref ? (
                                <a
                                  href={safeLastMoveHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-700 hover:underline"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {lastMove.anexoNome || 'NF/Romaneio'}
                                </a>
                              ) : (
                                <a
                                  href={lastMove.anexoUrl}
                                  download={lastMove.anexoNome || 'comprovante'}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-700 hover:underline"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {lastMove.anexoNome || 'NF/Romaneio'}
                                </a>
                              )
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatNumber(item.quantidadeAtual)} {item.unidade}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {formatNumber(item.estoqueMinimo)} {item.unidade}
                      </td>
                      {!isConstrutor && (
                        <>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                            {formatCurrency(item.custoUnitario)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrency(item.quantidadeAtual * item.custoUnitario)}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Reposição necessária
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-700">Normal</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setMoveModal({ item, tipo: 'entrada' })}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                              Entrada
                            </button>
                            {!isConstrutor && (
                              <button
                                type="button"
                                onClick={() => setMoveModal({ item, tipo: 'saida' })}
                                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <ArrowDownCircle className="h-3.5 w-3.5" />
                                Saída
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Remover material"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* New Material Modal */}
      {newModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Cadastrar Material</h3>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddItem} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Material *</label>
                <input
                  type="text"
                  required
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Ex: Cimento CP-II 50kg, Tijolo 9 furos..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className={`grid gap-3 ${isConstrutor ? 'grid-cols-1' : 'grid-cols-2'}`}>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Unidade</label>
                  <select
                    value={unidade}
                    onChange={(e) => setUnidade(e.target.value as UnitMeasure)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                {!isConstrutor && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Custo Unit. (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={custoUnitario}
                      onChange={(e) => setCustoUnitario(e.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Saldo Atual *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={quantidadeAtual}
                    onChange={(e) => setQuantidadeAtual(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Estoque Mínimo *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={estoqueMinimo}
                    onChange={(e) => setEstoqueMinimo(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Salvar Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move Stock Modal */}
      {moveModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {moveModal.tipo === 'entrada' ? 'Registrar Entrada' : 'Registrar Saída'} —{' '}
                {moveModal.item.material}
              </h3>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleMoveSubmit} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Quantidade ({moveModal.item.unidade}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={moveQtd}
                  onChange={(e) => setMoveQtd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Etapa Aplicada
                </label>
                <select
                  value={moveEtapaId}
                  onChange={(e) => setMoveEtapaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Geral da Obra</option>
                  {project.etapas.map((etp) => (
                    <option key={etp.id} value={etp.id}>
                      {etp.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Observação</label>
                <input
                  type="text"
                  value={moveObs}
                  onChange={(e) => setMoveObs(e.target.value)}
                  placeholder="NF, frente de serviço ou responsável..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setMoveModal(null)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                    moveModal.tipo === 'entrada'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  Confirmar {moveModal.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {onReceiveRequisicao && (
        <ReceberRequisicaoModal
          project={project}
          requisicao={receivingReq}
          actorName={actorName}
          isGestor={activeRole === 'gestor'}
          hidePrices={isConstrutor}
          onClose={() => setReceivingReq(null)}
          onConfirm={onReceiveRequisicao}
        />
      )}
    </div>
  );
};
