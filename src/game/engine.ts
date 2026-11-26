import { getQuestion, pickRandom } from '../lib/bank';
import { shuffle, uid } from '../lib/util';
import type {
  AuctionQuestion,
  AuctionState,
  BellState,
  CareerQuestion,
  CareerState,
  CurrentQuestion,
  GameMode,
  GameState,
  McqQuestion,
  McqState,
  Question,
  RoundKey,
  Settings,
  Team,
  TimerState,
} from '../types';

export const DEFAULT_SETTINGS: Settings = {
  rounds: ['mcq', 'auction', 'bell', 'career'],
  counts: { mcq: 4, auction: 3, bell: 6, career: 3 },
  difficulties: [1, 2, 3],
  categories: ['history', 'worldcup', 'ucl', 'premier', 'laliga', 'seriea', 'europe', 'national', 'players', 'stats', 'ballon', 'legends', 'arab', 'asia', 'cups'],
  mcqTime: 30,
  auctionTime: 30,
  bellTime: 7,
  careerClueTime: 20,
  autoStartTimer: true,
  auctionPointsPerAnswer: 10,
  auctionPenalty: 20,
  bellPoints: 20,
  bellWrong: 'both',
  bellPenalty: 10,
  careerMaxPoints: 60,
  careerStep: 10,
  mcqPassOnWrong: true,
  volume: 0.8,
};

export type Action =
  | { type: 'START_ROUND' }
  | { type: 'GOTO_ROUND'; index: number }
  | { type: 'NEXT_QUESTION'; qid?: string }
  | { type: 'SKIP_QUESTION'; qid?: string }
  | { type: 'SHOW_QUESTION' }
  | { type: 'HIDE_QUESTION' }
  | { type: 'TIMER_START' }
  | { type: 'TIMER_PAUSE' }
  | { type: 'TIMER_RESET' }
  | { type: 'TIMER_SET'; seconds: number }
  | { type: 'TIME_UP'; token: number }
  | { type: 'MCQ_SELECT'; index: number }
  | { type: 'MCQ_REVEAL' }
  | { type: 'SET_ACTIVE_TEAM'; team: number }
  | { type: 'AUCTION_BID'; team: number; amount: number }
  | { type: 'AUCTION_PASS'; team: number }
  | { type: 'AUCTION_AWARD'; team: number; amount?: number }
  | { type: 'AUCTION_ANSWER'; index: number; text?: string }
  | { type: 'AUCTION_CUSTOM_ANSWER'; text: string }
  | { type: 'AUCTION_UNDO'; text: string }
  | { type: 'AUCTION_WRONG' }
  | { type: 'AUCTION_FINISH'; success: boolean }
  | { type: 'AUCTION_REVEAL_ALL' }
  | { type: 'BUZZ'; team: number; at: number }
  | { type: 'BELL_JUDGE'; correct: boolean }
  | { type: 'BELL_CLOSE' }
  | { type: 'CAREER_NEXT_CLUE' }
  | { type: 'CAREER_JUDGE'; correct: boolean; team?: number }
  | { type: 'CAREER_GIVE_UP' }
  | { type: 'SCORE_ADJUST'; team: number; delta: number; reason?: string }
  | { type: 'SET_SCORE'; team: number; score: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'END_ROUND' }
  | { type: 'NEXT_ROUND' }
  | { type: 'FINISH' }
  | { type: 'REVEAL_WINNER' }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<Settings> }
  | { type: 'RENAME_TEAM'; team: number; name: string }
  | { type: 'PLAY_SFX'; name: string };

// ───────────────────────── helpers ─────────────────────────

const freshTimer = (token = 0): TimerState => ({ duration: 0, running: false, endsAt: null, remainingMs: 0, token, expired: false });

