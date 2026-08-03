import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeAnpItem, parseBrDate, parseCoord, digitsOnly } from './normalize.js';
import type { AnpCombustivelItem } from '@radar/shared';

describe('normalize', () => {
  it('parses BR dates and coords', () => {
    assert.equal(parseBrDate('31/12/2024'), '2024-12-31');
    assert.equal(parseBrDate(''), null);
    assert.equal(parseCoord('-15.82464472'), -15.82464472);
    assert.equal(digitsOnly('57.329.373/0001-28'), '57329373000128');
  });

  it('normalizes a valid ANP item', () => {
    const item = {
      codigoSIMP: '1306770',
      autorizacao: 'PR/DF0248645',
      dataPublicacao: '31/12/2024',
      razaoSocial: 'POSTO TESTE LTDA',
      cnpj: '57.329.373/0001-28',
      endereco: 'RUA A',
      complemento: '',
      bairro: 'CENTRO',
      cep: '70000000',
      uf: 'df',
      municipio: 'BRASILIA',
      distribuidora: 'VIBRA',
      dataVinculacao: '16/01/2025',
      classe: '',
      produtos: [{ produto: 'GASOLINA C COMUM', tancagem: 10, unidMedidaTancagem: 'm³', qtdeBicos: 4 }],
      latitude: '-15.82464472',
      longitude: '-47.91737113',
      latitude_ANP4C: '',
      longitude_ANP4C: '',
      validacao: 'ok',
      estimativaAcuracia: '',
      srid: '4674',
      src: 'SIRGAS2000',
      dataObtencao: '',
      origemInformacao: '',
      situacaoConstatada: '',
      observacao: '',
      statusSIGAF: '',
      inadimplenciaPMQC: [],
    } satisfies AnpCombustivelItem;

    const posto = normalizeAnpItem(item);
    assert.ok(posto);
    assert.equal(posto.cnpj, '57329373000128');
    assert.equal(posto.uf, 'DF');
    assert.equal(posto.latitude, -15.82464472);
    assert.equal(posto.produtos.length, 1);
  });

  it('rejects invalid CNPJ', () => {
    const item = {
      codigoSIMP: '1',
      autorizacao: '',
      dataPublicacao: '',
      razaoSocial: 'X',
      cnpj: '123',
      endereco: '',
      complemento: '',
      bairro: '',
      cep: '',
      uf: 'DF',
      municipio: 'BRASILIA',
      distribuidora: '',
      dataVinculacao: '',
      classe: '',
      produtos: [],
      latitude: '',
      longitude: '',
      latitude_ANP4C: '',
      longitude_ANP4C: '',
      validacao: '',
      estimativaAcuracia: '',
      srid: '',
      src: '',
      dataObtencao: '',
      origemInformacao: '',
      situacaoConstatada: '',
      observacao: '',
      statusSIGAF: '',
      inadimplenciaPMQC: [],
    } satisfies AnpCombustivelItem;
    assert.equal(normalizeAnpItem(item), null);
  });
});
