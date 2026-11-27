import api, { route } from '@forge/api';
import type { Decision } from '../domain/decision';

/**
 * Decisions live in app storage, outside Jira permissions. Agent answers only include decisions
 * whose primary project the asking user can browse.
 */
export async function visibleToUser(decisions: Decision[]): Promise<Decision[]> {
  const projectKeys = [...new Set(decisions.map((d) => d.scope.projectKeys[0]).filter((k): k is string => !!k))];
  const visible = new Set<string>();
  await Promise.all(
    projectKeys.map(async (key) => {
      const response = await api
        .asUser()
        .requestJira(route`/rest/api/3/project/${key}`, { headers: { Accept: 'application/json' } });
      if (response.ok) visible.add(key);
    }),
  );
  return decisions.filter((d) => visible.has(d.scope.projectKeys[0] ?? ''));
}
