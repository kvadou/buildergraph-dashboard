import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { InboundMatch } from '../types';

const PROFILE_ID = '31560fff-9814-422c-8a73-fe0cd58aeb7c';

interface InboundMatchesProps {
  onUnreviewedCountChange: (count: number) => void;
}

function scoreBadgeClass(score: number): string {
  if (score >= 4) return 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20';
  if (score >= 3) return 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/20';
  return 'bg-slate-500/15 text-slate-400 border border-slate-500/20';
}

function relativeDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function InboundMatches({ onUnreviewedCountChange }: InboundMatchesProps) {
  const [matches, setMatches] = useState<InboundMatch[]>([]);
  const [decisions, setDecisions] = useState<Record<string, 'pursue' | 'pass'>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);

  const updateUnreviewed = useCallback(
    (matchList: InboundMatch[], decisionMap: Record<string, 'pursue' | 'pass'>) => {
      const count = matchList.filter((m) => !m.reviewed && !decisionMap[m.id]).length;
      onUnreviewedCountChange(count);
    },
    [onUnreviewedCountChange]
  );

  useEffect(() => {
    supabase
      .from('inbound_matches')
      .select('*')
      .eq('profile_id', PROFILE_ID)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) {
          const typed = data as InboundMatch[];
          setMatches(typed);
          updateUnreviewed(typed, decisions);
        }
        setLoading(false);
      });

    const channel = supabase
      .channel('inbound_matches')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'inbound_matches',
          filter: `profile_id=eq.${PROFILE_ID}`,
        },
        (payload) => {
          setMatches((prev) => {
            const next = [payload.new as InboundMatch, ...prev];
            updateUnreviewed(next, decisions);
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [decisions, updateUnreviewed]);

  async function handleDecision(match: InboundMatch, decision: 'pursue' | 'pass') {
    setSubmitting(match.id);

    await supabase.from('feedback_decisions').insert({
      profile_id: PROFILE_ID,
      source: 'inbound',
      source_id: match.id,
      url: '',
      company: match.company || '',
      title: match.job_title,
      score: match.score,
      decision,
      reason: '',
    });

    await supabase
      .from('inbound_matches')
      .update({ reviewed: true })
      .eq('id', match.id);

    setDecisions((prev) => {
      const next = { ...prev, [match.id]: decision };
      updateUnreviewed(matches, next);
      return next;
    });
    setSubmitting(null);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-500">
        Loading matches...
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500">
        <p className="text-sm">No inbound matches yet.</p>
        <p className="text-xs mt-1 text-slate-600">
          When agents call match_opportunity on your MCP server, matches will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-slate-500 uppercase tracking-wider border-b border-slate-800">
            <th className="text-left px-4 py-2.5 font-medium">Date</th>
            <th className="text-left px-4 py-2.5 font-medium">Company</th>
            <th className="text-left px-4 py-2.5 font-medium">Role</th>
            <th className="text-left px-4 py-2.5 font-medium">Score</th>
            <th className="text-left px-4 py-2.5 font-medium">Match Level</th>
            <th className="text-left px-4 py-2.5 font-medium">Reasons</th>
            <th className="text-right px-4 py-2.5 font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {matches.map((match) => {
            const decided = decisions[match.id] || (match.reviewed ? 'reviewed' : null);
            const isExpanded = expandedId === match.id;

            return (
              <tr
                key={match.id}
                className="hover:bg-slate-900/50 transition-colors"
              >
                <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                  {relativeDate(match.created_at)}
                </td>
                <td className="px-4 py-3 text-slate-200 font-medium">
                  {match.company || '--'}
                </td>
                <td className="px-4 py-3 text-slate-200">
                  {match.job_title}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${scoreBadgeClass(match.score)}`}
                  >
                    {match.score.toFixed(1)}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-300 capitalize">
                  {match.match_level}
                </td>
                <td className="px-4 py-3">
                  {match.reasons.length > 0 ? (
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : match.id)}
                      className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      {isExpanded ? (
                        <ul className="list-disc list-inside text-left space-y-0.5">
                          {match.reasons.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      ) : (
                        `${match.reasons.length} reason${match.reasons.length !== 1 ? 's' : ''}`
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-600">--</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {decided === 'pursue' ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                      Pursuing
                    </span>
                  ) : decided === 'pass' ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-500/15 text-slate-400 border border-slate-500/20">
                      Passed
                    </span>
                  ) : decided === 'reviewed' ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-500/15 text-slate-500 border border-slate-500/20">
                      Reviewed
                    </span>
                  ) : (
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleDecision(match, 'pursue')}
                        disabled={submitting === match.id}
                        className="px-2.5 py-1 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/25 transition-colors disabled:opacity-50"
                      >
                        Pursue
                      </button>
                      <button
                        onClick={() => handleDecision(match, 'pass')}
                        disabled={submitting === match.id}
                        className="px-2.5 py-1 rounded text-xs font-medium bg-slate-700/50 text-slate-400 border border-slate-600/30 hover:bg-slate-700 transition-colors disabled:opacity-50"
                      >
                        Pass
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
