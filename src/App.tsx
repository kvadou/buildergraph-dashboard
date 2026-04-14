import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import LoginScreen from './components/LoginScreen';
import Tabs from './components/Tabs';
import ActivityFeed from './components/ActivityFeed';
import InboundMatches from './components/InboundMatches';
import SponsoredListings from './components/SponsoredListings';
import Stats from './components/Stats';
import type { TabId } from './components/Tabs';
import type { Session } from '@supabase/supabase-js';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('activity');
  const [unreviewedCount, setUnreviewedCount] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="text-slate-400">Loading...</div>
      </div>
    );
  }

  if (!session) return <LoginScreen />;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-slate-200 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">BuilderGraph Dashboard</h1>
          <button
            onClick={() => supabase.auth.signOut()}
            className="text-sm text-slate-400 hover:text-slate-200"
          >
            Sign out
          </button>
        </div>

        <Tabs
          activeTab={activeTab}
          onTabChange={setActiveTab}
          unreviewedCount={unreviewedCount}
        />

        <div className="mt-4">
          {activeTab === 'activity' && <ActivityFeed />}
          {activeTab === 'inbound' && (
            <InboundMatches onUnreviewedCountChange={setUnreviewedCount} />
          )}
          {activeTab === 'sponsored' && <SponsoredListings />}
          {activeTab === 'stats' && <Stats />}
        </div>
      </div>
    </div>
  );
}
