import { candidateId } from '../domain/candidate';
import { detectCandidate } from '../detection/detectCandidate';
import { storageFormatToText, wikiMarkupToText } from '../detection/plainText';
import { forgeCandidateRepository } from '../storage/forgeCandidateRepository';
import { jiraProjectExists, readCommentAsApp, readIssueAsApp, readPageAsApp } from './sourceReads';

interface JiraCommentEvent {
  issue?: { key?: string };
  comment?: { id?: string | number };
}

interface ConfluencePageEvent {
  atlassianId?: string;
  content?: { id?: string | number; type?: string; space?: { key?: string } };
}

/**
 * Detection is best effort: a failure is logged and the event dropped, because a retry
 * can't fix a missing comment or permission, and the next edit triggers detection again.
 */
async function bestEffort(label: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`Candidate detection failed for ${label}`, error);
  }
}

export async function onJiraComment(event: JiraCommentEvent): Promise<void> {
  const issueKey = event.issue?.key;
  const commentId = event.comment?.id === undefined ? undefined : String(event.comment.id);
  if (!issueKey || !commentId) {
    console.warn('Comment event without an issue key or comment id', Object.keys(event));
    return;
  }
  const id = candidateId('jira-comment', commentId);

  await bestEffort(id, async () => {
    const repository = forgeCandidateRepository();
    const [comment, issue] = await Promise.all([readCommentAsApp(issueKey, commentId), readIssueAsApp(issueKey)]);
    if (!comment || !issue || comment.restricted) {
      await repository.recordDetection(id, undefined);
      return;
    }

    const authorIsOwner =
      comment.authorAccountId === issue.assigneeAccountId || comment.authorAccountId === issue.reporterAccountId;
    const detection = detectCandidate(wikiMarkupToText(comment.body), { authorIsOwner });

    await repository.recordDetection(
      id,
      detection && {
        sourceType: 'jira-comment',
        sourceRef: issue.key,
        sourceTitle: issue.summary,
        url: `${issue.siteOrigin}/browse/${issue.key}?focusedCommentId=${commentId}`,
        projectKey: issue.projectKey,
        authorAccountId: comment.authorAccountId,
        ...detection,
      },
    );
  });
}

export async function onConfluencePage(event: ConfluencePageEvent): Promise<void> {
  const pageId = event.content?.id === undefined ? undefined : String(event.content.id);
  const spaceKey = event.content?.space?.key;
  if (!pageId || !spaceKey || event.content?.type !== 'page') return;
  const id = candidateId('confluence-page', pageId);

  await bestEffort(id, async () => {
    // The review queue lives on Jira project pages, so pages only queue when a project shares the space key.
    const projectKey = spaceKey.toUpperCase();
    if (!(await jiraProjectExists(projectKey))) return;

    const repository = forgeCandidateRepository();
    const page = await readPageAsApp(pageId);
    if (!page) {
      await repository.recordDetection(id, undefined);
      return;
    }

    const editor = event.atlassianId ?? '';
    const detection = detectCandidate(storageFormatToText(page.storage), {
      authorIsOwner: editor !== '' && editor === page.ownerAccountId,
    });

    await repository.recordDetection(
      id,
      detection && {
        sourceType: 'confluence-page',
        sourceRef: pageId,
        sourceTitle: page.title,
        url: page.url,
        projectKey,
        authorAccountId: editor,
        ...detection,
      },
    );
  });
}
