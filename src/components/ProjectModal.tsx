import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calculator,
  Check,
  CheckCircle2,
  DollarSign,
  HardHat,
  Layers,
  Pencil,
  Percent,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Etapa, ObraProject } from '../types';
import { formatCurrency, formatNumber, todayISO } from '../utils/format';
import { COVER_IMAGE_URL, createHighEndStandardEtapas } from '../store/useObraStore';
import { computeProjectLaborSummary } from '../utils/viability';
import { useDrivePhotoUpload } from '../hooks/useDrivePhotoUpload';
import { DriveImage } from './DriveImage';
import { DriveAuthPromptModal } from './DrivePhotoDialogs';

interface ProjectModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialProject?: ObraProject;
  onClose: () => void;
  onSave: (data: Partial<ObraProject>) => void;
}

interface EditableStageRow {
  id: string;
  nome: string;
  pctInput: string;
  valorInput: string;
  valorOrcado: number;
  moInput: string;
  valorMaoDeObra: number;
  matInput: string;
  valorMaterial: number;
  baseEtapa: Etapa;
}

const STANDARD_WEIGHT_BY_INDEX = [
  4, // 01. Projetos
  4, // 02. Preliminares
  9, // 03. Fundações
  15, // 04. Supraestrutura
  8, // 05. Alvenaria
  6, // 06. Cobertura
  3, // 07. Impermeabilização
  7, // 08. Hidrossanitárias
  9, // 09. Elétricas
  8, // 10. Esquadrias
  7, // 11. Revestimentos
  8, // 12. Pisos
  5, // 13. Louças e Metais
  4, // 14. Pintura
  2, // 15. Paisagismo
  1, // 16. Limpeza e Entrega
];

