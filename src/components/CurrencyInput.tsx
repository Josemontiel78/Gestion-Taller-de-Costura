import React from 'react';
import { formatNumberCL } from '../utils/formatters';

interface Props {
  value: number;
  onChange: (val: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
}

/**
 * Input numérico en pesos chilenos (CLP) que muestra separadores de miles (.) en tiempo real.
 */
export const CurrencyInput: React.FC<Props> = ({
  value,
  onChange,
  disabled = false,
  placeholder = '0',
  className = '',
  id,
}) => {
  const display = value > 0 ? formatNumberCL(value) : '';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^\d]/g, '');
    if (!raw) {
      onChange(0);
      return;
    }
    const parsed = Math.min(1_000_000_000, parseInt(raw, 10));
    onChange(Number.isFinite(parsed) ? parsed : 0);
  };

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[#5B616E]"
      >
        $
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        value={display}
        onChange={handleChange}
        placeholder={placeholder}
        className={`w-full pl-6 pr-2.5 py-2 text-sm font-mono-num border border-[#E5E2DC] rounded-lg bg-white text-[#1C1F26] focus:outline-none focus:ring-2 focus:ring-[#1F364D]/20 focus:border-[#1F364D] disabled:bg-[#F0EDE7] disabled:text-[#98A2B3] ${className}`}
      />
    </div>
  );
};
