/**
 * matcher.ts — scoring logic for BuilderGraph match command
 * Ported from buildergraph/lib/matcher.mjs
 */

export interface ProfileStack {
  languages?: Array<{ language: string; bytes: number }>;
  frameworks?: string[];
}

export interface ProfileProject {
  name: string;
  description?: string;
  url?: string;
  languages?: Record<string, number>;
  frameworks?: string[];
  commitCount?: number;
  lastCommit?: string;
  stars?: number;
}

export interface ProfileSignals {
  totalRepos?: number;
  activeRepos?: number;
}

export interface Profile {
  stack?: ProfileStack;
  projects?: ProfileProject[];
  signals?: ProfileSignals;
  builderType?: string;
  location?: string;
  profileUrl?: string;
}

export interface ParsedJD {
  title: string;
  requiredSkills: string[];
  niceToHave: string[];
  description: string;
}

export interface MatchResult {
  score: number;
  maxScore: number;
  reasons: string[];
  matchLevel: 'Strong' | 'Good' | 'Moderate' | 'Weak';
}

/**
 * scoreMatch(profile, jd) — scores 0-5 with reasons
 */
export function scoreMatch(profile: Profile, jd: ParsedJD): MatchResult {
  const reasons: string[] = [];
  let score = 0;

  // Build the profile skill set (all lowercased)
  const languages = (profile.stack?.languages || []).map((l) => l.language.toLowerCase());
  const frameworks = (profile.stack?.frameworks || []).map((f) => f.toLowerCase());
  const profileSkillsList = [...languages, ...frameworks];
  const profileSkills = new Set(profileSkillsList);

  // Fuzzy skill match
  function skillMatch(jdSkill: string): boolean {
    if (profileSkills.has(jdSkill)) return true;
    return profileSkillsList.some(
      (ps) => ps.startsWith(jdSkill) || jdSkill.startsWith(ps),
    );
  }

  // 1. Required skills — 40% weight, max 4 pts
  const required = (jd.requiredSkills || []).map((s) => s.toLowerCase());
  if (required.length > 0) {
    const matched = required.filter((s) => skillMatch(s));
    const ratio = matched.length / required.length;
    const pts = ratio * 4;
    score += pts;
    reasons.push(
      `Required skills: ${matched.length}/${required.length} matched` +
        (matched.length > 0 ? ` (${matched.join(', ')})` : ''),
    );
  }

  // 2. Nice-to-have skills — 15% weight, max 1.5 pts
  const nice = (jd.niceToHave || []).map((s) => s.toLowerCase());
  if (nice.length > 0) {
    const matched = nice.filter((s) => skillMatch(s));
    const ratio = matched.length / nice.length;
    const pts = ratio * 1.5;
    score += pts;
    if (matched.length > 0) {
      reasons.push(
        `Nice-to-have skills: ${matched.length}/${nice.length} matched (${matched.join(', ')})`,
      );
    }
  }

  // 3. Project relevance — 25% weight, max 2.5 pts
  const descWords = (jd.description || '')
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 4);
  const keyTerms = new Set(descWords);

  const projects = profile.projects || [];
  let matchCount = 0;
  for (const proj of projects) {
    const projText = `${proj.name} ${proj.description || ''}`.toLowerCase();
    let hits = 0;
    for (const term of keyTerms) {
      if (projText.includes(term)) {
        hits++;
      } else {
        const projWords = projText.split(/\W+/);
        if (
          projWords.some(
            (w) => w.startsWith(term) || (term.startsWith(w) && w.length >= 4),
          )
        ) {
          hits++;
        }
      }
    }
    if (hits >= 2) {
      matchCount++;
      reasons.push(`Project "${proj.name}" is relevant (${hits} term matches)`);
    }
  }
  const projPts = Math.min(matchCount / 2, 1) * 2.5;
  score += projPts;

  // 4. Activity signals — 10% weight, max 1 pt
  const { activeRepos = 0, totalRepos = 0 } = profile.signals || {};
  let activityPts = 0;
  if (activeRepos >= 3) {
    activityPts += 0.5;
    reasons.push(`Active repos: ${activeRepos} (signal: active builder)`);
  }
  if (totalRepos >= 10) {
    activityPts += 0.5;
    reasons.push(`Total repos: ${totalRepos} (signal: prolific shipper)`);
  }
  score += activityPts;

  // 5. Builder type — 10% weight, max 1 pt
  const builderType = (profile.builderType || '').toLowerCase();
  const title = (jd.title || '').toLowerCase();
  const builderKeywords = ['full-stack', 'full stack', 'ai', 'cli', 'backend', 'frontend'];
  let typeMatch = false;
  for (const kw of builderKeywords) {
    if (title.includes(kw) && builderType.includes(kw)) {
      typeMatch = true;
      reasons.push(
        `Builder type "${profile.builderType}" aligns with role "${jd.title}"`,
      );
      break;
    }
  }
  if (typeMatch) score += 1;

  // Normalize to 0-5
  const maxRaw = 4 + 1.5 + 2.5 + 1 + 1; // = 10
  const normalized = Math.round((score / maxRaw) * 50) / 10;
  const finalScore = Math.min(normalized, 5);

  // Match level
  let matchLevel: MatchResult['matchLevel'];
  if (finalScore >= 4) matchLevel = 'Strong';
  else if (finalScore >= 3) matchLevel = 'Good';
  else if (finalScore >= 2) matchLevel = 'Moderate';
  else matchLevel = 'Weak';

  return {
    score: finalScore,
    maxScore: 5,
    reasons,
    matchLevel,
  };
}

/**
 * parseJD(text) — parses raw markdown/text into structured JD
 */
export function parseJD(text: string): ParsedJD {
  const lines = text.split('\n');

  // title: first non-empty line, strip leading `# `
  const titleLine = lines.find((l) => l.trim().length > 0) || '';
  const title = titleLine.replace(/^#+\s*/, '').trim();

  // Helper: extract a skills list from a section matching a heading pattern
  function extractSkillsSection(pattern: string): string[] {
    const headingRe = new RegExp(pattern, 'i');
    let inSection = false;
    const skills: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const stripped = line.trim();

      if (
        /^#{1,4}\s/.test(stripped) ||
        (!stripped.startsWith('-') && stripped.endsWith(':') && stripped.length < 60)
      ) {
        if (headingRe.test(stripped)) {
          inSection = true;
          continue;
        } else if (inSection) {
          break;
        }
      }

      if (inSection && stripped.length > 0) {
        const item = stripped.replace(/^[-*•]\s*/, '').trim();
        if (item.length > 0) {
          skills.push(item);
        }
      }
    }

    return skills;
  }

  const requiredSkills = extractSkillsSection(
    'required|must.have|requirements|qualifications|tech stack|skills',
  );
  const niceToHave = extractSkillsSection(
    'nice.to.have|preferred|bonus|plus|ideal',
  );

  return {
    title,
    requiredSkills,
    niceToHave,
    description: text,
  };
}
