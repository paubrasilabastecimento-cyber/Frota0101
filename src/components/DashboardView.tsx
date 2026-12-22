import { AlertTriangle, ArrowRight, CheckCircle2, Droplets, FileText, Plus, Truck } from 'lucide-react';
import type { PlatformTab, RefuelingRecord, User, Vehicle } from '../types.ts';
import { brDate, num } from '../utils/format.ts';
import { MercosulPlate } from './MercosulPlate.tsx';
import { StatusText } from './StatusText.tsx';

interface DashboardViewProps {
  user: User;
  records: RefuelingRecord[];
  vehicles: Vehicle[];
  onNavigate: (tab: PlatformTab) => void;
  onInspectRecord: (record: RefuelingRecord) => void;
}

export function DashboardView({
  user,
  records,
  vehicles,
  onNavigate,
  onInspectRecord,
}: DashboardViewProps) {
  const totalLitros = records.reduce((acc, r) => acc + r.litros, 0);
  const conferidos = records.filter((r) => r.status === 'Conferido').length;
  const divergentes = records.filter((r) => r.status === 'Divergente');
  const taxaConferencia = records.length > 0 ? Math.round((conferidos / records.length) * 100) : 0;
  const placasAbastecidas = new Set(records.map((r) => r.placa)).size;

  // Consumo por veículo (top 6)
  const litrosPorPlaca = new Map<string, { litros: number; count: number }>();
  for (const r of records) {
    const prev = litrosPorPlaca.get(r.placa) ?? { litros: 0, count: 0 };
    litrosPorPlaca.set(r.placa, { litros: prev.litros + r.litros, count: prev.count + 1 });
  }
  const topVeiculos = Array.from(litrosPorPlaca.entries())
    .map(([placa, stats]) => ({ placa, ...stats }))
    .sort((a, b) => b.litros - a.litros)
    .slice(0, 6);
  const maxLitrosVeiculo = topVeiculos[0]?.litros || 1;

  // Resumo por operador
  const porOperador = new Map<string, { litros: number; count: number }>();
  for (const r of records) {
    const prev = porOperador.get(r.por) ?? { litros: 0, count: 0 };
    porOperador.set(r.por, { litros: prev.litros + r.litros, count: prev.count + 1 });
  }
  const operadores = Array.from(porOperador.entries()).sort((a, b) => b[1].litros - a[1].litros);

  if (records.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard label="Total Abastecido" value="0 L" sub="Aguardando registros" icon={<Droplets className="w-4 h-4 text-slate-400" />} />
          <KpiCard label="Registros" value="0" sub="Nenhum lançamento ainda" icon={<FileText className="w-4 h-4 text-slate-400" />} />
          <KpiCard label="Conferência por IA" value="—" sub="Sem divergências" icon={<CheckCircle2 className="w-4 h-4 text-slate-400" />} />
          <KpiCard label="Frota Cadastrada" value={String(vehicles.length)} sub={`${vehicles.filter((v) => v.ativo).length} veículos ativos`} icon={<Truck className="w-4 h-4 text-slate-400" />} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Plus className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Nenhum abastecimento registrado ainda
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-md mx-auto">
            Inicie o primeiro registro selecionando uma das {vehicles.length} placas da frota Pau Brasil, informando odômetro e litros, e conferindo as 4 fotos automaticamente.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('registrar')}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] font-bold text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar primeiro abastecimento</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Volume Total Abastecido"
          value={`${num(totalLitros)} L`}
          sub={`${records.length} abastecimentos registrados`}
          icon={<Droplets className="w-4 h-4 text-[#10324F] dark:text-[#F5B301]" />}
        />
        <KpiCard
          label="Taxa de Conferência"
          value={`${taxaConferencia}%`}
          sub={`${conferidos} conferidos · ${divergentes.length} divergentes`}
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
        />
        <KpiCard
          label="Pendências de Auditoria"
          value={String(divergentes.length)}
          sub={divergentes.length > 0 ? 'Requer revisão do administrador' : 'Nenhuma divergência ativa'}
          icon={<AlertTriangle className={`w-4 h-4 ${divergentes.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`} />}
        />
        <KpiCard
          label="Veículos Abastecidos"
          value={`${placasAbastecidas} / ${vehicles.length}`}
          sub={`${vehicles.filter((v) => v.ativo).length} ativos na frota`}
          icon={<Truck className="w-4 h-4 text-[#10324F] dark:text-[#F5B301]" />}
        />
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Vehicles Consumption */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Consumo por Veículo
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Placas com maior volume acumulado no histórico
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('frota')}
              className="text-xs font-semibold text-[#10324F] dark:text-[#F5B301] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <span>Ver frota</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5">
            {topVeiculos.map((item) => {
              const pct = Math.max(6, Math.round((item.litros / maxLitrosVeiculo) * 100));
              return (
                <div key={item.placa} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2.5">
                      <MercosulPlate placa={item.placa} size="sm" />
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.count} {item.count === 1 ? 'abast.' : 'abasts.'}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {num(item.litros)} L
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#10324F] dark:bg-[#F5B301]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Operator Breakdown & Audit Queue */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Lançamentos por Operador
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
              Volume e quantidade registrados por usuário
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {operadores.map(([nome, stats]) => (
                <div key={nome} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{nome}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {stats.count} {stats.count === 1 ? 'abastecimento' : 'abastecimentos'}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {num(stats.litros)} L
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('abastecimentos')}
              className="w-full py-2 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Abrir histórico completo
            </button>
          </div>
        </section>
      </div>

      {/* Divergences or Recent Activity */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {divergentes.length > 0 ? 'Divergências para Revisão' : 'Abastecimentos Recentes'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {divergentes.length > 0
                ? 'Registros em que a leitura das fotos diferiu dos dados digitados'
                : 'Últimos lançamentos sincronizados na plataforma'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('abastecimentos')}
            className="text-xs font-semibold text-[#10324F] dark:text-[#F5B301] hover:underline whitespace-nowrap cursor-pointer"
          >
            Ver todos
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {(divergentes.length > 0 ? divergentes : records).slice(0, 5).map((r) => (
            <div
              key={r.id}
              className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MercosulPlate placa={r.placa} size="sm" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                      {num(r.litros)} L
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      KM {num(r.km, 0)}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      {r.motorista}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {brDate(r.dia)} às {r.hora} · Por {r.por}
                    {r.dif ? ` · ${r.dif}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <StatusText status={r.status} />
                {(user.adm || r.porId === user.id) && (
                  <button
                    type="button"
                    onClick={() => onInspectRecord(r)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Fotos
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
        {icon}
      </div>
      <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-2 tabular-nums">
        {value}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</p>
    </div>
  );
}
