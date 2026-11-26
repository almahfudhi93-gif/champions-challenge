import { BUILTIN_QUESTIONS } from '../data';
import type { Question, QuestionType, Settings } from '../types';
import { storage } from './storage';
import { shuffle } from './util';

/** Full question bank: built-ins, overridden/extended by custom questions, minus hidden ones. */
export function getBank(): Question[] {
  const custom = storage.customQuestions();
  const hidden = new Set(storage.hiddenIds());
  const byId = new Map<string, Question>();
  for (const q of BUILTIN_QUESTIONS) byId.set(q.id, q);
  for (const q of custom) byId.set(q.id, { ...q, custom: true });
  return [...byId.values()].filter((q) => !hidden.has(q.id));
}

let cache: { at: number; map: Map<string, Question> } | null = null;
export function getQuestion(id: string): Question | undefined {
  if (!cache || Date.now() - cache.at > 1500) cache = { at: Date.now(), map: new Map(getBank().map((q) => [q.id, q])) };
  return cache.map.get(id);
}
export function invalidateBank() {
  cache = null;
}

export function eligible(type: QuestionType, settings: Settings, exclude: Set<string>): Question[] {
  const bank = getBank().filter((q) => q.type === type && !exclude.has(q.id));
  const strict = bank.filter(
    (q) => settings.difficulties.includes(q.difficulty) && (type === 'career' || settings.categories.includes(q.category))
  );
  // If the filters are too narrow, gracefully fall back to the whole unused pool for this round type.
  return strict.length ? strict : bank;
}

export function pickRandom(type: QuestionType, settings: Settings, exclude: Set<string>): Question | null {
  const pool = eligible(type, settings, exclude);
  return pool.length ? shuffle(pool)[0] : null;
}

export function countByType(): Record<QuestionType, number> {
  const r = { mcq: 0, auction: 0, bell: 0, career: 0 } as Record<QuestionType, number>;
  for (const q of getBank()) r[q.type]++;
  return r;
}
