import { describe, expect, it } from 'vitest';
import { BUILTIN_QUESTIONS } from '../data';
import { getQuestion } from '../lib/bank';
import { findAnswer, matches, norm } from '../lib/util';
import type { AuctionQuestion, CareerQuestion, GameState, McqQuestion, McqState } from '../types';
import { createGame, DEFAULT_SETTINGS, reduce, type Action } from './engine';

const run = (s: GameState, ...as: Action[]) => as.reduce(reduce, s);
const two = (rounds = DEFAULT_SETTINGS.rounds) =>
  createGame({
    name: 'test',
    mode: 'teams',
    teams: [
      { name: 'A', color: '#f00' },
      { name: 'B', color: '#00f' },
    ],
    settings: { ...DEFAULT_SETTINGS, rounds, counts: { mcq: 2, auction: 1, bell: 2, career: 1 } },
  });
const expire = (s: GameState) => run({ ...s, timer: { ...s.timer, endsAt: Date.now() - 1 } }, { type: 'TIME_UP', token: s.timer.token });

describe('question bank', () => {
  it('has at least 300 questions with unique ids and valid shape', () => {
    expect(BUILTIN_QUESTIONS.length).toBeGreaterThanOrEqual(300);
    expect(new Set(BUILTIN_QUESTIONS.map((q) => q.id)).size).toBe(BUILTIN_QUESTIONS.length);
    for (const q of BUILTIN_QUESTIONS) {
      expect(q.explanation, q.id).toBeTruthy();
      expect(q.source.url, q.id).toMatch(/^https:\/\//);
      if (q.type === 'mcq') {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size, q.id).toBe(4);
        expect(q.options).toContain(q.answer);
      }
      if (q.type === 'auction') expect(q.answers.length, q.id).toBeGreaterThanOrEqual(3);
      if (q.type === 'career') expect(q.clues.length, q.id).toBeGreaterThanOrEqual(5);
    }
  });
  it('has no duplicate question texts', () => {
    const texts = BUILTIN_QUESTIONS.map((q) => (q.type === 'career' ? q.answer : q.text));
    expect(new Set(texts).size).toBe(texts.length);
  });
});

describe('arabic answer matching', () => {
  it('normalises hamza, ta marbuta and the definite article', () => {
    expect(norm('الأرجنتين')).toBe(norm('ارجنتين'));
    expect(matches('ريال مدريد', ['ريال مدريد'])).toBe(true);
    expect(matches('المانيا', ['ألمانيا'])).toBe(true);
    expect(matches('برازيل', ['البرازيل'])).toBe(true);
    expect(matches('فرنسا', ['إسبانيا'])).toBe(false);
  });
  it('finds aliases', () => {
    const q = getQuestion('auc-1') as AuctionQuestion;
    expect(q.answers[findAnswer('ألمانيا الغربية', q.answers)][0]).toBe('ألمانيا');
  });
});

