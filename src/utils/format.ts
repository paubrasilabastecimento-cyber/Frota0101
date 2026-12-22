import type { AiExtraction, ComparisonRow, RefuelingRecord, RefuelingStatus } from '../types.ts';

export function norm(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function num(value: number, maxDecimals = 2): string {
  return Number(value).toLocaleString('pt-BR', {
    maximumFractionDigits: maxDecimals,
  });
}

export function hoje(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function brDate(isoDate: string): string {
  if (!isoDate || !isoDate.includes('-')) return isoDate;
  return isoDate.split('-').reverse().join('/');
}

export function parseLitrosInput(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export async function reduzirImagem(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem.');
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function compararLeituraComDados(
  dados: { placa: string; km: number; litros: number },
  leitura: AiExtraction,
): {
  linhas: ComparisonRow[];
  status: RefuelingStatus;
  dif: string;
} {
  const limpaPlaca = (t: string | null) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  const placaOk = Boolean(leitura.placa) && limpaPlaca(leitura.placa) === dados.placa;
  const kmOk = leitura.km !== null && Math.round(Number(leitura.km)) === Math.round(dados.km);
  const litrosOk = leitura.litros !== null && Math.abs(Number(leitura.litros) - dados.litros) < 0.05;

  const linhas: ComparisonRow[] = [
    {
      campo: 'Placa',
      digitado: dados.placa,
      lido: leitura.placa ?? 'Ilegível',
      confere: placaOk,
    },
    {
      campo: 'KM',
      digitado: num(dados.km, 0),
      lido: leitura.km !== null ? num(leitura.km, 0) : 'Ilegível',
      confere: kmOk,
    },
    {
      campo: 'Litros',
      digitado: `${num(dados.litros)} L`,
      lido: leitura.litros !== null ? `${num(leitura.litros)} L` : 'Ilegível',
      confere: litrosOk,
    },
  ];

  const erros = linhas.filter((l) => !l.confere);
  const status: RefuelingStatus = erros.length > 0 ? 'Divergente' : 'Conferido';
  const dif = erros.map((e) => `${e.campo}: foto ${e.lido}`).join('; ');

  return { linhas, status, dif };
}

export function exportCsv(records: RefuelingRecord[]): void {
  const escCsv = (val: unknown): string => {
    const s = String(val ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""');
    return `"${s}"`;
  };
  const header = [
    'Data',
    'Hora',
    'Quem registrou',
    'Placa',
    'Motorista',
    'KM',
    'Litros',
    'Obs',
    'Conferência',
    'Divergência',
  ];
  const rows = records.map((r) => [
    brDate(r.dia),
    r.hora,
    r.por,
    r.placa,
    r.motorista,
    r.km,
    String(r.litros).replace('.', ','),
    r.obs,
    r.status,
    r.dif,
  ]);
  const content = '\ufeff' + [header, ...rows].map((row) => row.map(escCsv).join(';')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `abastecimentos_${hoje()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
