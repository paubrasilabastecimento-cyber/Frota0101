import type { AiExtraction, RefuelingRecord, RefuelingStatus, User, Vehicle } from '../types.ts';

const TOKEN_STORAGE_KEY = 'pb_frota_token';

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

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status})`);
  }
  return data;
}

export async function loginRequest(usuario: string, senha: string): Promise<{ token: string; user: User }> {
  const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ usuario, senha }),
  });
  setStoredToken(res.token);
  return res;
}

export async function getSessionUser(): Promise<User | null> {
  if (!getStoredToken()) return null;
  try {
    const res = await apiRequest<{ user: User }>('/api/auth/me');
    return res.user;
  } catch {
    setStoredToken(null);
    return null;
  }
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  } finally {
    setStoredToken(null);
  }
}

export async function fetchVehicles(): Promise<Vehicle[]> {
  const res = await apiRequest<{ veiculos: Vehicle[] }>('/api/veiculos');
  return res.veiculos;
}

export async function addVehicle(payload: {
  placa: string;
  modelo: string;
  combustivel: string;
}): Promise<Vehicle> {
  const res = await apiRequest<{ veiculo: Vehicle }>('/api/veiculos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.veiculo;
}

export async function updateVehicle(
  placa: string,
  payload: { modelo?: string; combustivel?: string; ativo?: boolean },
): Promise<Vehicle> {
  const res = await apiRequest<{ veiculo: Vehicle }>(`/api/veiculos/${encodeURIComponent(placa)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.veiculo;
}

export async function fetchRefuelings(): Promise<RefuelingRecord[]> {
  const res = await apiRequest<{ abastecimentos: RefuelingRecord[] }>('/api/abastecimentos');
  return res.abastecimentos;
}

export async function inspectPhotosWithAi(fotos: string[]): Promise<AiExtraction> {
  const res = await apiRequest<{ leitura: AiExtraction }>('/api/conferir-fotos', {
    method: 'POST',
    body: JSON.stringify({ fotos }),
  });
  return res.leitura;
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
  const res = await apiRequest<{ abastecimento: RefuelingRecord }>('/api/abastecimentos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.abastecimento;
}

export async function fetchRefuelingPhotos(id: string): Promise<string[]> {
  const res = await apiRequest<{ fotos: string[] }>(`/api/abastecimentos/${encodeURIComponent(id)}/fotos`);
  return res.fotos;
}

export async function updateRefuelingStatus(
  id: string,
  payload: { status?: RefuelingStatus; obs?: string },
): Promise<RefuelingRecord> {
  const res = await apiRequest<{ abastecimento: RefuelingRecord }>(`/api/abastecimentos/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.abastecimento;
}

export async function deleteRefueling(id: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/abastecimentos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
