import { useApp } from '../context/AppContext';
import { CurrencyDisplayMode } from '@faa/shared';

export function SettingsPage() {
  const {
    currencyMode,
    setCurrencyMode,
    isMuted,
    setIsMuted,
    reducedMotion,
    setReducedMotion,
    exchangeRate,
  } = useApp();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
          Arena Settings
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Customize currency display, audio effects, and accessibility preferences.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#111827] p-6 space-y-5 text-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-bold text-[#F8FAFC]">Display Currency</div>
            <div className="text-xs text-[#94A3B8]">
              1 USD = ₹{exchangeRate.rate} INR ({exchangeRate.rateDate})
            </div>
          </div>
          <select
            value={currencyMode}
            onChange={(e) => setCurrencyMode(e.target.value as CurrencyDisplayMode)}
            className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs font-bold text-[#00E676]"
          >
            <option value="BOTH">Both (USD + INR)</option>
            <option value="USD">USD Only</option>
            <option value="INR">INR Only</option>
          </select>
        </div>

        <label className="flex items-center justify-between gap-4 border-t border-white/10 pt-4 cursor-pointer">
          <div>
            <div className="font-bold text-[#F8FAFC]">Mute Auction Sound Effects</div>
            <div className="text-xs text-[#94A3B8]">
              Disable synthesized gavel strikes, bid chimes, and final 5-second countdown ticks.
            </div>
          </div>
          <input
            type="checkbox"
            checked={isMuted}
            onChange={(e) => setIsMuted(e.target.checked)}
            className="h-4 w-4 accent-[#00E676]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 border-t border-white/10 pt-4 cursor-pointer">
          <div>
            <div className="font-bold text-[#F8FAFC]">Reduced Motion</div>
            <div className="text-xs text-[#94A3B8]">
              Disable 3D card tilt, holographic sweep, and entrance transitions.
            </div>
          </div>
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(e) => setReducedMotion(e.target.checked)}
            className="h-4 w-4 accent-[#00E676]"
          />
        </label>
      </div>
    </div>
  );
}
