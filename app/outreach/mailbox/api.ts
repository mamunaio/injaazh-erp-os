import type { Folder, InboxTab, MailboxList, MailConversation, MailDraft } from '@/lib/outreach/mailboxTypes';

const URL = '/api/outreach/mailbox';

/** The answer, or an error with words that can be shown. */
async function call<T>(request: Promise<Response>): Promise<T> {
  const res = await request.catch(() => null);
  if (!res) throw new Error('No connection. Check your internet and try again.');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'That did not work. Try again.');
  return body as T;
}

const get = <T>(params: Record<string, string>) => call<T>(fetch(`${URL}?${new URLSearchParams(params)}`));
const post = <T = { success: true }>(body: object, keepalive = false) =>
  call<T>(fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive }));

export interface ConversationChange {
  unread?: boolean;
  starred?: boolean;
  done?: boolean;
  remindAt?: string | null;
  interest?: string;
}

export const mailApi = {
  list: (q: { folder: Folder; tab: InboxTab; search: string; skip: number }) => get<MailboxList>({ ...q, skip: String(q.skip) }),
  read: (id: string) => get<MailConversation>({ id }),
  layout: (id: string) => get<{ html: string }>({ layout: id }),
  check: (now: boolean) => post<{ checked: number; newMails: number; errors: { email: string; error: string }[] }>({ do: 'check', now }),
  change: (id: string, change: ConversationChange) => post({ do: 'change', id, ...change }),
  reply: (id: string, to: string, text: string) => post<{ message: string }>({ do: 'reply', id, to, text }),
  /** `leaving` lets the browser finish the save after the page is gone. */
  draft: (draft: Partial<MailDraft>, leaving = false) => {
    const { id, conversationId, ...rest } = draft;
    return post<{ id: string }>({ do: 'draft', ...rest, ...(id ? { id } : {}), ...(conversationId ? { conversationId } : {}) }, leaving);
  },
  deleteDraft: (id: string) => post({ do: 'delete-draft', id }),
  stop: (recipientId: string) => post({ do: 'stop', recipientId }),
  /** The same way Prospects saves a lead, so steps and dates follow. */
  lead: (id: string, patch: object) =>
    call(fetch(`/api/lead-gen/prospects/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })),
};
