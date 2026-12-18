import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  Shield,
  Sliders,
  Database,
  Sparkles,
} from 'lucide-react';
import {
  AuctionMode,
  CLUB_PRESETS,
  ClubPreset,
  RoomConfigDTO,
  usdMillionsToCents,
} from '@faa/shared';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ClubBadge } from '../components/ClubBadge';
import { MoneyDisplay } from '../components/MoneyDisplay';

const MODES: Array<{ id: AuctionMode; title: string; desc: string }> = [
  { id: 'ALL_TIME_MEGA', title: 'All-Time Mega Auction', desc: 'Icons, Prime legends & FC 25 superstars in one grand pool.' },
  { id: 'CURRENT_PLAYERS', title: 'Current Players', desc: 'Active 2024/25 FC 25 stars across global leagues.' },
  { id: 'LEGENDS_ONLY', title: 'Legends Only', desc: 'Retired icons from the 1960s through the 2000s.' },
  { id: 'PRIME_PLAYERS', title: 'Prime Players', desc: 'Peak historical season cards + Football Icons.' },
  { id: 'DECADE_AUCTION', title: 'Decade Auction', desc: 'Filter the pool by specific footballing decades.' },
  { id: 'LEAGUE_AUCTION', title: 'League Auction', desc: 'Focus exclusively on selected domestic leagues.' },
  { id: 'DREAM_XI', title: 'Dream XI', desc: 'Fast 11-to-15 player draft optimized for starting lineups.' },
  { id: 'CUSTOM', title: 'Custom Auction', desc: 'Full manual control over every rule and filter.' },
];

