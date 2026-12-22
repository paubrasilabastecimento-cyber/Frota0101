import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { createRefueling, inspectPhotosWithAi } from '../api/client.ts';
import type {
  AiExtraction,
  ComparisonRow,
  RefuelingRecord,
  RefuelingStatus,
  Vehicle,
} from '../types.ts';
import {
  compararLeituraComDados,
  hoje,
  num,
  parseLitrosInput,
  reduzirImagem,
} from '../utils/format.ts';
import { MercosulPlate } from './MercosulPlate.tsx';

interface RegisterWizardProps {
  vehicles: Vehicle[];
  records: RefuelingRecord[];
  onSaved: (record: RefuelingRecord) => void;
}

const PHOTO_SLOTS = [
  { key: 'placa', title: '1. Placa do veículo', hint: 'Foto frontal ou traseira legível' },
  { key: 'km', title: '2. KM no painel', hint: 'Odômetro total no painel' },
  { key: 'litros', title: '3. Litros na bomba', hint: 'Visor com volume em litros (não R$)' },
] as const;

export function RegisterWizard({ vehicles, records, onSaved }: RegisterWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [plateSearch, setPlateSearch] = useState('');
  const [placa, setPlaca] = useState('');
  const [kmInput, setKmInput] = useState('');
  const [litrosInput, setLitrosInput] = useState('');
  const [motorista, setMotorista] = useState('');
  const [obs, setObs] = useState('');

  const [fotos, setFotos] = useState<(string | null)[]>([null, null, null]);
  const [leituraIA, setLeituraIA] = useState<AiExtraction | null>(null);
  const [comparacao, setComparacao] = useState<ComparisonRow[] | null>(null);
  const [status, setStatus] = useState<RefuelingStatus>('Não conferido');
  const [dif, setDif] = useState('');
  const [conferenciaFeita, setConferenciaFeita] = useState(false);

  const [inspecting, setInspecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [kmWarningModal, setKmWarningModal] = useState<{ maiorKm: number } | null>(null);

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.ativo),
    [vehicles],
  );

  const filteredVehicles = useMemo(() => {
    const q = plateSearch.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!q) return activeVehicles;
    return activeVehicles.filter(
      (v) => v.placa.includes(q) || v.modelo.toUpperCase().includes(q),
    );
  }, [activeVehicles, plateSearch]);

  const maxKmByPlate = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      const prev = map.get(r.placa) ?? 0;
      if (r.km > prev) map.set(r.placa, r.km);
    }
    return map;
  }, [records]);

  const recentDrivers = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.motorista.trim()) set.add(r.motorista.trim());
    }
    return Array.from(set).slice(0, 12);
  }, [records]);

  function resetConferencia() {
    setLeituraIA(null);
    setComparacao(null);
    setStatus('Não conferido');
    setDif('');
    setConferenciaFeita(false);
  }

  function selectPlate(selected: string) {
    setPlaca(selected);
    resetConferencia();
    setFeedback(null);
    setStep(2);
  }

  function handleContinueToPhotos() {
    const km = Number(kmInput);
    const litros = parseLitrosInput(litrosInput);
    if (!(km > 0) || !(litros > 0) || !motorista.trim()) {
      setFeedback({ type: 'error', text: 'Preencha KM atual, litros e nome do motorista.' });
      return;
    }
    const maior = maxKmByPlate.get(placa) ?? 0;
    if (km < maior) {
      setKmWarningModal({ maiorKm: maior });
      return;
    }
    setFeedback(null);
    setStep(3);
  }

  async function handlePhotoChange(index: number, file: File | undefined) {
    if (!file) return;
    resetConferencia();
    setFeedback(null);
    try {
      const compressed = await reduzirImagem(file);
      setFotos((prev) => {
        const next = [...prev];
        next[index] = compressed;
        return next;
      });
    } catch {
      setFeedback({ type: 'error', text: 'Não foi possível abrir esta foto. Tente tirar outra.' });
    }
  }

  function clearPhoto(index: number) {
    resetConferencia();
    setFotos((prev) => {
      const next = [...prev];
      next[index] = null;
      return next;
    });
  }

  async function handleInspectPhotos() {
    const validPhotos = fotos.filter((f): f is string => Boolean(f));
    if (validPhotos.length < 3) {
      setFeedback({ type: 'error', text: 'Envie as 3 fotos obrigatórias antes de conferir.' });
      return;
    }
    setInspecting(true);
    setFeedback({ type: 'info', text: 'Lendo as 3 fotos e comparando com os dados digitados...' });
    try {
      const leitura = await inspectPhotosWithAi(validPhotos);
      const km = Number(kmInput);
      const litros = parseLitrosInput(litrosInput);
      const result = compararLeituraComDados(
        { placa, km, litros },
        leitura,
      );
      setLeituraIA(leitura);
      setComparacao(result.linhas);
      setStatus(result.status);
      setDif(result.dif);
      setConferenciaFeita(true);
      setFeedback(
        result.status === 'Conferido'
          ? { type: 'success', text: 'Todas as informações conferem com as fotos.' }
          : { type: 'error', text: 'Há divergências entre os dados digitados e as fotos. Corrija ou salve como divergente.' },
      );
    } catch (err) {
      setStatus('Não conferido');
      setDif('');
      setComparacao(null);
      setConferenciaFeita(true);
      setFeedback({
        type: 'info',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível conferir as fotos agora. Você ainda pode salvar como não conferido.',
      });
    } finally {
      setInspecting(false);
    }
  }

  async function handleSave() {
    const validPhotos = fotos.filter((f): f is string => Boolean(f));
    if (validPhotos.length < 3) {
      setFeedback({ type: 'error', text: 'São necessárias as 3 fotos para salvar o abastecimento.' });
      return;
    }
    const km = Number(kmInput);
    const litros = parseLitrosInput(litrosInput);
    const agora = new Date();
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await createRefueling({
        placa,
        km,
        litros,
        motorista: motorista.trim(),
        obs: obs.trim(),
        dia: hoje(),
        hora: agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        ts: agora.getTime(),
        status,
        dif,
        leituraIA,
        fotos: validPhotos,
      });

      onSaved(saved);
      // Reset wizard for next entry
      setPlaca('');
      setKmInput('');
      setLitrosInput('');
      setMotorista('');
      setObs('');
      setFotos([null, null, null]);
      resetConferencia();
      setStep(1);
      setFeedback({
        type: 'success',
        text: `Salvo: ${saved.placa}, ${num(saved.litros)} L (${saved.status.toLowerCase()}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar abastecimento.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Stepper Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm">
            {[
              { n: 1, label: 'Escolha a placa' },
              { n: 2, label: 'Dados do abastecimento' },
              { n: 3, label: 'Fotos e conferência' },
            ].map((item, idx) => {
              const active = step === item.n;
              const done = step > item.n;
              return (
                <div key={item.n} className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                      active
                        ? 'bg-[#F5B301] text-[#14212E]'
                        : done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.n}
                  </span>
                  <span
                    className={`whitespace-nowrap ${
                      active
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hidden sm:inline'
                    }`}
                  >
                    {item.label}
                  </span>
                  {idx < 2 && <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>}
                </div>
              );
            })}
          </div>
          {placa && (
            <div className="flex items-center gap-2">
              <MercosulPlate placa={placa} size="sm" />
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
              : feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 1: Plate Grid */}
      {step === 1 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Selecione o veículo da frota
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeVehicles.length} veículos disponíveis para lançamento
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={plateSearch}
                onChange={(e) => setPlateSearch(e.target.value)}
                placeholder="Buscar placa..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredVehicles.map((v) => {
              const lastKm = maxKmByPlate.get(v.placa);
              return (
                <button
                  key={v.placa}
                  type="button"
                  onClick={() => selectPlate(v.placa)}
                  className="group p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-[#F5B301] hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-all flex flex-col items-center gap-2 text-center cursor-pointer"
                >
                  <MercosulPlate placa={v.placa} size="md" />
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                    {lastKm ? `Últ. KM ${num(lastKm, 0)}` : v.combustivel}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredVehicles.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
              Nenhuma placa encontrada para "{plateSearch}".
            </p>
          )}
        </section>
      )}

      {/* STEP 2: Data Entry */}
      {step === 2 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <MercosulPlate placa={placa} size="lg" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Veículo selecionado</p>
                {maxKmByPlate.get(placa) ? (
                  <p className="text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                    Último KM registrado: {num(maxKmByPlate.get(placa)!, 0)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Primeiro registro deste veículo</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                resetConferencia();
                setStep(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Trocar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-km" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                KM atual
              </label>
              <input
                id="reg-km"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={kmInput}
                onChange={(e) => {
                  setKmInput(e.target.value);
                  resetConferencia();
                }}
                placeholder="Ex.: 148230"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>

            <div>
              <label htmlFor="reg-litros" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Litros
              </label>
              <input
                id="reg-litros"
                type="text"
                inputMode="decimal"
                value={litrosInput}
                onChange={(e) => {
                  setLitrosInput(e.target.value);
                  resetConferencia();
                }}
                placeholder="Ex.: 85,4"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-mot" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Motorista
            </label>
            <input
              id="reg-mot"
              type="text"
              list="recent-drivers"
              value={motorista}
              onChange={(e) => {
                setMotorista(e.target.value);
                resetConferencia();
              }}
              placeholder="Nome completo do motorista"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
            />
            {recentDrivers.length > 0 && (
              <datalist id="recent-drivers">
                {recentDrivers.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <label htmlFor="reg-obs" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Observação (opcional)
            </label>
            <input
              id="reg-obs"
              type="text"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Ex.: Arla, posto parceiro, ocorrência no odômetro..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleContinueToPhotos}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] font-bold text-sm transition-colors cursor-pointer"
            >
              Continuar para as fotos
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Photos & AI Inspection */}
      {step === 3 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <MercosulPlate placa={placa} size="sm" />
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                KM {num(Number(kmInput), 0)}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {num(parseLitrosInput(litrosInput))} L
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-700 dark:text-slate-300">{motorista}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                resetConferencia();
                setStep(2);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar aos dados</span>
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Ao clicar em <strong>Conferir fotos</strong>, o sistema lê a placa, o KM no painel e os litros na bomba e compara automaticamente com os dados digitados na etapa anterior.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PHOTO_SLOTS.map((slot, idx) => {
              const imgUrl = fotos[idx];
              return (
                <div
                  key={slot.key}
                  className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <label htmlFor={`foto-${idx}`} className="block text-sm font-bold text-slate-900 dark:text-white">
                        {slot.title}
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{slot.hint}</p>
                    </div>
                    {imgUrl && (
                      <button
                        type="button"
                        onClick={() => clearPhoto(idx)}
                        aria-label={`Remover foto ${slot.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {imgUrl ? (
                    <div className="relative rounded-lg overflow-hidden bg-slate-900/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800">
                      <img
                        src={imgUrl}
                        alt={slot.title}
                        className="w-full h-40 object-contain"
                      />
                    </div>
                  ) : null}

                  <label
                    htmlFor={`foto-${idx}`}
                    className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{imgUrl ? 'Trocar foto' : 'Tirar ou escolher foto'}</span>
                    <input
                      id={`foto-${idx}`}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => handlePhotoChange(idx, e.target.files?.[0])}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          {/* Comparison Results */}
          {comparacao && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Resultado da Conferência Automática
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {comparacao.map((row) => (
                  <div key={row.campo} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{row.campo}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Digitado: <span className="font-mono text-slate-700 dark:text-slate-300">{row.digitado}</span>
                        {' · '}
                        Na foto: <span className="font-mono text-slate-700 dark:text-slate-300">{row.lido}</span>
                      </p>
                    </div>
                    {row.confere ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confere</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400 shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Não confere</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inline Step 3 Feedback */}
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
                feedback.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
                  : feedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
              }`}
            >
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              disabled={inspecting || saving}
              onClick={handleInspectPhotos}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#10324F] hover:bg-[#0B2439] dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {inspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#F5B301]" />}
              <span>{inspecting ? 'Conferindo fotos...' : 'Conferir fotos'}</span>
            </button>

            {conferenciaFeita && (
              <button
                type="button"
                disabled={saving || inspecting}
                onClick={handleSave}
                className="flex-1 py-2.5 px-4 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving
                  ? 'Salvando...'
                  : status === 'Conferido'
                    ? 'Salvar abastecimento'
                    : `Salvar como ${status.toLowerCase()}`}
              </button>
            )}
          </div>
        </section>
      )}

      {/* In-app KM Warning Modal (replaces window.confirm) */}
      {kmWarningModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Quilometragem menor que o histórico
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  O KM informado ({num(Number(kmInput), 0)}) é menor que o maior registro anterior da placa{' '}
                  <strong className="font-mono">{placa}</strong> ({num(kmWarningModal.maiorKm, 0)}). Deseja continuar mesmo assim?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setKmWarningModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Revisar KM
              </button>
              <button
                type="button"
                onClick={() => {
                  setKmWarningModal(null);
                  setFeedback(null);
                  setStep(3);
                }}
                className="px-4 py-2 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] text-sm font-bold cursor-pointer"
              >
                Continuar para fotos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
