import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const KEY_PATH = path.join(DATA_DIR, '.session-key');

fs.mkdirSync(PHOTOS_DIR, { recursive: true });

const DEFAULT_PLATES = [
  'NPR2601', 'OXO0532', 'OXO0542', 'OXO0552', 'OXO0782',
  'QFG1259', 'QSK6I01', 'QSK7D92', 'RLR8G79', 'RLT5J44',
  'RLT5J54', 'RLU3F59', 'RLU4H49', 'RLW0C17', 'SLB3J76',
  'SLB4A26', 'SLB4A56', 'SLC4B62', 'TOU7F39', 'TOZ8B20',
  'TOZ8B50',
];

export interface VehicleRecord {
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
  status: 'Conferido' | 'Divergente' | 'Não conferido';
  dif: string;
  leituraIA?: AiExtraction | null;
  fotosCount: number;
  revisadoPor?: string;
  revisadoEm?: number;
}

interface StoreData {
  veiculos: VehicleRecord[];
  abastecimentos: RefuelingRecord[];
}

interface UserAccount {
  id: string;
  nome: string;
  adm: boolean;
  salt: string;
  hash: string;
}

interface SessionUser {
  id: string;
  nome: string;
  adm: boolean;
}

interface AuthenticatedRequest extends Request {
  user?: SessionUser;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (fs.existsSync(KEY_PATH)) {
    const existing = fs.readFileSync(KEY_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(KEY_PATH, generated, { mode: 0o600 });
  return generated;
}

const SESSION_SECRET = getSessionSecret();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createAccount(id: string, nome: string, adm: boolean, initialSecret: string): UserAccount {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id,
    nome,
    adm,
    salt,
    hash: hashPassword(initialSecret, salt),
  };
}

const USERS: Record<string, UserAccount> = {
  diogines: createAccount('diogines', 'Diógines', false, 'Frota'),
  djean: createAccount('djean', 'Djean', false, 'Frota'),
  g1009: createAccount('g1009', 'Administrador (G1009)', true, 'Frota01'),
};

function signToken(user: SessionUser): string {
  const payload = {
    id: user.id,
    nome: user.nome,
    adm: user.adm,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      id?: string;
      nome?: string;
      adm?: boolean;
      exp?: number;
    };
    if (!parsed.id || !parsed.exp || parsed.exp < Date.now()) return null;
    const account = USERS[parsed.id];
    if (!account) return null;
    return { id: account.id, nome: account.nome, adm: account.adm };
  } catch {
    return null;
  }
}

function loadStore(): StoreData {
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      veiculos: DEFAULT_PLATES.map((placa) => ({
        placa,
        modelo: 'Veículo da Frota',
        combustivel: 'Diesel S10',
        ativo: true,
        criadoEm: Date.now(),
      })),
      abastecimentos: [],
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const veiculos = Array.isArray(parsed.veiculos) && parsed.veiculos.length > 0
      ? parsed.veiculos
      : DEFAULT_PLATES.map((placa) => ({
          placa,
          modelo: 'Veículo da Frota',
          combustivel: 'Diesel S10',
          ativo: true,
          criadoEm: Date.now(),
        }));
    const abastecimentos = Array.isArray(parsed.abastecimentos) ? parsed.abastecimentos : [];
    return { veiculos, abastecimentos };
  } catch {
    return {
      veiculos: DEFAULT_PLATES.map((placa) => ({
        placa,
        modelo: 'Veículo da Frota',
        combustivel: 'Diesel S10',
        ativo: true,
        criadoEm: Date.now(),
      })),
      abastecimentos: [],
    };
  }
}

let store: StoreData = loadStore();

function saveStore(): void {
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function isValidRecordId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{4,64}$/.test(id);
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = token ? verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  req.user = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user?.adm) {
    res.status(403).json({ error: 'Acesso restrito ao administrador.' });
    return;
  }
  next();
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType: mime, base64: match[2] };
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