export function CreateRoomPage() {
  const navigate = useNavigate();
  const { saveRoomSession } = useApp();

  const [step, setStep] = useState(1);
  const [hostName, setHostName] = useState('Manager 1');
  const [hostClub, setHostClub] = useState<ClubPreset>(CLUB_PRESETS[0]);
  const [password, setPassword] = useState('');

  const [mode, setMode] = useState<AuctionMode>('ALL_TIME_MEGA');
  const [roomName, setRoomName] = useState('Champions Mega Auction');
  const [maxParticipants, setMaxParticipants] = useState(8);
  const [isPublic, setIsPublic] = useState(true);
  const [budgetMillions, setBudgetMillions] = useState(1000);
  const [timerSeconds, setTimerSeconds] = useState(15);
  const [antiSnipingSeconds, setAntiSnipingSeconds] = useState(5);
  const [incrementMode, setIncrementMode] = useState<'DYNAMIC' | 'FIXED'>('DYNAMIC');
  const [fixedIncrementMillions, setFixedIncrementMillions] = useState(1);
  const [minSquadSize, setMinSquadSize] = useState(15);
  const [maxSquadSize, setMaxSquadSize] = useState(23);
  const [minAcqMillions, setMinAcqMillions] = useState(2);

  // Step 3 Pool filters
  const [versionFilter, setVersionFilter] = useState<'PRIME' | 'CURRENT' | 'LEGEND' | 'ALL'>('PRIME');
  const [selectedEras, setSelectedEras] = useState<string[]>(['ALL']);
  const [selectedLeagues, setSelectedLeagues] = useState<string[]>(['ALL']);
  const [selectedNations, setSelectedNations] = useState<string[]>(['ALL']);
  const [selectedPositions, setSelectedPositions] = useState<string[]>(['ALL']);
  const [minRating, setMinRating] = useState(75);
  const [maxRating, setMaxRating] = useState(99);
  const [playerPoolSize, setPlayerPoolSize] = useState(400);
  const [allowDuplicatePlayers, setAllowDuplicatePlayers] = useState(false);
  const [queueOrder, setQueueOrder] = useState<RoomConfigDTO['queueOrder']>('MARQUEE_THEN_POSITION');
  const [enableAIBots, setEnableAIBots] = useState(false);
  const [aiBotCount, setAiBotCount] = useState(3);
  const [aiDifficulty, setAiDifficulty] = useState<'EASY' | 'MEDIUM' | 'EXPERT'>('MEDIUM');

  const [filterMeta, setFilterMeta] = useState<{
    leagues: string[];
    nationalities: string[];
    decades: string[];
    positions: string[];
  }>({ leagues: [], nationalities: [], decades: [], positions: [] });

  const [poolCheck, setPoolCheck] = useState<{
    eligibleCount: number;
    selectedCount: number;
    positionCounts: Record<string, number>;
    validationError: string | null;
    budgetValid: boolean;
  } | null>(null);

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<any>('/api/players/filters')
      .then((res) => setFilterMeta(res))
      .catch(() => undefined);
  }, []);

  const handleModeSelect = (m: AuctionMode) => {
    setMode(m);
    if (m === 'CURRENT_PLAYERS') {
      setVersionFilter('CURRENT');
      setRoomName('Current Stars Auction');
    } else if (m === 'LEGENDS_ONLY') {
      setVersionFilter('LEGEND');
      setRoomName('Football Legends Cup');
      setPlayerPoolSize(90);
      setMaxParticipants(4);
      setMinSquadSize(11);
      setMaxSquadSize(16);
    } else if (m === 'DREAM_XI') {
      setMinSquadSize(11);
      setMaxSquadSize(15);
      setPlayerPoolSize(200);
      setRoomName('Dream XI Blitz');
    } else if (m === 'PRIME_PLAYERS') {
      setVersionFilter('PRIME');
      setRoomName('Prime Era Mega Auction');
    } else {
      setVersionFilter('PRIME');
      setRoomName('Champions Mega Auction');
    }
  };

  const buildConfigPayload = (): Partial<RoomConfigDTO> => ({
    roomName,
    mode,
    maxParticipants,
    isPublic,
    startingBudgetCents: usdMillionsToCents(budgetMillions),
    timerSeconds,
    antiSnipingSeconds,
    incrementMode,
    fixedIncrementCents: usdMillionsToCents(fixedIncrementMillions),
    minSquadSize,
    maxSquadSize,
    minAcquisitionPriceCents: usdMillionsToCents(minAcqMillions),
    playerPoolSize,
    allowDuplicatePlayers,
    versionFilter,
    eras: selectedEras,
    leagues: selectedLeagues,
    nationalities: selectedNations,
    positions: selectedPositions,
    minRating,
    maxRating,
    queueOrder,
    enableAIBots,
    aiBotCount: enableAIBots ? aiBotCount : 0,
    aiDifficulty,
  });

  useEffect(() => {
    if (step === 4) {
      apiFetch<any>('/api/rooms/validate-pool', {
        method: 'POST',
        body: JSON.stringify(buildConfigPayload()),
      })
        .then(setPoolCheck)
        .catch(() => undefined);
    }
  }, [
    step,
    mode,
    maxParticipants,
    minSquadSize,
    maxSquadSize,
    playerPoolSize,
    budgetMillions,
    minAcqMillions,
    versionFilter,
    selectedEras,
    selectedLeagues,
    selectedNations,
    selectedPositions,
    minRating,
    maxRating,
    allowDuplicatePlayers,
  ]);

  const handleCreateRoom = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<{ room: any; sessionToken: string; participantId: string }>(
        '/api/rooms',
        {
          method: 'POST',
          body: JSON.stringify({
            hostName: hostName.trim() || 'Manager 1',
            hostClub,
            password: password.trim() || undefined,
            config: buildConfigPayload(),
          }),
        }
      );
      saveRoomSession({
        roomCode: res.room.code,
        sessionToken: res.sessionToken,
        participantId: res.participantId,
        displayName: hostName.trim() || 'Manager 1',
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const toggleMulti = (current: string[], val: string, setter: (v: string[]) => void) => {
    if (val === 'ALL') {
      setter(['ALL']);
      return;
    }
    const withoutAll = current.filter((x) => x !== 'ALL');
    if (withoutAll.includes(val)) {
      const next = withoutAll.filter((x) => x !== val);
      setter(next.length ? next : ['ALL']);
    } else {
      setter([...withoutAll, val]);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-[#F8FAFC]">
            Create Auction Room
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Configure rules, player pool, and squad constraints in 5 steps.
          </p>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStep(s)}
              className={`h-8 w-8 rounded-lg border transition cursor-pointer ${
                step === s
                  ? 'border-[#00E676] bg-[#00E676] text-[#080D14]'
                  : step > s
                    ? 'border-[#00E676]/40 bg-[#00E676]/15 text-[#00E676]'
                    : 'border-white/10 bg-[#111827] text-[#94A3B8]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#111827] p-6">
        {/* STEP 1: Mode */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#00E676] font-display text-xl font-bold uppercase">
              <Sparkles className="h-5 w-5" />
              <span>Step 1 — Choose Auction Mode</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSelect(m.id)}
                  className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                    mode === m.id
                      ? 'border-[#00E676] bg-[#00E676]/10'
                      : 'border-white/10 bg-[#17212D] hover:border-white/25'
                  }`}
                >
                  <div className="font-display text-lg font-bold uppercase text-[#F8FAFC]">
                    {m.title}
                  </div>
                  <div className="mt-1 text-xs text-[#94A3B8] leading-relaxed">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: Room & Host Config */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#00E676] font-display text-xl font-bold uppercase">
              <Sliders className="h-5 w-5" />
              <span>Step 2 — Configure Room & Manager</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Room Name
                </label>
                <input
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Your Manager Name
                </label>
                <input
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Participants (2–20)
                </label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={maxParticipants}
                  onChange={(e) => setMaxParticipants(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Starting Budget (USD Millions) —{' '}
                  <MoneyDisplay cents={usdMillionsToCents(budgetMillions)} inline />
                </label>
                <input
                  type="number"
                  min={50}
                  max={5000}
                  step={50}
                  value={budgetMillions}
                  onChange={(e) => setBudgetMillions(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Auction Timer (Seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={timerSeconds}
                  onChange={(e) => setTimerSeconds(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Bid Increment Mode
                </label>
                <div className="flex gap-2">
                  <select
                    value={incrementMode}
                    onChange={(e) => setIncrementMode(e.target.value as any)}
                    className="flex-1 rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                  >
                    <option value="DYNAMIC">Dynamic Brackets ($500K – $10M)</option>
                    <option value="FIXED">Fixed Increment</option>
                  </select>
                  {incrementMode === 'FIXED' && (
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={fixedIncrementMillions}
                      onChange={(e) => setFixedIncrementMillions(Number(e.target.value))}
                      className="w-24 rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Minimum Squad Size
                </label>
                <input
                  type="number"
                  min={11}
                  max={25}
                  value={minSquadSize}
                  onChange={(e) => setMinSquadSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Maximum Squad Size
                </label>
                <input
                  type="number"
                  min={minSquadSize}
                  max={30}
                  value={maxSquadSize}
                  onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Visibility
                </label>
                <select
                  value={isPublic ? 'PUBLIC' : 'PRIVATE'}
                  onChange={(e) => setIsPublic(e.target.value === 'PUBLIC')}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                >
                  <option value="PUBLIC">Public (Listed in Join Lobby)</option>
                  <option value="PRIVATE">Private (Invite Link / Code Only)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Optional Room Password
                </label>
                <input
                  type="password"
                  placeholder="Leave blank for open entry"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              </div>
            </div>

            {/* AI Opponents toggle */}
            <div className="rounded-xl border border-white/10 bg-[#17212D] p-4 flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableAIBots}
                  onChange={(e) => setEnableAIBots(e.target.checked)}
                  className="h-4 w-4 accent-[#00E676]"
                />
                <span>Include AI-Controlled Opponents</span>
              </label>
              {enableAIBots && (
                <div className="flex items-center gap-3">
                  <select
                    value={aiBotCount}
                    onChange={(e) => setAiBotCount(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} AI Bots
                      </option>
                    ))}
                  </select>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as any)}
                    className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    <option value="EASY">Easy AI</option>
                    <option value="MEDIUM">Medium AI</option>
                    <option value="EXPERT">Expert AI</option>
                  </select>
                </div>
              )}
            </div>

            {/* Host Club Selection */}
            <div>
              <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-2">
                Select Your Club
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-10 gap-2">
                {CLUB_PRESETS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setHostClub(c)}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] cursor-pointer ${
                      hostClub.id === c.id
                        ? 'border-[#00E676] bg-[#00E676]/15 text-[#F8FAFC]'
                        : 'border-white/10 bg-[#17212D] text-[#94A3B8]'
                    }`}
                  >
                    <ClubBadge club={c} size="sm" />
                    <span className="font-bold">{c.shortCode}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Player Pool */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#00E676] font-display text-xl font-bold uppercase">
              <Database className="h-5 w-5" />
              <span>Step 3 — Configure Player Pool</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Player Version Mode
                </label>
                <select
                  value={versionFilter}
                  onChange={(e) => setVersionFilter(e.target.value as any)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                >
                  <option value="PRIME">Prime + Legends + Current</option>
                  <option value="CURRENT">Current FC 25 Players Only</option>
                  <option value="LEGEND">Historical Icons Only</option>
                  <option value="ALL">All Versions</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Player Pool Size
                </label>
                <input
                  type="number"
                  min={22}
                  max={1500}
                  value={playerPoolSize}
                  onChange={(e) => setPlayerPoolSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Auction Queue Order
                </label>
                <select
                  value={queueOrder}
                  onChange={(e) => setQueueOrder(e.target.value as any)}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                >
                  <option value="MARQUEE_THEN_POSITION">Marquee Stars → Position Sets</option>
                  <option value="RATING_DESC">Highest Rating First</option>
                  <option value="ERA_SETS">Era Sets (Legends → Prime → Current)</option>
                  <option value="RANDOM">Seeded Random</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Minimum Rating ({minRating})
                </label>
                <input
                  type="range"
                  min={60}
                  max={95}
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className="w-full accent-[#00E676]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Maximum Rating ({maxRating})
                </label>
                <input
                  type="range"
                  min={minRating}
                  max={99}
                  value={maxRating}
                  onChange={(e) => setMaxRating(Number(e.target.value))}
                  className="w-full accent-[#00E676]"
                />
              </div>

              <div className="flex items-center pt-4">
                <label className="flex items-center gap-2 text-sm text-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowDuplicatePlayers}
                    onChange={(e) => setAllowDuplicatePlayers(e.target.checked)}
                    className="h-4 w-4 accent-[#00E676]"
                  />
                  <span>Fantasy Duplicate Mode (allow multiple versions)</span>
                </label>
              </div>
            </div>

            {/* Decades & Position Groups */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1.5">
                  Football Decades / Eras
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', ...filterMeta.decades].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleMulti(selectedEras, d, setSelectedEras)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        selectedEras.includes(d)
                          ? 'bg-[#00E676] text-[#080D14]'
                          : 'bg-[#17212D] text-[#94A3B8]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1.5">
                  Positions
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'GK', 'DEF', 'MID', 'FWD'].map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => toggleMulti(selectedPositions, pos, setSelectedPositions)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        selectedPositions.includes(pos)
                          ? 'bg-[#FFD700] text-[#080D14]'
                          : 'bg-[#17212D] text-[#94A3B8]'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Leagues */}
            <div>
              <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1.5">
                Leagues (Select All or Specific)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {['ALL', ...filterMeta.leagues.slice(0, 24)].map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => toggleMulti(selectedLeagues, l, setSelectedLeagues)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      selectedLeagues.includes(l)
                        ? 'bg-[#00E676]/20 border border-[#00E676] text-[#00E676]'
                        : 'bg-[#17212D] text-[#94A3B8]'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Review & Validate */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#00E676] font-display text-xl font-bold uppercase">
              <Shield className="h-5 w-5" />
              <span>Step 4 — Review Settings & Pool Validation</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="rounded-xl bg-[#17212D] p-3 border border-white/10">
                <div className="text-xs text-[#94A3B8]">Mode</div>
                <div className="font-bold text-[#F8FAFC]">{mode.replace(/_/g, ' ')}</div>
              </div>
              <div className="rounded-xl bg-[#17212D] p-3 border border-white/10">
                <div className="text-xs text-[#94A3B8]">Teams & Squad</div>
                <div className="font-bold text-[#F8FAFC] tabular-nums">
                  {maxParticipants} Clubs · {minSquadSize}–{maxSquadSize} Players
                </div>
              </div>
              <div className="rounded-xl bg-[#17212D] p-3 border border-white/10">
                <div className="text-xs text-[#94A3B8]">Starting Budget</div>
                <MoneyDisplay cents={usdMillionsToCents(budgetMillions)} className="font-bold text-[#00E676]" />
              </div>
              <div className="rounded-xl bg-[#17212D] p-3 border border-white/10">
                <div className="text-xs text-[#94A3B8]">Timer & Anti-Sniping</div>
                <div className="font-bold text-[#F8FAFC] tabular-nums">
                  {timerSeconds}s / +{antiSnipingSeconds}s
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#17212D] border border-white/10 p-3 text-xs text-[#94A3B8]">
              Category Base Pricing: <strong className="text-[#FFD700]">ICON / Legend & STAR (84+ / Prime): $5M</strong> ·{' '}
              <strong className="text-[#00E676]">Normal (&lt;84 OVR): $2M</strong> · Increments:{' '}
              <strong className="text-[#F8FAFC]">+$250K, +$500K, +$750K, +$1M, +$2M</strong>
            </div>
            {poolCheck && (
              <div
                className={`rounded-xl border p-4 ${
                  poolCheck.validationError
                    ? 'border-[#EF4444]/40 bg-[#EF4444]/10'
                    : 'border-[#00E676]/40 bg-[#00E676]/10'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {poolCheck.validationError ? (
                    <>
                      <AlertTriangle className="h-5 w-5 text-[#EF4444]" />
                      <span className="text-[#EF4444]">{poolCheck.validationError}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-[#00E676]" />
                      <span className="text-[#00E676]">
                        Pool Validated: {poolCheck.selectedCount} players queued ({poolCheck.eligibleCount} eligible).
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 text-xs text-[#F8FAFC] tabular-nums">
                  <div className="rounded bg-[#080D14]/60 px-3 py-1.5">GK: {poolCheck.positionCounts.GK || 0}</div>
                  <div className="rounded bg-[#080D14]/60 px-3 py-1.5">DEF: {poolCheck.positionCounts.DEF || 0}</div>
                  <div className="rounded bg-[#080D14]/60 px-3 py-1.5">MID: {poolCheck.positionCounts.MID || 0}</div>
                  <div className="rounded bg-[#080D14]/60 px-3 py-1.5">FWD: {poolCheck.positionCounts.FWD || 0}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: Final Create */}
        {step === 5 && (
          <div className="space-y-5 text-center py-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#00E676]/15 border border-[#00E676]/40">
              <ClubBadge club={hostClub} size="lg" />
            </div>
            <h2 className="font-display text-3xl font-extrabold uppercase text-[#F8FAFC]">
              Ready to Launch {roomName}
            </h2>
            <p className="max-w-md mx-auto text-sm text-[#94A3B8]">
              Creating the room generates a unique 6-character code, shareable invite link, and QR code
              for your friends to join your dressing room lobby.
            </p>
            {error && (
              <div className="max-w-md mx-auto rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-sm text-[#EF4444]">
                {error}
              </div>
            )}
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateRoom}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00E676] px-8 py-3.5 font-display text-xl font-extrabold uppercase text-[#080D14] hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              {creating ? 'Generating Room...' : 'Launch Auction Lobby'}
            </button>
          </div>
        )}

        {/* Wizard Footer Nav */}
        <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-[#94A3B8] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>

          {step < 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E676] px-5 py-2 text-sm font-bold text-[#080D14] hover:brightness-110 cursor-pointer"
            >
              Next Step
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
