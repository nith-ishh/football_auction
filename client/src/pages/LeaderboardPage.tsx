import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MoneyDisplay } from '../components/MoneyDisplay';

export function LeaderboardPage() {
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ rooms: any[] }>('/api/rooms')
      .then((res) => setRooms(res.rooms.filter((r) => r.state === 'AUCTION_COMPLETED')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
          Global Auction Leaderboard
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Completed multiplayer & solo tournaments ranked by the Custom Team Strength model.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#94A3B8]">Loading completed tournaments...</div>
      ) : rooms.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center space-y-3">
          <Trophy className="mx-auto h-10 w-10 text-[#FFD700] opacity-75" />
          <div className="font-display text-2xl font-bold text-[#F8FAFC]">No Completed Auctions Yet</div>
          <p className="text-sm text-[#94A3B8]">
            Finish a multiplayer or solo AI auction to publish club standings and Best XI results here.
          </p>
          <Link
            to="/create"
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E676] px-5 py-2.5 text-sm font-bold text-[#080D14]"
          >
            Start an Auction <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rooms.map((r) => (
            <Link
              key={r.id}
              to={`/room/${r.code}`}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111827] p-4 hover:border-[#00E676]/40 transition"
            >
              <div>
                <div className="font-display text-xl font-bold uppercase text-[#F8FAFC]">{r.roomName}</div>
                <div className="text-xs text-[#94A3B8]">
                  Room {r.code} · {r.participantCount} Clubs · {r.soldCount} Transfers ·{' '}
                  <MoneyDisplay cents={r.startingBudgetCents} inline />
                </div>
              </div>
              <span className="text-xs font-bold text-[#00E676]">View Results →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
