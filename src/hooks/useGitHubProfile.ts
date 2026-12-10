import { useEffect, useState } from 'react';
import type { GitHubRepoStats } from '../types/portfolio.ts';

const CACHE_KEY = 'pnh_github_stats_v1';

const FALLBACK_STATS: GitHubRepoStats = {
  publicRepos: 7,
  latestPush: '2026-12-10T11:17:53Z',
  topLanguages: [
    { name: 'TypeScript', count: 2 },
    { name: 'JavaScript', count: 2 },
    { name: 'HTML / CSS', count: 4 },
  ],
  repoUpdatedAt: {
    chamcong: '2026-11-20T23:03:57Z',
    haixemphim: '2026-12-10T08:37:35Z',
    'salary-manager': '2026-12-08T07:58:01Z',
    'telegram-lectures': '2026-11-17T00:08:19Z',
  },
  source: 'fallback',
};

interface GitHubRepoApiItem {
  name: string;
  language: string | null;
  pushed_at: string;
  fork: boolean;
}

export function useGitHubProfile(username: string): GitHubRepoStats {
  const [stats, setStats] = useState<GitHubRepoStats>(() => {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { expiresAt: number; data: GitHubRepoStats };
        if (parsed.expiresAt > Date.now()) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return FALLBACK_STATS;
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function fetchRepos() {
      try {
        const res = await fetch(
          `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=30&sort=pushed`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/vnd.github+json' },
          },
        );
        if (!res.ok) return;
        const repos = (await res.json()) as GitHubRepoApiItem[];
        if (!active || !Array.isArray(repos) || repos.length === 0) return;

        const ownRepos = repos.filter((r) => !r.fork);
        const langCounts = new Map<string, number>();
        const repoUpdatedAt: Record<string, string> = {};
        let latestPush: string | null = null;

        for (const repo of ownRepos) {
          repoUpdatedAt[repo.name] = repo.pushed_at;
          if (!latestPush || repo.pushed_at > latestPush) {
            latestPush = repo.pushed_at;
          }
          if (repo.language) {
            langCounts.set(repo.language, (langCounts.get(repo.language) ?? 0) + 1);
          }
        }

        const topLanguages = Array.from(langCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([name, count]) => ({ name, count }));

        const liveStats: GitHubRepoStats = {
          publicRepos: ownRepos.length,
          latestPush,
          topLanguages: topLanguages.length > 0 ? topLanguages : FALLBACK_STATS.topLanguages,
          repoUpdatedAt,
          source: 'live',
        };

        setStats(liveStats);
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ expiresAt: Date.now() + 15 * 60 * 1000, data: liveStats }),
          );
        } catch {
          // Ignore storage errors
        }
      } catch {
        // Gracefully retain fallback telemetry when offline or rate-limited
      }
    }

    fetchRepos();

    return () => {
      active = false;
      controller.abort();
    };
  }, [username]);

  return stats;
}
