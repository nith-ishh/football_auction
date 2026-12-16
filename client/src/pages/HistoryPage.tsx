import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MoneyDisplay } from '../components/MoneyDisplay';

export function HistoryPage() {
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ rooms: any[] }>('/api/rooms')
      .then((res) => setRooms(res.rooms))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F8FAFC]">
          Auction History & Rooms
        </h1>
        <p className="text-sm text-[#94A3B8]">
          All public active, lobby, and completed transfer rooms.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#94A3B8]">Loading room history...</div>
      ) : rooms.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center text-sm text-[#94A3B8]">
          <History className="mx-auto h-8 w-8 mb-2 opacity-60" />
          No public rooms recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-[#17212D] text-[#94A3B8] uppercase">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Room Name</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Clubs</th>
                <th className="px-4 py-3">Budget</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rooms.map((r) => (
                <tr key={r.id} className="hover:bg-white/5">
                  <td className="px-4 py-3 font-mono font-bold text-[#00E676]">{r.code}</td>
                  <td className="px-4 py-3 font-semibold text-[#F8FAFC]">{r.roomName}</td>
                  <td className="px-4 py-3 text-[#94A3B8]">{r.mode.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-[#17212D] px-2 py-0.5 font-bold text-[#FFD700]">
                      {r.state}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {r.participantCount}/{r.maxParticipants}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <MoneyDisplay cents={r.startingBudgetCents} inline />
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/room/${r.code}`} className="font-bold text-[#00E676] hover:underline">
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
