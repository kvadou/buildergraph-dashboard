import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { MatchLog } from '../types';

const PROFILE_ID = '31560fff-9814-422c-8a73-fe0cd58aeb7c';

function formatToolName(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function relativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffSec = Math.floor((now - then) / 1000);

  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function extractHighlights(summary: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof summary.score === 'number') {
    parts.push(`Score: ${summary.score}`);
  }
  if (typeof summary.match_level === 'string') {
    parts.push(summary.match_level);
  }
  if (typeof summary.company === 'string') {
    parts.push(summary.company);
  }
  if (typeof summary.job_title === 'string') {
    parts.push(summary.job_title);
  }
  if (parts.length === 0 && typeof summary.message === 'string') {
    parts.push(summary.message);
  }
  return parts.join(' / ');
}

export default function ActivityFeed() {
  const [logs, setLogs] = useState<MatchLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch recent logs
    supabase
      .from('match_logs')
      .select('*')
      .eq('profile_id', PROFILE_ID)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (data) setLogs(data as MatchLog[]);
        setLoading(false);
      });

    // Subscribe to new logs
    const channel = supabase
      .channel('match_logs')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'match_logs',
          filter: `profile_id=eq.${PROFILE_ID}`,
        },
        (payload) => {
          setLogs((prev) => [payload.new as MatchLog, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-500">
        Loading activity...
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500">
        <p className="text-sm">No agent activity yet.</p>
        <p className="text-xs mt-1 text-slate-600">
          When AI recruiting agents query your profile via MCP, their activity will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-800/50">
      {logs.map((log) => {
        const highlights = extractHighlights(log.response_summary);
        return (
          <div
            key={log.id}
            className="flex items-start gap-4 px-4 py-3 hover:bg-slate-900/50 transition-colors"
          >
            <span className="shrink-0 mt-0.5 text-xs text-slate-500 w-14 text-right tabular-nums">
              {relativeTime(log.created_at)}
            </span>
            <div className="min-w-0 flex-1">
              <span className="text-sm font-medium text-slate-200">
                {formatToolName(log.tool_name)}
              </span>
              {highlights && (
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {highlights}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
