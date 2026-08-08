import { getApiBaseUrl } from '../config';

export class ApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

type ErrorBody = {
  error?: string;
  statusCode?: number;
};

async function parseResponse<T>(response: Response, base: string): Promise<T> {
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const errBody = body as ErrorBody | null;
    throw new ApiError(
      errBody?.error ?? `Erro HTTP ${response.status}`,
      errBody?.statusCode ?? response.status,
    );
  }

  return body as T;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>,
): { base: string; url: URL } {
  const base = getApiBaseUrl();
  const url = new URL(path.startsWith('/') ? path : `/${path}`, `${base}/`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }

  return { base, url };
}

export async function apiGet<T>(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const { base, url } = buildUrl(path, query);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha de rede';
    throw new ApiError(
      `Não foi possível alcançar a API em ${base}. ${message}`,
      0,
    );
  }

  return parseResponse<T>(response, base);
}

export async function apiPost<T>(
  path: string,
  body: unknown,
): Promise<T> {
  const { base, url } = buildUrl(path);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha de rede';
    throw new ApiError(
      `Não foi possível alcançar a API em ${base}. ${message}`,
      0,
    );
  }

  return parseResponse<T>(response, base);
}