export function createGame(opts: {
  name: string;
  mode: GameMode;
  teams: Pick<Team, 'name' | 'logo' | 'color' | 'members'>[];
  settings: Settings;
  tournamentId?: string;
  matchRef?: { round: number; index: number };
  excludeIds?: string[];
}): GameState {
  const now = Date.now();
  return {
    id: uid('g'),
    name: opts.name,
    createdAt: now,
    updatedAt: now,
    mode: opts.mode,
    teams: opts.teams.map((t) => ({ ...t, id: uid('t'), score: 0 })),
    settings: opts.settings,
    stage: 'lobby',
    roundIndex: 0,
    paused: false,
    usedIds: [],
    asked: 0,
    current: null,
    activeTeam: 0,
    timer: freshTimer(),
    log: [],
    roundScores: {},
    sfx: { names: [], n: 0 },
    fx: null,
    finalRevealed: false,
    finished: false,
    tournamentId: opts.tournamentId,
    matchRef: opts.matchRef,
    excludeIds: opts.excludeIds,
  };
}

export const roundKey = (s: GameState): RoundKey | null => s.settings.rounds[s.roundIndex] ?? null;

export const roundTotal = (s: GameState, key = roundKey(s)) =>
  key ? s.settings.counts[key] * (key === 'mcq' ? s.teams.length : 1) : 0;

export function isResolved(c: CurrentQuestion | null): boolean {
  if (!c) return true;
  switch (c.kind) {
    case 'mcq':
      return c.status !== 'open';
    case 'auction':
      return c.phase === 'done';
    case 'bell':
      return c.phase === 'correct' || c.phase === 'closed' || c.phase === 'wrong';
    case 'career':
      return c.phase === 'solved' || c.phase === 'failed';
  }
}

export function currentQuestion<T extends Question = Question>(s: GameState): T | undefined {
  return s.current ? (getQuestion(s.current.qid) as T | undefined) : undefined;
}

/** Points earned per team inside one round (from the log). */
export function roundPoints(s: GameState, key: RoundKey): number[] {
  const r = s.teams.map(() => 0);
  for (const e of s.log) if (e.round === key) r[e.team] += e.delta;
  return r;
}

export function ranking(s: GameState): number[] {
  return s.teams.map((_, i) => i).sort((a, b) => s.teams[b].score - s.teams[a].score);
}

export function winners(s: GameState): number[] {
  const max = Math.max(...s.teams.map((t) => t.score));
  return s.teams.map((t, i) => (t.score === max ? i : -1)).filter((i) => i >= 0);
}

export const careerValue = (s: GameState, cluesShown: number) =>
  Math.max(s.settings.careerMaxPoints - (Math.max(1, cluesShown) - 1) * s.settings.careerStep, s.settings.careerStep);

function sfx(s: GameState, ...names: string[]): GameState {
  return { ...s, sfx: { names, n: s.sfx.n + 1 } };
}
function fx(s: GameState, f: Omit<GameState['fx'] & object, 'n'>): GameState {
  return { ...s, fx: { ...f, n: (s.fx?.n ?? 0) + 1 } };
}

function award(s: GameState, team: number, delta: number, reason: string): GameState {
  if (!delta || !s.teams[team]) return s;
  const teams = s.teams.map((t, i) => (i === team ? { ...t, score: t.score + delta } : t));
  const round = roundKey(s) ?? 'manual';
  return { ...s, teams, log: [...s.log, { t: Date.now(), team, delta, reason, round: s.stage === 'playing' ? round : 'manual' }] };
}

function arm(s: GameState, seconds: number, start = true): GameState {
  const ms = seconds * 1000;
  return {
    ...s,
    timer: {
      duration: seconds,
      running: start && !s.paused,
      endsAt: start && !s.paused ? Date.now() + ms : null,
      remainingMs: ms,
      token: s.timer.token + 1,
      expired: false,
    },
    timerWasRunning: start,
  };
}

function stopTimer(s: GameState): GameState {
  const t = s.timer;
  if (!t.running) return s;
  return { ...s, timer: { ...t, running: false, endsAt: null, remainingMs: Math.max(0, (t.endsAt ?? 0) - Date.now()) } };
}

function clearTimer(s: GameState): GameState {
  return { ...s, timer: freshTimer(s.timer.token + 1), timerWasRunning: false };
}

function setCur<T extends CurrentQuestion>(s: GameState, patch: Partial<T>): GameState {
  return { ...s, current: { ...(s.current as T), ...patch } };
}

