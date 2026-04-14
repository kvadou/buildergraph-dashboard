export type TabId = 'activity' | 'inbound' | 'sponsored' | 'stats';

interface Tab {
  id: TabId;
  label: string;
  badge?: number;
}

interface TabsProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  unreviewedCount: number;
}

export default function Tabs({ activeTab, onTabChange, unreviewedCount }: TabsProps) {
  const tabs: Tab[] = [
    { id: 'activity', label: 'Activity' },
    { id: 'inbound', label: 'Inbound', badge: unreviewedCount },
    { id: 'sponsored', label: 'Sponsored' },
    { id: 'stats', label: 'Stats' },
  ];

  return (
    <div className="flex gap-1 border-b border-slate-800">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`relative px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === tab.id
              ? 'text-blue-400'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500/20 text-blue-400 text-xs font-semibold">
                {tab.badge}
              </span>
            )}
          </span>
          {activeTab === tab.id && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500 rounded-t" />
          )}
        </button>
      ))}
    </div>
  );
}
