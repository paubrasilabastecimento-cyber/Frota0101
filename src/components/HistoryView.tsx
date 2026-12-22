import { useMemo, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  LayoutList,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { deleteRefueling } from '../api/client.ts';
import type { RefuelingRecord, RefuelingStatus, User, Vehicle } from '../types.ts';
import { brDate, exportCsv, norm, num } from '../utils/format.ts';
import { MercosulPlate } from './MercosulPlate.tsx';
import { StatusText } from './StatusText.tsx';

interface HistoryViewProps {
  user: User;
  records: RefuelingRecord[];
  vehicles: Vehicle[];
  onInspectRecord: (record: RefuelingRecord) => void;
  onDeleted: (id: string) => void;
  onNavigateRegister: () => void;
}

export function HistoryView({
  user,
  records,
  vehicles,
  onInspectRecord,
  onDeleted,
  onNavigateRegister,
}: HistoryViewProps) {
  const [filterDay, setFilterDay] = useState('');
  const [filterPlate, setFilterPlate] = useState('');
  const [filterStatus, setFilterStatus] = useState<'todos' | RefuelingStatus>('todos');
  const [searchText, setSearchText] = useState('');
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [deleteTarget, setDeleteTarget] = useState<RefuelingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = norm(searchText);
    return records
      .filter((r) => {
        if (filterDay && r.dia !== filterDay) return false;
        if (filterPlate && r.placa !== filterPlate) return false;
        if (filterStatus !== 'todos' && r.status !== filterStatus) return false;
        if (q) {
          const hay = norm(`${r.placa} ${r.motorista} ${r.por} ${r.obs}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.ts - a.ts);
  }, [records, filterDay, filterPlate, filterStatus, searchText]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, Map<string, RefuelingRecord[]>>();
    for (const r of filtered) {
      let byOp = map.get(r.dia);
      if (!byOp) {
        byOp = new Map<string, RefuelingRecord[]>();
        map.set(r.dia, byOp);
      }
      const list = byOp.get(r.por) ?? [];
      list.push(r);
      byOp.set(r.por, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const totalFilteredLiters = filtered.reduce((sum, r) => sum + r.litros, 0);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteRefueling(deleteTarget.id);
      onDeleted(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir abastecimento.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="filt-dia" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Dia
            </label>
            <input
              id="filt-dia"
              type="date"
              value={filterDay}
              onChange={(e) => setFilterDay(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
            />
          </div>

          <div>
            <label htmlFor="filt-placa" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Placa
            </label>
            <select
              id="filt-placa"
              value={filterPlate}
              onChange={(e) => setFilterPlate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
            >
              <option value="">Todas as placas</option>
              {vehicles.map((v) => (
                <option key={v.placa} value={v.placa}>
                  {v.placa}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filt-status" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Conferência
            </label>
            <select
              id="filt-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'todos' | RefuelingStatus)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
            >
              <option value="todos">Todos os status</option>
              <option value="Conferido">Conferido</option>
              <option value="Divergente">Divergente</option>
              <option value="Não conferido">Não conferido</option>
            </select>
          </div>

          <div>
            <label htmlFor="filt-busca" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Buscar motorista ou obs.
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filt-busca"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Nome, placa, obs..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              <strong className="text-slate-900 dark:text-white">{filtered.length}</strong>{' '}
              {filtered.length === 1 ? 'registro' : 'registros'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono text-slate-900 dark:text-white">{num(totalFilteredLiters)} L</strong> total
            </span>
            {(filterDay || filterPlate || filterStatus !== 'todos' || searchText) && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setFilterDay('');
                    setFilterPlate('');
                    setFilterStatus('todos');
                    setSearchText('');
                  }}
                  className="font-semibold text-[#10324F] dark:text-[#F5B301] hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'grouped'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Por dia</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabela</span>
              </button>
            </div>

            {user.adm && (
              <button
                type="button"
                disabled={filtered.length === 0}
                onClick={() => exportCsv(filtered)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10324F] hover:bg-[#0B2439] dark:bg-[#F5B301] dark:hover:bg-[#E0A300] text-white dark:text-[#14212E] text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Excel (CSV)</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Nenhum abastecimento neste filtro
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Ajuste os filtros acima ou registre um novo abastecimento na aba Registrar.
          </p>
          <button
            type="button"
            onClick={onNavigateRegister}
            className="mt-5 px-4 py-2 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] text-sm font-bold cursor-pointer"
          >
            Registrar abastecimento
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        <div className="space-y-5">
          {groupedByDay.map(([dia, byOp]) => {
            const allDay = Array.from(byOp.values()).flat();
            const dayLiters = allDay.reduce((sum, r) => sum + r.litros, 0);
            return (
              <div key={dia} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">{brDate(dia)}</h2>
                  <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                    {allDay.length} {allDay.length === 1 ? 'abast.' : 'abasts.'} · {num(dayLiters)} L
                  </span>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-slate-800">
                  {Array.from(byOp.entries()).map(([quem, list]) => {
                    const opLiters = list.reduce((sum, r) => sum + r.litros, 0);
                    return (
                      <div key={quem}>
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {quem}
                          </span>
                          <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            {list.length} {list.length === 1 ? 'abast.' : 'abasts.'} · {num(opLiters)} L
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {list.map((r) => (
                            <div
                              key={r.id}
                              className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                <MercosulPlate placa={r.placa} size="sm" />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                      {num(r.litros)} L
                                    </span>
                                    <span className="text-slate-400" aria-hidden="true">·</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                                      KM {num(r.km, 0)}
                                    </span>
                                    <span className="text-slate-400" aria-hidden="true">·</span>
                                    <span className="text-slate-700 dark:text-slate-300">
                                      {r.motorista}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {r.hora}
                                    {r.obs ? ` · ${r.obs}` : ''}
                                    {r.revisadoPor ? ` · Revisado por ${r.revisadoPor}` : ''}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                                    <StatusText status={r.status} />
                                    {r.dif && (
                                      <span className="text-xs text-slate-500 dark:text-slate-400">
                                        {r.dif}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {(user.adm || r.porId === user.id) && (
                                  <button
                                    type="button"
                                    onClick={() => onInspectRecord(r)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    <span>Fotos</span>
                                  </button>
                                )}
                                {user.adm && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(r)}
                                    aria-label={`Excluir abastecimento ${r.placa}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Excluir</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density Table View */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Placa</th>
                  <th className="py-3 px-4">Motorista</th>
                  <th className="py-3 px-4">Registrado por</th>
                  <th className="py-3 px-4 text-right">KM</th>
                  <th className="py-3 px-4 text-right">Litros</th>
                  <th className="py-3 px-4">Conferência</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {brDate(r.dia)} {r.hora}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <MercosulPlate placa={r.placa} size="sm" />
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                      <div className="font-medium">{r.motorista}</div>
                      {r.obs && <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{r.obs}</div>}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {r.por}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums">
                      {num(r.km, 0)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                      {num(r.litros)} L
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusText status={r.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {(user.adm || r.porId === user.id) && (
                          <button
                            type="button"
                            onClick={() => onInspectRecord(r)}
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Fotos
                          </button>
                        )}
                        {user.adm && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            aria-label="Excluir"
                            className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir abastecimento?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Esta ação remove permanentemente o registro da placa <strong className="font-mono">{deleteTarget.placa}</strong> ({num(deleteTarget.litros)} L em {brDate(deleteTarget.dia)}) e suas fotos.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Excluindo...' : 'Excluir registro'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
