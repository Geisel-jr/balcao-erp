export const onlyDigits = (value: string) => value.replace(/\D/g, '');

function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce((acc, w, i) => acc + Number(digits[i]) * w, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

function isValidCpf(d: string): boolean {
  const w1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
  return checkDigit(d, w1) === Number(d[9]) && checkDigit(d, w2) === Number(d[10]);
}

function isValidCnpj(d: string): boolean {
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return checkDigit(d, w1) === Number(d[12]) && checkDigit(d, w2) === Number(d[13]);
}

/** Valida CPF (11 dígitos) ou CNPJ (14 dígitos), com ou sem máscara. */
export function isValidDocument(value: string): boolean {
  const d = onlyDigits(value);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) return isValidCpf(d);
  if (d.length === 14) return isValidCnpj(d);
  return false;
}
