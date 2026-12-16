import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Lock, ArrowRight, Plus, RefreshCw } from 'lucide-react';
import { CLUB_PRESETS, ClubPreset } from '@faa/shared';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ClubBadge } from '../components/ClubBadge';
import { MoneyDisplay } from '../components/MoneyDisplay';

interface PublicRoomSummary {
  id: string;
  code: string;
  roomName: string;
  mode: string;
  state: string;
  hasPassword: boolean;
  participantCount: number;
  maxParticipants: number;
  soldCount: number;
  startingBudgetCents: number;
  createdAt: string;
}

export function JoinRoomPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { saveRoomSession } = useApp();

  const [roomCode, setRoomCode] = useState(searchParams.get('code')?.toUpperCase() || '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [selectedClub, setSelectedClub] = useState<ClubPreset>(CLUB_PRESETS[1]);
  const [customMode, setCustomMode] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [customPrimary, setCustomPrimary] = useState('#00E676');
  const [customSecondary, setCustomSecondary] = useState('#111827');

  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [takenClubIds, setTakenClubIds] = useState<string[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = () => {
    setLoadingRooms(true);
    apiFetch<{ rooms: PublicRoomSummary[] }>('/api/rooms')
      .then((res) => setPublicRooms(res.rooms))
      .catch(() => undefined)
      .finally(() => setLoadingRooms(false));
  };

  useEffect(() => {
    loadRooms();
  }, []);

  useEffect(() => {
    const clean = roomCode.trim().toUpperCase();
    if (clean.length < 4) {
      setTakenClubIds([]);
      return;
    }
    apiFetch<{ room: { participants: Array<{ club: { id: string } }> } }>(`/api/rooms/${clean}`)
      .then((res) => {
        const taken = res.room.participants.map((p) => p.club.id);
        setTakenClubIds(taken);
        if (taken.includes(selectedClub.id)) {
          const firstAvail = CLUB_PRESETS.find((c) => !taken.includes(c.id));
          if (firstAvail) setSelectedClub(firstAvail);
        }
      })
      .catch(() => setTakenClubIds([]));
  }, [roomCode]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim()) {
      setError('Enter a room code.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const clubToUse: ClubPreset = customMode
        ? {
            id: `custom-${(customCode || customName || 'FC').toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`,
            name: customName.trim() || 'Custom United',
            shortCode: (customCode.trim() || 'CUS').toUpperCase().slice(0, 4),
            primaryColor: customPrimary,
            secondaryColor: customSecondary,
            accentColor: '#FFD700',
            league: 'Custom League',
            isCustom: true,
          }
        : selectedClub;

      const res = await apiFetch<{ room: any; sessionToken: string; participantId: string }>(
        `/api/rooms/${roomCode.trim().toUpperCase()}/join`,
        {
          method: 'POST',
          body: JSON.stringify({
            displayName: displayName.trim() || 'Manager',
            club: clubToUse,
            password: password.trim() || undefined,
          }),
        }
      );

      saveRoomSession({
        roomCode: res.room.code,
        sessionToken: res.sessionToken,
        participantId: res.participantId,
        displayName: displayName.trim() || 'Manager',
      });
      navigate(`/room/${res.room.code}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Left Join Form */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-6 space-y-5">
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase text-[#F8FAFC]">
              Join Auction Room
            </h1>
            <p className="text-sm text-[#94A3B8]">
              Enter a 6-character invite code and claim your football club.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-sm text-[#EF4444]">
              {error}
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Room Code
                </label>
                <input
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. RMLBDK"
                  maxLength={8}
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2.5 font-display text-lg font-bold tracking-widest uppercase text-[#00E676]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                  Manager Name
                </label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                  className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2.5 text-sm text-[#F8FAFC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                Room Password (if private)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold uppercase text-[#94A3B8]">
                Select Club or Create Custom Team
              </span>
              <button
                type="button"
                onClick={() => setCustomMode(!customMode)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00E676] hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {customMode ? 'Choose Preset Club' : 'Create Custom Club'}
              </button>
            </div>

            {customMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#17212D] p-4">
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Custom Club Name</label>
                  <input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Neo Tokyo FC"
                    className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Short Code (3-4 letters)</label>
                  <input
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                    maxLength={4}
                    placeholder="NTF"
                    className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm uppercase text-[#F8FAFC]"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-[11px] text-[#94A3B8]">Primary</label>
                  <input type="color" value={customPrimary} onChange={(e) => setCustomPrimary(e.target.value)} />
                  <label className="text-[11px] text-[#94A3B8]">Secondary</label>
                  <input type="color" value={customSecondary} onChange={(e) => setCustomSecondary(e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-56 overflow-y-auto pr-1">
                {CLUB_PRESETS.map((c) => {
                  const taken = takenClubIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={taken}
                      onClick={() => setSelectedClub(c)}
                      className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[11px] ${
                        selectedClub.id === c.id
                          ? 'border-[#00E676] bg-[#00E676]/15 text-[#F8FAFC] cursor-pointer'
                          : taken
                            ? 'border-white/5 bg-[#080D14] opacity-30 cursor-not-allowed text-[#94A3B8]'
                            : 'border-white/10 bg-[#17212D] text-[#94A3B8] cursor-pointer'
                      }`}
                    >
                      <ClubBadge club={c} size="sm" />
                      <span className="font-semibold truncate w-full text-center">{c.shortCode}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#00E676] py-3 font-display text-xl font-extrabold uppercase text-[#080D14] hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              <span>{joining ? 'Entering Dressing Room...' : 'Join Dressing Room'}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>
        </div>
      </div>

      {/* Right Public Rooms Directory */}
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F8FAFC]">
              Open Public Rooms
            </h2>
            <button
              type="button"
              onClick={loadRooms}
              className="flex items-center gap-1 text-xs text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {loadingRooms ? (
            <div className="py-10 text-center text-sm text-[#94A3B8]">Loading active rooms...</div>
          ) : publicRooms.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#94A3B8]">
              No public lobbies open right now. Create one or enter an invite code!
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {publicRooms.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-white/10 bg-[#17212D] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold uppercase text-[#F8FAFC] truncate">
                        {r.roomName}
                      </span>
                      {r.hasPassword && <Lock className="h-3.5 w-3.5 text-[#FFD700]" />}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                      <span className="font-mono font-bold text-[#00E676]">{r.code}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" /> {r.participantCount}/{r.maxParticipants}
                      </span>
                      <span>·</span>
                      <MoneyDisplay cents={r.startingBudgetCents} inline />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (r.state === 'LOBBY') {
                        setRoomCode(r.code);
                      } else {
                        navigate(`/room/${r.code}`);
                      }
                    }}
                    className="shrink-0 rounded-lg bg-[#00E676]/15 border border-[#00E676]/40 px-3 py-1.5 text-xs font-bold text-[#00E676] hover:bg-[#00E676] hover:text-[#080D14] transition cursor-pointer"
                  >
                    {r.state === 'LOBBY' ? 'Select' : 'Spectate'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
