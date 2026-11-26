import { storage } from '../lib/storage';
import type { GameState, Match } from '../types';

export function buildBracket(n: number, order: number[]): Match[][] {
  const rounds: Match[][] = [];
  const first: Match[] = [];
  for (let i = 0; i < n; i += 2) first.push({ a: order[i], b: order[i + 1], winner: null });
  rounds.push(first);
  let size = first.length;
  while (size > 1) {
    size /= 2;
    rounds.push(Array.from({ length: size }, () => ({ a: null, b: null, winner: null })));
  }
  return rounds;
}

export function recordMatchResult(game: GameState, winnerIdx: number) {
  if (!game.tournamentId || !game.matchRef) return;
  const t = storage.loadTournament(game.tournamentId);
  if (!t) return;
  const { round, index } = game.matchRef;
  const m = t.rounds[round]?.[index];
  if (!m || m.a === null || m.b === null) return;
  const w = winnerIdx === 0 ? m.a : m.b;
  const rounds = t.rounds.map((r) => r.map((x) => ({ ...x })));
  rounds[round][index] = { ...m, winner: w, gameId: game.id, scoreA: game.teams[0].score, scoreB: game.teams[1].score };
  let champion = t.champion;
  if (round + 1 < rounds.length) {
    const next = rounds[round + 1][Math.floor(index / 2)];
    if (index % 2 === 0) next.a = w;
    else next.b = w;
  } else champion = w;
  storage.saveTournament({ ...t, rounds, champion, usedIds: [...new Set([...t.usedIds, ...game.usedIds])] });
}

