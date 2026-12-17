import type { AuthUser } from '@/types/api';
import { readableApiError } from './format';

/**
 * Usa o proxy same-origin `/api` (configurado no vercel.json e vite.config.ts) por padrão,
 * eliminando bloqueio de cookies de terceiros no Safari, Brave e guia anônima.
 * Permite override opcional via `localStorage.sgci_api_url` ou `VITE_API_URL`.
 */
export function getApiBaseUrl(): string {
  try {
    const custom = localStorage.getItem('sgci_api_url');
    if (custom) return custom.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  return '/api';
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem('user_data');
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setStoredSession(user: AuthUser, csrfToken?: string): void {
  try {
    localStorage.setItem('user_data', JSON.stringify(user));
    if (csrfToken) localStorage.setItem('csrf_token', csrfToken);
  } catch {
    // ignore
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem('user_data');
    localStorage.removeItem('csrf_token');
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('sgci-draft-v2:') || k.startsWith('sgci-rascunho:'))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, detail: unknown) {
    super(readableApiError(detail));
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

// Hooks globais registrados pelo AuthProvider para reauth silencioso e step-up
type ReauthHandler = () => Promise<boolean>;
type StepUpHandler = (opts: { title?: string; message?: string }) => Promise<string | null>;

let reauthHandler: ReauthHandler | null = null;
let stepUpHandler: StepUpHandler | null = null;

export function registerAuthHandlers(handlers: {
  onReauth: ReauthHandler;
  onStepUp: StepUpHandler;
}) {
  reauthHandler = handlers.onReauth;
  stepUpHandler = handlers.onStepUp;
}

export async function requestStepUpToken(opts: { title?: string; message?: string } = {}): Promise<string | null> {
  if (!stepUpHandler) return null;
  return stepUpHandler(opts);
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  stepUpToken?: string | null;
  rawResponse?: boolean;
  skipAuth?: boolean;
}

export async function apiFetch(endpoint: string, options: ApiRequestOptions = {}): Promise<Response> {
  const base = getApiBaseUrl();
  let clean = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  // Vercel's `/api/:path*` rewrite returns 404 on URLs ending in a trailing slash
  // (e.g. `/api/equipments/?limit=20`). Strip trailing slashes before `?` or end-of-path
  // when using the same-origin `/api` proxy (POST/GET `/lessons` is rewritten to `/lessons/`).
  if (base === '/api') {
    const qIdx = clean.indexOf('?');
    const pathPart = qIdx >= 0 ? clean.slice(0, qIdx) : clean;
    const queryPart = qIdx >= 0 ? clean.slice(qIdx) : '';
    const trimmed = pathPart.length > 1 ? pathPart.replace(/\/+$/, '') : pathPart;
    clean = `${trimmed}${queryPart}`;
  }
  const url = `${base}${clean}`;

  const method = (options.method || 'GET').toUpperCase();
  const isFormData = options.body instanceof FormData;
  const isUrlParams = options.body instanceof URLSearchParams;

  const buildInit = (): RequestInit => {
    const headers: Record<string, string> = {};
    if (!isFormData && !isUrlParams && options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (isUrlParams) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !options.skipAuth) {
      const csrf = localStorage.getItem('csrf_token');
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }
    if (options.stepUpToken) {
      headers['X-Step-Up-Token'] = options.stepUpToken;
    }
    if (options.headers) {
      Object.assign(headers, options.headers);
    }

    let body: BodyInit | undefined;
    if (options.body !== undefined) {
      if (isFormData || isUrlParams || typeof options.body === 'string') {
        body = options.body as BodyInit;
      } else {
        body = JSON.stringify(options.body);
      }
    }

    return {
      ...options,
      method,
      headers,
      body,
      credentials: 'include',
    };
  };

  let res = await fetch(url, buildInit());

  if (res.status === 401 && !options.skipAuth && reauthHandler) {
    const recovered = await reauthHandler();
    if (recovered) {
      res = await fetch(url, buildInit());
    }
  }

  return res;
}

export async function apiJson<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {
  const res = await apiFetch(endpoint, options);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? data ?? res.statusText);
  }
  return data as T;
}

export async function apiJsonWithTotal<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<{ items: T; total: number }> {
  const res = await apiFetch(endpoint, options);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? data ?? res.statusText);
  }
  const headerTotal = parseInt(res.headers.get('X-Total-Count') || '', 10);
  const items = data as T;
  const total = Number.isNaN(headerTotal) ? (Array.isArray(items) ? items.length : 0) : headerTotal;
  return { items, total };
}

export async function apiDownload(endpoint: string, fallbackFilename: string): Promise<void> {
  const res = await apiFetch(endpoint);
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.detail ?? 'Falha ao baixar arquivo.');
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
