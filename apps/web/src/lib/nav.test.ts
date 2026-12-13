import { describe, expect, it } from 'vitest';
import { isInternalPath } from './nav';

describe('redirecionamento depois do login', () => {
  it('aceita caminhos internos', () => {
    expect(isInternalPath('/painel')).toBe(true);
    expect(isInternalPath('/vendas/123?x=1')).toBe(true);
  });

  it('recusa endereços que o navegador trataria como outro site', () => {
    expect(isInternalPath('//evil.com')).toBe(false);
    expect(isInternalPath('/\\evil.com')).toBe(false);
    expect(isInternalPath('https://evil.com')).toBe(false);
    expect(isInternalPath('painel')).toBe(false);
  });
});
