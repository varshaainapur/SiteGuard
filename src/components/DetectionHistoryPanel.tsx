import { useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import type { DetectionHistoryEntry } from '../types/safety';

interface DetectionHistoryPanelProps {
  history: DetectionHistoryEntry[];
  onClearHistory: () => void;
  compact?: boolean;
  onViewFullLog?: () => void;
}

type HistoryFilter = 'all' | 'critical' | 'obstacle';

export function DetectionHistoryPanel({
  history,
  onClearHistory,
  compact = false,
  onViewFullLog,
}: DetectionHistoryPanelProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filtered = useMemo(() => {
    const base =
      filter === 'all' ? history : history.filter((entry) => entry.warningLevel === filter);
    return compact ? base.slice(0, 6) : base;
  }, [history, filter, compact]);

  const criticalCount = useMemo(
    () => history.filter((h) => h.warningLevel === 'critical').length,
    [history]
  );
  const obstacleCount = history.length - criticalCount;

  const handleExportCsv = () => {
    if (history.length === 0) return;
    const headers = [
      'Time',
      'Detected Object',
      'Track ID',
      'Confidence (%)',
      'Warning Level',
      'Visibility Mode',
      'Alert Message',
    ];
    const rows = history.map((item) => [
      item.timeFormatted,
      item.objectLabel,
      `#${item.trackId}`,
      String(item.confidence),
      item.warningLevel === 'critical' ? 'CRITICAL ALERT' : 'OBSTACLE ALERT',
      item.visibilityMode,
      `"${item.alertMessage.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `siteguard-session-log-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Session Detection History"
      className="overflow-hidden rounded border border-[#242933] bg-[#12151A]"
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#20252E] px-4 py-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-sm font-semibold text-[#F1F3F5]">
            {compact ? 'Recent Detections' : 'Session Detection Log'}
          </h2>
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#8B94A3]">
            <span>{history.length} total</span>
            <span aria-hidden="true" className="text-[#3A4250]">
              /
            </span>
            <span className={criticalCount > 0 ? 'text-red-400' : 'text-[#8B94A3]'}>
              {criticalCount} critical
            </span>
            <span aria-hidden="true" className="text-[#3A4250]">
              /
            </span>
            <span className={obstacleCount > 0 ? 'text-amber-400' : 'text-[#8B94A3]'}>
              {obstacleCount} obstacle
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!compact && (
            <div className="inline-flex rounded border border-[#282E3A] bg-[#0B0D10] p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'critical', label: 'Critical' },
                  { id: 'obstacle', label: 'Obstacle' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#232936] text-[#F1F3F5]'
                      : 'text-[#8B94A3] hover:text-[#D5DAE2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {compact && onViewFullLog && history.length > 0 && (
            <button
              type="button"
              onClick={onViewFullLog}
              className="text-xs font-medium text-[#D5DAE2] hover:text-white underline underline-offset-4 decoration-[#3A4250] transition-colors whitespace-nowrap cursor-pointer"
            >
              Full Log
            </button>
          )}

          {!compact && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={history.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A303C] bg-[#0B0D10] px-3 text-xs font-medium text-[#D5DAE2] hover:border-[#424B5C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClearHistory}
            disabled={history.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A303C] bg-[#0B0D10] px-3 text-xs font-medium text-[#D5DAE2] hover:border-[#424B5C] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      {filtered.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-xs font-medium text-[#8B94A3]">No detection events recorded yet</p>
          <p className="mt-1 text-xs text-[#636B78]">
            Detected humans, vehicles, and site obstacles during this session will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#20252E] bg-[#0F1216] text-[11px] font-medium text-[#8B94A3]">
                <th className="px-4 py-2.5 whitespace-nowrap">Time</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Object</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Confidence</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Level</th>
                <th className="px-4 py-2.5">Alert Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C212A]">
              {filtered.map((entry) => {
                const isCritical = entry.warningLevel === 'critical';
                return (
                  <tr
                    key={entry.id}
                    className="hover:bg-[#171B22] transition-colors"
                  >
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#8B94A3] whitespace-nowrap">
                      {entry.timeFormatted}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="font-medium text-[#F1F3F5]">{entry.objectLabel}</span>
                      <span className="ml-1.5 font-mono text-[11px] text-[#636B78]">
                        #{entry.trackId}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-[#D5DAE2] whitespace-nowrap">
                      {entry.confidence}%
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          isCritical ? 'text-red-400' : 'text-amber-400'
                        }`}
                      >
                        {isCritical ? 'Critical' : 'Obstacle'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[#A3ABB8] max-w-md">
                      {entry.alertMessage}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
