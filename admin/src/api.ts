/** کلاینت کوچک API. توکن‌ها فقط در sessionStorage می‌مانند (با بستن تب پاک می‌شوند). */
const BASE = '/api/v1';
const K = 'adm.tokens';

export class ApiError extends Error {
  constructor(message: string, public status: number, public details?: string[]) { super(message); }
}

type Tokens = { access: string; refresh: string };
const tokens = {
  get(): Tokens | null { try { return JSON.parse(sessionStorage.getItem(K) ?? 'null'); } catch { return null; } },
  set(t: Tokens) { sessionStorage.setItem(K, JSON.stringify(t)); },
  clear() { sessionStorage.removeItem(K); },
};

let onLogout: () => void = () => { };
export const setLogoutHandler = (fn: () => void) => { onLogout = fn; };

const send = (method: string, path: string, body?: unknown, access?: string) =>
  fetch(BASE + path, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(access ? { Authorization: `Bearer ${access}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  const t = tokens.get();
  if (!t) return Promise.resolve(false);
  refreshing ??= (async () => {
    try {
      const res = await send('POST', '/auth/refresh', { refreshToken: t.refresh });
      if (!res.ok) return false;
      const j = await res.json();
      tokens.set({ access: j.data.accessToken, refresh: j.data.refreshToken });
      return true;
    } catch { return false; } finally { setTimeout(() => (refreshing = null), 0); }
  })();
  return refreshing;
}

export interface Meta { total: number; page: number; limit: number; totalPages: number }

export async function api<T>(method: string, path: string, body?: unknown): Promise<{ data: T; meta?: Meta }> {
  let res: Response;
  try { res = await send(method, path, body, tokens.get()?.access); }
  catch { throw new ApiError('ارتباط با سرور برقرار نشد', 0); }

  if (res.status === 401 && (await refresh())) res = await send(method, path, body, tokens.get()?.access);
  else if (res.status === 401) { tokens.clear(); onLogout(); }

  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    const e = json?.error;
    throw new ApiError(e?.message ?? `خطا (${res.status})`, res.status, e?.details);
  }
  return { data: json.data as T, meta: json.meta };
}

export interface Me { id: string; name: string; phone: string; role: string }

/** فقط SUPER_ADMIN وارد می‌شود؛ توکنِ کاربر فروشگاه هرگز نگه داشته نمی‌شود. */
export async function login(phone: string, password: string): Promise<Me> {
  const res = await send('POST', '/auth/login', { phone, password });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(json?.error?.message ?? 'ورود ناموفق بود', res.status, json?.error?.details);
  if (json.data.user.role !== 'SUPER_ADMIN') throw new ApiError('این حساب مدیر پلتفرم نیست', 403);
  tokens.set({ access: json.data.accessToken, refresh: json.data.refreshToken });
  return json.data.user;
}

export const logout = () => tokens.clear();
export const hasSession = () => tokens.get() !== null;
