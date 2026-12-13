import { describe, expect, it } from 'vitest';
import { isValidDocument, onlyDigits } from '../src/lib/document.js';

describe('validação de CNPJ/CPF', () => {
  it('remove a máscara', () => {
    expect(onlyDigits('11.222.333/0001-81')).toBe('11222333000181');
  });
  it('aceita CNPJ válido', () => expect(isValidDocument('11.222.333/0001-81')).toBe(true));
  it('rejeita CNPJ com dígito errado', () =>
    expect(isValidDocument('11.222.333/0001-82')).toBe(false));
  it('aceita CPF válido', () => expect(isValidDocument('529.982.247-25')).toBe(true));
  it('rejeita CPF com dígito errado', () => expect(isValidDocument('529.982.247-24')).toBe(false));
  it('rejeita sequências repetidas', () => {
    expect(isValidDocument('00000000000000')).toBe(false);
    expect(isValidDocument('11111111111')).toBe(false);
  });
  it('rejeita tamanho errado', () => expect(isValidDocument('123')).toBe(false));
});
