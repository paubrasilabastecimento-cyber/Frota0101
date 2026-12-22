export interface User {
  id: string;
  nome: string;
  adm: boolean;
}

export interface Vehicle {
  placa: string;
  modelo: string;
  combustivel: string;
  ativo: boolean;
  criadoEm: number;
}

export interface AiExtraction {
  placa: string | null;
  km: number | null;
  litros: number | null;
}

export type RefuelingStatus = 'Conferido' | 'Divergente' | 'Não conferido';

export interface RefuelingRecord {
  id: string;
  placa: string;
  km: number;
  litros: number;
  motorista: string;
  obs: string;
  por: string;
  porId: string;
  dia: string;
  hora: string;
  ts: number;
  status: RefuelingStatus;
  dif: string;
  leituraIA?: AiExtraction | null;
  fotosCount: number;
  revisadoPor?: string;
  revisadoEm?: number;
}

export interface ComparisonRow {
  campo: string;
  digitado: string;
  lido: string;
  confere: boolean;
}

export type PlatformTab = 'painel' | 'registrar' | 'abastecimentos' | 'frota';
