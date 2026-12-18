import { Gavel, ShieldCheck, Clock, Sparkles } from 'lucide-react';

export function HowToPlayPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
          How to Play Football Auction Arena
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Master the IPL-style live transfer auction, Smart Budget Protection, and Best XI optimization.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold uppercase text-[#00E676]">
            <Gavel className="h-5 w-5" />
            <span>1. Live Bidding & Increments</span>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Every ICON/Legend and STAR (84+ OVR / Prime) player opens at a base price of <strong>$5M</strong>,
            and Normal players open at <strong>$2M</strong>. After the opening base-price bid, managers raise
            using five fixed increments: <strong>+$250K, +$500K, +$750K, +$1M, or +$2M</strong>, with live
            USD and INR (Crores/Lakhs) equivalents locked per room.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold uppercase text-[#FFD700]">
            <Clock className="h-5 w-5" />
            <span>2. Anti-Sniping Timer</span>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            The authoritative server clock counts down from 15 seconds. Any valid bid in the final 5
            seconds extends the countdown back to 5 seconds so every manager has a fair chance to respond.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold uppercase text-[#38BDF8]">
            <ShieldCheck className="h-5 w-5" />
            <span>3. Smart Budget Protection</span>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            You cannot overspend before securing your minimum squad size. The server automatically
            reserves <code>(minSquadSize - currentSquad - 1) × minAcquisitionPrice</code> so you never
            get locked out of completing your team.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold uppercase text-[#C084FC]">
            <Sparkles className="h-5 w-5" />
            <span>4. Best XI & Custom Team Score</span>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Our assignment solver evaluates all 10 formations to maximize your squad's strength:
            60% Starting XI Rating + 15% Positional Suitability + 15% Bench Quality + 10% Squad Balance.
            Canonical identity rules prevent duplicate versions of the same player in standard rooms.
          </p>
        </div>
      </div>
    </div>
  );
}
