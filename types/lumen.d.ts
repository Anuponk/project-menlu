// #1470: the critical data of the game, for `npm run types:check`. Read by the checker only:
// never imported at run time, never published. A field without `?` is always present.

/** Seven kinds of grid data share these names. `sol[row]` is the column of the Guardian. */
export interface Quest {
  id: string;
  ordinal: number;
  /** Number of the 1.0 catalogue; null for every later quest. */
  legacyIndex: number | null;
  packId: string;
  constellationId: string;
  position: number;
  size: number;
  reg: number[][];
  sol: number[];
  gridRevision?: number;
}

export interface Badges {
  autonomy?: boolean | 1;
  speed?: boolean | 1;
  noError?: boolean | 1;
  mastery?: boolean | 1;
}
export interface HelpUses {
  hint: number;
  verify: number;
  guided: number;
}
/** What really happened during a run. Immutable once recorded; the server decides from it. */
export interface QuestFacts {
  seconds: number;
  assistanceUsed: boolean;
  mistakeCommitted: boolean;
  qualifying: boolean;
  hintUsed: boolean;
  challengeFailed: boolean;
  /** YYYY-MM-DD */
  qualifiedDay: string;
  qualifiedAt: string;
  timing?: { version: 1; gridRevision: number; helpUses: HelpUses };
}
export interface Reward {
  facts?: QuestFacts;
  badges?: Badges;
  performance?: { seconds: number; bestTime: number; assisted: boolean };
  stars?: number;
}
export interface RunPerformance {
  attempts?: number;
  stars?: number;
  version?: number;
  bestTime?: number;
  bestUnassistedTime?: number;
  time?: number;
  badges?: Badges;
  /** Best official time per grid revision, penalties included. */
  officialTimes?: Record<string, number>;
  lastQualifiedDay?: string;
  lastQualifiedAt?: string;
  [other: string]: unknown;
}
export interface QuestState {
  solved?: boolean | 0 | 1;
  badges?: Badges;
  stars?: number;
  runPerformance?: RunPerformance;
  performance?: RunPerformance;
  resetRevision?: number;
  resetAt?: string;
  gridRevision?: number;
  /** The first completion was already rewarded before a reset: never twice. */
  rewardedBeforeReset?: boolean;
  [other: string]: unknown;
}
/** The saved progress. Old saves lack many fields: only guard what a reader really needs. */
export interface Profile {
  solved: Record<string, unknown>;
  badges: Record<string, Badges | boolean>;
  stars: Record<string, number>;
  performances: Record<string, RunPerformance>;
  canonicalQuestState?: Record<string, QuestState>;
  challenges?: Record<string, unknown>;
  daily?: { dates?: Record<string, unknown>; rewards?: Record<string, unknown>; [other: string]: unknown };
  xp: number;
  shards: number;
  walletRevision?: number;
  skyScore?: number;
  autonomousWins?: number;
  [other: string]: unknown;
}

/** Any Supabase answer: `data` or `error`, never trusted before it is checked. */
export interface RpcAnswer<T = any> {
  data?: T | null;
  error?: RpcError | null;
  status?: number;
}
export interface RpcError {
  code?: string;
  message?: string;
  status?: number;
  httpStatus?: number;
}
export interface RpcClient {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<RpcAnswer>;
}
export interface QuestReceipt {
  request: { version: number; operationId: string; questId: string; facts: QuestFacts };
  outcome: { firstCompletion: boolean; attempts: number; stars: number; savedPerformance: { badges: Badges } };
  recordedAt: string;
}
export interface WalletRequest {
  kind: 'hint' | 'verify' | 'establish' | string;
  attemptId?: string;
  resetCount?: number;
  sequence?: number;
}
export interface WalletReceipt {
  version: 1;
  operationId: string;
  request: WalletRequest;
  revision: number;
  balance: number;
  /** Change caused by this command; absent from the oldest receipts. */
  balanceDelta?: number;
}
export interface SessionOptions {
  userId?: string;
  /** False as soon as the player changes account or signs out. */
  sessionValid?: () => boolean;
}

export type RecoveryKind = 'retry' | 'auth' | 'review';
export interface RecoveryError extends Error {
  code?: string;
  recoveryKind?: RecoveryKind;
  httpStatus?: number;
  retryScope?: 'session';
}

/** Commercial state of an account. `premium` only ever comes from the server. */
export interface CommerceState {
  owner: string | null;
  config: any;
  premium: boolean;
  premiumSource: string | null;
  preview: boolean;
  ready: boolean;
  cachedAt?: number;
}
export interface RankedTime {
  seconds: number;
  hint: number;
  verify: number;
}
