import { CurrencyDisplayMode } from './types.js';

export const USD_CENTS_PER_DOLLAR = 100;
export const USD_CENTS_PER_MILLION = 100_000_000;
export const DEFAULT_USD_TO_INR_RATE = 84.5;

export function usdMillionsToCents(millions: number): number {
  return Math.round(millions * USD_CENTS_PER_MILLION);
}

export function usdCentsToMillions(cents: number): number {
  return cents / USD_CENTS_PER_MILLION;
}

export function usdCentsToInrRupees(cents: number, usdToInrRate: number): number {
  const usd = cents / USD_CENTS_PER_DOLLAR;
  return Math.round(usd * usdToInrRate);
}

export function formatUsd(cents: number): string {
  const dollars = cents / USD_CENTS_PER_DOLLAR;
  if (dollars >= 1_000_000_000) {
    return `$${(dollars / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (dollars >= 1_000_000) {
    const m = dollars / 1_000_000;
    return `$${m % 1 === 0 ? m.toFixed(0) : m.toFixed(2).replace(/0$/, '')}M`;
  }
  if (dollars >= 1_000) {
    return `$${Math.round(dollars / 1_000)}K`;
  }
  return `$${Math.round(dollars).toLocaleString('en-US')}`;
}

export function formatInr(cents: number, usdToInrRate: number): string {
  const inr = usdCentsToInrRupees(cents, usdToInrRate);
  if (inr >= 10_000_000) {
    const cr = inr / 10_000_000;
    return `₹${cr >= 100 ? cr.toFixed(1) : cr.toFixed(2)} Cr`;
  }
  if (inr >= 100_000) {
    const lakh = inr / 100_000;
    return `₹${lakh.toFixed(1)} L`;
  }
  return `₹${inr.toLocaleString('en-IN')}`;
}

export function formatMoney(
  cents: number,
  usdToInrRate: number,
  mode: CurrencyDisplayMode = 'BOTH'
): { primary: string; secondary: string | null; usd: string; inr: string } {
  const usd = formatUsd(cents);
  const inr = formatInr(cents, usdToInrRate);
  if (mode === 'USD') {
    return { primary: usd, secondary: null, usd, inr };
  }
  if (mode === 'INR') {
    return { primary: inr, secondary: null, usd, inr };
  }
  return { primary: usd, secondary: inr, usd, inr };
}

/**
 * Converts a user-entered bid value in USD millions or INR crores into integer USD cents.
 * Rounds cleanly to the nearest $100,000 (10_000_000 cents) so auction increments stay crisp.
 */
export function convertBidInputToUsdCents(
  amount: number,
  unit: 'USD_M' | 'USD' | 'INR_CR' | 'INR_L',
  usdToInrRate: number
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  let rawUsdDollars = 0;
  switch (unit) {
    case 'USD_M':
      rawUsdDollars = amount * 1_000_000;
      break;
    case 'USD':
      rawUsdDollars = amount;
      break;
    case 'INR_CR':
      rawUsdDollars = (amount * 10_000_000) / usdToInrRate;
      break;
    case 'INR_L':
      rawUsdDollars = (amount * 100_000) / usdToInrRate;
      break;
  }
  const cents = Math.round(rawUsdDollars * USD_CENTS_PER_DOLLAR);
  // Round to nearest $100k (10_000_000 cents) for clean auction steps unless smaller
  const step = 10_000_000;
  if (cents >= step) {
    return Math.round(cents / step) * step;
  }
  return cents;
}
