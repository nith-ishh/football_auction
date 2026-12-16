import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Trophy,
  PlusCircle,
  Users,
  Database,
  BarChart3,
  History,
  ArrowLeftRight,
  HelpCircle,
  Settings,
  Volume2,
  VolumeX,
  Menu,
  X,
  Home,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CurrencyDisplayMode } from '@faa/shared';

const NAV_LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/create', label: 'Create Auction', icon: PlusCircle },
  { to: '/join', label: 'Join Auction', icon: Users },
  { to: '/players', label: 'Player Database', icon: Database },
  { to: '/leaderboard', label: 'Leaderboard', icon: BarChart3 },
  { to: '/history', label: 'Auction History', icon: History },
  { to: '/currency', label: 'Currency Converter', icon: ArrowLeftRight },
  { to: '/how-to-play', label: 'How to Play', icon: HelpCircle },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Navbar() {
  const { pathname } = useLocation();
  const { currencyMode, setCurrencyMode, isMuted, setIsMuted } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080D14]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4 py-2.5">
        <Link to="/" className="flex items-center gap-2 min-w-0 group">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-[#00E676]/15 border border-[#00E676]/40 text-[#00E676]">
            <Trophy className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-lg font-extrabold uppercase tracking-wider leading-none text-[#F8FAFC] group-hover:text-[#00E676] transition-colors truncate">
              Football Auction Arena
            </div>
            <div className="hidden sm:block text-[10px] font-medium tracking-widest uppercase text-[#94A3B8]">
              Multiplayer Transfer Room
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex items-center gap-1" aria-label="Primary Navigation">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#00E676]/15 text-[#00E676] border border-[#00E676]/30'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Global Currency & Audio Controls */}
        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg bg-[#111827] border border-white/10 p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Global currency toggle"
          >
            {(['USD', 'INR', 'BOTH'] as CurrencyDisplayMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCurrencyMode(mode)}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  currencyMode === mode
                    ? 'bg-[#00E676] text-[#080D14]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            title={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111827] border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-[#EF4444]" /> : <Volume2 className="h-4 w-4 text-[#00E676]" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            className="xl:hidden flex h-8 w-8 items-center justify-center rounded-lg bg-[#111827] border border-white/10 text-[#F8FAFC] cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-white/10 bg-[#111827] px-4 py-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  active ? 'bg-[#00E676]/15 text-[#00E676]' : 'text-[#94A3B8] hover:bg-white/5 hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
