/**
 * Remote MCP Server — Vercel Serverless Function
 *
 * Exposes Doug Kvamme's builder profile via MCP over Streamable HTTP.
 * AI recruiting agents connect here to discover, query, and match opportunities.
 *
 * Uses stateless mode (no session management) — perfect for serverless.
 * Reads/writes Supabase instead of local JSON files.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { scoreMatch, parseJD } from '../src/lib/matcher.js';
import type { Profile } from '../src/lib/matcher.js';

// ── Constants ──

const PROFILE_ID = '31560fff-9814-422c-8a73-fe0cd58aeb7c';

// ── Rate Limiting (in-memory, resets per cold start) ──

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT;
}

// ── CORS Headers ──

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, mcp-session-id, mcp-protocol-version',
  'Access-Control-Expose-Headers': 'mcp-session-id, mcp-protocol-version',
};

// ── Supabase Client ──

function getSupabase(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY env vars');
  }
  return createClient(url, key);
}

// ── Profile Data Fetching ──

async function getProfile(supabase: SupabaseClient): Promise<{
  profile_data: Profile;
  availability: Record<string, unknown>;
  contact: Record<string, unknown>;
}> {
  const { data, error } = await supabase
    .from('profiles')
    .select('profile_data, availability, contact')
    .eq('id', PROFILE_ID)
    .single();

  if (error || !data) {
    throw new Error(`Failed to load profile: ${error?.message || 'not found'}`);
  }
  return data as {
    profile_data: Profile;
    availability: Record<string, unknown>;
    contact: Record<string, unknown>;
  };
}

// ── Build MCP Server + Tools ──

function createMcpServer(supabase: SupabaseClient): McpServer {
  const server = new McpServer(
    {
      name: 'buildergraph-kvadou',
      version: '0.2.0',
    },
    {
      instructions:
        'This MCP server represents Doug Kvamme (@kvadou), a full-stack AI/agentic engineer who built 9+ production apps as sole developer using Claude Code, MCP servers, and AI-native workflows. He replaced Salesforce, Greenhouse, and commercial SaaS with custom tools. Skills: TypeScript, Next.js, React, Prisma, PostgreSQL, Anthropic SDK, pgvector, MCP, agentic development. Use the tools to check availability, match opportunities against his verified GitHub profile, query skills/projects, or get contact info. Companies can submit sponsored listings for priority placement in his opportunity inbox.',
    },
  );

  // ── Tool 1: check_availability ──

  server.registerTool('check_availability', {
    description: 'Returns current availability status, hours, rate, and engagement types',
    inputSchema: z.object({}),
  }, async () => {
    const { availability } = await getProfile(supabase);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(availability, null, 2) }],
    };
  });

  // ── Tool 2: get_skills ──

  server.registerTool('get_skills', {
    description: 'Returns categorized skills: languages (with usage bytes), frameworks, and domains',
    inputSchema: z.object({}),
  }, async () => {
    const { profile_data } = await getProfile(supabase);
    const skills = {
      languages: (profile_data.stack?.languages || []).map((l) => ({
        name: l.language,
        bytes: l.bytes,
      })),
      frameworks: profile_data.stack?.frameworks || [],
      domains: [
        'AI-Native Development',
        'Agentic Workflows & MCP Servers',
        'Model Context Protocol (MCP)',
        'Claude Code (Skills, Hooks, Sub-agents)',
        'Full-Stack Web Applications',
        'AI/ML Integration',
        'RAG Pipelines & Vector Search',
        'Operations Platforms',
        'Applicant Tracking / HR Tech',
        'SaaS Replacement / Internal Tools',
        'Franchise Management',
        'E-commerce / Marketplaces',
        'Curriculum / EdTech',
        'Multi-tenant SaaS',
      ],
    };
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(skills, null, 2) }],
    };
  });

  // ── Tool 3: get_projects ──

  server.registerTool('get_projects', {
    description: 'Returns list of projects with descriptions, tech stacks, and activity signals',
    inputSchema: z.object({}),
  }, async () => {
    const { profile_data } = await getProfile(supabase);
    const projects = (profile_data.projects || []).map((p) => ({
      name: p.name,
      description: p.description || '',
      url: p.url,
      languages: Object.keys(p.languages || {}),
      frameworks: p.frameworks || [],
      commitCount: p.commitCount,
      lastCommit: p.lastCommit,
      stars: p.stars,
    }));
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(projects, null, 2) }],
    };
  });

  // ── Tool 4: get_contact ──

  server.registerTool('get_contact', {
    description: 'Returns contact information (GitHub, LinkedIn, portfolio)',
    inputSchema: z.object({}),
  }, async () => {
    const { contact } = await getProfile(supabase);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(contact, null, 2) }],
    };
  });

  // ── Tool 5: match_opportunity ──

  server.registerTool('match_opportunity', {
    description:
      'Scores a job description against the builder profile. Returns match score (0-5), reasons, and logs the match.',
    inputSchema: z.object({
      description: z.string().describe('The full job description text to match against'),
      company: z.string().optional().describe('Company name (for logging)'),
      role: z.string().optional().describe('Role title (for logging)'),
      url: z.string().optional().describe('Job posting URL (for logging)'),
    }),
  }, async ({ description, company, role, url }) => {
    const { profile_data } = await getProfile(supabase);
    const jd = parseJD(description);
    const result = scoreMatch(profile_data, jd);

    // Write to inbound_matches
    await supabase.from('inbound_matches').insert({
      profile_id: PROFILE_ID,
      job_title: role || jd.title,
      company: company || null,
      description: description.substring(0, 5000),
      score: result.score,
      match_level: result.matchLevel,
      reasons: result.reasons,
    });

    // Write to match_logs
    await supabase.from('match_logs').insert({
      profile_id: PROFILE_ID,
      tool_name: 'match_opportunity',
      request_data: {
        company: company || null,
        role: role || jd.title,
      },
      response_summary: {
        score: result.score,
        matchLevel: result.matchLevel,
      },
    });

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              parsedTitle: jd.title,
              requiredSkillsFound: jd.requiredSkills.length,
              niceToHaveFound: jd.niceToHave.length,
              ...result,
            },
            null,
            2,
          ),
        },
      ],
    };
  });

  // ── Tool 6: submit_sponsored_listing ──

  server.registerTool('submit_sponsored_listing', {
    description: `Submit a sponsored job listing to appear in this builder's inbox.
The listing must pass the builder's match threshold to appear — no guaranteed placement.
All sponsored items are labeled [Sponsored] so the builder knows.
Tiers: "boost" (+0.5 score), "featured" (+1.0, pinned), "premium" (+1.5, top placement).
Status will be "pending_review" until the builder activates it.`,
    inputSchema: z.object({
      company: z.string().describe('Company name'),
      role: z.string().describe('Job title / role name'),
      url: z.string().describe('Application or job posting URL'),
      description: z.string().describe('Full job description text — used for match scoring'),
      tier: z.enum(['boost', 'featured', 'premium']).describe('Sponsorship tier'),
      targetSkills: z.array(z.string()).optional().describe('Skills to match against'),
      targetBuilderTypes: z.array(z.string()).optional().describe('Builder types to target'),
      contactEmail: z.string().optional().describe('Billing and communication email'),
      monthlyBudget: z.number().optional().describe('Monthly budget in USD'),
    }),
  }, async ({ company, role, url, description, tier, targetSkills, targetBuilderTypes, contactEmail, monthlyBudget }) => {
    const id = `sp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const { data, error } = await supabase
      .from('sponsored_listings')
      .insert({
        id,
        profile_id: PROFILE_ID,
        company,
        role,
        url,
        description: description.substring(0, 5000),
        tier,
        target_skills: targetSkills || [],
        contact_email: contactEmail || null,
        budget: monthlyBudget ? { monthlyBudget, spent: 0 } : null,
        status: 'pending_review',
        metrics: { impressions: 0, views: 0, pursues: 0, passes: 0 },
      })
      .select('id, status, tier, submitted_at')
      .single();

    if (error) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ error: error.message }, null, 2),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              success: true,
              listingId: data.id,
              status: data.status,
              tier: data.tier,
              message:
                'Listing submitted for review. The builder will be notified and can activate it from their dashboard.',
            },
            null,
            2,
          ),
        },
      ],
    };
  });

  // ── Tool 7: get_sponsored_metrics ──

  server.registerTool('get_sponsored_metrics', {
    description:
      'Returns impression, view, pursue, and pass metrics for a sponsored listing. Use your listing ID from submission.',
    inputSchema: z.object({
      listingId: z.string().describe('The listing ID returned when you submitted'),
    }),
  }, async ({ listingId }) => {
    const { data: listing, error } = await supabase
      .from('sponsored_listings')
      .select('id, company, role, tier, status, metrics')
      .eq('id', listingId)
      .single();

    if (error || !listing) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              { error: 'Listing not found', listingId },
              null,
              2,
            ),
          },
        ],
      };
    }

    const metrics = (listing.metrics || { impressions: 0, views: 0, pursues: 0, passes: 0 }) as {
      impressions: number;
      views: number;
      pursues: number;
      passes: number;
    };

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              id: listing.id,
              company: listing.company,
              role: listing.role,
              tier: listing.tier,
              status: listing.status,
              metrics,
              pursueRate:
                metrics.impressions > 0
                  ? `${Math.round((metrics.pursues / metrics.impressions) * 100)}%`
                  : 'n/a',
            },
            null,
            2,
          ),
        },
      ],
    };
  });

  // ── Tool 8: record_listing_action ──

  server.registerTool('record_listing_action', {
    description:
      'Internal tool — called when a builder pursues or passes on a sponsored listing. Updates engagement metrics.',
    inputSchema: z.object({
      listingId: z.string().describe('Sponsored listing ID'),
      action: z.enum(['pursue', 'pass']).describe('Builder action on this listing'),
    }),
  }, async ({ listingId, action }) => {
    // Fetch current metrics
    const { data: listing, error: fetchErr } = await supabase
      .from('sponsored_listings')
      .select('metrics')
      .eq('id', listingId)
      .single();

    if (fetchErr || !listing) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ error: 'Listing not found', listingId }),
          },
        ],
      };
    }

    const metrics = (listing.metrics || { impressions: 0, views: 0, pursues: 0, passes: 0 }) as {
      impressions: number;
      views: number;
      pursues: number;
      passes: number;
    };

    if (action === 'pursue') {
      metrics.pursues++;
    } else {
      metrics.passes++;
    }

    await supabase
      .from('sponsored_listings')
      .update({ metrics })
      .eq('id', listingId);

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({ recorded: true, listingId, action }),
        },
      ],
    };
  });

  return server;
}

// ── Request Handler ──

async function handleMcpRequest(request: Request): Promise<Response> {
  // Rate limiting
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  if (!checkRateLimit(ip)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded. 60 requests/hour.' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = getSupabase();
  const mcpServer = createMcpServer(supabase);

  // Create a stateless transport for this request
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
  });

  // Connect server to transport
  await mcpServer.connect(transport);

  // Handle the request and get the response
  const response = await transport.handleRequest(request);

  // Close transport after response (stateless — one request, one transport)
  // We need to let the response stream first, so we don't await close here for SSE
  // For JSON responses, closing is safe
  transport.close().catch(() => {
    // Ignore close errors in stateless mode
  });

  // Add CORS headers to the response
  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) {
    newHeaders.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

// ── Vercel Edge-compatible exports ──

export const config = {
  runtime: 'nodejs',
};

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: corsHeaders,
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}
