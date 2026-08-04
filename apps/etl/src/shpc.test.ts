import assert from 'node:assert/strict';
import { unzipSync, zipSync } from 'fflate';
import { describe, it } from 'node:test';
import {
  mapShpcRow,
  parseBrDate,
  parseBrNumber,
  parseCsvLine,
  recentSemesters,
  stripBom,
} from './shpc.js';

describe('recentSemesters', () => {
  it('returns H2 then H1 when in second half', () => {
    const from = new Date(Date.UTC(2026, 7, 3));
    assert.deepEqual(recentSemesters(3, from), ['2026-02', '2026-01', '2025-02']);
  });

  it('returns H1 then previous H2 when in first half', () => {
    const from = new Date(Date.UTC(2026, 2, 1));
    assert.deepEqual(recentSemesters(2, from), ['2026-01', '2025-02']);
  });
});

describe('SHPC parsers', () => {
  it('strips BOM and parses BR number/date', () => {
    assert.equal(stripBom('\uFEFFRegiao'), 'Regiao');
    assert.equal(parseBrNumber('7,97'), 7.97);
    assert.equal(parseBrNumber('1.234,56'), 1234.56);
    assert.equal(parseBrNumber(''), null);
    assert.equal(parseBrDate('02/01/2026'), '2026-01-02');
    assert.equal(parseBrDate('bad'), null);
  });

  it('parses CSV with quotes and semicolon', () => {
    assert.deepEqual(parseCsvLine('a;"b;c";d'), ['a', 'b;c', 'd']);
    assert.deepEqual(parseCsvLine('x;y;z'), ['x', 'y', 'z']);
  });

  it('maps valid SHPC rows and rejects bad ones', () => {
    const header =
      'Regiao - Sigla;Estado - Sigla;Municipio;Revenda;CNPJ da Revenda;Nome da Rua;Numero Rua;Complemento;Bairro;Cep;Produto;Data da Coleta;Valor de Venda;Valor de Compra;Unidade de Medida;Bandeira';
    const headerIndex: Record<string, number> = {};
    parseCsvLine(header).forEach((h, i) => {
      headerIndex[h] = i;
    });

    const ok = mapShpcRow(
      parseCsvLine(
        'CO;DF;BRASILIA;POSTO X; 01.492.748/0003-83;RUA;1;;CENTRO;70000-000;GASOLINA;05/01/2026;6,27;;R$ / litro;VIBRA',
      ),
      headerIndex,
    );
    assert.ok(ok);
    assert.equal(ok!.cnpj, '01492748000383');
    assert.equal(ok!.produto, 'GASOLINA');
    assert.equal(ok!.valorVenda, 6.27);
    assert.equal(ok!.uf, 'DF');

    assert.equal(
      mapShpcRow(
        parseCsvLine(
          'CO;DF;BRASILIA;POSTO X;123;RUA;1;;CENTRO;70000-000;GASOLINA;05/01/2026;6,27;;R$ / litro;VIBRA',
        ),
        headerIndex,
      ),
      null,
    );
    assert.equal(
      mapShpcRow(
        parseCsvLine(
          'CO;DF;BRASILIA;POSTO X; 01.492.748/0003-83;RUA;1;;CENTRO;70000-000;AGUA;05/01/2026;6,27;;R$ / litro;VIBRA',
        ),
        headerIndex,
      ),
      null,
    );
  });

  it('roundtrips CSV inside a zip', () => {
    const csv = '\uFEFFa;b\n1;2\n';
    const zipped = zipSync({ 'precos.csv': new TextEncoder().encode(csv) });
    const files = unzipSync(zipped);
    const name = Object.keys(files).find((n) => n.endsWith('.csv'));
    assert.ok(name);
    const text = stripBom(new TextDecoder().decode(files[name!]));
    assert.equal(text.startsWith('a;b'), true);
  });
});
