import { CurrencyDisplayMode, formatMoney } from '@faa/shared';
import { useApp } from '../context/AppContext';

interface MoneyDisplayProps {
  cents: number;
  rateOverride?: number;
  modeOverride?: CurrencyDisplayMode;
  className?: string;
  secondaryClassName?: string;
  inline?: boolean;
}

export function MoneyDisplay({
  cents,
  rateOverride,
  modeOverride,
  className = '',
  secondaryClassName = 'text-xs text-[#94A3B8]',
  inline = false,
}: MoneyDisplayProps) {
  const { currencyMode, exchangeRate } = useApp();
  const mode = modeOverride ?? currencyMode;
  const rate = rateOverride ?? exchangeRate.rate;
  const formatted = formatMoney(cents, rate, mode);

  if (inline) {
    return (
      <span className={`tabular-nums ${className}`}>
        {formatted.primary}
        {formatted.secondary ? (
          <span className={`ml-1.5 ${secondaryClassName}`}>({formatted.secondary})</span>
        ) : null}
      </span>
    );
  }

  return (
    <div className="tabular-nums leading-tight">
      <div className={className}>{formatted.primary}</div>
      {formatted.secondary ? <div className={secondaryClassName}>{formatted.secondary}</div> : null}
    </div>
  );
}
