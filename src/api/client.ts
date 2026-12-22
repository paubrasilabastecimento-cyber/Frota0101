import type { AiExtraction, RefuelingRecord, RefuelingStatus, User, Vehicle } from '../types.ts';
import { norm } from '../utils/format.ts';

const TOKEN_STORAGE_KEY = 'pb_frota_token';
const LOCAL_USER_KEY = 'pb_frota_local_user';
const LOCAL_VEHICLES_KEY = 'pb_frota_local_vehicles';
const LOCAL_RECORDS_KEY = 'pb_frota_local_records';
const LOCAL_PHOTO_PREFIX = 'pb_frota_local_photos_';

const DEFAULT_PLATES = [
  'NPR2601', 'OXO0532', 'OXO0542', 'OXO0552', 'OXO0782',
  'QFG1259', 'QSK6I01', 'QSK7D92', 'RLR8G79', 'RLT5J44',
  'RLT5J54', 'RLU3F59', 'RLU4H49', 'RLW0C17', 'SLB3J76',
  'SLB4A26', 'SLB4A56', 'SLC4B62', 'TOU7F39', 'TOZ8B20',
  'TOZ8B50',
];

const LOCAL_ACCOUNTS: Record<string, { nome: string; adm: boolean; digest: string }> = {
  diogines: {
    nome: 'Diógines',
    adm: false,
    digest: '9953bb1b2b98088b67e03b291ba09862a378a82f7c35fe572c8ac6a60d368e22',
  },
  djean: {
    nome: 'Djean',
    adm: false,
    digest: '9953bb1b2b98088b67e03b291ba09862a378a82f7c35fe572c8ac6a60d368e22',
  },
  g1009: {
    nome: 'Administrador (G1009)',
    adm: true,
    digest: 'fd15807b45ad1b42d0ae18aefd73ddf92ba0188b1422766bb02ad1d3f6a45bc9',
  },
};

