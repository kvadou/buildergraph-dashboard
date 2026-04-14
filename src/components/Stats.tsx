import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const PROFILE_ID = '31560fff-9814-422c-8a73-fe0cd58aeb7c';

interface ToolCount {
  tool_name: string;
  count: number;
}

interface DayCount {
  date: string;
  count: number;
}

const toolColors: Record<string, string> = {
  match_opportunity: 'bg-blue-500',
  check_availability: 'bg-emerald-500',
  get_skills: 'bg-purple-500',
};

function getToolColor(name: string): string {
  return toolColors[name] || 'bg-slate-500';
}

export default function Stats() {
  const [totalQueries, setTotalQueries] = useState(0);
  const [uniqueTools, setUniqueTools] = useState(0);
  const [inboundCount, setInboundCount] = useState(0);
  const [avgScore, setAvgScore] = useState(0);
  const [toolCounts, setToolCounts] = useState<ToolCount[]>([]);
  const [dayCounts, setDayCounts] = useState<DayCount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      const [logsRes, inboundRes] = await Promise.all([
        supabase
          .from('match_logs')
          .select('id, tool_name, created_at')
          .eq('profile_id', PROFILE_ID),
        supabase
          .from('inbound_matches')
          .select('id, score')
          .eq('profile_id', PROFILE_ID),
      ]);

      const logs = logsRes.data || [];
      const inbound = inboundRes.data || [];

      // Total queries
      setTotalQueries(logs.length);

      // Unique tools
      const toolSet = new Set(logs.map((l) => l.tool_name));
      setUniqueTools(toolSet.size);

      // Inbound matches
      setInboundCount(inbound.length);

      // Avg score
      if (inbound.length > 0) {
        const sum = inbound.reduce((acc, m) => acc + (m.score ?? 0), 0);
        setAvgScore(Number((sum / inbound.length).toFixed(1)));
      }

      // Tool counts
      const toolMap = new Map<string, number>();
      for (const log of logs) {
        toolMap.set(log.tool_name, (toolMap.get(log.tool_name) || 0) + 1);
      }
      const sorted = Array.from(toolMap.entries())
        .map(([tool_name, count]) => ({ tool_name, count }))
        .sort((a, b) => b.count - a.count);
      setToolCounts(sorted);

      // Daily counts (last 7 days)
      const now = new Date();
      const days: DayCount[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().slice(0, 10);
        const count = logs.filter((l) => l.created_at.slice(0, 10) === dateStr).length;
        days.push({ date: dateStr, count });
      }
      setDayCounts(days);

      setLoading(false);
    }

    fetchStats();
  }, []);

  if (loading) {
    return <div className="text-slate-500 text-sm py-8 text-center">Loading...</div>;
  }

  const hasData = totalQueries > 0;

  if (!hasData) {
    return (
      <div className="text-slate-500 text-sm py-16 text-center border border-slate-800 rounded-lg">
        No data yet. Stats will populate as agents interact with your MCP server.
      </div>
    );
  }

  const maxToolCount = Math.max(...toolCounts.map((t) => t.count), 1);
  const maxDayCount = Math.max(...dayCounts.map((d) => d.count), 1);

  return (
    <div className="space-y-8">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total MCP Queries" value={totalQueries} />
        <StatCard label="Unique Tools Called" value={uniqueTools} />
        <StatCard label="Inbound Matches" value={inboundCount} />
        <StatCard label="Avg Match Score" value={avgScore.toFixed(1)} />
      </div>

      {/* Queries by Tool */}
      <section>
        <h2 className="text-lg font-semibold text-slate-200 mb-4">Queries by Tool</h2>
        <div className="space-y-2">
          {toolCounts.map((tc) => (
            <div key={tc.tool_name} className="flex items-center gap-3">
              <span className="text-sm text-slate-400 w-40 shrink-0 truncate">
                {tc.tool_name}
              </span>
              <div className="flex-1 h-6 bg-slate-800 rounded overflow-hidden">
                <div
                  className={`h-full ${getToolColor(tc.tool_name)} rounded transition-all`}
                  style={{ width: `${(tc.count / maxToolCount) * 100}%` }}
                />
              </div>
              <span className="text-sm text-slate-400 w-10 text-right">{tc.count}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Activity */}
      <section>
        <h2 className="text-lg font-semibold text-slate-200 mb-4">Recent Activity</h2>
        <div className="flex items-end gap-2 h-32">
          {dayCounts.map((dc) => (
            <div key={dc.date} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-xs text-slate-500">{dc.count}</span>
              <div className="w-full bg-slate-800 rounded-t flex-1 relative">
                <div
                  className="absolute bottom-0 w-full bg-blue-500 rounded-t transition-all"
                  style={{ height: `${(dc.count / maxDayCount) * 100}%`, minHeight: dc.count > 0 ? '4px' : '0' }}
                />
              </div>
              <span className="text-xs text-slate-500">
                {new Date(dc.date + 'T12:00:00').toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-slate-800 rounded-lg p-4 bg-slate-900/50">
      <div className="text-2xl font-bold text-slate-200">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{label}</div>
    </div>
  );
}
