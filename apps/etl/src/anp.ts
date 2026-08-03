import { BR_UFS, type AnpCombustivelItem } from '@radar/shared';

const BASE_URL = process.env.ANP_REVENDEDORES_URL ?? 'https://revendedoresapi.anp.gov.br';

export type AnpPage = {
  status: number;
  title: string;
  succeeded: boolean;
  data: AnpCombustivelItem[];
  searchPageFilter: {
    filtroPesquisa: string;
    numeroPagina: number;
    tamanhoPagina: number;
    totalRegistro: number;
    totalPagina: number;
  };
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchCombustivelPage(
  uf: string,
  page: number,
  opts: { retries?: number } = {},
): Promise<AnpPage> {
  const retries = opts.retries ?? 6;
  const url = new URL('/v1/combustivel', BASE_URL);
  url.searchParams.set('uf', uf);
  url.searchParams.set('numeropagina', String(page));

  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      return (await res.json()) as AnpPage;
    }

    lastError = new Error(`ANP HTTP ${res.status} for ${url}`);
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === retries) break;

    const backoff = Math.min(30_000, 1000 * 2 ** attempt);
    console.warn(`[etl] ${lastError.message} — retry in ${backoff}ms`);
    await sleep(backoff);
  }

  throw lastError ?? new Error(`ANP request failed for ${url}`);
}

/** Busca todas as páginas de uma UF (tamanhoPagina padrão da ANP = 5000). */
export async function fetchCombustivelByUf(
  uf: string,
  opts: { delayMs?: number } = {},
): Promise<AnpCombustivelItem[]> {
  const delayMs = opts.delayMs ?? 500;
  const first = await fetchCombustivelPage(uf, 1);
  if (!first.succeeded) {
    throw new Error(`ANP failed for UF=${uf}: ${first.title}`);
  }

  const items = [...first.data];
  const totalPages = first.searchPageFilter.totalPagina || 1;

  for (let page = 2; page <= totalPages; page += 1) {
    await sleep(delayMs);
    const next = await fetchCombustivelPage(uf, page);
    if (!next.succeeded) {
      throw new Error(`ANP failed for UF=${uf} page=${page}: ${next.title}`);
    }
    items.push(...next.data);
  }

  console.log(
    `[etl] UF=${uf} registros=${items.length} (total ANP=${first.searchPageFilter.totalRegistro})`,
  );
  return items;
}

export function resolveUfs(scope: string | undefined): string[] {
  if (!scope || scope.trim() === '' || scope.trim().toUpperCase() === 'ALL') {
    return [...BR_UFS];
  }
  return scope
    .split(',')
    .map((u) => u.trim().toUpperCase())
    .filter(Boolean);
}
