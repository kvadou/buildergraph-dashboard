import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { SponsoredListing } from '../types';

const PROFILE_ID = '31560fff-9814-422c-8a73-fe0cd58aeb7c';

const tierConfig: Record<SponsoredListing['tier'], { label: string; className: string }> = {
  boost: { label: 'Boost', className: 'bg-blue-500/15 text-blue-400 border border-blue-500/20' },
  featured: { label: 'Featured', className: 'bg-purple-500/15 text-purple-400 border border-purple-500/20' },
  premium: { label: 'Premium', className: 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/20' },
};

export default function SponsoredListings() {
  const [listings, setListings] = useState<SponsoredListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('sponsored_listings')
      .select('*')
      .eq('profile_id', PROFILE_ID)
      .in('status', ['pending_review', 'active'])
      .order('submitted_at', { ascending: false })
      .then(({ data }) => {
        if (data) setListings(data as SponsoredListing[]);
        setLoading(false);
      });

    const channel = supabase
      .channel('sponsored-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'sponsored_listings',
          filter: `profile_id=eq.${PROFILE_ID}`,
        },
        (payload) => {
          setListings((prev) => [payload.new as SponsoredListing, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function updateStatus(id: string, status: 'active' | 'rejected') {
    setActing(id);
    await supabase.from('sponsored_listings').update({ status }).eq('id', id);
    setListings((prev) =>
      status === 'rejected'
        ? prev.filter((l) => l.id !== id)
        : prev.map((l) => (l.id === id ? { ...l, status } : l))
    );
    setActing(null);
  }

  const pending = listings.filter((l) => l.status === 'pending_review');
  const active = listings.filter((l) => l.status === 'active');

  if (loading) {
    return <div className="text-slate-500 text-sm py-8 text-center">Loading...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Pending Review */}
      <section>
        <h2 className="text-lg font-semibold text-slate-200 mb-4">Pending Review</h2>
        {pending.length === 0 ? (
          <div className="text-slate-500 text-sm py-8 text-center border border-slate-800 rounded-lg">
            No pending listings
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map((listing) => {
              const tier = tierConfig[listing.tier];
              return (
                <div
                  key={listing.id}
                  className="border border-slate-800 rounded-lg p-4 bg-slate-900/50"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-slate-200">{listing.company}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${tier.className}`}>
                          {tier.label}
                        </span>
                      </div>
                      <div className="text-sm text-slate-400 mb-2">{listing.role}</div>
                      <div className="text-sm text-slate-500 line-clamp-2">
                        {listing.description}
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => updateStatus(listing.id, 'active')}
                        disabled={acting === listing.id}
                        className="px-3 py-1.5 text-sm rounded-md bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => updateStatus(listing.id, 'rejected')}
                        disabled={acting === listing.id}
                        className="px-3 py-1.5 text-sm rounded-md bg-slate-700 hover:bg-slate-600 text-slate-300 disabled:opacity-50 transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Listings */}
      <section>
        <h2 className="text-lg font-semibold text-slate-200 mb-4">Active Listings</h2>
        {active.length === 0 ? (
          <div className="text-slate-500 text-sm py-8 text-center border border-slate-800 rounded-lg">
            No active listings
          </div>
        ) : (
          <div className="space-y-3">
            {active.map((listing) => {
              const tier = tierConfig[listing.tier];
              const { impressions, views, pursues, passes } = listing.metrics;
              const pursueRate =
                impressions > 0 ? ((pursues / impressions) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={listing.id}
                  className="border border-slate-800 rounded-lg p-4 bg-slate-900/50"
                >
                  <div className="flex items-center gap-2 mb-3">
                    <span className="font-medium text-slate-200">{listing.company}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${tier.className}`}>
                      {tier.label}
                    </span>
                    <span className="text-sm text-slate-400 ml-auto">{listing.role}</span>
                  </div>
                  <div className="grid grid-cols-5 gap-4 text-center">
                    <div>
                      <div className="text-lg font-semibold text-slate-200">{impressions}</div>
                      <div className="text-xs text-slate-500">Impressions</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-slate-200">{views}</div>
                      <div className="text-xs text-slate-500">Views</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-emerald-400">{pursues}</div>
                      <div className="text-xs text-slate-500">Pursues</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-slate-400">{passes}</div>
                      <div className="text-xs text-slate-500">Passes</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-blue-400">{pursueRate}%</div>
                      <div className="text-xs text-slate-500">Pursue Rate</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