const nextTeam = (s: GameState, t: number) => (t + 1) % s.teams.length;

// ───────────────────────── question loading ─────────────────────────

function buildCurrent(s: GameState, q: Question, starter: number): CurrentQuestion {
  switch (q.type) {
    case 'mcq':
      return { kind: 'mcq', qid: q.id, shown: false, options: shuffle(q.options), selected: null, status: 'open', team: starter, triedTeams: [], eliminated: [] };
    case 'auction':
      return {
        kind: 'auction', qid: q.id, shown: false, phase: 'bidding', bids: s.teams.map(() => 0), passed: s.teams.map(() => false),
        bidder: starter, highBid: 0, highTeam: null, given: [], wrongCount: 0, result: null, revealAll: false,
      };
    case 'bell':
      return { kind: 'bell', qid: q.id, shown: false, shownAt: null, phase: 'waiting', buzzedTeam: null, reactionMs: null, lockedTeams: [], revealAnswer: false };
    case 'career':
      return { kind: 'career', qid: q.id, shown: false, cluesShown: 0, phase: 'guessing', buzzedTeam: null, solvedBy: null, lockedTeams: [], awarded: 0 };
  }
}

function loadQuestion(s: GameState, qid: string | undefined, counts: boolean): GameState {
  const key = roundKey(s);
  if (!key) return s;
  const exclude = new Set([...s.usedIds, ...(s.excludeIds ?? [])]);
  const q = qid ? getQuestion(qid) : pickRandom(key, s.settings, exclude);
  if (!q || q.type !== key) {
    return fx(s, { kind: 'timeup', text: 'لا توجد أسئلة متبقية لهذه الجولة' });
  }
  const asked = counts ? s.asked + 1 : s.asked;
  const starter = (asked - 1 + s.roundIndex) % s.teams.length;
  return clearTimer({
    ...s,
    asked,
    usedIds: s.usedIds.includes(q.id) ? s.usedIds : [...s.usedIds, q.id],
    current: buildCurrent(s, q, Math.max(0, starter)),
    activeTeam: Math.max(0, starter),
    fx: null,
  });
}

function show(s: GameState): GameState {
  const c = s.current;
  if (!c || c.shown) return s;
  const st = s.settings;
  let n: GameState = setCur(s, { shown: true });
  switch (c.kind) {
    case 'mcq':
      n = arm(n, st.mcqTime, st.autoStartTimer);
      break;
    case 'auction':
      n = clearTimer(n);
      break;
    case 'bell':
      n = setCur<BellState>(n, { shownAt: Date.now() });
      n = arm(n, 15, st.autoStartTimer); // waiting window for a buzz
      break;
    case 'career':
      n = setCur<CareerState>(n, { cluesShown: Math.max(1, c.cluesShown) });
      n = arm(n, st.careerClueTime, st.autoStartTimer);
      break;
  }
  return sfx(n, 'reveal');
}

// ───────────────────────── round handlers ─────────────────────────

function mcqSelect(s: GameState, index: number): GameState {
  const c = s.current as McqState;
  if (c.status !== 'open' || !c.shown || c.eliminated.includes(index)) return s;
  const q = getQuestion(c.qid) as McqQuestion | undefined;
  if (!q) return s;
  const correct = c.options[index] === q.answer;
  let n = stopTimer(s);
  if (correct) {
    n = setCur<McqState>(n, { selected: index, status: 'correct' });
    n = award(n, c.team, q.points, 'إجابة صحيحة');
    n = fx(n, { kind: 'correct', team: c.team, delta: q.points });
    return sfx(n, 'correct');
  }
  const tried = [...c.triedTeams, c.team];
  const other = s.teams.findIndex((_, i) => !tried.includes(i));
  if (s.settings.mcqPassOnWrong && other >= 0) {
    n = setCur<McqState>(n, { triedTeams: tried, eliminated: [...c.eliminated, index], team: other });
    n = { ...n, activeTeam: other };
    n = arm(n, Math.max(10, Math.round(s.settings.mcqTime / 2)), s.settings.autoStartTimer);
    n = fx(n, { kind: 'wrong', team: c.team, text: `الفرصة تنتقل إلى ${s.teams[other].name}` });
    return sfx(n, 'wrong');
  }
  n = setCur<McqState>(n, { selected: index, status: 'wrong', triedTeams: tried });
  n = fx(n, { kind: 'wrong', team: c.team });
  return sfx(n, 'wrong');
}

