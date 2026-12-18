import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Play,
  Users,
  Bot,
  Zap,
  ShieldCheck,
  Database,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { CLUB_PRESETS, PlayerDTO } from '@faa/shared';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { PlayerCard } from '../components/PlayerCard';
import { ClubBadge } from '../components/ClubBadge';
import { PlayerStatsModal } from '../components/PlayerStatsModal';

export function HomePage() {
  const navigate = useNavigate();
  const { reducedMotion, saveRoomSession } = useApp();
  const [featuredPlayers, setFeaturedPlayers] = useState<PlayerDTO[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [quickLoading, setQuickLoading] = useState(false);
  const [soloModalOpen, setSoloModalOpen] = useState(false);
  const [soloName, setSoloName] = useState('Manager');
  const [soloClubId, setSoloClubId] = useState('rma');
  const [soloDiff, setSoloDiff] = useState<'EASY' | 'MEDIUM' | 'EXPERT'>('MEDIUM');
  const [soloBots, setSoloBots] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [statsPlayer, setStatsPlayer] = useState<PlayerDTO | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      apiFetch<{ items: PlayerDTO[] }>('/api/players?versionType=LEGEND&minRating=92&pageSize=4'),
      apiFetch<{ items: PlayerDTO[] }>('/api/players?versionType=PRIME&minRating=94&pageSize=4'),
      apiFetch<{ items: PlayerDTO[] }>('/api/players?versionType=CURRENT&minRating=89&pageSize=4'),
    ])
      .then(([legends, primes, current]) => {
        if (!mounted) return;
        const interleaved: PlayerDTO[] = [];
        for (let i = 0; i < 4; i++) {
          if (legends.items[i]) interleaved.push(legends.items[i]);
          if (primes.items[i]) interleaved.push(primes.items[i]);
          if (current.items[i]) interleaved.push(current.items[i]);
        }
        setFeaturedPlayers(interleaved);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (featuredPlayers.length <= 1 || reducedMotion) return;
    const t = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featuredPlayers.length);
    }, 3600);
    return () => clearInterval(t);
  }, [featuredPlayers.length, reducedMotion]);

  const handleQuickAuction = async () => {
    setQuickLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ room: any; sessionToken: string; participantId: string }>(
        '/api/rooms/quick',
        {
          method: 'POST',
          body: JSON.stringify({
            hostName: 'Manager',
            hostClub: CLUB_PRESETS[0],
            aiDifficulty: 'MEDIUM',
            aiBotCount: 3,
          }),
        }
      );
      saveRoomSession({
        roomCode: res.room.code,
        sessionToken: res.sessionToken,
        participantId: res.participantId,
        displayName: 'Manager',
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setQuickLoading(false);
    }
  };

  const handleStartSolo = async () => {
    setQuickLoading(true);
    setError(null);
    try {
      const club = CLUB_PRESETS.find((c) => c.id === soloClubId) || CLUB_PRESETS[0];
      const res = await apiFetch<{ room: any; sessionToken: string; participantId: string }>(
        '/api/rooms/quick',
        {
          method: 'POST',
          body: JSON.stringify({
            hostName: soloName.trim() || 'Manager',
            hostClub: club,
            aiDifficulty: soloDiff,
            aiBotCount: soloBots,
          }),
        }
      );
      saveRoomSession({
        roomCode: res.room.code,
        sessionToken: res.sessionToken,
        participantId: res.participantId,
        displayName: soloName.trim() || 'Manager',
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setQuickLoading(false);
    }
  };

  const visibleCards =
    featuredPlayers.length >= 3
      ? [
          featuredPlayers[activeIndex % featuredPlayers.length],
          featuredPlayers[(activeIndex + 1) % featuredPlayers.length],
          featuredPlayers[(activeIndex + 2) % featuredPlayers.length],
        ]
      : featuredPlayers;

  return (
    <div className="relative min-h-[calc(100vh-57px)] overflow-hidden bg-[#080D14]">
      {/* Stadium Background & Floodlights */}
      <div className="pointer-events-none absolute inset-0 stadium-grid" />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 opacity-25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(0,230,118,0.12) 0 1px, transparent 1px 80px), repeating-linear-gradient(0deg, rgba(0,230,118,0.12) 0 1px, transparent 1px 80px)',
          transform: 'perspective(500px) rotateX(62deg)',
          transformOrigin: 'bottom center',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1400px] px-4 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Hero Column */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00E676]/30 bg-[#00E676]/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#00E676]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Real-Time Server-Authoritative Transfer Auction</span>
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold uppercase tracking-tight leading-[0.95] text-[#F8FAFC]">
              Football <br />
              <span className="text-[#00E676]">Auction</span>{' '}
              <span className="text-[#FFD700]">Arena</span>
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-[#94A3B8] leading-relaxed">
              Compete live against friends or tactical AI managers. Draft from{' '}
              <span className="text-[#F8FAFC] font-semibold">2,750+ real footballers</span>—from
              1960s Icons and 2010s Prime legends to FC 25 superstars—manage smart squad budgets, and
              build the ultimate Starting XI.
            </p>

            {error && (
              <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-sm text-[#EF4444]">
                {error}
              </div>
            )}

            {/* 4 Primary Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="flex items-center justify-between rounded-xl bg-[#00E676] px-5 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-[#080D14] shadow-lg shadow-[#00E676]/20 hover:brightness-110 transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Play className="h-5 w-5 fill-current" />
                  Create Multiplayer Room
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/join')}
                className="flex items-center justify-between rounded-xl border border-[#FFD700]/40 bg-[#17212D] px-5 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-[#FFD700] hover:bg-[#1E2B3A] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Users className="h-5 w-5" />
                  Join Friends
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setSoloModalOpen(true)}
                className="flex items-center justify-between rounded-xl border border-white/15 bg-[#111827] px-5 py-3 font-display text-base font-bold uppercase tracking-wide text-[#F8FAFC] hover:border-[#00E676]/40 hover:bg-[#17212D] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Bot className="h-5 w-5 text-[#00E676]" />
                  Solo Practice (AI)
                </span>
                <ArrowRight className="h-4 w-4 text-[#94A3B8]" />
              </button>

              <button
                type="button"
                disabled={quickLoading}
                onClick={handleQuickAuction}
                className="flex items-center justify-between rounded-xl border border-white/15 bg-[#111827] px-5 py-3 font-display text-base font-bold uppercase tracking-wide text-[#F8FAFC] hover:border-[#FFD700]/40 hover:bg-[#17212D] transition cursor-pointer disabled:opacity-60"
              >
                <span className="flex items-center gap-2.5">
                  <Zap className="h-5 w-5 text-[#FFD700]" />
                  {quickLoading ? 'Launching Room...' : 'Quick Auction'}
                </span>
                <ArrowRight className="h-4 w-4 text-[#94A3B8]" />
              </button>
            </div>

            {/* Key Guarantees */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10 text-xs text-[#94A3B8]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#00E676] shrink-0" />
                <span>Anti-Sniping & Atomic Bids</span>
              </div>
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#FFD700] shrink-0" />
                <span>MIT Open Player Datasets</span>
              </div>
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#38BDF8] shrink-0" />
                <span>Best XI Hungarian Optimizer</span>
              </div>
            </div>
          </motion.div>

          {/* Right Animated Player Card Showcase Carousel */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/10 bg-[#111827]/80 p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="font-display text-lg font-bold uppercase tracking-wider text-[#F8FAFC]">
                    Featured Auction Pool
                  </div>
                  <div className="text-xs text-[#94A3B8]">
                    Classic Icons · Prime Versions · Current Stars
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/players')}
                  className="text-xs font-semibold text-[#00E676] hover:underline cursor-pointer"
                >
                  Browse Full Database →
                </button>
              </div>

              {visibleCards.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-stretch">
                  {visibleCards.map((p) => (
                    <PlayerCard
                      key={p.id}
                      player={p}
                      size="compact"
                      onClick={() => navigate('/players')}
                      onInspectStats={() => setStatsPlayer(p)}
                    />
                  ))}
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-sm text-[#94A3B8]">
                  Loading real player pool...
                </div>
              )}

              {featuredPlayers.length > 3 && (
                <div className="mt-4 flex items-center justify-center gap-1.5">
                  {featuredPlayers.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-label={`Show ${p.name}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === activeIndex ? 'w-6 bg-[#00E676]' : 'w-2 bg-white/20'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Solo Practice Modal */}
      {soloModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#F8FAFC]">
                Solo Practice vs AI Managers
              </h2>
              <button
                type="button"
                onClick={() => setSoloModalOpen(false)}
                className="text-sm text-[#94A3B8] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Your Manager Name
                </label>
                <input
                  value={soloName}
                  onChange={(e) => setSoloName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                    AI Difficulty
                  </label>
                  <select
                    value={soloDiff}
                    onChange={(e) => setSoloDiff(e.target.value as any)}
                    className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                  >
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="EXPERT">Expert</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                    AI Opponents
                  </label>
                  <select
                    value={soloBots}
                    onChange={(e) => setSoloBots(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                  >
                    {[1, 3, 5, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} AI Clubs
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1.5">
                  Select Your Club
                </label>
                <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
                  {CLUB_PRESETS.slice(0, 12).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSoloClubId(c.id)}
                      className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[11px] cursor-pointer ${
                        soloClubId === c.id
                          ? 'border-[#00E676] bg-[#00E676]/15 text-[#F8FAFC]'
                          : 'border-white/10 bg-[#17212D] text-[#94A3B8]'
                      }`}
                    >
                      <ClubBadge club={c} size="sm" />
                      <span className="truncate w-full text-center font-semibold">{c.shortCode}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={quickLoading}
              onClick={handleStartSolo}
              className="w-full rounded-xl bg-[#00E676] py-3 font-display text-lg font-extrabold uppercase text-[#080D14] hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              {quickLoading ? 'Creating Practice Room...' : 'Enter Practice Room'}
            </button>
          </div>
        </div>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={() => setStatsPlayer(null)} />
    </div>
  );
}