// --- Auth Endpoints ---
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { usuario, senha } = req.body as { usuario?: string; senha?: string };
  if (typeof usuario !== 'string' || typeof senha !== 'string') {
    res.status(400).json({ error: 'Informe usuário e senha.' });
    return;
  }
  const normalizedId = normalizeText(usuario);
  const account = USERS[normalizedId];
  if (!account || !verifyPassword(senha, account.salt, account.hash)) {
    res.status(401).json({ error: 'Usuário ou senha incorretos.' });
    return;
  }
  const sessionUser: SessionUser = { id: account.id, nome: account.nome, adm: account.adm };
  const token = signToken(sessionUser);
  res.json({ token, user: sessionUser });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// --- Fleet Vehicles Endpoints ---
app.get('/api/veiculos', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ veiculos: store.veiculos });
});

app.post('/api/veiculos', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { placa, modelo, combustivel } = req.body as {
    placa?: string;
    modelo?: string;
    combustivel?: string;
  };
  const cleanPlate = String(placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(cleanPlate)) {
    res.status(400).json({ error: 'Placa inválida. Use padrão brasileiro (ex.: ABC1D23 ou ABC1234).' });
    return;
  }
  if (store.veiculos.some((v) => v.placa === cleanPlate)) {
    res.status(409).json({ error: 'Esta placa já está cadastrada na frota.' });
    return;
  }
  const vehicle: VehicleRecord = {
    placa: cleanPlate,
    modelo: String(modelo ?? 'Veículo da Frota').trim().slice(0, 80) || 'Veículo da Frota',
    combustivel: String(combustivel ?? 'Diesel S10').trim().slice(0, 40) || 'Diesel S10',
    ativo: true,
    criadoEm: Date.now(),
  };
  store.veiculos.push(vehicle);
  store.veiculos.sort((a, b) => a.placa.localeCompare(b.placa));
  saveStore();
  res.status(201).json({ veiculo: vehicle });
});

app.patch('/api/veiculos/:placa', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const placa = String(req.params.placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const vehicle = store.veiculos.find((v) => v.placa === placa);
  if (!vehicle) {
    res.status(404).json({ error: 'Veículo não encontrado.' });
    return;
  }
  const { modelo, combustivel, ativo } = req.body as {
    modelo?: string;
    combustivel?: string;
    ativo?: boolean;
  };
  if (typeof modelo === 'string' && modelo.trim()) {
    vehicle.modelo = modelo.trim().slice(0, 80);
  }
  if (typeof combustivel === 'string' && combustivel.trim()) {
    vehicle.combustivel = combustivel.trim().slice(0, 40);
  }
  if (typeof ativo === 'boolean') {
    vehicle.ativo = ativo;
  }
  saveStore();
  res.json({ veiculo: vehicle });
});

