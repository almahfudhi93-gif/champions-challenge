export type Difficulty = 1 | 2 | 3;
export type RoundKey = 'mcq' | 'auction' | 'bell' | 'career';
export type QuestionType = RoundKey;

export type Category =
  | 'history'
  | 'worldcup'
  | 'ucl'
  | 'premier'
  | 'laliga'
  | 'seriea'
  | 'europe'
  | 'national'
  | 'players'
  | 'stats'
  | 'ballon'
  | 'legends'
  | 'arab'
  | 'asia'
  | 'cups';

interface BaseQuestion {
  id: string;
  type: QuestionType;
  category: Category;
  difficulty: Difficulty;
  points: number;
  explanation: string;
  /** Short name of a reliable source + link for verification */
  source: { name: string; url: string };
  image?: string;
  custom?: boolean;
}

export interface McqQuestion extends BaseQuestion {
  type: 'mcq';
  text: string;
  answer: string;
  /** All 4 choices, including the answer */
  options: string[];
}

export interface AuctionQuestion extends BaseQuestion {
  type: 'auction';
  text: string;
  /** Each accepted answer, with optional aliases: ['ألمانيا', 'ألمانيا الغربية'] */
  answers: string[][];
}

export interface BellQuestion extends BaseQuestion {
  type: 'bell';
  text: string;
  answer: string;
  aliases?: string[];
}

export interface CareerQuestion extends BaseQuestion {
  type: 'career';
  /** Player name */
  answer: string;
  aliases?: string[];
  flag: string;
  clues: string[];
}

export type Question = McqQuestion | AuctionQuestion | BellQuestion | CareerQuestion;

export type GameMode = 'solo' | 'duel' | 'teams' | 'tournament';

export interface Team {
  id: string;
  name: string;
  logo?: string;
  color: string;
  score: number;
  members?: string;
}

export interface Settings {
  rounds: RoundKey[];
  counts: Record<RoundKey, number>;
  difficulties: Difficulty[];
  categories: Category[];
  mcqTime: number;
  auctionTime: number;
  bellTime: number;
  careerClueTime: number;
  autoStartTimer: boolean;
  auctionPointsPerAnswer: number;
  auctionPenalty: number;
  bellPoints: number;
  bellWrong: 'deduct' | 'pass' | 'both';
  bellPenalty: number;
  careerMaxPoints: number;
  careerStep: number;
  mcqPassOnWrong: boolean;
  volume: number;
}

export type TimerState = {
  duration: number; // seconds
  running: boolean;
  /** epoch ms at which it hits zero (when running) */
  endsAt: number | null;
  /** remaining ms when paused */
  remainingMs: number;
  /** increments every time a fresh timer is armed, guards stale TIME_UP */
  token: number;
  expired: boolean;
};

export interface McqState {
  kind: 'mcq';
  qid: string;
  shown: boolean;
  options: string[];
  selected: number | null;
  status: 'open' | 'correct' | 'wrong' | 'timeup' | 'skipped';
  team: number;
  /** teams that already answered this question wrong */
  triedTeams: number[];
  /** wrong options already picked (when the question passes to the other team) */
  eliminated: number[];
}

export interface AuctionState {
  kind: 'auction';
  qid: string;
  shown: boolean;
  phase: 'bidding' | 'answering' | 'done';
  bids: number[];
  passed: boolean[];
  bidder: number;
  highBid: number;
  highTeam: number | null;
  given: string[];
  wrongCount: number;
  result: 'success' | 'fail' | null;
  revealAll: boolean;
}

export interface BellState {
  kind: 'bell';
  qid: string;
  shown: boolean;
  shownAt: number | null;
  phase: 'waiting' | 'buzzed' | 'correct' | 'wrong' | 'closed';
  buzzedTeam: number | null;
  reactionMs: number | null;
  lockedTeams: number[];
  revealAnswer: boolean;
}

export interface CareerState {
  kind: 'career';
  qid: string;
  shown: boolean;
  cluesShown: number;
  phase: 'guessing' | 'buzzed' | 'solved' | 'failed';
  buzzedTeam: number | null;
  solvedBy: number | null;
  lockedTeams: number[];
  awarded: number;
}

export type CurrentQuestion = McqState | AuctionState | BellState | CareerState;

export type Stage = 'lobby' | 'roundIntro' | 'playing' | 'roundEnd' | 'final';

export interface Fx {
  kind: 'correct' | 'wrong' | 'timeup' | 'buzz' | 'points';
  team?: number;
  delta?: number;
  text?: string;
  n: number;
}

export interface LogEntry {
  t: number;
  team: number;
  delta: number;
  reason: string;
  round: RoundKey | 'manual';
}

export interface GameState {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  mode: GameMode;
  teams: Team[];
  settings: Settings;
  stage: Stage;
  roundIndex: number;
  paused: boolean;
  usedIds: string[];
  /** number of questions completed in the current round */
  asked: number;
  current: CurrentQuestion | null;
  activeTeam: number;
  timer: TimerState;
  log: LogEntry[];
  roundScores: Partial<Record<RoundKey, number[]>>;
  sfx: { names: string[]; n: number };
  fx: Fx | null;
  finalRevealed: boolean;
  timerWasRunning?: boolean;
  finished: boolean;
  tournamentId?: string;
  matchRef?: { round: number; index: number };
  /** questions banned from selection, e.g. used by the tournament earlier */
  excludeIds?: string[];
}

export interface Match {
  a: number | null;
  b: number | null;
  winner: number | null;
  gameId?: string;
  scoreA?: number;
  scoreB?: number;
}

export interface Tournament {
  id: string;
  name: string;
  createdAt: number;
  teams: { name: string; logo?: string; color: string }[];
  rounds: Match[][];
  settings: Settings;
  usedIds: string[];
  champion: number | null;
}
