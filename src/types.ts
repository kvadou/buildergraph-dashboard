export interface Profile {
  id: string;
  username: string;
  github_id: string | null;
  profile_data: Record<string, unknown>;
  availability: Record<string, unknown>;
  contact: Record<string, unknown>;
  updated_at: string;
}

export interface InboundMatch {
  id: string;
  profile_id: string;
  agent_name: string | null;
  job_title: string;
  company: string | null;
  description: string;
  score: number;
  match_level: string;
  reasons: string[];
  reviewed: boolean;
  created_at: string;
}

export interface SponsoredListing {
  id: string;
  profile_id: string;
  company: string;
  role: string;
  url: string;
  description: string;
  tier: 'boost' | 'featured' | 'premium';
  status: 'pending_review' | 'active' | 'paused' | 'expired' | 'rejected';
  target_skills: string[];
  contact_email: string | null;
  budget: { monthlyBudget: number; spent: number } | null;
  metrics: { impressions: number; views: number; pursues: number; passes: number };
  submitted_at: string;
  expires_at: string | null;
}

export interface FeedbackDecision {
  id: string;
  profile_id: string;
  source: 'inbound' | 'pipeline' | 'sponsored';
  source_id: string | null;
  url: string;
  company: string;
  title: string;
  score: number;
  decision: 'pursue' | 'pass';
  reason: string;
  created_at: string;
}

export interface MatchLog {
  id: string;
  profile_id: string;
  tool_name: string;
  request_data: Record<string, unknown>;
  response_summary: Record<string, unknown>;
  agent_ip: string | null;
  created_at: string;
}
