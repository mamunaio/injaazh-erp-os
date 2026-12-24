/** What the Copilot sends to the screen. Shared by the server, which fills it, and the browser, which draws it. */

export type Lang = 'en' | 'bn';
export type Tone = 'good' | 'bad' | 'warn';

export interface FiguresBlock {
  type: 'figures';
  title?: string;
  items: { label: string; value: string; note?: string; tone?: Tone; href?: string }[];
}

export interface TableBlock {
  type: 'table';
  title: string;
  /** On a phone each row becomes a card with the first column as its name. */
  columns: { label: string; right?: boolean }[];
  rows: { cells: string[]; href?: string; tone?: Tone }[];
  /** How many there are in all, when not every one is listed. */
  total: number;
  href?: string;
}

export type Unit = 'usd' | 'bdt' | 'hours' | 'count';

export interface ChartBlock {
  type: 'chart';
  /** bars: over time. ranks: one bar per name, longest first or in the order of a funnel. */
  kind: 'bars' | 'ranks';
  title: string;
  unit: Unit;
  series: string[];
  points: { label: string; values: number[] }[];
  note?: string;
  href?: string;
}

export interface QuickAction {
  label: string;
  kind: string;
  args: Record<string, unknown>;
}

export interface LeadsBlock {
  type: 'leads';
  title: string;
  items: {
    id: string;
    name: string;
    sub: string;
    status: string;
    due?: string;
    late?: boolean;
    /** Their LinkedIn page. */
    profile?: string;
    next?: QuickAction;
  }[];
  total: number;
  href: string;
}

export interface TasksBlock {
  type: 'tasks';
  title: string;
  items: { id: string; title: string; note?: string; high?: boolean; late?: boolean; done: boolean }[];
  total: number;
  href: string;
  /** false for lists that are not the person's own */
  canTick: boolean;
}

export type ActionState = 'waiting' | 'done' | 'undone' | 'cancelled' | 'failed' | 'expired';

/** Something the Copilot offers to do. Nothing has happened before the state says done. */
export interface ActionBlock {
  type: 'action';
  id: string;
  title: string;
  lines: { label: string; from?: string; to: string }[];
  /** Everyone or everything it changes, when that is more than one. */
  items?: { name: string; detail?: string }[];
  warning?: string;
  button: string;
  state: ActionState;
  /** What happened, or why it did not. */
  result?: string;
  href?: string;
  canUndo?: boolean;
}

/** The timer is started and stopped in the browser, which has to take a screenshot for it. */
export interface TimerBlock {
  type: 'timer';
  op: 'start' | 'pause' | 'resume' | 'stop';
  project?: string;
  projectId?: string;
  task?: string;
  billable?: boolean;
}

export type Block = FiguresBlock | TableBlock | ChartBlock | LeadsBlock | TasksBlock | ActionBlock | TimerBlock;

export interface ChatMessage {
  id: string;
  from: 'user' | 'ai';
  text: string;
  at: number;
  blocks?: Block[];
  /** ERP pages that the answer comes from. */
  looked?: string[];
  suggestions?: string[];
  /** Why the words are missing or stopped. The cards are right all the same. */
  problem?: string;
}

/** One line of the answer as it streams in. */
export type CopilotEvent =
  | { t: 'chat'; id: string }
  | { t: 'look'; label: string; page: string }
  | { t: 'text'; piece: string }
  /** What was written so far is dropped, another AI starts over. */
  | { t: 'restart' }
  /** It takes longer, and why. */
  | { t: 'wait'; label: string }
  | { t: 'block'; block: Block }
  | { t: 'end'; message: ChatMessage; status: CopilotStatus };

export interface CopilotStatus {
  /** cards: no AI key can answer, the ready questions still work. */
  state: 'ready' | 'cards';
  /** Name of the AI that answers, or the reason why none does. */
  label: string;
  /** Requests to the AI left today, for owner and admin. One question takes one to a few. */
  left?: number;
}

export interface ReadyQuestion {
  id: string;
  label: string;
}

export interface CopilotHome {
  status: CopilotStatus;
  ready: ReadyQuestion[];
  chats: { id: string; title: string; at: number }[];
  canAct: boolean;
}

/** The last question and its failed answer, which a new try replaces. An offered change stays where it can be found. */
export function failedTry(messages: ChatMessage[]): ChatMessage[] {
  const last = messages[messages.length - 1];
  if (last?.from !== 'ai' || !last.problem || last.blocks?.some((b) => b.type === 'action')) return [];
  return messages[messages.length - 2]?.from === 'user' ? messages.slice(-2) : [];
}

/** Fired in the browser after the Copilot changed something, so an open page can show it. */
export const ERP_CHANGED = 'erp-data-changed';