// --- Gemini AI Photo Inspection Endpoint ---
app.post('/api/conferir-fotos', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { fotos } = req.body as { fotos?: unknown };
  if (!Array.isArray(fotos) || fotos.length !== 3) {
    res.status(400).json({ error: 'Envie exatamente as 3 fotos obrigatórias (Placa, KM e Litros) para conferência.' });
    return;
  }

  const parsedImages: Array<{ mimeType: string; base64: string }> = [];
  for (const item of fotos) {
    if (typeof item !== 'string') {
      res.status(400).json({ error: 'Formato de foto inválido.' });
      return;
    }
    const parsed = parseDataUrl(item);
    if (!parsed) {
      res.status(400).json({ error: 'Uma das fotos não está em formato JPEG/PNG/WebP válido.' });
      return;
    }
    parsedImages.push(parsed);
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'IA de leitura de fotos não configurada no servidor. É possível salvar como não conferido.',
    });
    return;
  }

  try {
    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [
      {
        type: 'text',
        text:
          'Você é um auditor de abastecimento de frota. Leia com atenção as 3 fotos enviadas:\n' +
          '- Foto 1 (Placa): identifique os 7 caracteres da placa do veículo (sem hífen, ex.: NPR2601 ou QSK6I01). Se não estiver visível ou legível, retorne "".\n' +
          '- Foto 2 (KM no painel): identifique o odômetro total do veículo em quilômetros (número inteiro; ignore odômetro parcial/trip e não confunda ponto de milhar como decimal — ex.: 148.230 equivale a 148230). Se ilegível, retorne 0.\n' +
          '- Foto 3 (Litros na bomba): identifique o volume abastecido em LITROS no visor da bomba (NÃO pegue o valor total em reais R$ e NÃO pegue o preço por litro). Se ilegível, retorne 0.\n' +
          'Responda APENAS com JSON válido contendo {"placa": string, "km": number, "litros": number}. Não invente valores.',
      },
    ];

    parsedImages.forEach((img, index) => {
      inputBlocks.push({ type: 'text', text: `Foto ${index + 1}:` });
      inputBlocks.push({ type: 'image', mime_type: img.mimeType, data: img.base64 });
    });

    const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
    let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
    let lastError: unknown = null;

    for (const modelName of modelsToTry) {
      try {
        interaction = await ai.interactions.create({
          model: modelName,
          input: inputBlocks,
          ...(modelName === 'gemini-helium' ? { generation_config: { thinking_level: 'low' as const } } : {}),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                placa: { type: 'string', description: 'Placa do veículo na foto 1 (7 caracteres sem hífen) ou "" se ilegível.' },
                km: { type: 'number', description: 'Odômetro total inteiro na foto 2 ou 0 se ilegível.' },
                litros: { type: 'number', description: 'Volume em litros na bomba na foto 3 ou 0 se ilegível.' },
              },
              required: ['placa', 'km', 'litros'],
            },
          },
        });
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('429') && !msg.includes('RESOURCE_EXHAUSTED') && !msg.includes('503')) {
          throw err;
        }
      }
    }

    if (!interaction) {
      throw lastError ?? new Error('Limite de uso da IA atingido temporariamente.');
    }

    const rawText = (interaction.output_text ?? '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');
    const parsed = JSON.parse(rawText || '{}') as {
      placa?: unknown;
      km?: unknown;
      litros?: unknown;
    };

    const rawPlaca = typeof parsed.placa === 'string'
      ? parsed.placa.toUpperCase().replace(/[^A-Z0-9]/g, '')
      : '';
    const rawKm = Number(parsed.km);
    const rawLitros = Number(parsed.litros);

    const result: AiExtraction = {
      placa: rawPlaca || null,
      km: Number.isFinite(rawKm) && rawKm > 0 ? Math.round(rawKm) : null,
      litros: Number.isFinite(rawLitros) && rawLitros > 0 ? Math.round(rawLitros * 100) / 100 : null,
    };

    res.json({ leitura: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao ler fotos.';
    console.error('Erro Gemini /api/conferir-fotos:', msg);
    if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      res.status(502).json({ error: 'Chave da API Gemini inválida ou sem permissão. Verifique Settings > Secrets.' });
      return;
    }
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'Limite de uso da IA atingido temporariamente. Você pode salvar como não conferido.' });
      return;
    }
    res.status(502).json({ error: 'Não foi possível ler as fotos com a IA no momento. Você pode salvar como não conferido.' });
  }
});

// --- Refueling Records Endpoints ---
app.get('/api/abastecimentos', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  const sorted = [...store.abastecimentos].sort((a, b) => b.ts - a.ts);
  res.json({ abastecimentos: sorted });
});

