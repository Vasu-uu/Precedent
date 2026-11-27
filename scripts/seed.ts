/**
 * Seeds a test site with the Meridian demo content through the Jira and Confluence REST APIs.
 * Safe to rerun: issues are found by their `seed-<id>` label, pages by title, comments by text,
 * and remote links by a stable global id, so nothing is created twice.
 *
 * Usage: see "Demo data" in README.md.
 */
import { COMPONENTS, ISSUES, PAGES, type SeedIssue } from './seedData';

interface Config {
  site: string;
  auth: string;
  projectKey: string;
  spaceKey: string;
  issueType: string;
}

function readConfig(): Config {
  const site = process.env.ATLASSIAN_SITE?.replace(/\/+$/, '');
  const email = process.env.ATLASSIAN_EMAIL;
  const token = process.env.ATLASSIAN_API_TOKEN;
  if (!site || !email || !token) {
    console.error('Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN. See "Demo data" in README.md.');
    process.exit(1);
  }
  if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)) {
    console.error(`ATLASSIAN_SITE should look like https://your-site.atlassian.net, got ${site}`);
    process.exit(1);
  }
  return {
    site,
    auth: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`,
    projectKey: process.env.SEED_PROJECT_KEY ?? 'MER',
    spaceKey: process.env.SEED_SPACE_KEY ?? process.env.SEED_PROJECT_KEY ?? 'MER',
    issueType: process.env.SEED_ISSUE_TYPE ?? 'Task',
  };
}

const config = readConfig();

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${config.site}${path}`, {
    method,
    headers: {
      Authorization: config.auth,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    throw new Error(`${method} ${path} returned ${response.status}: ${(await response.text()).slice(0, 500)}`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function exists(path: string): Promise<boolean> {
  try {
    await call('GET', path);
    return true;
  } catch (error) {
    if (error instanceof Error && / returned 404/.test(error.message)) return false;
    throw error;
  }
}

async function ensureComponents(): Promise<void> {
  const existing = await call<Array<{ name: string }>>('GET', `/rest/api/3/project/${config.projectKey}/components`);
  const names = new Set(existing.map((c) => c.name));
  for (const name of COMPONENTS.filter((c) => !names.has(c))) {
    await call('POST', '/rest/api/3/component', { name, project: config.projectKey });
    console.log(`  component ${name}`);
  }
}

interface PageRef {
  id: string;
  title: string;
  url: string;
}

async function ensurePages(): Promise<Map<string, PageRef>> {
  const spaces = await call<{ results: Array<{ id: string }> }>(
    'GET',
    `/wiki/api/v2/spaces?keys=${encodeURIComponent(config.spaceKey)}`,
  );
  const spaceId = spaces.results[0]?.id;
  if (!spaceId) throw new Error(`Confluence space ${config.spaceKey} not found. Create it first.`);

  const refs = new Map<string, PageRef>();
  for (const page of PAGES) {
    const found = await call<{ results: Array<{ id: string; _links: { webui: string } }>; _links: { base: string } }>(
      'GET',
      `/wiki/api/v2/pages?space-id=${spaceId}&title=${encodeURIComponent(page.title)}&status=current`,
    );
    let id = found.results[0]?.id;
    let webui = found.results[0]?._links.webui;
    if (!id) {
      const created = await call<{ id: string; _links: { webui: string } }>('POST', '/wiki/api/v2/pages', {
        spaceId,
        status: 'current',
        title: page.title,
        body: { representation: 'storage', value: page.body },
      });
      id = created.id;
      webui = created._links.webui;
      console.log(`  page "${page.title}"`);
    }
    refs.set(page.id, { id, title: page.title, url: `${config.site}/wiki${webui}` });
  }
  return refs;
}

async function findSeededIssue(seedId: string): Promise<string | undefined> {
  const jql = `project = "${config.projectKey}" AND labels = "seed-${seedId}"`;
  const result = await call<{ issues: Array<{ key: string }> }>(
    'GET',
    `/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=summary&maxResults=1`,
  );
  return result.issues[0]?.key;
}

async function ensureIssue(issue: SeedIssue): Promise<string> {
  const existing = await findSeededIssue(issue.id);
  if (existing) return existing;
  const created = await call<{ key: string }>('POST', '/rest/api/2/issue', {
    fields: {
      project: { key: config.projectKey },
      issuetype: { name: config.issueType },
      summary: issue.summary,
      description: issue.description,
      components: issue.components.map((name) => ({ name })),
      labels: [...issue.labels, 'precedent-seed', `seed-${issue.id}`],
    },
  });
  console.log(`  ${created.key} ${issue.summary}`);
  return created.key;
}

async function ensureComments(issueKey: string, issue: SeedIssue): Promise<void> {
  const existing = await call<{ comments: Array<{ body: string }> }>(
    'GET',
    `/rest/api/2/issue/${issueKey}/comment?maxResults=100`,
  );
  const bodies = new Set(existing.comments.map((c) => c.body.trim()));
  for (const comment of issue.comments.filter((c) => !bodies.has(c.body.trim()))) {
    await call('POST', `/rest/api/2/issue/${issueKey}/comment`, { body: comment.body });
  }
}

async function ensureIssueLinks(keys: Map<string, string>): Promise<void> {
  for (const issue of ISSUES) {
    const from = keys.get(issue.id)!;
    if (!issue.relatesTo?.length) continue;
    const detail = await call<{
      fields: { issuelinks: Array<{ inwardIssue?: { key: string }; outwardIssue?: { key: string } }> };
    }>('GET', `/rest/api/3/issue/${from}?fields=issuelinks`);
    const linked = new Set(detail.fields.issuelinks.map((l) => (l.inwardIssue ?? l.outwardIssue)?.key));
    for (const target of issue.relatesTo.map((id) => keys.get(id)!).filter((key) => !linked.has(key))) {
      await call('POST', '/rest/api/3/issueLink', {
        type: { name: 'Relates' },
        inwardIssue: { key: from },
        outwardIssue: { key: target },
      });
    }
  }
}

async function ensurePageLinks(keys: Map<string, string>, pages: Map<string, PageRef>): Promise<void> {
  for (const issue of ISSUES) {
    for (const pageId of issue.pages ?? []) {
      const page = pages.get(pageId)!;
      // A stable globalId makes Jira update the existing remote link instead of adding another.
      await call('POST', `/rest/api/3/issue/${keys.get(issue.id)}/remotelink`, {
        globalId: `precedent-seed-page-${page.id}`,
        application: { type: 'com.atlassian.confluence', name: 'Confluence' },
        relationship: 'mentioned in',
        object: { url: page.url, title: page.title },
      });
    }
  }
}

async function main(): Promise<void> {
  console.log(`Seeding ${config.site}: Jira project ${config.projectKey}, Confluence space ${config.spaceKey}`);
  if (!(await exists(`/rest/api/3/project/${config.projectKey}`))) {
    throw new Error(`Jira project ${config.projectKey} not found. Create a Jira project with that key first.`);
  }

  console.log('Components');
  await ensureComponents();
  console.log('Confluence pages');
  const pages = await ensurePages();

  console.log('Issues and comments');
  const keys = new Map<string, string>();
  for (const issue of ISSUES) {
    const key = await ensureIssue(issue);
    keys.set(issue.id, key);
    await ensureComments(key, issue);
  }

  console.log('Links');
  await ensureIssueLinks(keys);
  await ensurePageLinks(keys, pages);

  const key = (id: string) => keys.get(id) ?? id;
  console.log(`
Done. ${ISSUES.length} issues and ${PAGES.length} pages are in place.

Next, in Jira (events can take up to 3 minutes to arrive):
  1. Open the project's Decisions page, Needs review tab, and confirm the detected decisions.
  2. Mark the offset pagination decision from ${key('s04')} as superseded by the cursor decision from ${key('s05')}.
  3. Open ${key('s03')}: its Decisions panel lists the session storage decision as related.
     ${key('s30')} does the same for the cursor pagination decision.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