function auctionStartAnswering(s: GameState, team: number, amount: number): GameState {
  const q = getQuestion(s.current!.qid) as AuctionQuestion;
  const bid = Math.max(1, Math.min(amount, q.answers.length));
  let n = setCur<AuctionState>(s, { phase: 'answering', highTeam: team, highBid: bid, shown: true });
  n = { ...n, activeTeam: team };
  n = arm(n, s.settings.auctionTime, s.settings.autoStartTimer);
  n = fx(n, { kind: 'buzz', team, text: `${s.teams[team].name} يفوز بالمزاد: ${bid}` });
  return sfx(n, 'bell');
}

function auctionFinish(s: GameState, success: boolean): GameState {
  const c = s.current as AuctionState;
  if (c.phase !== 'answering' || c.highTeam === null) return s;
  let n = stopTimer(s);
  n = setCur<AuctionState>(n, { phase: 'done', result: success ? 'success' : 'fail', revealAll: true });
  if (success) {
    const pts = c.highBid * s.settings.auctionPointsPerAnswer;
    n = award(n, c.highTeam, pts, `نجح في المزاد (${c.highBid})`);
    n = fx(n, { kind: 'correct', team: c.highTeam, delta: pts });
    return sfx(n, 'correct', 'applause');
  }
  n = award(n, c.highTeam, -s.settings.auctionPenalty, 'فشل في المزاد');
  n = fx(n, { kind: 'wrong', team: c.highTeam, delta: -s.settings.auctionPenalty });
  return sfx(n, 'timeup');
}

function auctionAdd(s: GameState, text: string): GameState {
  const c = s.current as AuctionState;
  if (c.phase !== 'answering' || s.paused) return s;
  if (c.given.includes(text)) return fx(s, { kind: 'wrong', text: 'إجابة مكررة!' });
  let n = setCur<AuctionState>(s, { given: [...c.given, text] });
  n = sfx(n, 'bid');
  if (c.given.length + 1 >= c.highBid) n = auctionFinish(n, true);
  return n;
}

function bellWrong(s: GameState): GameState {
  const c = s.current as BellState;
  if (c.phase !== 'buzzed' || c.buzzedTeam === null) return s;
  const team = c.buzzedTeam;
  const mode = s.settings.bellWrong;
  let n = stopTimer(s);
  if (mode === 'deduct' || mode === 'both') n = award(n, team, -s.settings.bellPenalty, 'إجابة خاطئة في الجرس');
  const locked = [...c.lockedTeams, team];
  const other = s.teams.findIndex((_, i) => !locked.includes(i));
  if ((mode === 'pass' || mode === 'both') && other >= 0) {
    n = setCur<BellState>(n, { lockedTeams: locked, buzzedTeam: other, phase: 'buzzed', reactionMs: null });
    n = { ...n, activeTeam: other };
    n = arm(n, s.settings.bellTime, true);
    n = fx(n, { kind: 'wrong', team, delta: mode === 'both' ? -s.settings.bellPenalty : undefined, text: `الفرصة الآن لـ ${s.teams[other].name}` });
    return sfx(n, 'wrong');
  }
  n = setCur<BellState>(n, { lockedTeams: locked, phase: 'wrong', revealAnswer: true });
  n = clearTimer(n);
  n = fx(n, { kind: 'wrong', team, delta: mode !== 'pass' ? -s.settings.bellPenalty : undefined });
  return sfx(n, 'wrong');
}

