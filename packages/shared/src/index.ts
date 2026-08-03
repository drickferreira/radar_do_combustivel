/** Constantes e tipos compartilhados. */

export const APP_NAME = 'Radar do Combustível';

export const API_HEALTH_PATH = '/health';

export type HealthStatus = {
  status: 'ok';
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
};
