import { useEffect, useState } from 'react';
import {
  Search,
  LayoutGrid,
  Table as TableIcon,
  Star,
  ArrowLeftRight,
  History,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { PlayerDTO } from '@faa/shared';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { PlayerCard } from '../components/PlayerCard';
import { MoneyDisplay } from '../components/MoneyDisplay';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ClubCrestInline } from '../components/ClubBadge';
import { PlayerStatsModal } from '../components/PlayerStatsModal';

export function PlayerDatabasePage() {
  const { globalShortlistIds, toggleGlobalShortlist } = useApp();
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [search, setSearch] = useState('');
  const [versionType, setVersionType] = useState('ALL');
  const [retiredFilter, setRetiredFilter] = useState('ALL');
  const [decade, setDecade] = useState('ALL');
  const [league, setLeague] = useState('ALL');
  const [nationality, setNationality] = useState('ALL');
  const [positionGroup, setPositionGroup] = useState('ALL');
  const [minRating, setMinRating] = useState(65);
  const [maxRating, setMaxRating] = useState(99);
  const [maxAge, setMaxAge] = useState(45);
  const [sortBy, setSortBy] = useState<'ovr' | 'basePrice' | 'marketValue' | 'name' | 'age'>('ovr');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);

  const [players, setPlayers] = useState<PlayerDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [filterOptions, setFilterOptions] = useState<{
    leagues: string[];
    nationalities: string[];
    decades: string[];
    sources: Array<{ name: string; repository: string; license: string; importedCount: number }>;
  }>({ leagues: [], nationalities: [], decades: [], sources: [] });

  const [compareList, setCompareList] = useState<PlayerDTO[]>([]);
  const [inspectPlayer, setInspectPlayer] = useState<PlayerDTO | null>(null);
  const [inspectVersions, setInspectVersions] = useState<PlayerDTO[]>([]);
  const [statsModalPlayer, setStatsModalPlayer] = useState<PlayerDTO | null>(null);

  useEffect(() => {
    apiFetch<any>('/api/players/filters')
      .then(setFilterOptions)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '24',
      sortBy,
      sortDir,
      minRating: String(minRating),
      maxRating: String(maxRating),
    });
    if (maxAge < 45) params.set('maxAge', String(maxAge));
    if (search.trim()) params.set('search', search.trim());
    if (versionType !== 'ALL') params.set('versionType', versionType);
    if (retiredFilter === 'RETIRED') params.set('isRetired', 'true');
    if (retiredFilter === 'ACTIVE') params.set('isRetired', 'false');
    if (decade !== 'ALL') params.set('decade', decade);
    if (league !== 'ALL') params.set('league', league);
    if (nationality !== 'ALL') params.set('nationality', nationality);
    if (positionGroup !== 'ALL') params.set('positionGroup', positionGroup);

    apiFetch<{ items: PlayerDTO[]; total: number; totalPages: number }>(
      `/api/players?${params.toString()}`
    )
      .then((res) => {
        setPlayers(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .finally(() => setLoading(false));
  }, [
    search,
    versionType,
    retiredFilter,
    decade,
    league,
    nationality,
    positionGroup,
    minRating,
    maxRating,
    maxAge,
    sortBy,
    sortDir,
    page,
  ]);

  const openInspector = async (player: PlayerDTO) => {
    setInspectPlayer(player);
    setInspectVersions([]);
    try {
      const res = await apiFetch<{ versions: PlayerDTO[] }>(`/api/players/${player.id}/versions`);
      setInspectVersions(res.versions);
    } catch {
      setInspectVersions([player]);
    }
  };

  const toggleCompare = (p: PlayerDTO) => {
    setCompareList((prev) => {
      if (prev.some((x) => x.id === p.id)) return prev.filter((x) => x.id !== p.id);
      if (prev.length >= 3) return [...prev.slice(1), p];
      return [...prev, p];
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
            Scouting & Player Database
          </h1>
          <p className="text-sm text-[#94A3B8] tabular-nums">
            {total.toLocaleString()} verified players matching filters (Current FC 25, Historical Primes & Legends).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[#00E676] text-[#080D14]'
                : 'bg-[#111827] border border-white/10 text-[#94A3B8]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
              viewMode === 'table'
                ? 'bg-[#00E676] text-[#080D14]'
                : 'bg-[#111827] border border-white/10 text-[#94A3B8]'
            }`}
          >
            <TableIcon className="h-4 w-4" />
            Table
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="col-span-2 relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search player, club, nation, league..."
            className="w-full rounded-lg border border-white/15 bg-[#080D14] pl-9 pr-3 py-2 text-sm text-[#F8FAFC]"
          />
        </div>

        <select
          value={versionType}
          onChange={(e) => {
            setVersionType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">All Versions</option>
          <option value="CURRENT">Current Players</option>
          <option value="PRIME">Prime Versions</option>
          <option value="LEGEND">Legends / Icons</option>
        </select>

        <select
          value={retiredFilter}
          onChange={(e) => {
            setRetiredFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">Active & Retired</option>
          <option value="ACTIVE">Active Only</option>
          <option value="RETIRED">Retired Only</option>
        </select>

        <select
          value={positionGroup}
          onChange={(e) => {
            setPositionGroup(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">All Positions</option>
          <option value="GK">Goalkeepers (GK)</option>
          <option value="DEF">Defenders (DEF)</option>
          <option value="MID">Midfielders (MID)</option>
          <option value="FWD">Forwards (FWD)</option>
        </select>

        <select
          value={decade}
          onChange={(e) => {
            setDecade(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">All Decades</option>
          {filterOptions.decades.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          value={league}
          onChange={(e) => {
            setLeague(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">All Leagues</option>
          {filterOptions.leagues.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <select
          value={nationality}
          onChange={(e) => {
            setNationality(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ALL">All Nationalities</option>
          {filterOptions.nationalities.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <span>Min OVR:</span>
          <input
            type="number"
            min={60}
            max={99}
            value={minRating}
            onChange={(e) => {
              setMinRating(Number(e.target.value));
              setPage(1);
            }}
            className="w-16 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-white tabular-nums"
          />
          <span>-</span>
          <input
            type="number"
            min={60}
            max={99}
            value={maxRating}
            onChange={(e) => {
              setMaxRating(Number(e.target.value));
              setPage(1);
            }}
            className="w-16 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-white tabular-nums"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <span>Max Age:</span>
          <input
            type="number"
            min={16}
            max={45}
            value={maxAge}
            onChange={(e) => {
              setMaxAge(Number(e.target.value));
              setPage(1);
            }}
            className="w-16 rounded border border-white/15 bg-[#080D14] px-2 py-1 text-white tabular-nums"
          />
        </div>

        <select
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => {
            const [s, d] = e.target.value.split(':');
            setSortBy(s as any);
            setSortDir(d as any);
          }}
          className="col-span-2 rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-[#F8FAFC]"
        >
          <option value="ovr:desc">Sort: Rating (High → Low)</option>
          <option value="ovr:asc">Sort: Rating (Low → High)</option>
          <option value="basePrice:desc">Sort: Base Price (High → Low)</option>
          <option value="basePrice:asc">Sort: Base Price (Low → High)</option>
          <option value="marketValue:desc">Sort: Market Value (High → Low)</option>
          <option value="name:asc">Sort: Name (A → Z)</option>
        </select>
      </div>

      {/* Compare Bar */}
      {compareList.length > 0 && (
        <div className="rounded-2xl border border-[#FFD700]/40 bg-[#17212D] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-lg font-bold uppercase text-[#FFD700]">
              <ArrowLeftRight className="h-4 w-4" />
              <span>Player Comparison ({compareList.length}/3)</span>
            </div>
            <button
              type="button"
              onClick={() => setCompareList([])}
              className="text-xs text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Clear Compare
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {compareList.map((p) => (
              <div key={p.id} className="rounded-xl bg-[#080D14] p-3 border border-white/10 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>
                    {p.displayName} ({p.ovr} {p.primaryPosition})
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleCompare(p)}
                    className="text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-1 text-center tabular-nums">
                  <div><div className="text-[#94A3B8]">PAC</div><div className="font-bold">{p.attributes.pac}</div></div>
                  <div><div className="text-[#94A3B8]">SHO</div><div className="font-bold">{p.attributes.sho}</div></div>
                  <div><div className="text-[#94A3B8]">PAS</div><div className="font-bold">{p.attributes.pas}</div></div>
                  <div><div className="text-[#94A3B8]">DRI</div><div className="font-bold">{p.attributes.dri}</div></div>
                  <div><div className="text-[#94A3B8]">DEF</div><div className="font-bold">{p.attributes.def}</div></div>
                  <div><div className="text-[#94A3B8]">PHY</div><div className="font-bold">{p.attributes.phy}</div></div>
                </div>
                <div className="flex justify-between text-[#94A3B8]">
                  <span>Base Price</span>
                  <MoneyDisplay cents={p.basePriceCents} inline className="text-[#00E676] font-semibold" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="py-16 text-center text-sm text-[#94A3B8]">Loading scouting database...</div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {players.map((p) => {
            const shortlisted = globalShortlistIds.includes(p.id);
            const compared = compareList.some((x) => x.id === p.id);
            return (
              <div key={p.id} className="flex flex-col gap-2">
                <PlayerCard player={p} size="compact" onClick={() => void openInspector(p)} />
                <div className="flex items-center justify-between gap-1 px-1 text-xs">
                  <MoneyDisplay cents={p.basePriceCents} className="font-bold text-[#00E676]" />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleGlobalShortlist(p.id)}
                      title="Toggle Shortlist"
                      className={`p-1.5 rounded border cursor-pointer ${
                        shortlisted
                          ? 'border-[#FFD700] bg-[#FFD700]/20 text-[#FFD700]'
                          : 'border-white/10 bg-[#111827] text-[#94A3B8]'
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p)}
                      title="Compare Player"
                      className={`p-1.5 rounded border cursor-pointer ${
                        compared
                          ? 'border-[#00E676] bg-[#00E676]/20 text-[#00E676]'
                          : 'border-white/10 bg-[#111827] text-[#94A3B8]'
                      }`}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-[#17212D] text-[#94A3B8] uppercase">
              <tr>
                <th className="px-3 py-3">OVR</th>
                <th className="px-3 py-3">Player</th>
                <th className="px-3 py-3">Pos</th>
                <th className="px-3 py-3">Version</th>
                <th className="px-3 py-3">Club / League</th>
                <th className="px-3 py-3">Nation</th>
                <th className="px-3 py-3">Base Price</th>
                <th className="px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {players.map((p) => (
                <tr key={p.id} className="hover:bg-white/5">
                  <td className="px-3 py-2.5 font-display text-lg font-extrabold text-[#FFD700] tabular-nums">
                    {p.ovr}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() => void openInspector(p)}
                      className="flex items-center gap-2 hover:text-[#00E676] text-left cursor-pointer"
                    >
                      <PlayerAvatar player={p} size="xs" />
                      <span>{p.displayName}</span>
                    </button>
                  </td>
                  <td className="px-3 py-2.5 font-bold">{p.primaryPosition}</td>
                  <td className="px-3 py-2.5 text-[#94A3B8]">{p.versionType}</td>
                  <td className="px-3 py-2.5 text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5">
                      <ClubCrestInline clubName={p.club} size="xs" />
                      <span>
                        {p.club} · {p.league}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5">{p.nationality}</td>
                  <td className="px-3 py-2.5">
                    <MoneyDisplay cents={p.basePriceCents} inline className="font-bold text-[#00E676]" />
                  </td>
                  <td className="px-3 py-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleGlobalShortlist(p.id)}
                      className="rounded border border-white/10 px-2 py-1 text-[11px] hover:border-[#FFD700] cursor-pointer"
                    >
                      {globalShortlistIds.includes(p.id) ? 'Shortlisted' : 'Shortlist'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p)}
                      className="rounded border border-white/10 px-2 py-1 text-[11px] hover:border-[#00E676] cursor-pointer"
                    >
                      Compare
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-white/10 pt-4 text-sm">
        <span className="text-[#94A3B8] tabular-nums">
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Dataset Source & Licensing Attribution */}
      {filterOptions.sources.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#111827] p-4 text-xs text-[#94A3B8] space-y-1">
          <div className="font-semibold text-[#F8FAFC]">Open Football Dataset Sources & Licensing</div>
          {filterOptions.sources.map((s) => (
            <div key={s.name}>
              • <span className="text-[#F8FAFC]">{s.name}</span> — {s.license} License ({s.importedCount} players)
            </div>
          ))}
        </div>
      )}

      {/* Player Career & Historical Versions Inspector Modal */}
      {inspectPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#111827] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-[#F8FAFC]">
                  {inspectPlayer.displayName}
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Canonical Identity: <code className="text-[#00E676]">{inspectPlayer.canonicalKey}</code> ·{' '}
                  {inspectPlayer.careerSummary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPlayer(null)}
                className="rounded-lg p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-5 flex flex-col items-center gap-2.5">
                <PlayerCard
                  player={inspectPlayer}
                  size="md"
                  onInspectStats={() => setStatsModalPlayer(inspectPlayer)}
                />
                <button
                  type="button"
                  onClick={() => setStatsModalPlayer(inspectPlayer)}
                  className="w-full rounded-lg border border-[#00E676]/40 bg-[#00E676]/10 py-1.5 text-xs font-bold text-[#00E676] hover:bg-[#00E676]/20 transition cursor-pointer"
                >
                  Open Full Attribute Breakdown
                </button>
              </div>
              <div className="md:col-span-7 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#17212D] p-3">
                    <div className="text-[#94A3B8]">Auction Base Price</div>
                    <MoneyDisplay cents={inspectPlayer.basePriceCents} className="text-base font-bold text-[#00E676]" />
                  </div>
                  <div className="rounded-lg bg-[#17212D] p-3">
                    <div className="text-[#94A3B8]">Estimated Market Value</div>
                    <MoneyDisplay cents={inspectPlayer.marketValueCents} className="text-base font-bold text-[#FFD700]" />
                  </div>
                  <div className="rounded-lg bg-[#17212D] p-3">
                    <div className="text-[#94A3B8]">PlayStyles / Traits</div>
                    <div className="text-[#F8FAFC] mt-0.5">
                      {inspectPlayer.playStyles.length > 0 ? inspectPlayer.playStyles.join(', ') : 'Standard'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#17212D] p-3">
                    <div className="text-[#94A3B8]">Foot / Weak Foot / Skills</div>
                    <div className="text-[#F8FAFC] mt-0.5">
                      {inspectPlayer.preferredFoot || 'Right'} · {inspectPlayer.weakFoot ?? 3}★ WF ·{' '}
                      {inspectPlayer.skillMoves ?? 3}★ SM
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#FFD700] mb-2">
                    <History className="h-4 w-4" />
                    <span>All Historical & Current Versions ({inspectVersions.length})</span>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {inspectVersions.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setInspectPlayer(v)}
                        className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-xs text-left cursor-pointer ${
                          v.id === inspectPlayer.id
                            ? 'border-[#00E676] bg-[#00E676]/10'
                            : 'border-white/10 bg-[#17212D]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <PlayerAvatar player={v} size="xs" />
                          <div>
                            <span className="font-bold text-[#F8FAFC]">{v.displayName}</span>
                            <span className="ml-2 text-[#94A3B8]">{v.seasonLabel}</span>
                          </div>
                        </div>
                        <span className="font-display text-base font-extrabold text-[#FFD700] tabular-nums">
                          {v.ovr} {v.primaryPosition}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <PlayerStatsModal
        player={statsModalPlayer}
        onClose={() => setStatsModalPlayer(null)}
      />
    </div>
  );
}
