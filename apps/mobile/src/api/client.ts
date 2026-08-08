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

export async function apiGet<T>(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const base = getApiBaseUrl();
  const url = new URL(path.startsWith('/') ? path : `/${path}`, `${base}/`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }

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
