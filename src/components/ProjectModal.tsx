import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ObraProject } from '../types';
import { todayISO } from '../utils/format';
import { COVER_IMAGE_URL } from '../store/useObraStore';

interface ProjectModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialProject?: ObraProject;
  onClose: () => void;
  onSave: (data: Partial<ObraProject>) => void;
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
  const [dataInicio, setDataInicio] = useState(todayISO());
  const [dataPrevisaoFim, setDataPrevisaoFim] = useState(todayISO());
  const [capaUrl, setCapaUrl] = useState(COVER_IMAGE_URL);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialProject) {
      setNome(initialProject.nome);
      setEndereco(initialProject.endereco);
      setClienteNome(initialProject.clienteNome);
      setClienteWhatsapp(initialProject.clienteWhatsapp);
      setMestreWhatsapp(initialProject.mestreWhatsapp);
      setResponsavelTecnico(initialProject.responsavelTecnico);
      setAreaTotalPrevista(initialProject.areaTotalPrevista ? String(initialProject.areaTotalPrevista) : '');
      setOrcamentoTotalPrevisto(
        initialProject.orcamentoTotalPrevisto ? String(initialProject.orcamentoTotalPrevisto) : ''
      );
      setDataInicio(initialProject.dataInicio);
      setDataPrevisaoFim(initialProject.dataPrevisaoFim);
      setCapaUrl(initialProject.capaUrl || COVER_IMAGE_URL);
    } else {
      setNome('');
      setEndereco('');
      setClienteNome('');
      setClienteWhatsapp('');
      setMestreWhatsapp('');
      setResponsavelTecnico('');
      setAreaTotalPrevista('');
      setOrcamentoTotalPrevisto('');
      const start = todayISO();
      const endD = new Date();
      endD.setMonth(endD.getMonth() + 6);
      setDataInicio(start);
      setDataPrevisaoFim(endD.toISOString().split('T')[0]);
      setCapaUrl(COVER_IMAGE_URL);
    }
  }, [isOpen, mode, initialProject]);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapaUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      nome: nome.trim() || 'Nova Obra',
      endereco: endereco.trim(),
      clienteNome: clienteNome.trim(),
      clienteWhatsapp: clienteWhatsapp.trim(),
      mestreWhatsapp: mestreWhatsapp.trim(),
      responsavelTecnico: responsavelTecnico.trim(),
      areaTotalPrevista: Math.max(0, Number(areaTotalPrevista) || 0),
      orcamentoTotalPrevisto: Math.max(0, Number(orcamentoTotalPrevisto) || 0),
      dataInicio,
      dataPrevisaoFim,
      capaUrl: capaUrl || COVER_IMAGE_URL,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3 id="project-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Cadastrar Nova Obra' : 'Configurar Parâmetros da Obra'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Foto de Capa da Obra
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <img
                  src={capaUrl}
                  alt="Capa da obra"
                  referrerPolicy="no-referrer"
                  className="h-16 w-28 rounded-lg border border-slate-200 object-cover shrink-0"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-100"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Nome da Obra *</label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Endereço / Local</label>
              <input
                type="text"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, número, bairro e cidade"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Orçamento Previsto (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={orcamentoTotalPrevisto}
                onChange={(e) => setOrcamentoTotalPrevisto(e.target.value)}
                placeholder="Apontar valor em R$"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nome do Cliente</label>
              <input
                type="text"
                value={clienteNome}
                onChange={(e) => setClienteNome(e.target.value)}
                placeholder="Cliente / Proprietário"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">WhatsApp do Cliente</label>
              <input
                type="tel"
                value={clienteWhatsapp}
                onChange={(e) => setClienteWhatsapp(e.target.value)}
                placeholder="(00) 00000-0000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Data de Início</label>
              <input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Previsão de Entrega</label>
              <input
                type="date"
                value={dataPrevisaoFim}
                onChange={(e) => setDataPrevisaoFim(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {mode === 'create' ? 'Criar Obra' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
