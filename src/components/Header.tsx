import { Play, Square } from 'lucide-react';
import type { ActiveTab, ModelStatus } from '../types/safety';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  isMonitoring: boolean;
  modelStatus: ModelStatus;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'monitor', label: 'Live Monitor' },
  { id: 'visibility', label: 'Visibility' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

export function Header({
  activeTab,
  onTabChange,
  isMonitoring,
  modelStatus,
  onStartMonitoring,
  onStopMonitoring,
}: HeaderProps) {
  const isBusyLoading = modelStatus === 'loading' && !isMonitoring;

  return (
    <header className="sticky top-0 z-30 border-b border-[#222730] bg-[#0B0D10]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Clean single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onTabChange('monitor')}
          className="font-display text-[15px] font-semibold tracking-tight text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer hover:text-white transition-colors"
        >
          SiteGuard AI
        </button>

        {/* Zone 2: Minimalist single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex h-full items-center gap-7 text-sm"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex h-full items-center font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'text-[#F1F3F5]'
                    : 'text-[#8B94A3] hover:text-[#D5DAE2]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Operator Action */}
        <div className="flex items-center shrink-0">
          {isMonitoring ? (
            <button
              type="button"
              onClick={onStopMonitoring}
              className="inline-flex h-9 items-center gap-2 rounded bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#EF4444] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Stop Monitoring</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartMonitoring}
              disabled={isBusyLoading}
              className="inline-flex h-9 items-center gap-2 rounded bg-[#EAB308] px-4 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{isBusyLoading ? 'Loading Model...' : 'Start Monitoring'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-between border-t border-[#1C212A] px-2"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex-1 py-2.5 text-center text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                isActive
                  ? 'border-b-2 border-[#EAB308] text-[#F1F3F5]'
                  : 'text-[#8B94A3] hover:text-[#D5DAE2]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
