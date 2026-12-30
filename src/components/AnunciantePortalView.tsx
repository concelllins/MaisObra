import React, { useMemo, useState } from 'react';
import {
  Eye,
  LogOut,
  Sparkles,
  Store,
  Tag,
  User,
} from 'lucide-react';
import {
  AdSlotConfig,
  AnuncianteAccount,
  ClassificadoAvaliacao,
  ClassificadoItem,
  ClassificadosPlanTier,
  Fornecedor,
  GoogleDriveProjectConfig,
  ObraProject,
  UserProfile,
  VisitantePremiumSubscription,
} from '../types';
import { PAYMENT_ENFORCEMENT_ENABLED } from '../config/plans';
import { BrandMark } from './BrandMark';
import { ClassificadosView } from './ClassificadosView';
import { FornecedoresView } from './FornecedoresView';
import { AppDemoPreviewView } from './AppDemoPreviewView';

type AnuncianteTab = 'classificados' | 'fornecedores' | 'demo';

interface AnunciantePortalViewProps {
  account: AnuncianteAccount;
  placeholderProject: ObraProject;
  classificados: ClassificadoItem[];
  activeAdvertiserKey: string;
  classificadosDriveConfig?: GoogleDriveProjectConfig;
  visitantePremium?: VisitantePremiumSubscription;
  isPremiumActive: boolean;
  onUpdateClassificadosDriveConfig: (config: GoogleDriveProjectConfig | undefined) => void;
  onActivatePremium: (
    provider?: VisitantePremiumSubscription['billingProvider'],
    planTier?: ClassificadosPlanTier
  ) => void;
  onCancelPremium: () => void;
  onAddClassificado: (item: Omit<ClassificadoItem, 'id' | 'criadoEm'>) => ClassificadoItem;
  onUpdateClassificado: (id: string, patch: Partial<ClassificadoItem>) => void;
  onDeleteClassificado: (id: string) => void;
  onSaveAvaliacao?: (
    classificadoId: string,
    input: {
      autorId: string;
      autorNome: string;
      autorPerfil: ClassificadoAvaliacao['autorPerfil'];
      estrelas: 1 | 2 | 3 | 4 | 5;
      comentario: string;
    }
  ) => ClassificadoAvaliacao;
  onDeleteAvaliacao?: (classificadoId: string, avaliacaoId: string) => void;
  fornecedorAnunciantes: Fornecedor[];
  fornecedorDriveConfig?: GoogleDriveProjectConfig;
  fornecedorPremium?: VisitantePremiumSubscription;
  isFornecedorPremiumActive?: boolean;
  canPublishFornecedorAnunciante?: boolean;
  supabaseUserId?: string | null;
  onUpdateFornecedorDriveConfig?: (config: GoogleDriveProjectConfig | undefined) => void;
  onActivateFornecedorPremium?: (provider?: VisitantePremiumSubscription['billingProvider']) => void;
  onCancelFornecedorPremium?: () => void;
  onAddFornecedorAnunciante: (item: Omit<Fornecedor, 'id'>) => Fornecedor;
  onUpdateFornecedorAnunciante: (id: string, patch: Partial<Fornecedor>) => void;
  onDeleteFornecedorAnunciante: (id: string) => void;
  onOpenWhatsApp: (message?: string, phone?: string, label?: string) => void;
  onLogout: () => void;
  classificadosBanner5?: AdSlotConfig;
  classificadosBanner6?: AdSlotConfig;
  classificadosBanner7?: AdSlotConfig;
  classificadosBanner8?: AdSlotConfig;
}

