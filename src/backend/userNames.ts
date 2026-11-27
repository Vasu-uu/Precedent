import api, { route } from '@forge/api';

const BULK_LIMIT = 90;

/**
 * Display names for account ids, so the agent can say who decided something.
 * Falls back to the account id when a name can't be read (for example, profile privacy settings).
 */
export async function displayNames(accountIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(accountIds.filter((id) => id.length > 0))];
  const names = new Map<string, string>();
  for (let start = 0; start < unique.length; start += BULK_LIMIT) {
    const chunk = unique.slice(start, start + BULK_LIMIT);
    const query = new URLSearchParams(chunk.map((id) => ['accountId', id]));
    try {
      const response = await api
        .asUser()
        .requestJira(route`/rest/api/3/user/bulk?${query}`, { headers: { Accept: 'application/json' } });
      if (!response.ok) continue;
      const body = (await response.json()) as { values?: Array<{ accountId?: string; displayName?: string }> };
      for (const user of body.values ?? []) {
        if (user.accountId && user.displayName) names.set(user.accountId, user.displayName);
      }
    } catch (error) {
      console.warn('Could not read display names', error);
    }
  }
  for (const id of unique) if (!names.has(id)) names.set(id, id);
  return names;
}
