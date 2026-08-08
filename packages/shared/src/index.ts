/** Constantes e tipos compartilhados. */

export const APP_NAME = 'Radar do Combustível';

export const API_HEALTH_PATH = '/health';

export type HealthStatus = {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
};

/** UFs brasileiras (cadastro ANP combustível automotivo). */
export const BR_UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

export type BrUf = (typeof BR_UFS)[number];

export type AnpProduto = {
  produto: string;
  tancagem: number | null;
  unidMedidaTancagem: string | null;
  qtdeBicos: number | null;
};

export type AnpCombustivelItem = {
  codigoSIMP: string;
  autorizacao: string;
  dataPublicacao: string;
  razaoSocial: string;
  cnpj: string;
  endereco: string;
  complemento: string;
  bairro: string;
  cep: string;
  uf: string;
  municipio: string;
  distribuidora: string;
  dataVinculacao: string;
  classe: string;
  produtos: AnpProduto[];
  latitude: string;
  longitude: string;
  latitude_ANP4C: string;
  longitude_ANP4C: string;
  validacao: string;
  estimativaAcuracia: string;
  srid: string;
  src: string;
  dataObtencao: string;
  origemInformacao: string;
  situacaoConstatada: string;
  observacao: string;
  statusSIGAF: string;
  inadimplenciaPMQC: unknown[];
};

export type PostoRecord = {
  codigoSimp: string | null;
  cnpj: string;
  autorizacao: string | null;
  razaoSocial: string;
  endereco: string | null;
  complemento: string | null;
  bairro: string | null;
  cep: string | null;
  uf: string;
  municipio: string;
  bandeira: string | null;
  dataPublicacao: string | null;
  dataVinculacao: string | null;
  latitude: number | null;
  longitude: number | null;
  validacaoGeo: string | null;
  statusSigaf: string | null;
  srid: string | null;
  src: string | null;
  produtos: AnpProduto[];
};

export type PostoProdutoDto = {
  produto: string;
  tancagem: number | null;
  unidMedidaTancagem: string | null;
  qtdeBicos: number | null;
};

export type PostoSummaryDto = {
  id: number;
  codigoSimp: string | null;
  cnpj: string;
  razaoSocial: string;
  endereco: string | null;
  bairro: string | null;
  cep: string | null;
  uf: string;
  municipio: string;
  bandeira: string | null;
  latitude: number | null;
  longitude: number | null;
  statusSigaf: string | null;
  distanciaMetros?: number;
  score?: number | null;
  /** Último preço SHPC do produto pedido (quando `precoProduto` na query). */
  preco?: PostoPrecoDto | null;
};

export type PostoScoreDto = {
  score: number;
  penalty: number;
  formulaVersion: string;
  infracoes2y: number;
  infracoes2a5y: number;
  amostras2y: number;
  amostras2a5y: number;
  computedAt: string;
};

/** Resumo derivado da fiscalização aberta (aprox. painel ANP; não é o oficial). */
export type PostoQualidadeResumoDto = {
  janelaAnos: number;
  fiscalizacoes: number;
  amostrasColetadas: number;
  amostrasNaoConformes: number;
  infracoesQualidade: number;
  infracoesQuantidade: number;
  infracoesTotal: number;
  pmqcAbertoConformantes: number;
};

export type FiscalizacaoDto = {
  id: number;
  dataDf: string | null;
  numeroDocumento: string | null;
  segmento: string | null;
  procedimento: string | null;
  resultado: string | null;
  isInfracao: boolean;
};

export type PmqcAmostraDto = {
  id: number;
  amostraCodigo: string;
  dataColeta: string | null;
  grupoProduto: string | null;
  produto: string | null;
  conformeGeral: boolean | null;
  ensaios: Array<{
    ensaio: string;
    resultado: string | null;
    unidade: string | null;
    conforme: boolean | null;
  }>;
};

export type PostoPrecoDto = {
  produto: string;
  valorVenda: number;
  valorCompra: number | null;
  dataColeta: string;
  unidade: string | null;
};

export type PostoCompareItemDto = PostoSummaryDto & {
  preco: PostoPrecoDto | null;
};

/** Produtos SHPC usados em nearby/compare. */
export const SHPC_PRODUTOS = [
  'GASOLINA',
  'GASOLINA ADITIVADA',
  'ETANOL',
  'DIESEL',
  'DIESEL S10',
  'GNV',
] as const;

export type ShpcProduto = (typeof SHPC_PRODUTOS)[number];

export type PostoCompareResponseDto = {
  produto: string;
  count: number;
  disclaimer: string;
  items: PostoCompareItemDto[];
};

export type PostoDetailDto = PostoSummaryDto & {
  autorizacao: string | null;
  complemento: string | null;
  dataPublicacao: string | null;
  dataVinculacao: string | null;
  validacaoGeo: string | null;
  srid: string | null;
  src: string | null;
  produtos: PostoProdutoDto[];
  scoreDetail?: PostoScoreDto | null;
  precos?: PostoPrecoDto[];
  qualidadeResumo?: PostoQualidadeResumoDto;
};