function careerClue(s: GameState): GameState {
  const c = s.current as CareerState;
  const q = getQuestion(c.qid) as CareerQuestion;
  if (c.phase === 'solved' || c.phase === 'failed') return s;
  if (c.cluesShown >= q.clues.length) {
    let n = clearTimer(s);
    n = setCur<CareerState>(n, { phase: 'failed', buzzedTeam: null });
    n = fx(n, { kind: 'timeup', text: 'لم يعرفه أحد!' });
    return sfx(n, 'timeup');
  }
  let n = setCur<CareerState>(s, { cluesShown: c.cluesShown + 1, lockedTeams: [], buzzedTeam: null, phase: 'guessing' });
  n = arm(n, s.settings.careerClueTime, s.settings.autoStartTimer);
  return sfx(n, 'clue');
}

function careerJudge(s: GameState, correct: boolean, teamArg?: number): GameState {
  const c = s.current as CareerState;
  if (c.phase === 'solved' || c.phase === 'failed') return s;
  const team = teamArg ?? c.buzzedTeam ?? s.activeTeam;
  if (correct) {
    const pts = careerValue(s, c.cluesShown);
    let n = clearTimer(s);
    n = setCur<CareerState>(n, { phase: 'solved', solvedBy: team, awarded: pts, buzzedTeam: team });
    n = award(n, team, pts, `عرف اللاعب من ${c.cluesShown} تلميح`);
    n = fx(n, { kind: 'correct', team, delta: pts });
    return sfx(n, 'correct', 'cheer');
  }
  const locked = [...new Set([...c.lockedTeams, team])];
  let n = setCur<CareerState>(stopTimer(s), { lockedTeams: locked, buzzedTeam: null, phase: 'guessing' });
  n = fx(n, { kind: 'wrong', team });
  n = sfx(n, 'wrong');
  if (locked.length >= s.teams.length) return careerClue(n);
  return arm(n, s.settings.careerClueTime, s.settings.autoStartTimer);
}

function timeUp(s: GameState): GameState {
  const c = s.current;
  let n: GameState = { ...s, timer: { ...s.timer, running: false, endsAt: null, remainingMs: 0, expired: true } };
  if (!c || s.stage !== 'playing') return n;
  switch (c.kind) {
    case 'mcq':
      if (c.status !== 'open') return n;
      n = setCur<McqState>(n, { status: 'timeup' });
      n = fx(n, { kind: 'timeup', team: c.team });
      return sfx(n, 'timeup');
    case 'auction':
      return c.phase === 'answering' ? auctionFinish(n, false) : n;
    case 'bell':
      if (c.phase === 'buzzed') return bellWrong(n);
      if (c.phase === 'waiting') {
        n = setCur<BellState>(n, { phase: 'closed', revealAnswer: true });
        n = fx(n, { kind: 'timeup', text: 'لم يضغط أحد الجرس' });
        return sfx(n, 'timeup');
      }
      return n;
    case 'career':
      if (c.phase === 'buzzed') return careerJudge(n, false);
      if (c.phase === 'guessing') return careerClue(n);
      return n;
  }
}

// ───────────────────────── reducer ─────────────────────────

/** Actions that are still accepted while the game is paused */
const PAUSE_SAFE = new Set(['RESUME', 'SCORE_ADJUST', 'SET_SCORE', 'UPDATE_SETTINGS', 'RENAME_TEAM', 'PLAY_SFX', 'FINISH', 'HIDE_QUESTION']);

