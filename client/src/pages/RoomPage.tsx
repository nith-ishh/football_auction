import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Copy,
  Check,
  Crown,
  Pause,
  Play,
  SkipForward,
  FastForward,
  Flag,
  Send,
  Star,
  Clock,
  ShieldAlert,
  Users,
  Wifi,
  WifiOff,
  Gavel,
  Ban,
} from 'lucide-react';
import {
  BidAcceptedDeltaDTO,
  CLUB_PRESETS,
  ClubPreset,
  FIXED_BID_INCREMENTS,
  PlayerDTO,
  PositionGroup,
  RoomStateDTO,
  resolveClubCrestUrl,
} from '@faa/shared';
import { apiFetch, getPublicFrontendOrigin, getSocketBaseUrl, isLocalOrigin } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ClubBadge } from '../components/ClubBadge';
import { ClubSquadDrawer } from '../components/ClubSquadDrawer';
import { MoneyDisplay } from '../components/MoneyDisplay';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { AuctionCountdownTimer, CompactCountdownText } from '../components/AuctionCountdownTimer';
import { SquadAndFormationPanel } from '../components/SquadAndFormationPanel';
import { FinalResultsDashboard } from '../components/FinalResultsDashboard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { soundManager } from '../utils/sound';
import { preloadImages } from '../utils/preload';

