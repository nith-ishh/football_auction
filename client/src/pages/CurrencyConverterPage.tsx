import { useState } from 'react';
import { RefreshCw, ArrowLeftRight } from 'lucide-react';
import {
  convertBidInputToUsdCents,
  formatInr,
  formatUsd,
  usdCentsToInrRupees,
} from '@faa/shared';
import { useApp } from '../context/AppContext';

export function CurrencyConverterPage() {
  const { exchangeRate, eurToUsdRate, refreshRates } = useApp();
  const [amount, setAmount] = useState('50');
  const [unit, setUnit] = useState<'USD_M' | 'INR_CR'>('USD_M');
  const [refreshing, setRefreshing] = useState(false);

  const numVal = Number(amount) || 0;
  const usdCents = convertBidInputToUsdCents(numVal, unit, exchangeRate.rate);
  const usdDollars = usdCents / 100;
  const inrRupees = usdCentsToInrRupees(usdCents, exchangeRate.rate);
  const eurVal = usdDollars / (eurToUsdRate.rate || 1.08);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshRates();
    setRefreshing(false);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
            USD ↔ INR Transfer Currency Engine
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Live Frankfurter ECB reference rates with virtual game currency rounding.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111827] px-3.5 py-2 text-xs font-bold text-[#00E676] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Rates
        </button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#111827] p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
              Enter Transfer Amount
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080D14] px-4 py-3 font-display text-2xl font-bold text-[#F8FAFC] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as any)}
              className="w-full rounded-xl border border-white/15 bg-[#080D14] px-3 py-3.5 text-sm font-bold text-[#00E676]"
            >
              <option value="USD_M">USD Millions ($M)</option>
              <option value="INR_CR">INR Crores (₹ Cr)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="rounded-xl bg-[#17212D] p-4 border border-white/10">
            <div className="text-[11px] uppercase text-[#94A3B8]">USD Display</div>
            <div className="font-display text-2xl font-extrabold text-[#00E676] tabular-nums">
              {formatUsd(usdCents)}
            </div>
            <div className="text-xs text-[#94A3B8] tabular-nums">
              ${usdDollars.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-xl bg-[#17212D] p-4 border border-white/10">
            <div className="text-[11px] uppercase text-[#94A3B8]">INR Display</div>
            <div className="font-display text-2xl font-extrabold text-[#FFD700] tabular-nums">
              {formatInr(usdCents, exchangeRate.rate)}
            </div>
            <div className="text-xs text-[#94A3B8] tabular-nums">
              ₹{inrRupees.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#17212D] p-4 border border-white/10">
            <div className="text-[11px] uppercase text-[#94A3B8]">EUR Reference</div>
            <div className="font-display text-2xl font-extrabold text-[#38BDF8] tabular-nums">
              €{(eurVal / 1_000_000).toFixed(2)}M
            </div>
            <div className="text-xs text-[#94A3B8] tabular-nums">
              1 EUR = ${eurToUsdRate.rate} USD
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#080D14] border border-white/10 p-4 text-xs text-[#94A3B8] flex items-center justify-between flex-wrap gap-2">
          <span className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-[#00E676]" />
            <span>
              Rate: <strong className="text-[#F8FAFC]">1 USD = ₹{exchangeRate.rate} INR</strong> (Date:{' '}
              {exchangeRate.rateDate})
            </span>
          </span>
          <span>
            Source: {exchangeRate.source}
            {exchangeRate.isFallback ? ' [Fallback Active]' : ''}
          </span>
        </div>

        <p className="text-[11px] text-[#94A3B8]">
          Note: All auction prices are stored authoritatively in integer USD minor units and exchange rates
          lock when an auction starts. All money in Football Auction Arena is virtual game currency.
        </p>
      </div>
    </div>
  );
}