app.post('/api/abastecimentos', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as {
    placa?: string;
    km?: number;
    litros?: number;
    motorista?: string;
    obs?: string;
    dia?: string;
    hora?: string;
    ts?: number;
    status?: string;
    dif?: string;
    leituraIA?: AiExtraction | null;
    fotos?: unknown;
  };

  const placa = String(body.placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const km = Number(body.km);
  const litros = Number(body.litros);
  const motorista = String(body.motorista ?? '').trim().slice(0, 80);
  const obs = String(body.obs ?? '').trim().slice(0, 240);

  if (!placa || !store.veiculos.some((v) => v.placa === placa)) {
    res.status(400).json({ error: 'Placa não pertence à frota cadastrada.' });
    return;
  }
  if (!Number.isFinite(km) || km <= 0) {
    res.status(400).json({ error: 'Quilometragem inválida.' });
    return;
  }
  if (!Number.isFinite(litros) || litros <= 0) {
    res.status(400).json({ error: 'Quantidade de litros inválida.' });
    return;
  }
  if (!motorista) {
    res.status(400).json({ error: 'Informe o nome do motorista.' });
    return;
  }

  if (!Array.isArray(body.fotos) || body.fotos.length !== 3) {
    res.status(400).json({ error: 'São necessárias exatamente 3 fotos (Placa, KM e Litros).' });
    return;
  }

  const sanitizedPhotos: string[] = [];
  for (const item of body.fotos) {
    if (typeof item !== 'string' || !parseDataUrl(item)) {
      res.status(400).json({ error: 'Uma das fotos enviadas é inválida.' });
      return;
    }
    sanitizedPhotos.push(item);
  }

  const allowedStatus = new Set(['Conferido', 'Divergente', 'Não conferido']);
  const status = allowedStatus.has(String(body.status))
    ? (body.status as RefuelingRecord['status'])
    : 'Não conferido';

  const now = new Date();
  const id = `ab_${now.getTime()}_${crypto.randomBytes(4).toString('hex')}`;
  const dia = typeof body.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dia)
    ? body.dia
    : now.toLocaleDateString('en-CA');
  const hora = typeof body.hora === 'string' && /^\d{2}:\d{2}$/.test(body.hora)
    ? body.hora
    : now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const record: RefuelingRecord = {
    id,
    placa,
    km: Math.round(km),
    litros: Math.round(litros * 100) / 100,
    motorista,
    obs,
    por: req.user!.nome,
    porId: req.user!.id,
    dia,
    hora,
    ts: typeof body.ts === 'number' && Number.isFinite(body.ts) ? body.ts : now.getTime(),
    status,
    dif: String(body.dif ?? '').trim().slice(0, 300),
    leituraIA: body.leituraIA ?? null,
    fotosCount: sanitizedPhotos.length,
  };

  const photoFilePath = path.join(PHOTOS_DIR, `${id}.json`);
  fs.writeFileSync(photoFilePath, JSON.stringify({ fotos: sanitizedPhotos }), 'utf8');

  store.abastecimentos.unshift(record);
  saveStore();
  res.status(201).json({ abastecimento: record });
});

app.get('/api/abastecimentos/:id/fotos', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'ID inválido.' });
    return;
  }
  const record = store.abastecimentos.find((r) => r.id === id);
  if (!record) {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }
  if (!req.user!.adm && record.porId !== req.user!.id) {
    res.status(403).json({ error: 'Sem permissão para visualizar estas fotos.' });
    return;
  }
  const photoFilePath = path.join(PHOTOS_DIR, `${id}.json`);
  if (!fs.existsSync(photoFilePath)) {
    res.status(404).json({ error: 'Fotos não encontradas para este registro.' });
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(photoFilePath, 'utf8')) as { fotos?: string[] };
    res.json({ fotos: Array.isArray(parsed.fotos) ? parsed.fotos : [] });
  } catch {
    res.status(500).json({ error: 'Erro ao carregar fotos.' });
  }
});

app.patch('/api/abastecimentos/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'ID inválido.' });
    return;
  }
  const record = store.abastecimentos.find((r) => r.id === id);
  if (!record) {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }
  const { status, obs } = req.body as { status?: string; obs?: string };
  if (status === 'Conferido' || status === 'Divergente' || status === 'Não conferido') {
    record.status = status;
    if (status === 'Conferido') {
      record.dif = '';
    }
    record.revisadoPor = req.user!.nome;
    record.revisadoEm = Date.now();
  }
  if (typeof obs === 'string') {
    record.obs = obs.trim().slice(0, 240);
  }
  saveStore();
  res.json({ abastecimento: record });
});

app.delete('/api/abastecimentos/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'ID inválido.' });
    return;
  }
  const idx = store.abastecimentos.findIndex((r) => r.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }
  store.abastecimentos.splice(idx, 1);
  saveStore();
  const photoFilePath = path.join(PHOTOS_DIR, `${id}.json`);
  if (fs.existsSync(photoFilePath)) {
    fs.unlinkSync(photoFilePath);
  }
  res.json({ ok: true });
});

// --- Frontend Serving (Vite Dev Middleware or Production Static) ---
async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Abastecimento da Frota rodando em http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar o servidor:', err);
  process.exit(1);
});