export function reduce(state: GameState, a: Action): GameState {
  const s = state;
  if (s.paused && !PAUSE_SAFE.has(a.type)) return s;
  const c = s.current;
  const out = (n: GameState) => (n === s ? s : { ...n, updatedAt: Date.now() });

  switch (a.type) {
    case 'START_ROUND': {
      if (s.stage !== 'roundIntro' && s.stage !== 'lobby') return s;
      let n: GameState = { ...s, stage: 'playing', asked: 0, current: null };
      n = loadQuestion(n, undefined, true);
      return out(n);
    }
    case 'GOTO_ROUND': {
      if (a.index < 0 || a.index >= s.settings.rounds.length) return s;
      const n = clearTimer({ ...s, stage: 'roundIntro', roundIndex: a.index, asked: 0, current: null, finalRevealed: false, fx: null });
      return out(sfx(n, 'roundIntro'));
    }
    case 'NEXT_QUESTION': {
      if (s.stage !== 'playing') return s;
      if (!isResolved(c)) return a.qid ? out(loadQuestion(s, a.qid, false)) : s; // only an explicit pick replaces an unfinished one
      if (s.asked >= roundTotal(s) && !a.qid) return out(reduce(s, { type: 'END_ROUND' }));
      return out(loadQuestion(s, a.qid, true));
    }
    case 'SKIP_QUESTION': {
      if (s.stage !== 'playing' || !c) return s;
      if (isResolved(c)) return reduce(s, { type: 'NEXT_QUESTION', qid: a.qid });
      return out(sfx(loadQuestion(s, a.qid, false), 'whoosh'));
    }
    case 'SHOW_QUESTION':
      return c ? out(c.shown ? s : show(s)) : s;
    case 'HIDE_QUESTION':
      return c && c.shown ? out(stopTimer(setCur(s, { shown: false }))) : s;
    case 'TIMER_START': {
      const t = s.timer;
      if (t.running) return s;
      if (t.remainingMs <= 0 || t.expired) {
        const sec = defaultTime(s);
        return sec ? out(arm(s, sec)) : s;
      }
      return out({ ...s, timer: { ...t, running: true, endsAt: Date.now() + t.remainingMs }, timerWasRunning: true });
    }
    case 'TIMER_PAUSE':
      return out({ ...stopTimer(s), timerWasRunning: false });
    case 'TIMER_RESET': {
      const sec = s.timer.duration || defaultTime(s);
      return sec ? out(arm(s, sec, false)) : s;
    }
    case 'TIMER_SET':
      return out(arm(s, Math.max(1, a.seconds), s.timer.running));
    case 'TIME_UP':
      if (a.token !== s.timer.token || !s.timer.running) return s;
      if ((s.timer.endsAt ?? 0) - Date.now() > 250) return s;
      return out(timeUp(s));

    case 'SET_ACTIVE_TEAM': {
      if (!s.teams[a.team]) return s;
      let n: GameState = { ...s, activeTeam: a.team };
      if (c?.kind === 'mcq' && c.status === 'open') n = setCur<McqState>(n, { team: a.team });
      return out(n);
    }

    case 'MCQ_SELECT':
      return c?.kind === 'mcq' ? out(mcqSelect(s, a.index)) : s;
    case 'MCQ_REVEAL': {
      if (c?.kind !== 'mcq' || c.status !== 'open') return s;
      return out(sfx(setCur<McqState>(clearTimer(s), { status: 'skipped', shown: true }), 'reveal'));
    }

    // ── auction ──
    case 'AUCTION_BID': {
      if (c?.kind !== 'auction' || c.phase !== 'bidding' || !c.shown) return s;
      const q = getQuestion(c.qid) as AuctionQuestion;
      if (a.amount <= c.highBid || a.amount > q.answers.length || c.passed[a.team]) return s;
      const bids = c.bids.slice();
      bids[a.team] = a.amount;
      let n = setCur<AuctionState>(s, { bids, highBid: a.amount, highTeam: a.team });
      if (a.amount >= q.answers.length || s.teams.length === 1) return out(auctionStartAnswering(n, a.team, a.amount));
      // next bidder = the next team that has not passed
      let nb = nextTeam(s, a.team);
      while (c.passed[nb] && nb !== a.team) nb = nextTeam(s, nb);
      if (nb === a.team) return out(auctionStartAnswering(n, a.team, a.amount));
      n = setCur<AuctionState>(n, { bidder: nb });
      n = { ...n, activeTeam: nb };
      return out(sfx(fx(n, { kind: 'points', team: a.team, text: `${s.teams[a.team].name} يزايد بـ ${a.amount}` }), 'bid'));
    }
    case 'AUCTION_PASS': {
      if (c?.kind !== 'auction' || c.phase !== 'bidding' || !c.shown) return s;
      const passed = c.passed.slice();
      passed[a.team] = true;
      const remaining = s.teams.map((_, i) => i).filter((i) => !passed[i]);
      let n = setCur<AuctionState>(s, { passed });
      if (c.highTeam !== null && remaining.every((i) => i === c.highTeam)) return out(auctionStartAnswering(n, c.highTeam, c.highBid));
      if (!remaining.length) {
        // nobody bid: the last team to pass is forced to take it with a bid of 1
        return out(auctionStartAnswering(n, a.team, 1));
      }
      let nb = nextTeam(s, a.team);
      while (passed[nb]) nb = nextTeam(s, nb);
      n = setCur<AuctionState>(n, { bidder: nb });
      n = { ...n, activeTeam: nb };
      return out(sfx(n, 'pass'));
    }
    case 'AUCTION_AWARD': {
      if (c?.kind !== 'auction' || c.phase !== 'bidding') return s;
      return out(auctionStartAnswering(s, a.team, a.amount ?? Math.max(1, c.highBid)));
    }
    case 'AUCTION_ANSWER': {
      if (c?.kind !== 'auction') return s;
      const q = getQuestion(c.qid) as AuctionQuestion;
      const ans = q.answers[a.index];
      return ans ? out(auctionAdd(s, ans[0])) : s;
    }
    case 'AUCTION_CUSTOM_ANSWER': {
      if (c?.kind !== 'auction' || !a.text.trim()) return s;
      return out(auctionAdd(s, a.text.trim()));
    }
    case 'AUCTION_UNDO': {
      if (c?.kind !== 'auction' || c.phase !== 'answering') return s;
      return out(setCur<AuctionState>(s, { given: c.given.filter((g) => g !== a.text) }));
    }
    case 'AUCTION_WRONG': {
      if (c?.kind !== 'auction' || c.phase !== 'answering') return s;
      return out(sfx(fx(setCur<AuctionState>(s, { wrongCount: c.wrongCount + 1 }), { kind: 'wrong', team: c.highTeam ?? undefined }), 'wrong'));
    }
    case 'AUCTION_FINISH':
      return c?.kind === 'auction' ? out(auctionFinish(s, a.success)) : s;
    case 'AUCTION_REVEAL_ALL':
      return c?.kind === 'auction' ? out(setCur<AuctionState>(s, { revealAll: !c.revealAll })) : s;

    // ── buzzers (bell + career) ──
    case 'BUZZ': {
      if (s.stage !== 'playing' || !c || !c.shown || !s.teams[a.team]) return s;
      if (c.kind === 'bell') {
        if (c.phase !== 'waiting' || c.lockedTeams.includes(a.team)) return s;
        let n = setCur<BellState>(stopTimer(s), { phase: 'buzzed', buzzedTeam: a.team, reactionMs: c.shownAt ? Math.max(0, a.at - c.shownAt) : null });
        n = { ...n, activeTeam: a.team };
        n = arm(n, s.settings.bellTime, true);
        n = fx(n, { kind: 'buzz', team: a.team, text: s.teams[a.team].name });
        return out(sfx(n, 'bell'));
      }
      if (c.kind === 'career') {
        if (c.phase !== 'guessing' || c.lockedTeams.includes(a.team)) return s;
        let n = setCur<CareerState>(stopTimer(s), { phase: 'buzzed', buzzedTeam: a.team });
        n = { ...n, activeTeam: a.team };
        n = arm(n, s.settings.bellTime, true);
        n = fx(n, { kind: 'buzz', team: a.team, text: s.teams[a.team].name });
        return out(sfx(n, 'bell'));
      }
      return s;
    }
    case 'BELL_JUDGE': {
      if (c?.kind !== 'bell' || c.phase !== 'buzzed' || c.buzzedTeam === null) return s;
      if (!a.correct) return out(bellWrong(s));
      const q = getQuestion(c.qid);
      const pts = s.settings.bellPoints || q?.points || 20;
      let n = setCur<BellState>(clearTimer(s), { phase: 'correct', revealAnswer: true });
      n = award(n, c.buzzedTeam, pts, 'إجابة صحيحة في الجرس');
      n = fx(n, { kind: 'correct', team: c.buzzedTeam, delta: pts });
      return out(sfx(n, 'correct'));
    }
    case 'BELL_CLOSE': {
      if (c?.kind !== 'bell' || isResolved(c)) return s;
      return out(sfx(setCur<BellState>(clearTimer(s), { phase: 'closed', revealAnswer: true, shown: true }), 'reveal'));
    }

    // ── career ──
    case 'CAREER_NEXT_CLUE':
      return c?.kind === 'career' && c.shown ? out(careerClue(s)) : s;
    case 'CAREER_JUDGE':
      return c?.kind === 'career' && c.shown ? out(careerJudge(s, a.correct, a.team)) : s;
    case 'CAREER_GIVE_UP': {
      if (c?.kind !== 'career' || isResolved(c)) return s;
      return out(sfx(setCur<CareerState>(clearTimer(s), { phase: 'failed', shown: true }), 'timeup'));
    }

    // ── scores & flow ──
    case 'SCORE_ADJUST': {
      if (!a.delta) return s;
      let n = award(s, a.team, a.delta, a.reason ?? 'تعديل يدوي');
      n = { ...n, log: n.log.map((e, i) => (i === n.log.length - 1 ? { ...e, round: 'manual' as const } : e)) };
      return out(sfx(fx(n, { kind: 'points', team: a.team, delta: a.delta }), a.delta > 0 ? 'points' : 'minus'));
    }
    case 'SET_SCORE': {
      const t = s.teams[a.team];
      if (!t || !Number.isFinite(a.score)) return s;
      return out(reduce(s, { type: 'SCORE_ADJUST', team: a.team, delta: Math.round(a.score) - t.score, reason: 'تعديل يدوي' }));
    }
    case 'PAUSE': {
      if (s.paused) return s;
      const was = s.timer.running;
      return out(sfx({ ...stopTimer(s), paused: true, timerWasRunning: was }, 'pause'));
    }
    case 'RESUME': {
      if (!s.paused) return s;
      let n: GameState = { ...s, paused: false };
      if (s.timerWasRunning && s.timer.remainingMs > 0) n = { ...n, timer: { ...n.timer, running: true, endsAt: Date.now() + s.timer.remainingMs } };
      return out(n);
    }
    case 'END_ROUND': {
      if (s.stage !== 'playing' && s.stage !== 'roundIntro') return s;
      const key = roundKey(s);
      let n = clearTimer({ ...s, stage: 'roundEnd', current: null, fx: null });
      if (key) n = { ...n, roundScores: { ...n.roundScores, [key]: roundPoints(s, key) } };
      return out(sfx(n, 'applause'));
    }
    case 'NEXT_ROUND': {
      if (s.roundIndex + 1 < s.settings.rounds.length) return reduce(s, { type: 'GOTO_ROUND', index: s.roundIndex + 1 });
      return reduce(s, { type: 'FINISH' });
    }
    case 'FINISH': {
      const n = clearTimer({ ...s, stage: 'final', paused: false, current: null, finalRevealed: false, fx: null });
      return out(sfx(n, 'drumroll'));
    }
    case 'REVEAL_WINNER': {
      if (s.stage !== 'final' || s.finalRevealed) return s;
      return out(sfx({ ...s, finalRevealed: true, finished: true }, 'fanfare', 'applause', 'cheer'));
    }
    case 'UPDATE_SETTINGS':
      return out({ ...s, settings: { ...s.settings, ...a.settings } });
    case 'RENAME_TEAM':
      return a.name.trim() ? out({ ...s, teams: s.teams.map((t, i) => (i === a.team ? { ...t, name: a.name.trim() } : t)) }) : s;
    case 'PLAY_SFX':
      return out(sfx(s, a.name));
  }
  return s;
}

function defaultTime(s: GameState): number {
  const c = s.current;
  if (!c) return 0;
  const st = s.settings;
  switch (c.kind) {
    case 'mcq':
      return st.mcqTime;
    case 'auction':
      return c.phase === 'answering' ? st.auctionTime : 0;
    case 'bell':
      return c.phase === 'buzzed' ? st.bellTime : 15;
    case 'career':
      return c.phase === 'buzzed' ? st.bellTime : st.careerClueTime;
  }
}

export function remainingMs(t: TimerState, now = Date.now()) {
  return t.running && t.endsAt ? Math.max(0, t.endsAt - now) : t.remainingMs;
}
