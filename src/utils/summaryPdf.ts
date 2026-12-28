import { jsPDF } from 'jspdf';
import { ObraProject, UserRole } from '../types';
import { formatCurrency, formatDateBR, formatNumber, todayISO } from './format';
import {
  computePhysicalProgress,
  computeProjectFinancialSummary,
  computePropertyMetricsSummary,
} from './viability';

export interface SummaryPdfEtapaRow {
  nome: string;
  statusText: string;
  prazo: string;
  pct: number;
  medicao: string;
  custoEtapa: number;
}

export interface SummaryPdfPreviewData {
  nome: string;
  endereco: string;
  clienteNome: string;
  codigoObra?: string;
  prazoGeral: string;
  emittedStr: string;
  canSeeFinance: boolean;
  avancoFisico: number;
  etapasConcluidas: number;
  etapasEmAndamento: number;
  etapasAtrasadas: number;
  etapasTotal: number;
  metragemImovel: number;
  fotosCount: number;
  valorTotalPrevistoImovel: number;
  valorPorM2Acabado: number;
  custoTotalDaObra: number;
  totalPrejuizo: number;
  custoTotalEfetivo: number;
  excedenteValorPrevisto: number;
  totalPago: number;
  pctPago: number;
  totalEmAberto: number;
  valorRestanteObra: number;
  valorM2MoContrato: number;
  totalPerdas: number;
  perdasCount: number;
  valorEstoque: number;
  estoqueCount: number;
  etapasRows: SummaryPdfEtapaRow[];
}

export interface GeneratedPdfAttachment {
  fileName: string;
  blob: Blob;
  file: File;
  previewData: SummaryPdfPreviewData;
}

const STAGE_STATUS_TEXT: Record<string, string> = {
  concluida: 'Concluída',
  em_andamento: 'Em andamento',
  atrasada: 'Atrasada',
  nao_iniciada: 'Não iniciada',
};

function sanitizeFileSlug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'obra'
  );
}