let staticModeDetected =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLocalVehicles(): Vehicle[] {
  try {
    const raw = localStorage.getItem(LOCAL_VEHICLES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Vehicle[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const initial: Vehicle[] = DEFAULT_PLATES.map((placa) => ({
    placa,
    modelo: 'Veículo da Frota',
    combustivel: 'Diesel S10',
    ativo: true,
    criadoEm: Date.now(),
  }));
  try {
    localStorage.setItem(LOCAL_VEHICLES_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function saveLocalVehicles(list: Vehicle[]): void {
  try {
    localStorage.setItem(LOCAL_VEHICLES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function getLocalRecords(): RefuelingRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RefuelingRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalRecords(list: RefuelingRecord[]): void {
  try {
    localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function getLocalUser(): User | null {
  try {
    const raw = localStorage.getItem(LOCAL_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

function setLocalUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(LOCAL_USER_KEY);
    }
  } catch {
    // ignore
  }
}

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

class StaticHostUnavailableError extends Error {}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (staticModeDetected) {
    throw new StaticHostUnavailableError('Static mode');
  }
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
    staticModeDetected = true;
    throw new StaticHostUnavailableError('Static mode');
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status})`);
  }
  return data;
}

export async function loginRequest(usuario: string, senha: string): Promise<{ token: string; user: User }> {
  try {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario, senha }),
    });
    setStoredToken(res.token);
    return res;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) {
      throw err;
    }
    const id = norm(usuario);
    const acc = LOCAL_ACCOUNTS[id];
    const hash = await sha256Hex(`pb-frota-2026:${senha}`);
    if (!acc || acc.digest !== hash) {
      throw new Error('Usuário ou senha incorretos.');
    }
    const user: User = { id, nome: acc.nome, adm: acc.adm };
    setLocalUser(user);
    return { token: 'local-session', user };
  }
}

export async function getSessionUser(): Promise<User | null> {
  if (staticModeDetected) {
    return getLocalUser();
  }
  if (!getStoredToken()) {
    return getLocalUser();
  }
  try {
    const res = await apiRequest<{ user: User }>('/api/auth/me');
    return res.user;
  } catch (err) {
    if (err instanceof StaticHostUnavailableError) {
      return getLocalUser();
    }
    setStoredToken(null);
    return null;
  }
}

export async function logoutRequest(): Promise<void> {
  try {
    if (!staticModeDetected) {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // ignore
  } finally {
    setStoredToken(null);
    setLocalUser(null);
  }
}

export async function fetchVehicles(): Promise<Vehicle[]> {
  try {
    const res = await apiRequest<{ veiculos: Vehicle[] }>('/api/veiculos');
    return res.veiculos;
  } catch (err) {
    if (err instanceof StaticHostUnavailableError) {
      return getLocalVehicles();
    }
    throw err;
  }
}

export async function addVehicle(payload: {
  placa: string;
  modelo: string;
  combustivel: string;
}): Promise<Vehicle> {
  try {
    const res = await apiRequest<{ veiculo: Vehicle }>('/api/veiculos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.veiculo;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    const cleanPlate = payload.placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(cleanPlate)) {
      throw new Error('Placa inválida. Use padrão brasileiro (ex.: ABC1D23 ou ABC1234).');
    }
    const list = getLocalVehicles();
    if (list.some((v) => v.placa === cleanPlate)) {
      throw new Error('Esta placa já está cadastrada na frota.');
    }
    const vehicle: Vehicle = {
      placa: cleanPlate,
      modelo: payload.modelo.trim() || 'Veículo da Frota',
      combustivel: payload.combustivel.trim() || 'Diesel S10',
      ativo: true,
      criadoEm: Date.now(),
    };
    list.push(vehicle);
    list.sort((a, b) => a.placa.localeCompare(b.placa));
    saveLocalVehicles(list);
    return vehicle;
  }
}

export async function updateVehicle(
  placa: string,
  payload: { modelo?: string; combustivel?: string; ativo?: boolean },
): Promise<Vehicle> {
  try {
    const res = await apiRequest<{ veiculo: Vehicle }>(`/api/veiculos/${encodeURIComponent(placa)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.veiculo;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    const list = getLocalVehicles();
    const target = list.find((v) => v.placa === placa);
    if (!target) throw new Error('Veículo não encontrado.');
    if (typeof payload.modelo === 'string' && payload.modelo.trim()) target.modelo = payload.modelo.trim();
    if (typeof payload.combustivel === 'string' && payload.combustivel.trim()) target.combustivel = payload.combustivel.trim();
    if (typeof payload.ativo === 'boolean') target.ativo = payload.ativo;
    saveLocalVehicles(list);
    return target;
  }
}

export async function fetchRefuelings(): Promise<RefuelingRecord[]> {
  try {
    const res = await apiRequest<{ abastecimentos: RefuelingRecord[] }>('/api/abastecimentos');
    return res.abastecimentos;
  } catch (err) {
    if (err instanceof StaticHostUnavailableError) {
      return getLocalRecords().sort((a, b) => b.ts - a.ts);
    }
    throw err;
  }
}

export async function inspectPhotosWithAi(fotos: string[]): Promise<AiExtraction> {
  try {
    const res = await apiRequest<{ leitura: AiExtraction }>('/api/conferir-fotos', {
      method: 'POST',
      body: JSON.stringify({ fotos }),
    });
    return res.leitura;
  } catch (err) {
    if (err instanceof StaticHostUnavailableError) {
      throw new Error(
        'Leitura automática por IA requer o servidor da plataforma. Você já pode salvar como não conferido.',
      );
    }
    throw err;
  }
}

export async function createRefueling(payload: {
  placa: string;
  km: number;
  litros: number;
  motorista: string;
  obs: string;
  dia: string;
  hora: string;
  ts: number;
  status: RefuelingStatus;
  dif: string;
  leituraIA: AiExtraction | null;
  fotos: string[];
}): Promise<RefuelingRecord> {
  try {
    const res = await apiRequest<{ abastecimento: RefuelingRecord }>('/api/abastecimentos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.abastecimento;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    const currentUser = getLocalUser();
    const id = `ab_${payload.ts}_${Math.random().toString(36).slice(2, 8)}`;
    const record: RefuelingRecord = {
      id,
      placa: payload.placa,
      km: Math.round(payload.km),
      litros: Math.round(payload.litros * 100) / 100,
      motorista: payload.motorista,
      obs: payload.obs,
      por: currentUser?.nome ?? 'Operador',
      porId: currentUser?.id ?? 'local',
      dia: payload.dia,
      hora: payload.hora,
      ts: payload.ts,
      status: payload.status,
      dif: payload.dif,
      leituraIA: payload.leituraIA,
      fotosCount: payload.fotos.length,
    };
    const records = getLocalRecords();
    records.unshift(record);
    saveLocalRecords(records);
    try {
      localStorage.setItem(`${LOCAL_PHOTO_PREFIX}${id}`, JSON.stringify(payload.fotos));
    } catch {
      // ignore quota limits
    }
    return record;
  }
}

export async function fetchRefuelingPhotos(id: string): Promise<string[]> {
  try {
    const res = await apiRequest<{ fotos: string[] }>(`/api/abastecimentos/${encodeURIComponent(id)}/fotos`);
    return res.fotos;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    try {
      const raw = localStorage.getItem(`${LOCAL_PHOTO_PREFIX}${id}`);
      if (!raw) throw new Error('Sem fotos salvas localmente.');
      const parsed = JSON.parse(raw) as string[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      throw new Error('Sem fotos disponíveis para este registro.');
    }
  }
}

export async function updateRefuelingStatus(
  id: string,
  payload: { status?: RefuelingStatus; obs?: string },
): Promise<RefuelingRecord> {
  try {
    const res = await apiRequest<{ abastecimento: RefuelingRecord }>(`/api/abastecimentos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.abastecimento;
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    const records = getLocalRecords();
    const target = records.find((r) => r.id === id);
    if (!target) throw new Error('Registro não encontrado.');
    const currentUser = getLocalUser();
    if (payload.status) {
      target.status = payload.status;
      if (payload.status === 'Conferido') target.dif = '';
      target.revisadoPor = currentUser?.nome ?? 'Administrador';
      target.revisadoEm = Date.now();
    }
    if (typeof payload.obs === 'string') target.obs = payload.obs;
    saveLocalRecords(records);
    return target;
  }
}

export async function deleteRefueling(id: string): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>(`/api/abastecimentos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (!(err instanceof StaticHostUnavailableError)) throw err;
    const records = getLocalRecords().filter((r) => r.id !== id);
    saveLocalRecords(records);
    try {
      localStorage.removeItem(`${LOCAL_PHOTO_PREFIX}${id}`);
    } catch {
      // ignore
    }
  }
}
