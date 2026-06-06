import { buildHeaders } from './authManager';

export interface WindowUsage {
  percentUtilized: number;
  resetsAt: Date;
}

export interface UsageData {
  session: WindowUsage | null;
  weekly: WindowUsage | null;
  fetchedAt: Date;
  rawResponse?: unknown;
}

export async function fetchUsage(
  orgId: string,
  sessionKey: string,
  log: (msg: string) => void = () => {}
): Promise<UsageData> {
  const url = `https://claude.ai/api/organizations/${orgId}/usage`;
  log(`[fetchUsage] GET ${url}`);

  const res = await fetch(url, { headers: buildHeaders(sessionKey) });
  log(`[fetchUsage] status: ${res.status}`);

  if (res.status === 401 || res.status === 403) {
    throw new AuthError('Session token expirado. Use "Claude Counter: Configurar Session Token" para atualizar.');
  }
  if (res.status === 429) {
    throw new RateLimitError('Rate limit atingido. Aguarde um momento.');
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    log(`[fetchUsage] body: ${body}`);
    throw new Error(`API retornou status ${res.status}`);
  }

  const raw = await res.json();
  log(`[fetchUsage] resposta: ${JSON.stringify(raw, null, 2)}`);

  return parseUsageResponse(raw);
}

function parseUsageResponse(raw: Record<string, unknown>): UsageData {
  return {
    session: parseWindow(raw['five_hour'] as Record<string, unknown> | undefined),
    weekly: parseWindow(raw['seven_day'] as Record<string, unknown> | undefined),
    fetchedAt: new Date(),
    rawResponse: raw,
  };
}

function parseWindow(w: Record<string, unknown> | undefined): WindowUsage | null {
  if (!w || typeof w !== 'object') return null;

  // Suporta múltiplas variações de nome de campo da API
  const pct =
    asNumber(w['percent_utilized']) ??
    asNumber(w['percent_claude_utilized']) ??
    toPercent(asNumber(w['utilization'])) ??   // formato SSE (0-1 → 0-100)
    asNumber(w['usage_pct']);

  const resetRaw =
    asString(w['resets_at']) ??
    asString(w['reset_time']) ??
    asString(w['reset_at']);

  if (pct === undefined || !resetRaw) return null;

  const resetsAt = new Date(resetRaw);
  if (isNaN(resetsAt.getTime())) return null;

  return {
    percentUtilized: Math.min(100, Math.max(0, pct)),
    resetsAt,
  };
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && isFinite(v)) return v;
  return undefined;
}

function asString(v: unknown): string | undefined {
  if (typeof v === 'string' && v.length > 0) return v;
  return undefined;
}

function toPercent(v: number | undefined): number | undefined {
  if (v === undefined) return undefined;
  // Se o valor for <= 1, assume escala 0-1 e converte para 0-100
  if (v >= 0 && v <= 1) return v * 100;
  return v;
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export function formatCountdown(resetsAt: Date): string {
  const now = Date.now();
  const diffMs = resetsAt.getTime() - now;

  if (diffMs <= 0) return 'resetando...';

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}