export const AnunciantePortalView: React.FC<AnunciantePortalViewProps> = ({
  account,
  placeholderProject,
  classificados,
  activeAdvertiserKey,
  classificadosDriveConfig,
  visitantePremium,
  isPremiumActive,
  onUpdateClassificadosDriveConfig,
  onActivatePremium,
  onCancelPremium,
  onAddClassificado,
  onUpdateClassificado,
  onDeleteClassificado,
  onSaveAvaliacao,
  onDeleteAvaliacao,
  fornecedorAnunciantes,
  fornecedorDriveConfig,
  fornecedorPremium,
  isFornecedorPremiumActive = false,
  canPublishFornecedorAnunciante,
  supabaseUserId,
  onUpdateFornecedorDriveConfig,
  onActivateFornecedorPremium,
  onCancelFornecedorPremium,
  onAddFornecedorAnunciante,
  onUpdateFornecedorAnunciante,
  onDeleteFornecedorAnunciante,
  onOpenWhatsApp,
  onLogout,
  classificadosBanner5,
  classificadosBanner6,
  classificadosBanner7,
  classificadosBanner8,
}) => {
  const [activeTab, setActiveTab] = useState<AnuncianteTab>('classificados');
  const [classificadosSearchHint, setClassificadosSearchHint] = useState('');

  const advertiserProfile: UserProfile = useMemo(
    () => ({
      nome: account.nome,
      email: account.email,
      telefone: account.telefone,
      cargo: 'Anunciante dos Classificados',
      documentoProfissional: '',
      empresa: account.empresa || '',
    }),
    [account]
  );

  return (
    <div className="min-h-dvh bg-[#eef2f7] text-slate-900 flex flex-col">
      {/* Top Bar — ONLY Classificados & Prévia do App */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark className="h-8 w-8 shrink-0" />
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
                  MaisObra
                </span>
                <span className="rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 whitespace-nowrap">
                  Portal do Anunciante
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                Classificados, Fornecedores (independentes) &amp; Prévia do App
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('classificados')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'classificados'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              Classificados
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fornecedores')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'fornecedores'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Fornecedores
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('demo')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'demo'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Prévia do App
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <User className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <div className="leading-tight max-w-[160px]">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {account.empresa || account.nome}
                </p>
                <p className="text-[10px] text-slate-500 flex items-center gap-1 truncate">
                  {!PAYMENT_ENFORCEMENT_ENABLED ? (
                    <>
                      <Sparkles className="h-2.5 w-2.5 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700 font-semibold">
                        Anunciante · Acesso Liberado
                      </span>
                    </>
                  ) : isPremiumActive ? (
                    <>
                      <Sparkles className="h-2.5 w-2.5 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700 font-semibold">
                        Anunciante · Plano Ativo
                      </span>
                    </>
                  ) : (
                    <span>Anunciante · Somente Leitura</span>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-red-700 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
        {activeTab === 'classificados' ? (
          <ClassificadosView
            project={placeholderProject}
            activeRole="visitante"
            isAnunciantePortal
            userProfile={advertiserProfile}
            classificados={classificados}
            canPublish={isPremiumActive}
            activeAdvertiserKey={activeAdvertiserKey}
            classificadosDriveConfig={classificadosDriveConfig}
            visitantePremium={visitantePremium}
            isVisitantePremiumActive={isPremiumActive}
            onUpdateClassificadosDriveConfig={onUpdateClassificadosDriveConfig}
            onActivateVisitantePremium={onActivatePremium}
            onCancelVisitantePremium={onCancelPremium}
            onAddClassificado={onAddClassificado}
            onUpdateClassificado={onUpdateClassificado}
            onDeleteClassificado={onDeleteClassificado}
            currentReviewerId={activeAdvertiserKey}
            onSaveAvaliacao={onSaveAvaliacao}
            onDeleteAvaliacao={onDeleteAvaliacao}
            onUpdateVisitanteAccount={() => {}}
            onOpenConfigVisitante={() => {}}
            onOpenWhatsApp={onOpenWhatsApp}
            initialSearchTerm={classificadosSearchHint}
            bannerAd5={classificadosBanner5}
            bannerAd6={classificadosBanner6}
            bannerAd7={classificadosBanner7}
            bannerAd8={classificadosBanner8}
          />
        ) : activeTab === 'fornecedores' ? (
          <FornecedoresView
            project={placeholderProject}
            activeRole="visitante"
            isAnunciantePortal
            userProfile={advertiserProfile}
            fornecedoresManuais={[]}
            fornecedorAnunciantes={fornecedorAnunciantes}
            classificados={classificados}
            canPublishAnunciante={canPublishFornecedorAnunciante ?? isFornecedorPremiumActive}
            activeAdvertiserKey={activeAdvertiserKey}
            supabaseUserId={supabaseUserId}
            fornecedorDriveConfig={fornecedorDriveConfig}
            fornecedorPremium={fornecedorPremium}
            isFornecedorPremiumActive={isFornecedorPremiumActive}
            onUpdateFornecedorDriveConfig={onUpdateFornecedorDriveConfig}
            onActivateFornecedorPremium={onActivateFornecedorPremium}
            onCancelFornecedorPremium={onCancelFornecedorPremium}
            onOpenClassificados={(hint) => {
              setClassificadosSearchHint(hint || '');
              setActiveTab('classificados');
            }}
            onAddManual={(item) => item as Fornecedor}
            onUpdateManual={() => {}}
            onDeleteManual={() => {}}
            onAddAnunciante={onAddFornecedorAnunciante}
            onUpdateAnunciante={onUpdateFornecedorAnunciante}
            onDeleteAnunciante={onDeleteFornecedorAnunciante}
            onOpenWhatsApp={onOpenWhatsApp}
          />
        ) : (
          <AppDemoPreviewView onCreateGestorAccount={onLogout} />
        )}
      </main>
    </div>
  );
};