function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(',', '.').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function roundTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  mode,
  initialProject,
  onClose,
  onSave,
}) => {
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [clienteNome, setClienteNome] = useState('');
  const [clienteWhatsapp, setClienteWhatsapp] = useState('');
  const [mestreWhatsapp, setMestreWhatsapp] = useState('');
  const [responsavelTecnico, setResponsavelTecnico] = useState('');
  const [areaTotalPrevista, setAreaTotalPrevista] = useState('');
  const [orcamentoTotalPrevisto, setOrcamentoTotalPrevisto] = useState('');
  const [custosAdicionaisInput, setCustosAdicionaisInput] = useState('');
  const [laborCostInput, setLaborCostInput] = useState('');
  const [laborPctInput, setLaborPctInput] = useState('');
  const [materialCostInput, setMaterialCostInput] = useState('');
  const [materialPctInput, setMaterialPctInput] = useState('');
  const [outrosCostInput, setOutrosCostInput] = useState('');
  const [dataInicio, setDataInicio] = useState(todayISO());
  const [dataPrevisaoFim, setDataPrevisaoFim] = useState(todayISO());
  const [capaUrl, setCapaUrl] = useState(COVER_IMAGE_URL);
  const [stageRows, setStageRows] = useState<EditableStageRow[]>([]);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [newStageName, setNewStageName] = useState('');
  const [coverCreateHint, setCoverCreateHint] = useState<string | null>(null);

  const driveProjectTarget =
    mode === 'edit' && initialProject
      ? initialProject
      : ({ nome: nome || 'Nova Obra', googleDriveConfig: undefined } as ObraProject);
  const driveUpload = useDrivePhotoUpload(driveProjectTarget);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialProject) {
      const summary = computeProjectLaborSummary(initialProject);
      const previstoVal = Math.max(
        0,
        initialProject.orcamentoTotalPrevisto > 0
          ? initialProject.orcamentoTotalPrevisto
          : summary.custoTotalPrevisto || 0
      );
      const adicionaisVal = Math.max(0, initialProject.custosAdicionais || 0);
      const laborCost = Math.max(0, summary.custoTotalMaoDeObra || 0);
      const materialCost = Math.max(0, summary.custoTotalMateriais || 0);
      const outrosCost = Math.max(0, initialProject.outrosCustosPrevistos || 0);
      const laborPct =
        previstoVal > 0 && laborCost > 0
          ? roundTwo((laborCost / previstoVal) * 100)
          : typeof initialProject.percentualMaoDeObra === 'number'
            ? initialProject.percentualMaoDeObra
            : 0;
      const materialPct =
        previstoVal > 0 && materialCost > 0
          ? roundTwo((materialCost / previstoVal) * 100)
          : typeof initialProject.percentualMateriais === 'number'
            ? initialProject.percentualMateriais
            : 0;

      setNome(initialProject.nome);
      setEndereco(initialProject.endereco);
      setClienteNome(initialProject.clienteNome);
      setClienteWhatsapp(initialProject.clienteWhatsapp);
      setMestreWhatsapp(initialProject.mestreWhatsapp);
      setResponsavelTecnico(initialProject.responsavelTecnico);
      setAreaTotalPrevista(
        initialProject.areaTotalPrevista ? String(initialProject.areaTotalPrevista) : ''
      );
      setOrcamentoTotalPrevisto(previstoVal ? String(roundTwo(previstoVal)) : '');
      setCustosAdicionaisInput(adicionaisVal ? String(roundTwo(adicionaisVal)) : '');
      setLaborCostInput(laborCost ? String(roundTwo(laborCost)) : '');
      setLaborPctInput(laborPct ? String(roundTwo(laborPct)) : '');
      setMaterialCostInput(materialCost ? String(roundTwo(materialCost)) : '');
      setMaterialPctInput(materialPct ? String(roundTwo(materialPct)) : '');
      setOutrosCostInput(outrosCost ? String(roundTwo(outrosCost)) : '');
      setDataInicio(initialProject.dataInicio);
      setDataPrevisaoFim(initialProject.dataPrevisaoFim);
      setCapaUrl(initialProject.capaUrl || COVER_IMAGE_URL);

      const totalVal = roundTwo(previstoVal);

      const mappedRows: EditableStageRow[] = initialProject.etapas.map((etp) => {
        const moVal = roundTwo(
          Math.max(
            0,
            etp.valorMaoDeObra ??
              initialProject.viabilidadeConfig?.maoDeObraEtapaOrcada?.[etp.id] ??
              0
          )
        );
        const matVal = roundTwo(Math.max(0, etp.valorMaterial ?? 0));
        const outrosEtp = roundTwo(Math.max(0, etp.valorOutrosCustos ?? 0));
        const derivedPct =
          typeof etp.percentualOrcamento === 'number'
            ? etp.percentualOrcamento
            : totalVal > 0 && etp.valorOrcado > 0
              ? roundTwo((etp.valorOrcado / totalVal) * 100)
              : 0;
        const computedVal =
          moVal + matVal + outrosEtp > 0 && etp.valorOrcado <= 0
            ? roundTwo(moVal + matVal + outrosEtp)
            : etp.valorOrcado > 0
              ? roundTwo(etp.valorOrcado)
              : totalVal > 0 && derivedPct > 0
                ? roundTwo((totalVal * derivedPct) / 100)
                : 0;
        return {
          id: etp.id,
          nome: etp.nome,
          pctInput: derivedPct > 0 ? String(roundTwo(derivedPct)) : '0',
          valorInput: computedVal > 0 ? String(roundTwo(computedVal)) : '0',
          valorOrcado: roundTwo(computedVal),
          moInput: moVal > 0 ? String(moVal) : '',
          valorMaoDeObra: moVal,
          matInput: matVal > 0 ? String(matVal) : '',
          valorMaterial: matVal,
          baseEtapa: etp,
        };
      });
      setStageRows(mappedRows);
    } else {
      const start = todayISO();
      const endD = new Date();
      endD.setMonth(endD.getMonth() + 6);
      const end = endD.toISOString().split('T')[0];

      setNome('');
      setEndereco('');
      setClienteNome('');
      setClienteWhatsapp('');
      setMestreWhatsapp('');
      setResponsavelTecnico('');
      setAreaTotalPrevista('');
      setOrcamentoTotalPrevisto('');
      setCustosAdicionaisInput('');
      setLaborCostInput('');
      setLaborPctInput('');
      setMaterialCostInput('');
      setMaterialPctInput('');
      setOutrosCostInput('');
      setDataInicio(start);
      setDataPrevisaoFim(end);
      setCapaUrl(COVER_IMAGE_URL);

      const defaultStages = createHighEndStandardEtapas(start, end);
      setStageRows(
        defaultStages.map((etp, idx) => ({
          id: etp.id,
          nome: etp.nome,
          pctInput: String(STANDARD_WEIGHT_BY_INDEX[idx] ?? 0),
          valorInput: '0',
          valorOrcado: 0,
          moInput: '',
          valorMaoDeObra: 0,
          matInput: '',
          valorMaterial: 0,
          baseEtapa: etp,
        }))
      );
    }
    setEditingStageId(null);
    setNewStageName('');
  }, [isOpen, mode, initialProject]);

  const totalBudgetValue = useMemo(
    () => parseNumericInput(orcamentoTotalPrevisto),
    [orcamentoTotalPrevisto]
  );

  const laborCostValue = useMemo(() => {
    const c = parseNumericInput(laborCostInput);
    if (c > 0) return c;
    const p = parseNumericInput(laborPctInput);
    return totalBudgetValue > 0 && p > 0 ? roundTwo((totalBudgetValue * p) / 100) : 0;
  }, [laborCostInput, laborPctInput, totalBudgetValue]);

  const laborPctValue = useMemo(() => {
    const p = parseNumericInput(laborPctInput);
    if (p > 0) return p;
    const c = parseNumericInput(laborCostInput);
    return totalBudgetValue > 0 && c > 0 ? roundTwo((c / totalBudgetValue) * 100) : 0;
  }, [laborCostInput, laborPctInput, totalBudgetValue]);

  const materialCostValue = useMemo(() => {
    const c = parseNumericInput(materialCostInput);
    if (c > 0) return c;
    const p = parseNumericInput(materialPctInput);
    return totalBudgetValue > 0 && p > 0 ? roundTwo((totalBudgetValue * p) / 100) : 0;
  }, [materialCostInput, materialPctInput, totalBudgetValue]);

  const materialPctValue = useMemo(() => {
    const p = parseNumericInput(materialPctInput);
    if (p > 0) return p;
    const c = parseNumericInput(materialCostInput);
    return totalBudgetValue > 0 && c > 0 ? roundTwo((c / totalBudgetValue) * 100) : 0;
  }, [materialCostInput, materialPctInput, totalBudgetValue]);

  const outrosCostValue = useMemo(
    () => parseNumericInput(outrosCostInput),
    [outrosCostInput]
  );

  const custosAdicionaisValue = useMemo(
    () => parseNumericInput(custosAdicionaisInput),
    [custosAdicionaisInput]
  );

  const perdasRegistradasTotal = useMemo(() => {
    if (!initialProject?.perdas?.length) return 0;
    return roundTwo(
      initialProject.perdas.reduce((acc, p) => acc + Math.max(0, Number(p.custoEstimado) || 0), 0)
    );
  }, [initialProject?.perdas]);

  const totalPrejuizoModal = useMemo(
    () => roundTwo(perdasRegistradasTotal + custosAdicionaisValue),
    [perdasRegistradasTotal, custosAdicionaisValue]
  );

  const excedenteObraModal = useMemo(
    () =>
      roundTwo(
        Math.max(0, laborCostValue + materialCostValue + totalPrejuizoModal - totalBudgetValue)
      ),
    [laborCostValue, materialCostValue, totalPrejuizoModal, totalBudgetValue]
  );

  const custoTotalObraModal = useMemo(
    () => roundTwo(totalBudgetValue + excedenteObraModal),
    [totalBudgetValue, excedenteObraModal]
  );

  const stageTotals = useMemo(() => {
    let totalPct = 0;
    let totalValue = 0;
    let totalMo = 0;
    let totalMat = 0;
    stageRows.forEach((row) => {
      const pct = parseNumericInput(row.pctInput);
      totalPct += pct;
      totalValue += row.valorOrcado;
      totalMo += row.valorMaoDeObra;
      totalMat += row.valorMaterial;
    });
    return {
      totalPct: roundTwo(totalPct),
      totalValue: roundTwo(totalValue),
      totalMo: roundTwo(totalMo),
      totalMat: roundTwo(totalMat),
      remainingPct: roundTwo(100 - totalPct),
      remainingValue: roundTwo(totalBudgetValue - totalValue),
    };
  }, [stageRows, totalBudgetValue]);

  const syncTotalsFromComponents = (nextLabor: number, nextMat: number, nextOutros: number) => {
    // Só preenche Valor Total Previsto automaticamente se ainda não foi definido pelo usuário
    if (totalBudgetValue > 0) {
      setLaborPctInput(nextLabor > 0 ? String(roundTwo((nextLabor / totalBudgetValue) * 100)) : '0');
      setMaterialPctInput(nextMat > 0 ? String(roundTwo((nextMat / totalBudgetValue) * 100)) : '0');
      return;
    }

    const nextTotal = roundTwo(nextLabor + nextMat + nextOutros);
    if (nextTotal <= 0) return;
    setOrcamentoTotalPrevisto(String(nextTotal));
    setLaborPctInput(nextLabor > 0 ? String(roundTwo((nextLabor / nextTotal) * 100)) : '0');
    setMaterialPctInput(nextMat > 0 ? String(roundTwo((nextMat / nextTotal) * 100)) : '0');
    setStageRows((prev) =>
      prev.map((row) => {
        const hasExplicitStage = row.valorMaoDeObra > 0 || row.valorMaterial > 0;
        if (hasExplicitStage) {
          const pct = roundTwo((row.valorOrcado / nextTotal) * 100);
          return { ...row, pctInput: String(pct) };
        }
        const pct = parseNumericInput(row.pctInput);
        const nextVal = roundTwo((nextTotal * pct) / 100);
        return { ...row, valorOrcado: nextVal, valorInput: String(nextVal) };
      })
    );
  };

  const handleTotalBudgetChange = (raw: string) => {
    setOrcamentoTotalPrevisto(raw);
    const nextTotal = parseNumericInput(raw);

    const currentLaborCost = parseNumericInput(laborCostInput);
    const currentLaborPct = parseNumericInput(laborPctInput);
    if (currentLaborCost > 0) {
      setLaborPctInput(
        nextTotal > 0 ? String(roundTwo((currentLaborCost / nextTotal) * 100)) : '0'
      );
    } else if (currentLaborPct > 0) {
      setLaborCostInput(nextTotal > 0 ? String(roundTwo((nextTotal * currentLaborPct) / 100)) : '');
    }

    const currentMatCost = parseNumericInput(materialCostInput);
    const currentMatPct = parseNumericInput(materialPctInput);
    if (currentMatCost > 0) {
      setMaterialPctInput(
        nextTotal > 0 ? String(roundTwo((currentMatCost / nextTotal) * 100)) : '0'
      );
    } else if (currentMatPct > 0) {
      setMaterialCostInput(nextTotal > 0 ? String(roundTwo((nextTotal * currentMatPct) / 100)) : '');
    }

    setStageRows((prev) =>
      prev.map((row) => {
        const hasExplicitStage = row.valorMaoDeObra > 0 || row.valorMaterial > 0;
        if (hasExplicitStage) {
          const pct = nextTotal > 0 ? roundTwo((row.valorOrcado / nextTotal) * 100) : 0;
          return { ...row, pctInput: String(pct) };
        }
        const pct = parseNumericInput(row.pctInput);
        const nextVal = nextTotal > 0 ? roundTwo((nextTotal * pct) / 100) : 0;
        return {
          ...row,
          valorOrcado: nextVal,
          valorInput: String(nextVal),
        };
      })
    );
  };

  const handleLaborCostChange = (raw: string) => {
    setLaborCostInput(raw);
    const nextCost = parseNumericInput(raw);
    const nextMat = parseNumericInput(materialCostInput);
    const nextOutros = parseNumericInput(outrosCostInput);
    if (totalBudgetValue > 0) {
      setLaborPctInput(nextCost > 0 ? String(roundTwo((nextCost / totalBudgetValue) * 100)) : '0');
    }
    syncTotalsFromComponents(nextCost, nextMat, nextOutros);
  };

  const handleLaborPctChange = (raw: string) => {
    setLaborPctInput(raw);
    const nextPct = parseNumericInput(raw);
    if (totalBudgetValue > 0) {
      setLaborCostInput(nextPct > 0 ? String(roundTwo((totalBudgetValue * nextPct) / 100)) : '0');
    }
  };

  const handleMaterialCostChange = (raw: string) => {
    setMaterialCostInput(raw);
    const nextMat = parseNumericInput(raw);
    const nextLabor = parseNumericInput(laborCostInput);
    const nextOutros = parseNumericInput(outrosCostInput);
    if (totalBudgetValue > 0) {
      setMaterialPctInput(nextMat > 0 ? String(roundTwo((nextMat / totalBudgetValue) * 100)) : '0');
    }
    syncTotalsFromComponents(nextLabor, nextMat, nextOutros);
  };

  const handleMaterialPctChange = (raw: string) => {
    setMaterialPctInput(raw);
    const nextPct = parseNumericInput(raw);
    if (totalBudgetValue > 0) {
      setMaterialCostInput(nextPct > 0 ? String(roundTwo((totalBudgetValue * nextPct) / 100)) : '0');
    }
  };

  const handleOutrosCostChange = (raw: string) => {
    setOutrosCostInput(raw);
    const nextOutros = parseNumericInput(raw);
    const nextLabor = parseNumericInput(laborCostInput);
    const nextMat = parseNumericInput(materialCostInput);
    syncTotalsFromComponents(nextLabor, nextMat, nextOutros);
  };

  const handleStageNameChange = (id: string, nome: string) => {
    setStageRows((prev) => prev.map((row) => (row.id === id ? { ...row, nome } : row)));
  };

  const handleStagePctChange = (id: string, raw: string) => {
    const pct = parseNumericInput(raw);
    setStageRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const nextVal = totalBudgetValue > 0 ? roundTwo((totalBudgetValue * pct) / 100) : row.valorOrcado;
        return {
          ...row,
          pctInput: raw,
          valorOrcado: nextVal,
          valorInput: totalBudgetValue > 0 ? String(nextVal) : row.valorInput,
        };
      })
    );
  };

  const handleStageValueChange = (id: string, raw: string) => {
    const val = parseNumericInput(raw);
    setStageRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const pct = totalBudgetValue > 0 ? roundTwo((val / totalBudgetValue) * 100) : parseNumericInput(row.pctInput);
        return {
          ...row,
          valorInput: raw,
          valorOrcado: val,
          pctInput: totalBudgetValue > 0 ? String(pct) : row.pctInput,
        };
      })
    );
  };

  const syncProjectFromStageCosts = (
    nextRows: EditableStageRow[],
    changedKind: 'mo' | 'mat'
  ) => {
    const sumMo = roundTwo(nextRows.reduce((s, r) => s + r.valorMaoDeObra, 0));
    const sumMat = roundTwo(nextRows.reduce((s, r) => s + r.valorMaterial, 0));
    const sumTotalStages = roundTwo(nextRows.reduce((s, r) => s + r.valorOrcado, 0));
    const outros = parseNumericInput(outrosCostInput);

    if (changedKind === 'mo') {
      setLaborCostInput(sumMo > 0 ? String(sumMo) : '0');
    } else {
      setMaterialCostInput(sumMat > 0 ? String(sumMat) : '0');
    }

    const effectiveTotal =
      totalBudgetValue > 0
        ? totalBudgetValue
        : sumMo > 0 || sumMat > 0
          ? Math.max(roundTwo(sumMo + sumMat + outros), sumTotalStages)
          : 0;

    if (effectiveTotal > 0) {
      if (totalBudgetValue <= 0 && (sumMo > 0 || sumMat > 0)) {
        setOrcamentoTotalPrevisto(String(effectiveTotal));
      }
      if (changedKind === 'mo') {
        setLaborPctInput(sumMo > 0 ? String(roundTwo((sumMo / effectiveTotal) * 100)) : '0');
      } else {
        setMaterialPctInput(sumMat > 0 ? String(roundTwo((sumMat / effectiveTotal) * 100)) : '0');
      }
      return nextRows.map((r) => ({
        ...r,
        pctInput: String(roundTwo((r.valorOrcado / effectiveTotal) * 100)),
      }));
    }
    return nextRows;
  };

  const handleStageMoChange = (id: string, raw: string) => {
    const moVal = parseNumericInput(raw);
    setStageRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== id) return row;
        const nextTotal = roundTwo(moVal + row.valorMaterial + Math.max(0, row.baseEtapa.valorOutrosCustos || 0));
        const finalVal = nextTotal > 0 ? nextTotal : 0;
        return {
          ...row,
          moInput: raw,
          valorMaoDeObra: moVal,
          valorOrcado: finalVal,
          valorInput: String(finalVal),
        };
      });
      return syncProjectFromStageCosts(updated, 'mo');
    });
  };

  const handleStageMatChange = (id: string, raw: string) => {
    const matVal = parseNumericInput(raw);
    setStageRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== id) return row;
        const nextTotal = roundTwo(row.valorMaoDeObra + matVal + Math.max(0, row.baseEtapa.valorOutrosCustos || 0));
        const finalVal = nextTotal > 0 ? nextTotal : 0;
        return {
          ...row,
          matInput: raw,
          valorMaterial: matVal,
          valorOrcado: finalVal,
          valorInput: String(finalVal),
        };
      });
      return syncProjectFromStageCosts(updated, 'mat');
    });
  };

  const handleDeleteStageRow = (id: string) => {
    setStageRows((prev) => prev.filter((row) => row.id !== id));
    if (editingStageId === id) setEditingStageId(null);
  };

  const handleDistributeStandardPct = () => {
    setStageRows((prev) => {
      if (prev.length === 0) return prev;
      if (prev.length === STANDARD_WEIGHT_BY_INDEX.length) {
        return prev.map((row, idx) => {
          const pct = STANDARD_WEIGHT_BY_INDEX[idx];
          const nextVal = totalBudgetValue > 0 ? roundTwo((totalBudgetValue * pct) / 100) : 0;
          return {
            ...row,
            pctInput: String(pct),
            valorOrcado: nextVal,
            valorInput: String(nextVal),
          };
        });
      }
      const base = Math.floor((100 / prev.length) * 100) / 100;
      const remainder = roundTwo(100 - base * prev.length);
      return prev.map((row, idx) => {
        const pct = idx === prev.length - 1 ? roundTwo(base + remainder) : base;
        const nextVal = totalBudgetValue > 0 ? roundTwo((totalBudgetValue * pct) / 100) : 0;
        return {
          ...row,
          pctInput: String(pct),
          valorOrcado: nextVal,
          valorInput: String(nextVal),
        };
      });
    });
  };

  const handleDistributeEqualPct = () => {
    setStageRows((prev) => {
      if (prev.length === 0) return prev;
      const base = Math.floor((100 / prev.length) * 100) / 100;
      const remainder = roundTwo(100 - base * prev.length);
      return prev.map((row, idx) => {
        const pct = idx === prev.length - 1 ? roundTwo(base + remainder) : base;
        const nextVal = totalBudgetValue > 0 ? roundTwo((totalBudgetValue * pct) / 100) : 0;
        return {
          ...row,
          pctInput: String(pct),
          valorOrcado: nextVal,
          valorInput: String(nextVal),
        };
      });
    });
  };

  const handleAddQuickStage = () => {
    const trimmed = newStageName.trim();
    if (!trimmed) return;
    const newId = `etp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newEtapa: Etapa = {
      id: newId,
      nome: trimmed,
      unidade: 'm²',
      metragemPrevista: 0,
      metragemExecutada: 0,
      valorOrcado: 0,
      percentualOrcamento: 0,
      dataInicio: dataInicio || todayISO(),
      dataFim: dataPrevisaoFim || todayISO(),
      responsavel: responsavelTecnico.trim(),
      status: 'nao_iniciada',
    };
    setStageRows((prev) => [
      ...prev,
      {
        id: newId,
        nome: trimmed,
        pctInput: '0',
        valorInput: '0',
        valorOrcado: 0,
        moInput: '',
        valorMaoDeObra: 0,
        matInput: '',
        valorMaterial: 0,
        baseEtapa: newEtapa,
      },
    ]);
    setEditingStageId(newId);
    setNewStageName('');
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverCreateHint(null);
    if (mode === 'create' || !initialProject) {
      setCoverCreateHint(
        'Crie a obra primeiro e depois vincule a pasta exclusiva do Google Drive dela no Painel Geral ou em Configurações para enviar a foto de capa.'
      );
      return;
    }
    void driveUpload.uploadFiles([file], (results) => {
      const first = results[0];
      if (first) {
        setCapaUrl(first.refUrl);
      }
    });
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedEtapas: Etapa[] = stageRows.map((row) => {
      const pct = roundTwo(parseNumericInput(row.pctInput));
      const val = roundTwo(row.valorOrcado);
      const moVal = roundTwo(row.valorMaoDeObra);
      const matVal = roundTwo(row.valorMaterial);
      const outrosStage = roundTwo(Math.max(0, row.baseEtapa.valorOutrosCustos || 0));
      return {
        ...row.baseEtapa,
        nome: row.nome.trim() || row.baseEtapa.nome,
        percentualOrcamento: pct,
        valorOrcado: val,
        valorMaoDeObra: moVal > 0 ? moVal : undefined,
        valorMaterial: matVal > 0 ? matVal : undefined,
        valorOutrosCustos: outrosStage > 0 ? outrosStage : undefined,
      };
    });

    const parsedArea = Math.max(0, Number(areaTotalPrevista) || 0);
    const effectiveTotal =
      totalBudgetValue > 0
        ? totalBudgetValue
        : roundTwo(laborCostValue + materialCostValue + outrosCostValue);
    const roundedLabor = roundTwo(laborCostValue);

    onSave({
      nome: nome.trim() || 'Nova Obra',
      endereco: endereco.trim(),
      clienteNome: clienteNome.trim(),
      clienteWhatsapp: clienteWhatsapp.trim(),
      mestreWhatsapp: mestreWhatsapp.trim(),
      responsavelTecnico: responsavelTecnico.trim(),
      areaTotalPrevista: parsedArea,
      orcamentoTotalPrevisto: effectiveTotal,
      valorPorM2Previsto: parsedArea > 0 ? roundTwo(effectiveTotal / parsedArea) : 0,
      custosAdicionais: roundTwo(custosAdicionaisValue),
      custoEstimadoMaoDeObra: roundedLabor,
      valorM2MaoDeObraContrato: parsedArea > 0 ? roundTwo(roundedLabor / parsedArea) : 0,
      percentualMaoDeObra: roundTwo(laborPctValue),
      custoEstimadoMateriais: roundTwo(materialCostValue),
      percentualMateriais: roundTwo(materialPctValue),
      outrosCustosPrevistos: roundTwo(outrosCostValue),
      dataInicio,
      dataPrevisaoFim,
      capaUrl: capaUrl || COVER_IMAGE_URL,
      etapas: updatedEtapas,
    });
    onClose();
  };

  const isAllocatedExact = Math.abs(stageTotals.totalPct - 100) <= 0.05;
  const isOverAllocated = stageTotals.totalPct > 100.05;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="project-modal-title" className="text-base font-bold text-slate-900">
                {mode === 'create' ? 'Cadastrar Nova Obra' : 'Editar Obra — Parâmetros, Custos e Etapas (%)'}
              </h3>
              {mode === 'edit' && initialProject?.codigoObra && (
                <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-blue-800">
                  Cód. {initialProject.codigoObra}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {mode === 'create'
                ? 'Configure custo total, mão de obra e etapas. Um código único de 5 dígitos será gerado automaticamente ao salvar.'
                : 'Configure o custo total da obra, custo total de mão de obra e percentual de cada etapa da obra'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
          <div className="space-y-6 p-5 sm:p-6">
            {/* Summary Tags Bar */}
            <section aria-label="Tags financeiras da obra" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <DollarSign className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>Custo Total da Obra</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(custoTotalObraModal)}
                </p>
                <p
                  className={`mt-0.5 text-[11px] font-medium ${
                    excedenteObraModal > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {excedenteObraModal > 0
                    ? `Previsto ${formatCurrency(totalBudgetValue)} + Excedente ${formatCurrency(excedenteObraModal)}`
                    : totalPrejuizoModal > 0
                      ? `Prejuízo ${formatCurrency(totalPrejuizoModal)} dentro do Previsto`
                      : 'Outros custos inclusos no previsto'}
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                  <HardHat className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>Custo Total de Mão de Obra</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(laborCostValue)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                  {formatNumber(laborPctValue, 1)}% do custo total
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Layers className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>Custo Total de Materiais</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(materialCostValue)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {formatNumber(materialPctValue, 1)}% do custo total
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  isOverAllocated
                    ? 'border-red-200 bg-red-50'
                    : isAllocatedExact
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  {isAllocatedExact ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <Calculator className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  )}
                  <span>Etapas ({stageRows.length}) · {isOverAllocated ? 'Excedente' : 'Saldo'}</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatNumber(stageTotals.totalPct, 1)}% ({formatCurrency(stageTotals.totalValue)})
                </p>
                <p
                  className={`mt-0.5 font-mono text-[11px] font-medium tabular-nums ${
                    isOverAllocated
                      ? 'text-red-700'
                      : isAllocatedExact
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                  }`}
                >
                  {isAllocatedExact
                    ? '100% fechado no custo total'
                    : isOverAllocated
                      ? `+${formatCurrency(Math.abs(stageTotals.remainingValue))} acima`
                      : `Restam ${formatCurrency(Math.max(0, stageTotals.remainingValue))}`}
                </p>
              </div>
            </section>

            {/* General Project Parameters & Labor Estimate */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Briefcase className="h-4 w-4 text-blue-700 shrink-0" />
                <h4 className="text-sm font-semibold text-slate-900">
                  Dados da Obra & Custo Total da Obra
                </h4>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Foto de Capa da Obra
                  </label>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <DriveImage
                      src={capaUrl}
                      alt="Capa da obra"
                      className="h-16 w-28 rounded-lg border border-slate-200 object-cover shrink-0"
                      compactFallback
                    />
                    <div className="flex-1 space-y-1.5">
                      <input
                        type="file"
                        accept="image/*"
                        disabled={driveUpload.uploading}
                        onChange={handleCoverUpload}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-100"
                      />
                      {driveUpload.uploading && (
                        <p className="text-[11px] font-medium text-blue-700">
                          Enviando capa ao Google Drive...
                        </p>
                      )}
                      {(coverCreateHint || driveUpload.uploadError) && (
                        <p className="text-[11px] font-medium text-red-600">
                          {coverCreateHint || driveUpload.uploadError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nome da Obra *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Residência Jardim Europa / Edifício Horizonte"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Endereço / Local
                  </label>
                  <input
                    type="text"
                    value={endereco}
                    onChange={(e) => setEndereco(e.target.value)}
                    placeholder="Rua, número, bairro e cidade"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Metragem Total Prevista (m²)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={areaTotalPrevista}
                    onChange={(e) => setAreaTotalPrevista(e.target.value)}
                    placeholder="Apontar m²"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Valor Total Previsto (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orcamentoTotalPrevisto}
                    onChange={(e) => handleTotalBudgetChange(e.target.value)}
                    placeholder="Ex: 750000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Imposto/INSS (+ Ajuste R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={custosAdicionaisInput}
                    onChange={(e) => setCustosAdicionaisInput(e.target.value)}
                    placeholder="Ex: 0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                    Prejuízo (no Previsto):{' '}
                    <strong className={excedenteObraModal > 0 ? 'text-red-700' : 'text-slate-800'}>
                      {formatCurrency(totalPrejuizoModal)}
                    </strong>
                    {excedenteObraModal > 0 ? (
                      <>
                        {' '}
                        · Excedente:{' '}
                        <strong className="text-red-700">+{formatCurrency(excedenteObraModal)}</strong>
                      </>
                    ) : (
                      <>
                        {' '}
                        · Custo Total: <strong className="text-slate-900">{formatCurrency(custoTotalObraModal)}</strong>
                      </>
                    )}
                  </p>
                </div>

                {/* Custo Estimado de Mão de Obra */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Custo Total de Mão de Obra (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={laborCostInput}
                    onChange={(e) => handleLaborCostChange(e.target.value)}
                    placeholder="Ex: 230000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    % Mão de Obra sobre o Previsto
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={laborPctInput}
                      onChange={(e) => handleLaborPctChange(e.target.value)}
                      placeholder="Ex: 27"
                      className="w-full rounded-lg border border-slate-200 pl-3 pr-9 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <Percent className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                {/* Custo Total de Materiais */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Custo Total de Materiais (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={materialCostInput}
                    onChange={(e) => handleMaterialCostChange(e.target.value)}
                    placeholder="Ex: 520000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    % Materiais sobre o Previsto
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={materialPctInput}
                      onChange={(e) => handleMaterialPctChange(e.target.value)}
                      placeholder="Ex: 61"
                      className="w-full rounded-lg border border-slate-200 pl-3 pr-9 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <Percent className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Outros Custos (Inclusos no Valor Previsto — R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={outrosCostInput}
                    onChange={(e) => handleOutrosCostChange(e.target.value)}
                    placeholder="Ex: 100000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nome do Cliente
                  </label>
                  <input
                    type="text"
                    value={clienteNome}
                    onChange={(e) => setClienteNome(e.target.value)}
                    placeholder="Cliente / Proprietário"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Responsável Técnico (CREA / CAU)
                  </label>
                  <input
                    type="text"
                    value={responsavelTecnico}
                    onChange={(e) => setResponsavelTecnico(e.target.value)}
                    placeholder="Eng. / Arq. responsável"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    WhatsApp do Cliente
                  </label>
                  <input
                    type="tel"
                    value={clienteWhatsapp}
                    onChange={(e) => setClienteWhatsapp(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    WhatsApp Mestre de Obras / Equipe
                  </label>
                  <input
                    type="tel"
                    value={mestreWhatsapp}
                    onChange={(e) => setMestreWhatsapp(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Data de Início
                  </label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Previsão de Entrega
                  </label>
                  <input
                    type="date"
                    value={dataPrevisaoFim}
                    onChange={(e) => setDataPrevisaoFim(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Etapas da Obra com % Editável Manualmente e Valor Referente */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-700 shrink-0" />
                    <h4 className="text-sm font-semibold text-slate-900">
                      Etapas da Obra — Distribuição por % e Valor Referente
                    </h4>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Edite manualmente a % de cada etapa para calcular automaticamente o valor referente com base no Valor Total ({formatCurrency(totalBudgetValue)}).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDistributeStandardPct}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                    % Padrão (100%)
                  </button>
                  <button
                    type="button"
                    onClick={handleDistributeEqualPct}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Igualar %
                  </button>
                </div>
              </div>

              {stageRows.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-600">
                  Nenhuma etapa cadastrada nesta obra. Adicione uma etapa abaixo ou carregue etapas padrão no Cronograma.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                        <th className="px-3.5 py-2.5 font-semibold">Etapa da Obra</th>
                        <th className="w-24 px-2.5 py-2.5 font-semibold text-right">
                          % Total
                        </th>
                        <th className="w-32 px-2.5 py-2.5 font-semibold text-right">
                          Mão de Obra (R$)
                        </th>
                        <th className="w-32 px-2.5 py-2.5 font-semibold text-right">
                          Material (R$)
                        </th>
                        <th className="w-36 px-2.5 py-2.5 font-semibold text-right">
                          Total Etapa (R$)
                        </th>
                        <th className="w-32 px-3 py-2.5 font-semibold text-right">
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stageRows.map((row) => {
                        const pct = parseNumericInput(row.pctInput);
                        const isEditingRow = editingStageId === row.id;
                        return (
                          <tr
                            key={row.id}
                            className={isEditingRow ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}
                          >
                            <td className="px-3.5 py-2.5">
                              {isEditingRow ? (
                                <input
                                  type="text"
                                  value={row.nome}
                                  onChange={(e) => handleStageNameChange(row.id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      setEditingStageId(null);
                                    }
                                  }}
                                  aria-label="Nome da etapa"
                                  className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <>
                                  <p className="font-medium text-slate-900">{row.nome}</p>
                                  <div className="mt-1 h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full bg-blue-700 transition-all"
                                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                    />
                                  </div>
                                </>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right">
                              {isEditingRow ? (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    aria-label={`Percentual da etapa ${row.nome}`}
                                    value={row.pctInput}
                                    onChange={(e) => handleStagePctChange(row.id, e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        setEditingStageId(null);
                                      }
                                    }}
                                    className="w-16 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                                  />
                                  <span className="font-mono text-xs font-semibold text-slate-600">
                                    %
                                  </span>
                                </div>
                              ) : (
                                <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                                  {formatNumber(pct, 2)}%
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right">
                              {isEditingRow ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  aria-label={`Mão de obra da etapa ${row.nome}`}
                                  value={row.moInput}
                                  onChange={(e) => handleStageMoChange(row.id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      setEditingStageId(null);
                                    }
                                  }}
                                  placeholder="0,00"
                                  className="w-28 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                                  {row.valorMaoDeObra > 0 ? formatCurrency(row.valorMaoDeObra) : '—'}
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right">
                              {isEditingRow ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  aria-label={`Material da etapa ${row.nome}`}
                                  value={row.matInput}
                                  onChange={(e) => handleStageMatChange(row.id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      setEditingStageId(null);
                                    }
                                  }}
                                  placeholder="0,00"
                                  className="w-28 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                                  {row.valorMaterial > 0 ? formatCurrency(row.valorMaterial) : '—'}
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right">
                              {isEditingRow ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  aria-label={`Valor referente da etapa ${row.nome}`}
                                  value={row.valorInput}
                                  onChange={(e) => handleStageValueChange(row.id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      setEditingStageId(null);
                                    }
                                  }}
                                  placeholder="0,00"
                                  className="w-28 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              ) : (
                                <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                                  {formatCurrency(row.valorOrcado)}
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isEditingRow ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingStageId(null)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                                    title="Salvar alteração da etapa"
                                  >
                                    <Save className="h-3.5 w-3.5" />
                                    Salvar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setEditingStageId(row.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                    title="Modificar manualmente %, MO, material e total da etapa"
                                  >
                                    <Pencil className="h-3 w-3 text-blue-700" />
                                    Modificar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStageRow(row.id)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Remover etapa"
                                  aria-label={`Remover etapa ${row.nome}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                        <td className="px-3.5 py-3">
                          Total Distribuído nas Etapas
                        </td>
                        <td
                          className={`px-2.5 py-3 text-right font-mono tabular-nums ${
                            isOverAllocated
                              ? 'text-red-700'
                              : isAllocatedExact
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {formatNumber(stageTotals.totalPct, 2)}%
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono text-blue-700 tabular-nums">
                          {formatCurrency(stageTotals.totalMo)}
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono text-slate-700 tabular-nums">
                          {formatCurrency(stageTotals.totalMat)}
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums">
                          {formatCurrency(stageTotals.totalValue)}
                        </td>
                        <td className="px-3 py-3" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {/* Quick Add Stage inside Edit Obra */}
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <input
                  type="text"
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddQuickStage();
                    }
                  }}
                  placeholder="Adicionar nova etapa (ex: Energia Solar / Automação)..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddQuickStage}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Etapa
                </button>
              </div>
            </section>
          </div>

          {/* Sticky Modal Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {mode === 'create' ? 'Criar Obra' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>

      <DriveAuthPromptModal
        isOpen={driveUpload.authPromptOpen}
        projectName={driveProjectTarget.nome}
        expectedAccountEmail={driveUpload.expectedAccountEmail}
        pendingFileCount={driveUpload.pendingFileCount}
        errorMsg={driveUpload.uploadError}
        onSignInAndUpload={driveUpload.handleSignInAndUpload}
        onCancel={driveUpload.cancelAuthPrompt}
      />
    </div>
  );
};
