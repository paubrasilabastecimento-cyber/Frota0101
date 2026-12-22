import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { RefuelingStatus } from '../types.ts';

interface StatusTextProps {
  status: RefuelingStatus;
}

export function StatusText({ status }: StatusTextProps) {
  if (status === 'Conferido') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Conferido</span>
      </span>
    );
  }
  if (status === 'Divergente') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Divergente</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Não conferido</span>
    </span>
  );
}