describe('round 1 – MCQ', () => {
  it('scores a correct answer once and ignores double answers', () => {
    let s = run(two(['mcq']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SHOW_QUESTION' });
    expect(s.timer.running).toBe(true);
    const c = s.current as McqState;
    const q = getQuestion(c.qid) as McqQuestion;
    const idx = c.options.indexOf(q.answer);
    s = run(s, { type: 'MCQ_SELECT', index: idx });
    expect(s.teams[c.team].score).toBe(q.points);
    s = run(s, { type: 'MCQ_SELECT', index: idx }, { type: 'MCQ_SELECT', index: (idx + 1) % 4 });
    expect(s.teams[c.team].score).toBe(q.points);
  });
  it('passes the question to the other team on a wrong answer, then counts round', () => {
    let s = run(two(['mcq']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SHOW_QUESTION' });
    const c = s.current as McqState;
    const q = getQuestion(c.qid) as McqQuestion;
    const wrong = c.options.findIndex((o) => o !== q.answer);
    s = run(s, { type: 'MCQ_SELECT', index: wrong });
    const c2 = s.current as McqState;
    expect(c2.status).toBe('open');
    expect(c2.team).not.toBe(c.team);
    s = expire(s);
    expect((s.current as McqState).status).toBe('timeup');
    // 2 per team => 4 questions, then round end
    for (let i = 0; i < 3; i++) s = run(s, { type: 'NEXT_QUESTION' }, { type: 'SHOW_QUESTION' }, { type: 'MCQ_REVEAL' });
    expect(s.asked).toBe(4);
    s = run(s, { type: 'NEXT_QUESTION' });
    expect(s.stage).toBe('roundEnd');
    expect(new Set(s.usedIds).size).toBe(4);
  });
  it('blocks answers while paused and resumes the timer', () => {
    let s = run(two(['mcq']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SHOW_QUESTION' }, { type: 'PAUSE' });
    expect(s.timer.running).toBe(false);
    s = run(s, { type: 'MCQ_SELECT', index: 0 });
    expect((s.current as McqState).status).toBe('open');
    s = run(s, { type: 'RESUME' });
    expect(s.timer.running).toBe(true);
  });
});

describe('round 2 – auction', () => {
  const start = () => run(two(['auction']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SKIP_QUESTION', qid: 'auc-1' }, { type: 'SHOW_QUESTION' });
  it('bidding, winning bid, duplicate prevention and success', () => {
    let s = start();
    const b = s.current?.kind === 'auction' ? s.current.bidder : 0;
    s = run(s, { type: 'AUCTION_BID', team: b, amount: 3 }, { type: 'AUCTION_BID', team: 1 - b, amount: 2 }); // invalid lower bid
    expect(s.current?.kind === 'auction' && s.current.highBid).toBe(3);
    s = run(s, { type: 'AUCTION_BID', team: 1 - b, amount: 4 }, { type: 'AUCTION_PASS', team: b });
    expect(s.current?.kind === 'auction' && s.current.phase).toBe('answering');
    s = run(s, { type: 'AUCTION_ANSWER', index: 0 }, { type: 'AUCTION_ANSWER', index: 0 }, { type: 'AUCTION_ANSWER', index: 1 }, { type: 'AUCTION_ANSWER', index: 2 });
    expect(s.current?.kind === 'auction' && s.current.given).toHaveLength(3);
    s = run(s, { type: 'AUCTION_ANSWER', index: 3 });
    expect(s.current?.kind === 'auction' && s.current.result).toBe('success');
    expect(s.teams[1 - b].score).toBe(4 * DEFAULT_SETTINGS.auctionPointsPerAnswer);
  });
  it('fails on time up and deducts the penalty', () => {
    let s = start();
    const b = s.current?.kind === 'auction' ? s.current.bidder : 0;
    s = run(s, { type: 'AUCTION_BID', team: b, amount: 5 }, { type: 'AUCTION_PASS', team: 1 - b }, { type: 'AUCTION_ANSWER', index: 0 });
    s = expire(s);
    expect(s.current?.kind === 'auction' && s.current.result).toBe('fail');
    expect(s.teams[b].score).toBe(-DEFAULT_SETTINGS.auctionPenalty);
  });
});

describe('round 3 – bell', () => {
  it('first buzz wins and locks the other buzzer; wrong passes the chance', () => {
    let s = run(two(['bell']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SHOW_QUESTION' });
    s = run(s, { type: 'BUZZ', team: 1, at: Date.now() }, { type: 'BUZZ', team: 0, at: Date.now() });
    expect(s.current?.kind === 'bell' && s.current.buzzedTeam).toBe(1);
    s = run(s, { type: 'BELL_JUDGE', correct: false });
    expect(s.teams[1].score).toBe(-DEFAULT_SETTINGS.bellPenalty);
    expect(s.current?.kind === 'bell' && s.current.buzzedTeam).toBe(0);
    s = run(s, { type: 'BELL_JUDGE', correct: true }, { type: 'BELL_JUDGE', correct: true });
    expect(s.teams[0].score).toBe(DEFAULT_SETTINGS.bellPoints);
  });
});

describe('round 4 – career', () => {
  it('points decrease with every clue', () => {
    let s = run(two(['career']), { type: 'GOTO_ROUND', index: 0 }, { type: 'START_ROUND' }, { type: 'SHOW_QUESTION' });
    const q = getQuestion(s.current!.qid) as CareerQuestion;
    expect(q.type).toBe('career');
    s = run(s, { type: 'CAREER_NEXT_CLUE' });
    s = expire(s); // timer → next clue (3)
    expect(s.current?.kind === 'career' && s.current.cluesShown).toBe(3);
    s = run(s, { type: 'BUZZ', team: 0, at: Date.now() }, { type: 'CAREER_JUDGE', correct: false });
    s = run(s, { type: 'BUZZ', team: 0, at: Date.now() }); // locked for this clue
    expect(s.current?.kind === 'career' && s.current.phase).toBe('guessing');
    s = run(s, { type: 'BUZZ', team: 1, at: Date.now() }, { type: 'CAREER_JUDGE', correct: true });
    expect(s.teams[1].score).toBe(DEFAULT_SETTINGS.careerMaxPoints - 2 * DEFAULT_SETTINGS.careerStep);
  });
});

describe('full show', () => {
  it('runs through all four rounds to a winner', () => {
    let s = two();
    s = run(s, { type: 'GOTO_ROUND', index: 0 });
    let guard = 0;
    while (s.stage !== 'final' && guard++ < 200) {
      if (s.stage === 'roundIntro') s = run(s, { type: 'START_ROUND' });
      else if (s.stage === 'roundEnd') s = run(s, { type: 'NEXT_ROUND' });
      else if (s.stage === 'playing') {
        const c = s.current!;
        s = run(s, { type: 'SHOW_QUESTION' });
        if (c.kind === 'mcq') s = run(s, { type: 'MCQ_REVEAL' });
        if (c.kind === 'auction') s = run(s, { type: 'AUCTION_BID', team: s.activeTeam, amount: 1 }, { type: 'AUCTION_PASS', team: 1 - s.activeTeam }, { type: 'AUCTION_ANSWER', index: 0 });
        if (c.kind === 'bell') s = run(s, { type: 'BUZZ', team: 0, at: Date.now() }, { type: 'BELL_JUDGE', correct: true });
        if (c.kind === 'career') s = run(s, { type: 'CAREER_JUDGE', correct: true, team: 1 });
        s = run(s, { type: 'NEXT_QUESTION' });
      }
    }
    expect(s.stage).toBe('final');
    s = run(s, { type: 'REVEAL_WINNER' });
    expect(s.finished).toBe(true);
    expect(s.teams[0].score).toBe(2 * DEFAULT_SETTINGS.bellPoints);
    expect(s.teams[1].score).toBeGreaterThan(0);
  });
});
