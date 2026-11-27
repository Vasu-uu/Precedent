import Resolver from '@forge/resolver';

export interface IssuePanelState {
  issueKey: string;
}

const resolver = new Resolver();

resolver.define('getIssuePanelState', ({ context }): IssuePanelState => {
  const issueKey: unknown = context.extension?.issue?.key;
  if (typeof issueKey !== 'string') {
    throw new Error('The Decisions panel was opened outside a Jira issue.');
  }
  return { issueKey };
});

export const handler = resolver.getDefinitions();
