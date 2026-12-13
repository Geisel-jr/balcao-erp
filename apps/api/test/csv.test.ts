import { describe, expect, it } from 'vitest';
import { centsToDecimal, toCsv } from '../src/modules/reports/csv.js';

describe('CSV para Excel pt-BR', () => {
  it('começa com BOM, usa ; e CRLF', () => {
    const csv = toCsv(
      ['SKU', 'Qtd'],
      [
        ['A1', 3],
        ['B2', 4],
      ],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1)).toBe('SKU;Qtd\r\nA1;3\r\nB2;4\r\n');
  });

  it('protege campos com ponto e vírgula, aspas e quebra de linha', () => {
    const csv = toCsv(['Nome'], [['Café "Pilão"; 500g'], ['linha1\nlinha2'], [null]]);
    expect(csv.slice(1)).toBe('Nome\r\n"Café ""Pilão""; 500g"\r\n"linha1\nlinha2"\r\n\r\n');
  });

  it('neutraliza fórmulas (injeção de CSV)', () => {
    const csv = toCsv(['Nome'], [['=HYPERLINK("x")'], ['+1'], ['-2 un'], ['@soma']]);
    expect(csv.slice(1)).toBe('Nome\r\n"\'=HYPERLINK(""x"")"\r\n\'+1\r\n\'-2 un\r\n\'@soma\r\n');
  });

  it('números negativos continuam números', () => {
    expect(toCsv(['v'], [[-5]]).slice(1)).toBe('v\r\n-5\r\n');
  });

  it('valores em reais negativos não viram texto', () => {
    expect(toCsv(['Margem'], [[centsToDecimal(-150)], ['-3']]).slice(1)).toBe(
      'Margem\r\n-1,50\r\n-3\r\n',
    );
  });

  it('centavos em decimal com vírgula', () => {
    expect(centsToDecimal(123456)).toBe('1234,56');
    expect(centsToDecimal(5)).toBe('0,05');
    expect(centsToDecimal(-150)).toBe('-1,50');
  });
});