export function RoomPage() {
  const { code = '' } = useParams<{ code: string }>();
  const roomCode = code.toUpperCase();
  const {
    getRoomSession,
    saveRoomSession,
    isMuted,
    reducedMotion,
    globalShortlistIds,
    toggleGlobalShortlist,
  } = useApp();

  const [room, setRoom] = useState<RoomStateDTO | null>(null);
  const [myParticipantId, setMyParticipantId] = useState<string | null>(
    () => getRoomSession(roomCode)?.participantId ?? null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Join prompt state if user visits link without saved session
  const [joinName, setJoinName] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinClub, setJoinClub] = useState<ClubPreset>(CLUB_PRESETS[2]);
  const [joining, setJoining] = useState(false);

  // Live Auction UI states
  const [mainTab, setMainTab] = useState<'ARENA' | 'SQUAD'>('ARENA');
  const [rightTab, setRightTab] = useState<'BIDS' | 'MY_SQUAD' | 'UPCOMING' | 'CHAT' | 'FX'>('BIDS');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  // Live chat & Squad Inspector state
  const [chatInput, setChatInput] = useState('');
  const [inspectedClubId, setInspectedClubId] = useState<string | null>(null);
  const [statsModalPlayer, setStatsModalPlayer] = useState<PlayerDTO | null>(null);

  // Sale overlay state
  const [saleBanner, setSaleBanner] = useState<{
    status: 'SOLD' | 'UNSOLD';
    player: PlayerDTO;
    club?: ClubPreset;
    clubName?: string;
    priceCents?: number;
  } | null>(null);

  // Unsold pool for Accelerated Round
  const [unsoldPlayers, setUnsoldPlayers] = useState<PlayerDTO[]>([]);
  const [hostTimerInput, setHostTimerInput] = useState(15);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pendingBid, setPendingBid] = useState<{
    requestId: string;
    amountCents: number;
    label: string;
  } | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const biddingPending = pendingBid !== null;

  // Load room & connect Socket.IO
  useEffect(() => {
    let active = true;
    const saved = getRoomSession(roomCode);

    apiFetch<{ room: RoomStateDTO }>(`/api/rooms/${roomCode}`)
      .then((res) => {
        if (!active) return;
        setRoom(res.room);
        setServerOffsetMs(res.room.serverTimeEpochMs - Date.now());
        setHostTimerInput(res.room.config.timerSeconds);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const socket = io(getSocketBaseUrl(), {
      transports: ['websocket', 'polling'],
      reconnectionDelay: 400,
      timeout: 10000,
    });
    socketRef.current = socket;

    const authRoom = () => {
      const latestSaved = getRoomSession(roomCode);
      socket.emit(
        'room:auth',
        { roomCode, sessionToken: latestSaved?.sessionToken },
        (ack: any) => {
          if (!active) return;
          if (ack?.ok && ack.room) {
            setRoom(ack.room);
            setServerOffsetMs(ack.room.serverTimeEpochMs - Date.now());
            if (ack.participantId) setMyParticipantId(ack.participantId);
          }
        }
      );
      const t0 = Date.now();
      socket.emit('time:sync', {}, (res: any) => {
        if (res?.serverTimeEpochMs) {
          const rtt = Date.now() - t0;
          setServerOffsetMs(res.serverTimeEpochMs + Math.round(rtt / 2) - Date.now());
        }
      });
    };

    socket.on('connect', authRoom);

    socket.on('room:state', (nextRoom: RoomStateDTO) => {
      if (!active) return;
      setRoom(nextRoom);
      setServerOffsetMs(nextRoom.serverTimeEpochMs - Date.now());
      setPendingBid(null);
    });

    const applyBidDelta = (prev: RoomStateDTO | null, delta: BidAcceptedDeltaDTO): RoomStateDTO | null => {
      if (!prev || !prev.activeLot || prev.activeLot.player.id !== delta.playerId) {
        return prev;
      }
      if (
        prev.stateVersion !== undefined &&
        delta.stateVersion > prev.stateVersion + 1
      ) {
        socket.emit('room:sync', {}, (res: any) => {
          if (active && res?.ok && res.room) {
            setRoom(res.room);
            setServerOffsetMs(res.room.serverTimeEpochMs - Date.now());
          }
        });
      }
      const alreadyHasBid = prev.activeLot.recentBids.some((b) => b.id === delta.bid.id);
      return {
        ...prev,
        stateVersion: delta.stateVersion,
        serverTimeEpochMs: delta.serverTimeEpochMs,
        participants: delta.clearedTemporaryPassParticipantId
          ? prev.participants.map((p) =>
              p.id === delta.clearedTemporaryPassParticipantId
                ? { ...p, hasTemporaryPass: false }
                : p
            )
          : prev.participants,
        activeLot: {
          ...prev.activeLot,
          currentBidCents: delta.currentBidCents,
          highestBidderId: delta.highestBidderId,
          highestBidderName: delta.highestBidderName,
          highestBidderClub: delta.highestBidderClub,
          highestBidderClubCode: delta.highestBidderClubCode,
          highestBidderColor: delta.highestBidderColor,
          nextMinimumBidCents: delta.nextMinimumBidCents,
          deadlineEpochMs: delta.deadlineEpochMs,
          extensionsUsed: delta.extensionsUsed,
          sequenceNumber: delta.sequenceNumber,
          recentBids: alreadyHasBid
            ? prev.activeLot.recentBids
            : [delta.bid, ...prev.activeLot.recentBids].slice(0, 12),
        },
      };
    };

    socket.on('auction:bid_accepted', (payload: BidAcceptedDeltaDTO | { bid: any; room: RoomStateDTO }) => {
      if (!active) return;
      if ('room' in payload && payload.room) {
        setRoom(payload.room);
        setServerOffsetMs(payload.room.serverTimeEpochMs - Date.now());
      } else {
        const delta = payload as BidAcceptedDeltaDTO;
        setRoom((prev) => applyBidDelta(prev, delta));
        setServerOffsetMs(delta.serverTimeEpochMs - Date.now());
      }
      setPendingBid(null);
      soundManager.playBid(isMutedRef.current);
    });

    socket.on(
      'room:pass_update',
      (payload: {
        stateVersion: number;
        participantId: string;
        hasTemporaryPass: boolean;
        hasPermanentPass: boolean;
      }) => {
        if (!active) return;
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                stateVersion: payload.stateVersion,
                participants: prev.participants.map((p) =>
                  p.id === payload.participantId
                    ? {
                        ...p,
                        hasTemporaryPass: payload.hasTemporaryPass,
                        hasPermanentPass: payload.hasPermanentPass,
                      }
                    : p
                ),
              }
            : prev
        );
      }
    );

    socket.on(
      'room:participant_status',
      (payload: { stateVersion: number; participantId: string; isConnected: boolean }) => {
        if (!active) return;
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                stateVersion: payload.stateVersion,
                participants: prev.participants.map((p) =>
                  p.id === payload.participantId ? { ...p, isConnected: payload.isConnected } : p
                ),
              }
            : prev
        );
      }
    );

    socket.on('auction:sold', (payload: { outcome: any; room: RoomStateDTO }) => {
      if (!active) return;
      setRoom(payload.room);
      setPendingBid(null);
      soundManager.playGavelSold(isMutedRef.current);
      setSaleBanner({
        status: 'SOLD',
        player: payload.outcome.player,
        club: payload.outcome.winnerClub,
        clubName: payload.outcome.winnerClub?.name,
        priceCents: payload.outcome.priceCents,
      });
      setTimeout(() => setSaleBanner(null), 2800);
    });

    socket.on('auction:unsold', (payload: { outcome: any; room: RoomStateDTO }) => {
      if (!active) return;
      setRoom(payload.room);
      setPendingBid(null);
      soundManager.playUnsold(isMutedRef.current);
      setSaleBanner({
        status: 'UNSOLD',
        player: payload.outcome.player,
      });
      setTimeout(() => setSaleBanner(null), 2200);
    });

    socket.on('auction:completed', (payload: { room: RoomStateDTO }) => {
      if (!active) return;
      setRoom(payload.room);
    });

    socket.on('room:chat_message', (msg: any) => {
      if (!active) return;
      setRoom((prev) => (prev ? { ...prev, chat: [...prev.chat, msg] } : prev));
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [roomCode]);

  // Fetch unsold list during ACCELERATED_ROUND
  useEffect(() => {
    if (room?.state === 'ACCELERATED_ROUND') {
      apiFetch<{ players: PlayerDTO[] }>(`/api/rooms/${roomCode}/unsold`)
        .then((res) => setUnsoldPlayers(res.players))
        .catch(() => undefined);
    }
  }, [room?.state, room?.unsoldCount, roomCode]);

  const me = useMemo(
    () => room?.participants.find((p) => p.id === myParticipantId) ?? null,
    [room, myParticipantId]
  );

  // Preload active player photo, next 5 upcoming player photos, and all participating club crests
  useEffect(() => {
    if (!room) return;
    const urls: Array<string | null | undefined> = [
      room.activeLot?.player.photoUrl,
      ...(room.upcomingPlayers?.map((p) => p.photoUrl) || []),
      ...room.participants.map((p) => resolveClubCrestUrl(p.club.name, p.club)),
    ];
    preloadImages(urls);
  }, [room?.activeLot?.player.id, room?.upcomingPlayers, room?.participants]);

  const isHost = Boolean(me && room && room.hostParticipantId === me.id);

  const emitAction = (event: string, payload: any = {}) => {
    setActionMsg(null);
    socketRef.current?.emit(event, payload, (ack: any) => {
      if (ack && !ack.ok) {
        setActionMsg(ack.error || 'Action failed');
      }
    });
  };

  const handlePlaceBid = (amountCents: number, label = 'Bid') => {
    if (!room?.activeLot || pendingBid) return;
    const requestId = `${myParticipantId}-${room.activeLot.player.id}-${room.activeLot.sequenceNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setActionMsg(null);
    // Immediate local visual feedback (<5ms)
    setPendingBid({ requestId, amountCents, label });
    socketRef.current?.emit(
      'auction:bid',
      {
        playerId: room.activeLot.player.id,
        amountCents,
        idempotencyKey: requestId,
        expectedVersion: room.stateVersion,
      },
      (ack: any) => {
        setPendingBid(null);
        if (ack && !ack.ok) {
          setActionMsg(ack.error || 'Bid rejected');
          if (ack.delta) {
            const delta: BidAcceptedDeltaDTO = ack.delta;
            setRoom((prev) =>
              prev && prev.activeLot && prev.activeLot.player.id === delta.playerId
                ? {
                    ...prev,
                    stateVersion: delta.stateVersion,
                    serverTimeEpochMs: delta.serverTimeEpochMs,
                    activeLot: {
                      ...prev.activeLot,
                      currentBidCents: delta.currentBidCents,
                      highestBidderId: delta.highestBidderId,
                      highestBidderName: delta.highestBidderName,
                      highestBidderClub: delta.highestBidderClub,
                      highestBidderClubCode: delta.highestBidderClubCode,
                      highestBidderColor: delta.highestBidderColor,
                      nextMinimumBidCents: delta.nextMinimumBidCents,
                      deadlineEpochMs: delta.deadlineEpochMs,
                      extensionsUsed: delta.extensionsUsed,
                      sequenceNumber: delta.sequenceNumber,
                      recentBids: prev.activeLot.recentBids.some((b) => b.id === delta.bid.id)
                        ? prev.activeLot.recentBids
                        : [delta.bid, ...prev.activeLot.recentBids].slice(0, 12),
                    },
                  }
                : prev
            );
          }
        }
      }
    );
  };

  const handleJoinInline = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    setError(null);
    try {
      const res = await apiFetch<{ room: RoomStateDTO; sessionToken: string; participantId: string }>(
        `/api/rooms/${roomCode}/join`,
        {
          method: 'POST',
          body: JSON.stringify({
            displayName: joinName.trim() || 'Manager',
            club: joinClub,
            password: joinPassword.trim() || undefined,
          }),
        }
      );
      saveRoomSession({
        roomCode: res.room.code,
        sessionToken: res.sessionToken,
        participantId: res.participantId,
        displayName: joinName.trim() || 'Manager',
      });
      setMyParticipantId(res.participantId);
      setRoom(res.room);
      socketRef.current?.emit('room:auth', { roomCode, sessionToken: res.sessionToken });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  const handleCopyInvite = () => {
    const url = `${getPublicFrontendOrigin()}/join?code=${roomCode}`;
    void navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    emitAction('room:chat', { message: chatInput });
    setChatInput('');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-[#94A3B8]">
        Connecting to Transfer Room {roomCode}...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-3">
        <div className="font-display text-3xl font-bold text-[#EF4444]">Room Not Found</div>
        <p className="text-sm text-[#94A3B8]">{error || `Room ${roomCode} does not exist.`}</p>
      </div>
    );
  }

  // Final Results Screen
  if (room.state === 'AUCTION_COMPLETED') {
    return <FinalResultsDashboard room={room} myParticipantId={myParticipantId} />;
  }

  // Inline Join Prompt if user opened invite link in LOBBY without a session
  if (!me && room.state === 'LOBBY') {
    const takenIds = new Set(room.participants.map((p) => p.club.id));
    const availableClubs = CLUB_PRESETS.filter((c) => !takenIds.has(c.id));
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <form
          onSubmit={handleJoinInline}
          className="rounded-2xl border border-white/10 bg-[#111827] p-6 space-y-4"
        >
          <h1 className="font-display text-3xl font-extrabold uppercase text-[#F8FAFC]">
            Join {room.config.roomName} ({room.code})
          </h1>
          {error && (
            <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-sm text-[#EF4444]">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
              Your Manager Name
            </label>
            <input
              required
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              placeholder="Enter display name"
              className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-white"
            />
          </div>
          {room.config.hasPassword && (
            <div>
              <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1">
                Room Password
              </label>
              <input
                type="password"
                required
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-sm text-white"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold uppercase text-[#94A3B8] mb-1.5">
              Choose Available Club
            </label>
            <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto">
              {availableClubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setJoinClub(c)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] cursor-pointer ${
                    joinClub.id === c.id
                      ? 'border-[#00E676] bg-[#00E676]/15 text-white'
                      : 'border-white/10 bg-[#17212D] text-[#94A3B8]'
                  }`}
                >
                  <ClubBadge club={c} size="sm" />
                  <span className="font-bold">{c.shortCode}</span>
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={joining}
            className="w-full rounded-xl bg-[#00E676] py-3 font-display text-lg font-extrabold uppercase text-[#080D14] cursor-pointer"
          >
            {joining ? 'Joining...' : 'Join Dressing Room'}
          </button>
        </form>
      </div>
    );
  }

  // MULTIPLAYER WAITING LOBBY (Section 4)
  if (room.state === 'LOBBY' || room.state === 'READY') {
    const takenClubIds = new Set(
      room.participants.filter((p) => p.id !== myParticipantId).map((p) => p.club.id)
    );
    const publicOrigin = getPublicFrontendOrigin();
    const inviteUrl = `${publicOrigin}/join?code=${room.code}`;
    const localOnly = isLocalOrigin(publicOrigin);

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-8 space-y-6">
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-6 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-widest text-[#00E676]">
              Tournament Dressing Room
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
              {room.config.roomName}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
              <span>
                Code: <strong className="font-mono text-base text-[#FFD700]">{room.code}</strong>
              </span>
              <span>·</span>
              <span>Mode: {room.config.mode.replace(/_/g, ' ')}</span>
              <span>·</span>
              <span>
                Squad: {room.config.minSquadSize}–{room.config.maxSquadSize} players
              </span>
              <span>·</span>
              <MoneyDisplay cents={room.config.startingBudgetCents} inline />
            </div>
            <div className="pt-1 text-[11px] text-[#94A3B8] flex flex-wrap items-center gap-2">
              <span>Invite URL:</span>
              <code
                data-testid="invite-url-text"
                className="rounded bg-[#080D14] px-2 py-0.5 text-[#00E676] break-all"
              >
                {inviteUrl}
              </code>
              {localOnly && (
                <span className="rounded bg-[#FFD700]/15 border border-[#FFD700]/40 px-2 py-0.5 text-[#FFD700]">
                  Localhost only — deploy to Vercel/Render or set VITE_PUBLIC_URL for friends on other networks
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-white p-2" data-testid="room-qr-wrapper" data-invite-url={inviteUrl}>
              <QRCodeSVG value={inviteUrl} size={76} />
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#17212D] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E676] cursor-pointer"
              >
                {copiedLink ? <Check className="h-4 w-4 text-[#00E676]" /> : <Copy className="h-4 w-4" />}
                {copiedLink ? 'Invite Copied!' : 'Copy Invite Link'}
              </button>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => emitAction('auction:start')}
                  className="flex items-center justify-center gap-2 rounded-lg bg-[#00E676] px-5 py-2.5 font-display text-lg font-extrabold uppercase text-[#080D14] hover:brightness-110 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Auction
                </button>
              ) : me ? (
                <button
                  type="button"
                  onClick={() => emitAction('room:lobby_update', { isReady: !me.isReady })}
                  className={`rounded-lg px-4 py-2 text-xs font-bold uppercase cursor-pointer ${
                    me.isReady
                      ? 'bg-[#00E676]/20 border border-[#00E676] text-[#00E676]'
                      : 'bg-[#FFD700] text-[#080D14]'
                  }`}
                >
                  {me.isReady ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-sm text-[#EF4444]">
            {actionMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Participants & Club Selection */}
          <div className="lg:col-span-8 space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold uppercase text-[#F8FAFC]">
                  Participating Clubs ({room.participants.length}/{room.config.maxParticipants})
                </h2>
                <span className="text-xs text-[#94A3B8]">
                  FX Locked at Start: $1 = ₹{room.exchangeRate.rate} ({room.exchangeRate.rateDate})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {room.participants.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-white/10 bg-[#17212D] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubBadge club={p.club} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-[#F8FAFC] truncate">
                            {p.club.name}
                          </span>
                          {p.isHost && <Crown className="h-3.5 w-3.5 text-[#FFD700] shrink-0" />}
                        </div>
                        <div className="text-xs text-[#94A3B8] truncate">
                          {p.displayName} {p.isAI ? '· AI' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          p.isReady ? 'bg-[#00E676]/15 text-[#00E676]' : 'bg-white/10 text-[#94A3B8]'
                        }`}
                      >
                        {p.isReady ? 'READY' : 'WAITING'}
                      </span>
                      <span className="flex items-center gap-1 text-[#94A3B8]">
                        {p.isConnected ? (
                          <Wifi className="h-3 w-3 text-[#00E676]" />
                        ) : (
                          <WifiOff className="h-3 w-3 text-[#EF4444]" />
                        )}
                        {p.isConnected ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {me && (
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 space-y-3">
                <h2 className="font-display text-lg font-bold uppercase text-[#F8FAFC]">
                  Switch Club (Duplicate Clubs Prevented)
                </h2>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {CLUB_PRESETS.map((c) => {
                    const taken = takenClubIds.has(c.id);
                    const mine = me.club.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={taken}
                        onClick={() => emitAction('room:lobby_update', { club: c })}
                        className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] ${
                          mine
                            ? 'border-[#00E676] bg-[#00E676]/20 text-white cursor-pointer'
                            : taken
                              ? 'border-white/5 bg-[#080D14] opacity-30 cursor-not-allowed'
                              : 'border-white/10 bg-[#17212D] text-[#94A3B8] hover:border-white/30 cursor-pointer'
                        }`}
                      >
                        <ClubBadge club={c} size="xs" />
                        <span className="font-bold">{c.shortCode}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Lobby Chat */}
          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#111827] p-5 flex flex-col h-[460px]">
            <h2 className="font-display text-xl font-bold uppercase text-[#F8FAFC] mb-3">
              Dressing Room Chat
            </h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
              {room.chat.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-3 py-2 ${
                    m.isSystem ? 'bg-[#00E676]/10 text-[#00E676]' : 'bg-[#17212D] text-[#F8FAFC]'
                  }`}
                >
                  <span className="font-bold">
                    {m.senderName}
                    {m.clubShortCode ? ` [${m.clubShortCode}]` : ''}:
                  </span>{' '}
                  <span>{m.message}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message managers..."
                className="flex-1 rounded-lg border border-white/15 bg-[#080D14] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#00E676] px-3 py-2 text-[#080D14] cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // LIVE AUCTION DASHBOARD (Section 5)
  const lot = room.activeLot;
  const isBiddingOpen = room.state === 'BIDDING_OPEN';
  const totalLotSeconds = lot
    ? lot.roundType === 'ACCELERATED'
      ? room.config.acceleratedTimerSeconds
      : room.config.timerSeconds
    : room.config.timerSeconds;
  const canBid =
    Boolean(me) &&
    isBiddingOpen &&
    Boolean(lot) &&
    lot!.highestBidderId !== me!.id &&
    !me!.hasPermanentPass &&
    me!.squadCount < room.config.maxSquadSize &&
    lot!.nextMinimumBidCents <= me!.maxAllowedBidCents;
  const leadingParticipant = lot?.highestBidderId
    ? room.participants.find((p) => p.id === lot.highestBidderId) ?? null
    : null;

  const currentBaseOrBidCents = lot
    ? lot.highestBidderId
      ? lot.currentBidCents
      : lot.basePriceCents
    : 0;

  return (
    <div className="mx-auto max-w-[1480px] px-3 sm:px-4 py-4 pb-28 lg:pb-8 space-y-4">
      {/* Top Room Status & Host Controls */}
      <div className="rounded-xl border border-white/10 bg-[#111827] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono font-extrabold text-sm text-[#00E676] bg-[#00E676]/10 border border-[#00E676]/30 px-2.5 py-1 rounded-md">
            {room.code}
          </span>
          <span className="font-display text-xl font-extrabold uppercase text-[#F8FAFC]">
            {room.config.roomName}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
              room.state === 'PAUSED'
                ? 'bg-[#FFD700]/20 text-[#FFD700]'
                : room.state === 'ACCELERATED_ROUND'
                  ? 'bg-[#A855F7]/20 text-[#C084FC]'
                  : 'bg-[#00E676]/20 text-[#00E676]'
            }`}
          >
            {room.state.replace(/_/g, ' ')}
          </span>
          {lot && (
            <span className="text-xs text-[#94A3B8] tabular-nums">
              Lot #{lot.lotIndex + 1}/{lot.totalLots} · Sold: {room.soldCount} · Unsold: {room.unsoldCount}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {me && (
            <div className="flex rounded-lg bg-[#080D14] p-0.5 border border-white/10 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMainTab('ARENA')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  mainTab === 'ARENA' ? 'bg-[#00E676] text-[#080D14]' : 'text-[#94A3B8]'
                }`}
              >
                Live Auction
              </button>
              <button
                type="button"
                onClick={() => setMainTab('SQUAD')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  mainTab === 'SQUAD' ? 'bg-[#00E676] text-[#080D14]' : 'text-[#94A3B8]'
                }`}
              >
                Squad & Best XI ({me.squadCount})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setInspectedClubId(me?.id || room.participants[0]?.id || null)}
            className="flex items-center gap-1.5 rounded-lg border border-[#FFD700]/40 bg-[#FFD700]/10 px-3 py-1.5 text-xs font-bold text-[#FFD700] hover:bg-[#FFD700]/20 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            Club Squads
          </button>

          {isHost && (
            <div className="flex flex-wrap items-center gap-1.5">
              {room.state === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={() => emitAction('auction:resume')}
                  className="flex items-center gap-1 rounded-lg bg-[#00E676] px-3 py-1.5 text-xs font-bold text-[#080D14] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" /> Resume
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => emitAction('auction:pause')}
                  className="flex items-center gap-1 rounded-lg bg-[#FFD700] px-3 py-1.5 text-xs font-bold text-[#080D14] cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              )}

              <button
                type="button"
                onClick={() => emitAction('auction:skip')}
                title="Skip player before bidding begins"
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#17212D] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" /> Skip
              </button>

              <div className="hidden sm:flex items-center gap-1 rounded-lg border border-white/15 bg-[#080D14] px-2 py-1 text-xs">
                <Clock className="h-3 w-3 text-[#94A3B8]" />
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={hostTimerInput}
                  onChange={(e) => setHostTimerInput(Number(e.target.value))}
                  className="w-10 bg-transparent text-center text-white tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => emitAction('auction:adjust_timer', { timerSeconds: hostTimerInput })}
                  className="text-[10px] font-bold text-[#00E676] cursor-pointer"
                >
                  Set
                </button>
              </div>

              {room.unsoldCount > 0 && room.state !== 'ACCELERATED_ROUND' && (
                <button
                  type="button"
                  onClick={() => emitAction('auction:start_accelerated')}
                  className="flex items-center gap-1 rounded-lg border border-[#C084FC]/40 bg-[#C084FC]/15 px-2.5 py-1.5 text-xs font-bold text-[#C084FC] cursor-pointer"
                >
                  <FastForward className="h-3.5 w-3.5" /> Accelerated
                </button>
              )}

              {!confirmEnd ? (
                <button
                  type="button"
                  onClick={() => setConfirmEnd(true)}
                  className="flex items-center gap-1 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-1.5 text-xs font-bold text-[#EF4444] cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" /> End
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEnd(false);
                    emitAction('auction:end');
                  }}
                  className="rounded-lg bg-[#EF4444] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Confirm End Auction
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2 text-xs font-semibold text-[#EF4444]">
          {actionMsg}
        </div>
      )}

      {mainTab === 'SQUAD' && me ? (
        <SquadAndFormationPanel
          participant={me}
          minSquadSize={room.config.minSquadSize}
          maxSquadSize={room.config.maxSquadSize}
        />
      ) : (
        /* THREE-COLUMN LIVE AUCTION DESKTOP LAYOUT */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANEL — PARTICIPATING CLUBS */}
          <div className="lg:col-span-3 min-w-0 space-y-2.5 order-2 lg:order-1">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display text-lg font-bold uppercase text-[#F8FAFC] flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#00E676]" /> Participating Clubs
              </h2>
              <span className="text-[11px] text-[#94A3B8]">
                {room.participants.length} Active
              </span>
            </div>

            <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
              {room.participants.map((p) => {
                const isHighest = lot?.highestBidderId === p.id;
                const budgetPct = Math.round(
                  (p.remainingBudgetCents / Math.max(1, room.config.startingBudgetCents)) * 100
                );
                const posCounts: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
                let ovrTotal = 0;
                let topPlayer: { name: string; ovr: number } | null = null;
                for (const s of p.squad) {
                  posCounts[s.player.positionGroup]++;
                  ovrTotal += s.player.ovr;
                  if (!topPlayer || s.player.ovr > topPlayer.ovr) {
                    topPlayer = { name: s.player.name, ovr: s.player.ovr };
                  }
                }
                const avgOvr = p.squadCount > 0 ? (ovrTotal / p.squadCount).toFixed(1) : '—';

                return (
                  <div
                    key={p.id}
                    onClick={() => setInspectedClubId(p.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInspectedClubId(p.id);
                      }
                    }}
                    className={`rounded-xl border p-3 transition-all cursor-pointer hover:border-[#FFD700]/50 ${
                      isHighest
                        ? 'border-[#00E676] bg-[#00E676]/10 shadow-lg shadow-[#00E676]/10'
                        : 'border-white/10 bg-[#17212D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge club={p.club} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-bold text-xs text-[#F8FAFC] truncate">
                              {p.club.name}
                            </span>
                            {p.isHost && <Crown className="h-3 w-3 text-[#FFD700] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {p.displayName} {p.isAI ? '(AI)' : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <MoneyDisplay
                          cents={p.remainingBudgetCents}
                          rateOverride={room.exchangeRate.rate}
                          className="text-xs font-bold text-[#00E676]"
                          secondaryClassName="text-[10px] text-[#94A3B8]"
                        />
                      </div>
                    </div>

                    {/* Budget progress bar */}
                    <div className="mt-2 h-1.5 w-full rounded-full bg-[#080D14] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00E676] transition-all"
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-[#94A3B8] tabular-nums">
                      <span>
                        Squad: <strong className="text-[#F8FAFC]">{p.squadCount}</strong>/
                        {room.config.maxSquadSize} · Avg <strong className="text-[#FFD700]">{avgOvr}</strong>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {isHighest && (
                          <span className="rounded bg-[#00E676] px-1.5 py-0.5 font-bold text-[#080D14]">
                            LEADING
                          </span>
                        )}
                        {p.hasPermanentPass && (
                          <span className="rounded bg-[#EF4444]/20 px-1.5 py-0.5 font-bold text-[#EF4444]">
                            PASSED
                          </span>
                        )}
                        {!p.hasPermanentPass && p.hasTemporaryPass && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[#94A3B8]">
                            TEMP PASS
                          </span>
                        )}
                        <span
                          className={`h-2 w-2 rounded-full ${
                            p.isConnected ? 'bg-[#00E676]' : 'bg-[#EF4444]'
                          }`}
                          title={p.isConnected ? 'Connected' : 'Disconnected'}
                        />
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#94A3B8] tabular-nums">
                      <span>
                        GK {posCounts.GK} · DEF {posCounts.DEF} · MID {posCounts.MID} · FWD {posCounts.FWD}
                      </span>
                      <span className="text-[#FFD700] font-semibold">
                        {topPlayer ? `Top: ${topPlayer.ovr}` : 'View Squad →'}
                      </span>
                    </div>

                    {isHost && p.id !== me?.id && !p.isAI && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 pt-1.5 border-t border-white/10 flex justify-end gap-2 text-[10px]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            emitAction('auction:transfer_host', { newHostParticipantId: p.id })
                          }
                          className="text-[#FFD700] hover:underline cursor-pointer"
                        >
                          Make Host
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            emitAction('auction:remove_participant', { targetParticipantId: p.id })
                          }
                          className="text-[#EF4444] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* CENTRE PANEL — LIVE AUCTION */}
          <div className="lg:col-span-5 min-w-0 order-1 lg:order-2">
            <div className="relative rounded-2xl border border-white/10 bg-[#111827] p-4 sm:p-5 space-y-4 overflow-hidden">
              {/* Animated SOLD / UNSOLD Stamp Overlay */}
              <AnimatePresence>
                {saleBanner && (
                  <motion.div
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 1.4 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#080D14]/90 p-6 text-center backdrop-blur-sm"
                  >
                    <div
                      className={`rounded-2xl border-4 px-8 py-4 font-display text-5xl font-black uppercase tracking-widest ${
                        saleBanner.status === 'SOLD'
                          ? 'border-[#00E676] text-[#00E676] -rotate-6'
                          : 'border-[#EF4444] text-[#EF4444] rotate-6'
                      }`}
                    >
                      {saleBanner.status}
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <PlayerAvatar player={saleBanner.player} size="md" rounded="full" />
                      {saleBanner.status === 'SOLD' && saleBanner.club && (
                        <ClubBadge club={saleBanner.club} size="md" />
                      )}
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-[#F8FAFC]">
                      {saleBanner.player.displayName}
                    </div>
                    {saleBanner.status === 'SOLD' && saleBanner.clubName && (
                      <div className="mt-1 text-sm text-[#FFD700]">
                        Joins <strong>{saleBanner.clubName}</strong> for{' '}
                        <MoneyDisplay
                          cents={saleBanner.priceCents || 0}
                          rateOverride={room.exchangeRate.rate}
                          inline
                          className="font-bold text-[#00E676]"
                        />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {room.state === 'ACCELERATED_ROUND' && !lot ? (
                <div className="space-y-4 py-4">
                  <div className="text-center space-y-1">
                    <div className="font-display text-3xl font-extrabold uppercase text-[#C084FC]">
                      Accelerated Auction Round
                    </div>
                    <p className="text-xs text-[#94A3B8]">
                      Nominate any unsold player below for a rapid {room.config.acceleratedTimerSeconds}s
                      auction at discounted base prices. Teams below {room.config.minSquadSize} players
                      have priority.
                    </p>
                  </div>
                  <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                    {unsoldPlayers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#17212D] px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar player={p} size="xs" />
                          <div>
                            <span className="font-display text-base font-extrabold text-[#FFD700] mr-2">
                              {p.ovr}
                            </span>
                            <span className="font-bold text-[#F8FAFC]">{p.displayName}</span>
                            <span className="ml-2 text-[#94A3B8]">
                              {p.primaryPosition} · {p.club}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => emitAction('auction:nominate', { playerId: p.id })}
                          className="rounded-lg bg-[#00E676] px-3 py-1.5 font-bold text-[#080D14] cursor-pointer"
                        >
                          Nominate
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : lot ? (
                <>
                  {/* Timer + Current Bid Header */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080D14] p-3.5">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                        {lot.highestBidderId ? 'Current Highest Bid' : 'Opening Base Price'}
                      </div>
                      <MoneyDisplay
                        cents={lot.highestBidderId ? lot.currentBidCents : lot.basePriceCents}
                        rateOverride={room.exchangeRate.rate}
                        className="font-display text-3xl font-extrabold text-[#00E676]"
                        secondaryClassName="text-xs text-[#94A3B8]"
                      />
                      {lot.highestBidderClub ? (
                        <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-[#FFD700]">
                          {leadingParticipant && <ClubBadge club={leadingParticipant.club} size="xs" />}
                          <span>Leading: {lot.highestBidderClub}</span>
                          <span className="text-[#94A3B8]">({lot.highestBidderName})</span>
                        </div>
                      ) : (
                        <div className="mt-1 text-xs text-[#94A3B8]">Awaiting opening bid...</div>
                      )}
                    </div>

                    <AuctionCountdownTimer
                      state={room.state}
                      deadlineEpochMs={lot.deadlineEpochMs}
                      remainingMsWhenPaused={lot.remainingMsWhenPaused}
                      totalSec={totalLotSeconds}
                      extensionsUsed={lot.extensionsUsed}
                      serverOffsetMs={serverOffsetMs}
                      isMuted={isMuted}
                    />
                  </div>

                  {/* Player Card + Scouting Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-6 flex justify-center">
                      <PlayerCard
                        player={lot.player}
                        size="hero"
                        priority
                        onInspectStats={() => setStatsModalPlayer(lot.player)}
                      />
                    </div>
                    <div className="sm:col-span-6 space-y-2.5 text-xs">
                      <div className="rounded-xl border border-white/10 bg-[#17212D] p-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-[#94A3B8]">Base Price</span>
                          <MoneyDisplay
                            cents={lot.basePriceCents}
                            rateOverride={room.exchangeRate.rate}
                            inline
                            className="font-bold text-[#F8FAFC]"
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#94A3B8]">Next Valid Bid</span>
                          <MoneyDisplay
                            cents={lot.nextMinimumBidCents}
                            rateOverride={room.exchangeRate.rate}
                            inline
                            className="font-bold text-[#00E676]"
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#94A3B8]">Era / Season</span>
                          <span className="font-semibold text-[#FFD700]">{lot.player.seasonLabel}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#94A3B8]">Weak Foot / Skills</span>
                          <span className="font-semibold">
                            {lot.player.weakFoot ?? 3}★ WF / {lot.player.skillMoves ?? 3}★ SM
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#17212D] p-3">
                        <div className="text-[10px] uppercase font-bold text-[#94A3B8] mb-1">
                          Scouting Profile
                        </div>
                        <div className="text-[#F8FAFC] leading-relaxed">{lot.player.careerSummary}</div>
                        {lot.player.playStyles.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {lot.player.playStyles.slice(0, 4).map((ps) => (
                              <span
                                key={ps}
                                className="rounded bg-[#080D14] px-2 py-0.5 text-[10px] text-[#00E676]"
                              >
                                {ps}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setStatsModalPlayer(lot.player)}
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-[#00E676]/40 bg-[#00E676]/10 py-1.5 text-xs font-semibold text-[#00E676] hover:bg-[#00E676]/20 transition cursor-pointer"
                        >
                          Full Stats (29)
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleGlobalShortlist(lot.player.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                            globalShortlistIds.includes(lot.player.id)
                              ? 'border-[#FFD700] bg-[#FFD700]/15 text-[#FFD700]'
                              : 'border-white/10 bg-[#17212D] text-[#94A3B8]'
                          }`}
                        >
                          <Star className="h-3.5 w-3.5" />
                          {globalShortlistIds.includes(lot.player.id)
                            ? 'Shortlisted'
                            : 'Shortlist'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Desktop Bidding Controls — Fixed 5-Increment System */}
                  {me && (
                    <div className="rounded-xl border border-white/10 bg-[#080D14] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between text-xs">
                        <span className="text-[#94A3B8]">
                          Max Affordable Bid (Smart Protection):
                        </span>
                        <MoneyDisplay
                          cents={me.maxAllowedBidCents}
                          rateOverride={room.exchangeRate.rate}
                          inline
                          className="font-bold text-[#FFD700]"
                        />
                      </div>

                      {/* Opening Bid Button when no bid has been placed yet */}
                      {!lot.highestBidderId && (
                        <button
                          type="button"
                          disabled={!canBid || biddingPending}
                          onClick={() => handlePlaceBid(lot.basePriceCents, 'Base Price')}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#00E676] py-3 font-display text-xl font-extrabold uppercase text-[#080D14] hover:brightness-110 active:scale-[0.99] disabled:opacity-40 cursor-pointer transition"
                        >
                          <Gavel className="h-5 w-5" />
                          <span>
                            {pendingBid?.label === 'Base Price' ? 'Submitting Opening Bid...' : 'Bid Base Price'}{' '}
                            {pendingBid?.label !== 'Base Price' && (
                              <MoneyDisplay
                                cents={lot.basePriceCents}
                                rateOverride={room.exchangeRate.rate}
                                modeOverride="USD"
                                inline
                              />
                            )}
                          </span>
                        </button>
                      )}

                      {/* Five Predefined Bid Increment Buttons: +$250K, +$500K, +$750K, +$1M, +$2M */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {FIXED_BID_INCREMENTS.map((inc) => {
                          const targetCents = currentBaseOrBidCents + inc.amountCents;
                          const isThisPending = pendingBid?.label === inc.label;
                          const affordable =
                            Boolean(lot.highestBidderId) &&
                            isBiddingOpen &&
                            lot.highestBidderId !== me.id &&
                            !me.hasPermanentPass &&
                            me.squadCount < room.config.maxSquadSize &&
                            targetCents <= me.maxAllowedBidCents;
                          return (
                            <button
                              key={inc.label}
                              type="button"
                              disabled={!affordable || biddingPending}
                              onClick={() => handlePlaceBid(targetCents, inc.label)}
                              className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 transition active:scale-[0.97] ${
                                isThisPending
                                  ? 'border-[#FFD700] bg-[#FFD700] text-[#080D14]'
                                  : affordable && !biddingPending
                                    ? 'border-[#00E676]/50 bg-[#00E676]/15 text-[#F8FAFC] hover:bg-[#00E676] hover:text-[#080D14] cursor-pointer'
                                    : 'border-white/10 bg-[#111827] text-[#94A3B8]/50 opacity-45 cursor-not-allowed'
                              }`}
                            >
                              <span className="font-display text-base font-extrabold leading-none">
                                {isThisPending ? 'Bidding...' : inc.label}
                              </span>
                              <MoneyDisplay
                                cents={targetCents}
                                rateOverride={room.exchangeRate.rate}
                                modeOverride="USD"
                                className="mt-1 text-[11px] font-bold tabular-nums opacity-90"
                              />
                            </button>
                          );
                        })}
                      </div>

                      {/* Pass / Withdraw Controls */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#94A3B8]">
                          {lot.highestBidderId === me.id
                            ? 'You currently hold the highest bid.'
                            : me.hasPermanentPass
                              ? 'You permanently passed on this player.'
                              : 'Choose an increment above to bid.'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={!isBiddingOpen || lot.highestBidderId === me.id || me.hasPermanentPass}
                            onClick={() =>
                              emitAction('auction:pass', { playerId: lot.player.id, mode: 'TEMPORARY' })
                            }
                            className="rounded-lg border border-white/15 bg-[#17212D] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:text-white disabled:opacity-40 cursor-pointer"
                          >
                            Pass
                          </button>

                          <button
                            type="button"
                            disabled={!isBiddingOpen || lot.highestBidderId === me.id || me.hasPermanentPass}
                            onClick={() =>
                              emitAction('auction:pass', { playerId: lot.player.id, mode: 'PERMANENT' })
                            }
                            className="flex items-center gap-1 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-semibold text-[#EF4444] disabled:opacity-40 cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" /> Out
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-16 text-center text-sm text-[#94A3B8]">
                  Preparing next player...
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL — MANAGER CONTROL CENTRE */}
          <div className="lg:col-span-4 min-w-0 space-y-3 order-3">
            {me && (
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ClubBadge club={me.club} size="sm" />
                    <div>
                      <div className="font-display text-lg font-bold uppercase text-[#F8FAFC]">
                        {me.club.name}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        Squad {me.squadCount}/{room.config.maxSquadSize} (Min {room.config.minSquadSize})
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-[#94A3B8]">Remaining</div>
                    <MoneyDisplay
                      cents={me.remainingBudgetCents}
                      rateOverride={room.exchangeRate.rate}
                      className="font-display text-xl font-extrabold text-[#00E676]"
                    />
                  </div>
                </div>

                {/* Position Coverage Bar */}
                <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
                  {(['GK', 'DEF', 'MID', 'FWD'] as const).map((grp) => {
                    const cnt = me.squad.filter((s) => s.player.positionGroup === grp).length;
                    return (
                      <div key={grp} className="rounded-lg bg-[#17212D] py-1.5 border border-white/5">
                        <div className="text-[#94A3B8] text-[10px]">{grp}</div>
                        <div className="font-bold text-[#F8FAFC]">{cnt}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Right Panel Tabs */}
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
              <div className="flex flex-wrap gap-1 border-b border-white/10 pb-2 text-[11px] font-bold">
                {(
                  [
                    ['BIDS', 'Bids & Sales'],
                    ['MY_SQUAD', 'My Squad'],
                    ['UPCOMING', 'Upcoming'],
                    ['CHAT', 'Chat'],
                    ['FX', 'FX Info'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRightTab(id)}
                    className={`rounded-md px-2.5 py-1.5 cursor-pointer ${
                      rightTab === id
                        ? 'bg-[#00E676] text-[#080D14]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {rightTab === 'BIDS' && (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#94A3B8] mb-1.5">
                      Current Lot Bid History
                    </div>
                    {lot && lot.recentBids.length > 0 ? (
                      <div className="space-y-1.5">
                        {lot.recentBids.map((b) => {
                          const bidderParticipant = room.participants.find((p) => p.id === b.participantId);
                          return (
                            <div
                              key={b.id}
                              className="flex items-center justify-between rounded-lg bg-[#17212D] px-3 py-2"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {bidderParticipant && <ClubBadge club={bidderParticipant.club} size="xs" />}
                                <span className="truncate">
                                  <strong className="text-[#F8FAFC]">{b.clubShortCode}</strong> ·{' '}
                                  <span className="text-[#94A3B8]">{b.participantName}</span>
                                </span>
                              </span>
                              <MoneyDisplay
                                cents={b.amountCents}
                                rateOverride={room.exchangeRate.rate}
                                inline
                                className="font-bold text-[#00E676] shrink-0"
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[#94A3B8]">No bids placed on this lot yet.</div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <div className="text-[10px] font-bold uppercase text-[#94A3B8] mb-1.5">
                      Recent Completed Transfers
                    </div>
                    <div className="space-y-1.5">
                      {room.recentSales.slice(0, 8).map((s) => {
                        const buyer = room.participants.find((p) => p.id === s.buyerParticipantId);
                        return (
                          <div
                            key={`${s.playerId}-${s.soldAt}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#080D14] px-3 py-2"
                          >
                            <span className="flex items-center gap-1.5 truncate max-w-[65%]">
                              {buyer && <ClubBadge club={buyer.club} size="xs" />}
                              <span className="truncate">
                                <strong className="text-[#FFD700]">{s.ovr}</strong> {s.playerName} →{' '}
                                <span className="text-[#94A3B8]">{s.buyerClub}</span>
                              </span>
                            </span>
                            <MoneyDisplay
                              cents={s.priceCents}
                              rateOverride={room.exchangeRate.rate}
                              inline
                              className="font-bold text-[#00E676] shrink-0"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'MY_SQUAD' && (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                  {!me || me.squad.length === 0 ? (
                    <div className="py-6 text-center text-[#94A3B8]">No signings yet.</div>
                  ) : (
                    me.squad.map((s) => (
                      <div
                        key={s.acquisitionId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#17212D] px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar player={s.player} size="xs" />
                          <div className="truncate">
                            <span className="font-bold text-[#FFD700] mr-1.5">{s.player.ovr}</span>
                            <span className="font-semibold text-[#F8FAFC]">{s.player.displayName}</span>
                            <span className="ml-1.5 text-[#94A3B8]">{s.player.primaryPosition}</span>
                          </div>
                        </div>
                        <MoneyDisplay
                          cents={s.purchasePriceCents}
                          rateOverride={room.exchangeRate.rate}
                          inline
                          className="font-bold text-[#00E676] shrink-0"
                        />
                      </div>
                    ))
                  )}
                </div>
              )}

              {rightTab === 'UPCOMING' && (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                  {room.upcomingPlayers.length === 0 ? (
                    <div className="py-6 text-center text-[#94A3B8]">
                      Upcoming preview disabled or end of queue.
                    </div>
                  ) : (
                    room.upcomingPlayers.map((p, idx) => {
                      const posStyle =
                        p.positionGroup === 'GK'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : p.positionGroup === 'DEF'
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            : p.positionGroup === 'MID'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
                      return (
                        <motion.div
                          key={p.id}
                          initial={reducedMotion ? false : { opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2, delay: idx * 0.04 }}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-white/5 bg-[#17212D] p-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerAvatar player={p} size="sm" priority />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-display text-base font-extrabold text-[#FFD700] tabular-nums">
                                  {p.ovr}
                                </span>
                                <span className="font-bold text-[#F8FAFC] truncate">
                                  {p.displayName}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className={`rounded border px-1.5 py-0.5 font-bold ${posStyle}`}>
                                  {p.primaryPosition}
                                </span>
                                <span className="text-[#94A3B8]">{p.nationality}</span>
                                <span className="rounded bg-[#080D14] px-1.5 py-0.5 font-semibold text-[#CBD5E1]">
                                  {p.versionType}
                                </span>
                              </div>
                            </div>
                          </div>
                          <MoneyDisplay
                            cents={p.basePriceCents}
                            rateOverride={room.exchangeRate.rate}
                            className="font-bold text-[#00E676] text-right shrink-0"
                            secondaryClassName="text-[10px] text-[#94A3B8] text-right"
                          />
                        </motion.div>
                      );
                    })
                  )}
                </div>
              )}

              {rightTab === 'CHAT' && (
                <div className="flex flex-col h-[380px]">
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
                    {room.chat.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg px-2.5 py-1.5 ${
                          m.isSystem ? 'bg-[#00E676]/10 text-[#00E676]' : 'bg-[#17212D] text-[#F8FAFC]'
                        }`}
                      >
                        <strong>{m.senderName}:</strong> {m.message}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendChat} className="mt-2 flex gap-2">
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Chat..."
                      className="flex-1 rounded-lg border border-white/15 bg-[#080D14] px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#00E676] px-3 py-1.5 text-[#080D14] cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              )}

              {rightTab === 'FX' && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg bg-[#17212D] p-3 space-y-1">
                    <div className="text-[#94A3B8]">Locked Auction Rate</div>
                    <div className="font-display text-xl font-extrabold text-[#00E676] tabular-nums">
                      1 USD = ₹{room.exchangeRate.rate} INR
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Date: {room.exchangeRate.rateDate} · {room.exchangeRate.source}
                    </div>
                  </div>
                  {room.auditLogs.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#94A3B8]">
                        <ShieldAlert className="h-3 w-3 text-[#FFD700]" /> Host Audit Log
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-1">
                        {room.auditLogs.map((l) => (
                          <div key={l.id} className="rounded bg-[#080D14] px-2.5 py-1.5 text-[11px]">
                            <span className="text-[#FFD700] font-bold">{l.action}</span> — {l.details}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STICKY MOBILE BIDDING BAR (No horizontal or vertical scrolling required to place a bid) */}
      {me && lot && mainTab === 'ARENA' && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-[#080D14]/95 px-2.5 py-2 backdrop-blur-md space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 truncate">
              <strong className="text-[#F8FAFC]">{lot.player.name}</strong> ·{' '}
              <CompactCountdownText
                state={room.state}
                deadlineEpochMs={lot.deadlineEpochMs}
                remainingMsWhenPaused={lot.remainingMsWhenPaused}
                totalSec={totalLotSeconds}
                serverOffsetMs={serverOffsetMs}
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <MoneyDisplay
                cents={currentBaseOrBidCents}
                rateOverride={room.exchangeRate.rate}
                inline
                className="font-display text-sm font-extrabold text-[#00E676]"
                secondaryClassName="text-[10px] text-[#94A3B8]"
              />
              <button
                type="button"
                disabled={!isBiddingOpen || lot.highestBidderId === me.id || me.hasPermanentPass}
                onClick={() =>
                  emitAction('auction:pass', { playerId: lot.player.id, mode: 'TEMPORARY' })
                }
                className="rounded border border-white/15 bg-[#17212D] px-2 py-1 text-[10px] font-bold text-[#94A3B8]"
              >
                Pass
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {!lot.highestBidderId ? (
              <button
                type="button"
                disabled={!canBid || biddingPending}
                onClick={() => handlePlaceBid(lot.basePriceCents, 'Base Price')}
                className="col-span-5 rounded-lg bg-[#00E676] py-2 font-display text-sm font-extrabold uppercase text-[#080D14] disabled:opacity-40"
              >
                {pendingBid?.label === 'Base Price'
                  ? 'Bidding...'
                  : `Place Bid ($${(lot.basePriceCents / 100_000_000).toFixed(2).replace(/\.00$/, '')}M)`}
              </button>
            ) : (
              FIXED_BID_INCREMENTS.map((inc) => {
                const targetCents = currentBaseOrBidCents + inc.amountCents;
                const isThisPending = pendingBid?.label === inc.label;
                const affordable =
                  isBiddingOpen &&
                  lot.highestBidderId !== me.id &&
                  !me.hasPermanentPass &&
                  me.squadCount < room.config.maxSquadSize &&
                  targetCents <= me.maxAllowedBidCents;
                return (
                  <button
                    key={inc.label}
                    type="button"
                    disabled={!affordable || biddingPending}
                    onClick={() => handlePlaceBid(targetCents, inc.label)}
                    className={`rounded-lg py-1.5 font-display text-xs font-extrabold transition ${
                      isThisPending
                        ? 'bg-[#FFD700] text-[#080D14]'
                        : 'bg-[#00E676] text-[#080D14] disabled:bg-[#17212D] disabled:text-[#94A3B8]/40'
                    }`}
                  >
                    {isThisPending ? '...' : inc.label}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Real-Time Non-Blocking Club Squads Drawer */}
      {inspectedClubId && (
        <ClubSquadDrawer
          room={room}
          initialParticipantId={inspectedClubId}
          myParticipant={me}
          serverOffsetMs={serverOffsetMs}
          isBiddingOpen={isBiddingOpen}
          canBidMin={canBid}
          biddingPending={biddingPending}
          onQuickBidMin={() => {
            if (lot) handlePlaceBid(lot.nextMinimumBidCents, 'Quick Bid');
          }}
          onClose={() => setInspectedClubId(null)}
        />
      )}

      {/* Non-Blocking Full Player Stats Modal */}
      <PlayerStatsModal
        player={statsModalPlayer}
        onClose={() => setStatsModalPlayer(null)}
        fxRate={room.exchangeRate.rate}
      />
    </div>
  );
}
