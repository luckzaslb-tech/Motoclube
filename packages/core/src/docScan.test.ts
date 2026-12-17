import { describe, expect, it } from 'vitest';
import { findDates, parseDocScan } from './docScan';

const NOW = new Date(2026, 11, 17);

describe('leitura de documento pela foto', () => {
  it('acha datas em vários formatos e conserta O/0 do OCR', () => {
    expect(findDates('Venc. 10/O2/2027 e 5-3-27 ou 1 de março de 2028').map((d) => d.ymd)).toEqual(['2027-02-10', '2027-03-05', '2028-03-01']);
    expect(findDates('31/02/2027')).toEqual([]);
  });

  it('CNH: pega a validade (a data mais adiante), ignora nascimento e 1ª habilitação', () => {
    const text = `REPÚBLICA FEDERATIVA DO BRASIL
CARTEIRA NACIONAL DE HABILITAÇÃO
NOME RAFAEL SOUZA
DATA NASCIMENTO 12/05/1988
Nº REGISTRO VALIDADE 1ª HABILITAÇÃO
01234567890 14/08/2031 03/02/2008
CAT. HAB.
A
DATA EMISSÃO 15/08/2026`;
    expect(parseDocScan(text, NOW)).toEqual({ kind: 'cnh', dueDate: '2031-08-14', title: null, note: 'Categoria A' });
  });

  it('IPVA: a próxima parcela a vencer e a placa', () => {
    const text = `SECRETARIA DA FAZENDA - IPVA 2027
Placa: QRT-4B21  Exercício 2027
Parcela 1 vencimento 12/01/2027 R$ 120,00
Parcela 2 vencimento 12/02/2027 R$ 120,00`;
    expect(parseDocScan(text, NOW)).toMatchObject({ kind: 'ipva', dueDate: '2027-01-12', note: 'Placa QRT4B21 · Exercício 2027' });
  });

  it('Seguro: fim da vigência e seguradora', () => {
    const text = `PORTO SEGURO CIA DE SEGUROS GERAIS
APÓLICE Nº 0531.22.123456
Vigência: das 24h de 03/03/2026 às 24h de 03/03/2027
Veículo HONDA CB 500X placa ABC1D23`;
    expect(parseDocScan(text, NOW)).toMatchObject({ kind: 'seguro', dueDate: '2027-03-03', note: 'Placa ABC1D23 · Porto Seguro' });
  });

  it('CRLV: reconhece, mas sem rótulo de vencimento deixa a data para a pessoa', () => {
    const text = `CERTIFICADO DE REGISTRO E LICENCIAMENTO DE VEÍCULO - DIGITAL
CÓDIGO RENAVAM 01234567890  PLACA ABC1D23  EXERCÍCIO 2026
DATA 05/04/2026`;
    expect(parseDocScan(text, NOW)).toEqual({ kind: 'licenciamento', dueDate: null, title: null, note: 'Placa ABC1D23 · Exercício 2026' });
  });

  it('texto sem pista nenhuma não inventa nada', () => {
    expect(parseDocScan('foto borrada', NOW)).toEqual({ kind: null, dueDate: null, title: null, note: null });
  });
});