function truncateText(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = text.trim() || '-';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && doc.getTextWidth(`${out}…`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export function generateProjectSummaryPdf(params: {
  project: ObraProject;
  activeRole: UserRole;
  canSeeFinance: boolean;
}): GeneratedPdfAttachment {
  const { project, canSeeFinance } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 16;

  const etapas = Array.isArray(project.etapas) ? project.etapas : [];
  const perdas = Array.isArray(project.perdas) ? project.perdas : [];
  const estoque = Array.isArray(project.estoque) ? project.estoque : [];
  const fotos = Array.isArray(project.fotos) ? project.fotos : [];

  const finSummary = computeProjectFinancialSummary(project);
  const propMetrics = computePropertyMetricsSummary(project, finSummary);
  const avancoFisico = computePhysicalProgress(etapas);
  const etapasConcluidas = etapas.filter((e) => e.status === 'concluida').length;
  const etapasEmAndamento = etapas.filter((e) => e.status === 'em_andamento').length;
  const etapasAtrasadas = etapas.filter(
    (e) =>
      e.status === 'atrasada' ||
      (e.dataFim && e.dataFim < todayISO() && e.status !== 'concluida')
  ).length;
  const totalPerdas = perdas.reduce((acc, p) => acc + (Number(p.custoEstimado) || 0), 0);
  const valorEstoque = estoque.reduce(
    (acc, i) => acc + (Number(i.quantidadeAtual) || 0) * (Number(i.custoUnitario) || 0),
    0
  );
  const emittedStr = formatDateBR(new Date().toISOString());

  let y = 0;

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageW, 38, 'F');

  // Emerald accent line
  doc.setFillColor(16, 185, 129); // emerald-500
  doc.rect(0, 38, pageW, 2, 'F');

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('MAISOBRA · RESUMO EXECUTIVO DA OBRA', margin, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(truncateText(doc, project.nome || 'Obra sem nome', contentW - 44), margin, 21);

  doc.setTextColor(203, 213, 225); // slate-300
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const subParts = [
    project.endereco || 'Endereço não informado',
    project.clienteNome ? `Cliente: ${project.clienteNome}` : '',
  ].filter(Boolean);
  doc.text(truncateText(doc, subParts.join(' · '), contentW - 44), margin, 28);

  const dateLine = `Prazo: ${formatDateBR(project.dataInicio)} – ${formatDateBR(
    project.dataPrevisaoFim
  )}  |  Emitido em ${emittedStr}`;
  doc.text(truncateText(doc, dateLine, contentW), margin, 33.5);

  if (project.codigoObra) {
    doc.setFillColor(30, 41, 59); // slate-800
    doc.roundedRect(pageW - margin - 38, 10, 38, 16, 2.5, 2.5, 'F');
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('CÓDIGO DA OBRA', pageW - margin - 19, 15.5, { align: 'center' });
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(String(project.codigoObra), pageW - margin - 19, 22.5, { align: 'center' });
  }

  y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(14);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(title, margin, y);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(margin, y + 2, pageW - margin, y + 2);
    y += 7;
  };

  // KPI Grid helper
  const drawKpiCards = (
    cards: { label: string; value: string; sub?: string; accent?: [number, number, number] }[],
    cols: number
  ) => {
    const gap = 4;
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const cardH = 19;

    for (let i = 0; i < cards.length; i += cols) {
      ensureSpace(cardH + 5);
      const row = cards.slice(i, i + cols);
      row.forEach((card, idx) => {
        const x = margin + idx * (cardW + gap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

        const [r, g, b] = card.accent ?? [15, 23, 42];
        doc.setFillColor(r, g, b);
        doc.rect(x, y + 2, 1.4, cardH - 4, 'F');

        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.text(truncateText(doc, card.label.toUpperCase(), cardW - 7), x + 4.5, y + 6);

        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(truncateText(doc, card.value, cardW - 7), x + 4.5, y + 12.2);

        if (card.sub) {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.8);
          doc.text(truncateText(doc, card.sub, cardW - 7), x + 4.5, y + 16.5);
        }
      });
      y += cardH + 4;
    }
    y += 2;
  };

  // Section 1: Indicadores Gerais
  drawSectionTitle('Indicadores Gerais');
  drawKpiCards(
    [
      {
        label: 'Avanço Físico Total',
        value: `${formatNumber(avancoFisico, 1)}%`,
        sub: `${etapasConcluidas} de ${etapas.length} etapas concluídas`,
        accent: [16, 185, 129],
      },
      {
        label: 'Metragem do Imóvel',
        value: `${formatNumber(propMetrics.metragemImovel)} m²`,
        sub: `${fotos.length} foto(s) registrada(s)`,
        accent: [37, 99, 235],
      },
      {
        label: 'Status das Etapas',
        value: `${etapas.length} etapa(s)`,
        sub: `${etapasEmAndamento} em andamento · ${etapasAtrasadas} em atenção`,
        accent: etapasAtrasadas > 0 ? [220, 38, 38] : [71, 85, 105],
      },
    ],
    3
  );

  // Progress Bar
  ensureSpace(11);
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 4, 1.5, 1.5, 'F');
  const pctClamped = Math.max(0, Math.min(100, avancoFisico));
  if (pctClamped > 0) {
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(margin, y, (contentW * pctClamped) / 100, 4, 1.5, 1.5, 'F');
  }
  y += 9;

  // Section 2: Financeiro (respeitando permissão e nunca incluindo viabilidade/lucro M.O. no resumo)
  if (canSeeFinance) {
    drawSectionTitle('Resumo Financeiro da Obra');
    drawKpiCards(
      [
        {
          label: 'Valor Total Previsto',
          value: formatCurrency(propMetrics.valorTotalPrevistoImovel),
          sub:
            propMetrics.valorPorM2Acabado > 0
              ? `m² acabado: ${formatCurrency(propMetrics.valorPorM2Acabado)}/m²`
              : 'Orçamento base previsto',
          accent: [37, 99, 235],
        },
        {
          label: 'Custo Total da Obra',
          value: formatCurrency(propMetrics.custoTotalDaObra),
          sub:
            propMetrics.totalPrejuizo > 0
              ? `Inclui prejuízo: ${formatCurrency(propMetrics.totalPrejuizo)}`
              : 'Sem prejuízos extras lançados',
          accent: [15, 23, 42],
        },
        {
          label: 'Custo Total Efetivo',
          value: formatCurrency(propMetrics.custoTotalEfetivo),
          sub:
            propMetrics.excedenteValorPrevisto > 0
              ? `Excedente: +${formatCurrency(propMetrics.excedenteValorPrevisto)}`
              : 'Dentro do valor previsto',
          accent: propMetrics.excedenteValorPrevisto > 0 ? [220, 38, 38] : [16, 185, 129],
        },
      ],
      3
    );

    drawKpiCards(
      [
        {
          label: 'Valores Pagos',
          value: formatCurrency(finSummary.totalPago),
          sub: `${formatNumber(finSummary.pctPago, 1)}% do previsto`,
          accent: [16, 185, 129],
        },
        {
          label: 'Em Aberto',
          value: formatCurrency(finSummary.totalEmAberto),
          sub: 'Lançamentos pendentes',
          accent: finSummary.totalEmAberto > 0 ? [217, 119, 6] : [100, 116, 139],
        },
        {
          label: 'Restante para Término',
          value: formatCurrency(finSummary.valorRestanteObra),
          sub:
            propMetrics.valorM2MoContrato > 0
              ? `M.O. contrato: ${formatCurrency(propMetrics.valorM2MoContrato)}/m²`
              : 'Saldo a executar',
          accent: [71, 85, 105],
        },
      ],
      3
    );

    // Perdas & Estoque row
    drawKpiCards(
      [
        {
          label: 'Perdas & Retrabalhos',
          value: formatCurrency(totalPerdas),
          sub: `${perdas.length} registro(s)`,
          accent: totalPerdas > 0 ? [220, 38, 38] : [100, 116, 139],
        },
        {
          label: 'Estoque em Obra',
          value: formatCurrency(valorEstoque),
          sub: `${estoque.length} item(ns) cadastrado(s)`,
          accent: [14, 165, 233],
        },
      ],
      2
    );
  } else {
    drawSectionTitle('Perdas & Estoque');
    drawKpiCards(
      [
        {
          label: 'Perdas & Retrabalhos',
          value: `${perdas.length} registro(s)`,
          accent: [220, 38, 38],
        },
        {
          label: 'Estoque em Obra',
          value: `${estoque.length} item(ns)`,
          accent: [14, 165, 233],
        },
      ],
      2
    );
  }

  // Section 3: Etapas da Obra
  drawSectionTitle(`Etapas da Obra (${etapas.length})`);

  if (etapas.length === 0) {
    ensureSpace(12);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.text('Nenhuma etapa cadastrada até o momento.', margin, y + 4);
    y += 10;
  } else {
    const colWidths = canSeeFinance
      ? [64, 24, 30, 17, 25, 22] // Etapa | Status | Prazo | Avanço | Prev/Exec | Custo?
      : [78, 28, 34, 20, 22]; // Etapa | Status | Prazo | Avanço | Medição

    const drawTableHeader = () => {
      ensureSpace(10);
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, y, contentW, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);

      let cx = margin + 2.5;
      doc.text('ETAPA', cx, y + 4.7);
      cx += colWidths[0];
      doc.text('STATUS', cx, y + 4.7);
      cx += colWidths[1];
      doc.text('PRAZO', cx, y + 4.7);
      cx += colWidths[2];
      doc.text('AVANÇO', cx + colWidths[3] - 4, y + 4.7, { align: 'right' });
      cx += colWidths[3];
      if (canSeeFinance) {
        doc.text('PREV. / EXEC.', cx, y + 4.7);
        cx += colWidths[4];
        doc.text('CUSTO EFET.', cx + colWidths[5] - 4, y + 4.7, { align: 'right' });
      } else {
        doc.text('PREV. / EXEC.', cx, y + 4.7);
      }
      y += 7;
    };

    drawTableHeader();

    etapas.forEach((etp, idx) => {
      const rowH = 7;
      if (y + rowH > bottomLimit) {
        doc.addPage();
        y = 18;
        drawTableHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowH, pageW - margin, y + rowH);

      const isOverdue =
        etp.status === 'atrasada' ||
        (etp.dataFim && etp.dataFim < todayISO() && etp.status !== 'concluida');
      const statusText =
        isOverdue && etp.status !== 'concluida'
          ? 'Atrasada'
          : STAGE_STATUS_TEXT[etp.status] || etp.status;

      const pct =
        etp.metragemPrevista > 0
          ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
          : etp.status === 'concluida'
            ? 100
            : 0;

      const prazo = `${formatDateBR(etp.dataInicio)}–${formatDateBR(etp.dataFim)}`;
      const medicao = `${formatNumber(etp.metragemExecutada)}/${formatNumber(
        etp.metragemPrevista
      )} ${etp.unidade}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);

      let cx = margin + 2.5;
      doc.setTextColor(15, 23, 42);
      doc.text(truncateText(doc, etp.nome, colWidths[0] - 4), cx, y + 4.6);
      cx += colWidths[0];

      if (statusText === 'Concluída') doc.setTextColor(5, 150, 105);
      else if (statusText === 'Atrasada') doc.setTextColor(220, 38, 38);
      else if (statusText === 'Em andamento') doc.setTextColor(180, 83, 9);
      else doc.setTextColor(100, 116, 139);
      doc.text(truncateText(doc, statusText, colWidths[1] - 2), cx, y + 4.6);
      cx += colWidths[1];

      doc.setTextColor(71, 85, 105);
      doc.text(truncateText(doc, prazo, colWidths[2] - 2), cx, y + 4.6);
      cx += colWidths[2];

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`${formatNumber(pct, 0)}%`, cx + colWidths[3] - 4, y + 4.6, { align: 'right' });
      cx += colWidths[3];

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      if (canSeeFinance) {
        doc.text(truncateText(doc, medicao, colWidths[4] - 2), cx, y + 4.6);
        cx += colWidths[4];
        const custoEtapa =
          (etp.valorMaoDeObraEfetivo || 0) +
          (etp.valorMaterialEfetivo || 0) +
          (etp.valorOutrosCustos || 0);
        doc.setTextColor(15, 23, 42);
        doc.text(
          truncateText(doc, formatCurrency(custoEtapa), colWidths[5] - 3),
          cx + colWidths[5] - 4,
          y + 4.6,
          { align: 'right' }
        );
      } else {
        doc.text(truncateText(doc, medicao, colWidths[4] - 2), cx, y + 4.6);
      }

      y += rowH;
    });

    y += 4;
    ensureSpace(6);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.text(
      'Obs.: Os apontamentos de metragem das etapas não são acumulativos entre si.',
      margin,
      y
    );
    y += 6;
  }

  // Footers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 11, pageW - margin, pageH - 11);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`MaisObra · Relatório gerado em ${emittedStr}`, margin, pageH - 7);
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  const etapasRows: SummaryPdfEtapaRow[] = etapas.map((etp) => {
    const isOverdue =
      etp.status === 'atrasada' ||
      (etp.dataFim && etp.dataFim < todayISO() && etp.status !== 'concluida');
    const statusText =
      isOverdue && etp.status !== 'concluida'
        ? 'Atrasada'
        : STAGE_STATUS_TEXT[etp.status] || etp.status;
    const pct =
      etp.metragemPrevista > 0
        ? Math.min(100, (etp.metragemExecutada / etp.metragemPrevista) * 100)
        : etp.status === 'concluida'
          ? 100
          : 0;
    const custoEtapa =
      (etp.valorMaoDeObraEfetivo || 0) +
      (etp.valorMaterialEfetivo || 0) +
      (etp.valorOutrosCustos || 0);
    return {
      nome: etp.nome,
      statusText,
      prazo: `${formatDateBR(etp.dataInicio)}–${formatDateBR(etp.dataFim)}`,
      pct,
      medicao: `${formatNumber(etp.metragemExecutada)}/${formatNumber(etp.metragemPrevista)} ${etp.unidade}`,
      custoEtapa,
    };
  });

  const slug = sanitizeFileSlug(project.nome || 'obra');
  const datePart = todayISO();
  const fileName = `resumo-${slug}-${datePart}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  const previewData: SummaryPdfPreviewData = {
    nome: project.nome || 'Obra sem nome',
    endereco: project.endereco || 'Endereço não informado',
    clienteNome: project.clienteNome || '',
    codigoObra: project.codigoObra ? String(project.codigoObra) : undefined,
    prazoGeral: `${formatDateBR(project.dataInicio)} – ${formatDateBR(project.dataPrevisaoFim)}`,
    emittedStr,
    canSeeFinance,
    avancoFisico,
    etapasConcluidas,
    etapasEmAndamento,
    etapasAtrasadas,
    etapasTotal: etapas.length,
    metragemImovel: propMetrics.metragemImovel,
    fotosCount: fotos.length,
    valorTotalPrevistoImovel: propMetrics.valorTotalPrevistoImovel,
    valorPorM2Acabado: propMetrics.valorPorM2Acabado,
    custoTotalDaObra: propMetrics.custoTotalDaObra,
    totalPrejuizo: propMetrics.totalPrejuizo,
    custoTotalEfetivo: propMetrics.custoTotalEfetivo,
    excedenteValorPrevisto: propMetrics.excedenteValorPrevisto,
    totalPago: finSummary.totalPago,
    pctPago: finSummary.pctPago,
    totalEmAberto: finSummary.totalEmAberto,
    valorRestanteObra: finSummary.valorRestanteObra,
    valorM2MoContrato: propMetrics.valorM2MoContrato,
    totalPerdas,
    perdasCount: perdas.length,
    valorEstoque,
    estoqueCount: estoque.length,
    etapasRows,
  };

  return { fileName, blob, file, previewData };
}

export function triggerPdfDownload(attachment: GeneratedPdfAttachment): void {
  const url = URL.createObjectURL(attachment.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canSharePdfFile(file: File): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function sharePdfFile(
  attachment: GeneratedPdfAttachment,
  title: string,
  text: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canSharePdfFile(attachment.file)) return 'unsupported';
  try {
    await navigator.share({
      title,
      text,
      files: [attachment.file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
