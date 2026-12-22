import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { addVehicle, updateVehicle } from '../api/client.ts';
import type { RefuelingRecord, User, Vehicle } from '../types.ts';
import { brDate, num } from '../utils/format.ts';
import { MercosulPlate } from './MercosulPlate.tsx';
import { StatusText } from './StatusText.tsx';

interface FleetViewProps {
  user: User;
  vehicles: Vehicle[];
  records: RefuelingRecord[];
  onVehicleAdded: (v: Vehicle) => void;
  onVehicleUpdated: (v: Vehicle) => void;
  onInspectRecord: (r: RefuelingRecord) => void;
}

export function FleetView({
  user,
  vehicles,
  records,
  onVehicleAdded,
  onVehicleUpdated,
  onInspectRecord,
}: FleetViewProps) {
  const [search, setSearch] = useState('');
  const [selectedPlate, setSelectedPlate] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newPlate, setNewPlate] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newFuel, setNewFuel] = useState('Diesel S10');
  const [savingNew, setSavingNew] = useState(false);
  const [formError, setFormError] = useState('');

  const statsByPlate = useMemo(() => {
    const map = new Map<
      string,
      { totalLitros: number; count: number; lastKm: number; lastDate: string; lastDriver: string }
    >();
    for (const r of records) {
      const prev = map.get(r.placa);
      if (!prev) {
        map.set(r.placa, {
          totalLitros: r.litros,
          count: 1,
          lastKm: r.km,
          lastDate: r.dia,
          lastDriver: r.motorista,
        });
      } else {
        map.set(r.placa, {
          totalLitros: prev.totalLitros + r.litros,
          count: prev.count + 1,
          lastKm: Math.max(prev.lastKm, r.km),
          lastDate: prev.lastDate > r.dia ? prev.lastDate : r.dia,
          lastDriver: prev.lastDate >= r.dia ? prev.lastDriver : r.motorista,
        });
      }
    }
    return map;
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) => v.placa.includes(q) || v.modelo.toUpperCase().includes(q),
    );
  }, [vehicles, search]);

  const selectedVehicle = vehicles.find((v) => v.placa === selectedPlate) ?? null;
  const selectedRecords = useMemo(
    () => (selectedPlate ? records.filter((r) => r.placa === selectedPlate).sort((a, b) => b.ts - a.ts) : []),
    [records, selectedPlate],
  );

  async function handleAddVehicle(e: FormEvent) {
    e.preventDefault();
    setSavingNew(true);
    setFormError('');
    try {
      const created = await addVehicle({
        placa: newPlate,
        modelo: newModel || 'Veículo da Frota',
        combustivel: newFuel,
      });
      onVehicleAdded(created);
      setNewPlate('');
      setNewModel('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível cadastrar o veículo.');
    } finally {
      setSavingNew(false);
    }
  }

  async function handleToggleActive(v: Vehicle) {
    try {
      const updated = await updateVehicle(v.placa, { ativo: !v.ativo });
      onVehicleUpdated(updated);
    } catch {
      // silent fallback
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por placa ou modelo..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {vehicles.filter((v) => v.ativo).length} ativos de {vehicles.length} veículos
          </span>
          {user.adm && (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar placa</span>
            </button>
          )}
        </div>
      </div>

      {/* Fleet Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Placa</th>
                <th className="py-3 px-4">Veículo / Combustível</th>
                <th className="py-3 px-4 text-right">Último KM</th>
                <th className="py-3 px-4 text-right">Abastecimentos</th>
                <th className="py-3 px-4 text-right">Volume Total</th>
                <th className="py-3 px-4">Situação</th>
                <th className="py-3 px-4 text-right">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((v) => {
                const stats = statsByPlate.get(v.placa);
                return (
                  <tr
                    key={v.placa}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                      !v.ativo ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <MercosulPlate placa={v.placa} size="sm" />
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{v.modelo}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{v.combustivel}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {stats ? num(stats.lastKm, 0) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                      {stats ? stats.count : 0}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                      {stats ? `${num(stats.totalLitros)} L` : '0 L'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {user.adm ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(v)}
                          className={`text-xs font-semibold hover:underline cursor-pointer ${
                            v.ativo
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {v.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      ) : (
                        <span
                          className={`text-xs font-semibold ${
                            v.ativo
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {v.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedPlate(v.placa)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Histórico
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vehicle History Drawer */}
      {selectedVehicle && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <MercosulPlate placa={selectedVehicle.placa} size="md" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedVehicle.modelo}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedVehicle.combustivel} · {selectedRecords.length} abastecimentos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlate(null)}
                aria-label="Fechar histórico do veículo"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {selectedRecords.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-10">
                  Nenhum abastecimento registrado para esta placa ainda.
                </p>
              ) : (
                selectedRecords.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                        {num(r.litros)} L · KM {num(r.km, 0)}
                      </span>
                      <StatusText status={r.status} />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {brDate(r.dia)} às {r.hora} · Motorista: {r.motorista} · Por {r.por}
                    </p>
                    {r.obs && <p className="text-xs text-slate-500 dark:text-slate-400">Obs.: {r.obs}</p>}
                    {(user.adm || r.porId === user.id) && (
                      <button
                        type="button"
                        onClick={() => onInspectRecord(r)}
                        className="text-xs font-semibold text-[#10324F] dark:text-[#F5B301] hover:underline cursor-pointer"
                      >
                        Abrir fotos da conferência
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Plate Modal (Admin) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleAddVehicle}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cadastrar novo veículo
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="new-placa" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Placa
              </label>
              <input
                id="new-placa"
                type="text"
                required
                maxLength={7}
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                placeholder="Ex.: ABC1D23"
                className="w-full px-3.5 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>

            <div>
              <label htmlFor="new-modelo" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Modelo / Identificação
              </label>
              <input
                id="new-modelo"
                type="text"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
                placeholder="Ex.: Caminhão VW Delivery 9.170"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              />
            </div>

            <div>
              <label htmlFor="new-comb" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Combustível
              </label>
              <select
                id="new-comb"
                value={newFuel}
                onChange={(e) => setNewFuel(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F5B301]"
              >
                <option value="Diesel S10">Diesel S10</option>
                <option value="Diesel S500">Diesel S500</option>
                <option value="Gasolina">Gasolina</option>
                <option value="Etanol">Etanol</option>
              </select>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingNew}
                className="px-4 py-2 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {savingNew ? 'Salvando...' : 'Salvar placa'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
