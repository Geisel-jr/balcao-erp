import { useEffect, useState } from 'react';
import { centsToInput, parseMoneyInput } from '../../lib/format';
import { TextField } from './Field';

interface Props {
  label: string;
  value: number | null;
  onChange: (cents: number | null) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  wrapperClassName?: string;
  autoFocus?: boolean;
}

/** Campo de dinheiro em reais: aceita "12,90", "1.234,56" e guarda centavos. */
export function MoneyField({ value, onChange, error, ...rest }: Props) {
  const [text, setText] = useState(value === null ? '' : centsToInput(value));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!touched) setText(value === null ? '' : centsToInput(value));
  }, [value, touched]);

  const parsed = parseMoneyInput(text);
  const localError = touched && text && parsed === null ? 'Use o formato 12,90' : undefined;

  return (
    <TextField
      {...rest}
      inputMode="decimal"
      value={text}
      error={error ?? localError}
      className="num text-right"
      placeholder="0,00"
      onChange={(e) => {
        setTouched(true);
        setText(e.target.value);
        onChange(parseMoneyInput(e.target.value));
      }}
      onBlur={() => {
        if (parsed !== null) setText(centsToInput(parsed));
        setTouched(false);
      }}
    />
  );
}
