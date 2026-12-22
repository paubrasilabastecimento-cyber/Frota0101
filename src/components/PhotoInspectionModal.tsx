import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { fetchRefuelingPhotos, updateRefuelingStatus } from '../api/client.ts';
import type { RefuelingRecord, User } from '../types.ts';
import { brDate, num } from '../utils/format.ts';
import { MercosulPlate } from './MercosulPlate.tsx';
import { StatusText } from './StatusText.tsx';

interface PhotoInspectionModalProps {
  record: RefuelingRecord | null;
  user: User;
  onClose: () => void;
  onUpdated: (record: RefuelingRecord) => void;
}

const LABELS = [
  '1. Placa do veículo',
  '2. KM no painel',
  '3. Litros na bomba',
];

export function PhotoInspectionModal({
  record,
  user,
  onClose,
  onUpdated,
}: PhotoInspectionModalProps) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    if (!record) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setPhotos([]);
    fetchRefuelingPhotos(record.id)
      .then((list) => {
        if (!cancelled) setPhotos(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Sem fotos disponíveis.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [record]);

  if (!record) return null;

  async function handleApprove() {
    if (!record) return;
    setApproving(true);
    try {
      const updated = await updateRefuelingStatus(record.id, { status: 'Conferido' });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aprovar.');
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <MercosulPlate placa={record.placa} size="md" />
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <span className="font-mono tabular-nums">{num(record.litros)} L</span>
                <span>·</span>
                <span className="font-mono tabular-nums">KM {num(record.km, 0)}</span>
                <span>·</span>
                <span>{record.motorista}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {brDate(record.dia)} às {record.hora} · Registrado por {record.por}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusText status={record.status} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar fotos"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {record.dif && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-300">
              Divergência apontada: {record.dif}
            </div>
          )}

          {record.leituraIA && (
            <div className="grid grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">IA Placa</span>
                <strong className="font-mono text-slate-900 dark:text-white">{record.leituraIA.placa ?? 'Ilegível'}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">IA KM</span>
                <strong className="font-mono text-slate-900 dark:text-white">{record.leituraIA.km !== null ? num(record.leituraIA.km, 0) : 'Ilegível'}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">IA Litros</span>
                <strong className="font-mono text-slate-900 dark:text-white">{record.leituraIA.litros !== null ? `${num(record.leituraIA.litros)} L` : 'Ilegível'}</strong>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Carregando fotos...</span>
            </div>
          ) : error ? (
            <p className="text-sm text-red-700 dark:text-red-400 text-center py-10">{error}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {photos.map((src, i) => (
                <div
                  key={i}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950"
                >
                  <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {LABELS[i] ?? `Foto ${i + 1}`}
                  </div>
                  <img
                    src={src}
                    alt={LABELS[i] ?? `Foto ${i + 1}`}
                    className="w-full h-56 object-contain bg-black/5 dark:bg-black/40"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {record.revisadoPor ? `Aprovado por ${record.revisadoPor}` : 'Auditoria fotográfica'}
          </span>
          <div className="flex items-center gap-2.5">
            {user.adm && record.status !== 'Conferido' && (
              <button
                type="button"
                disabled={approving}
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{approving ? 'Aprovando...' : 'Aprovar conferência'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
