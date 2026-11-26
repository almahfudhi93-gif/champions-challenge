import type { GameState, Question, Tournament } from '../types';

const K = {
  games: 'cc.games.index',
  game: (id: string) => `cc.game.${id}`,
  tournaments: 'cc.tournaments',
  custom: 'cc.bank.custom',
  hidden: 'cc.bank.hidden',
  prefs: 'cc.prefs',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export class StorageFullError extends Error {}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (e instanceof DOMException && /quota/i.test(e.name + e.message)) throw new StorageFullError('مساحة التخزين ممتلئة');
    // storage disabled (private mode) — keep the app usable in memory
  }
}

export interface GameSummary {
  id: string;
  name: string;
  updatedAt: number;
  teams: string[];
  scores: number[];
  finished: boolean;
  mode: GameState['mode'];
  tournamentId?: string;
}

export const storage = {
  listGames: () => read<GameSummary[]>(K.games, []).sort((a, b) => b.updatedAt - a.updatedAt),
  loadGame: (id: string) => read<GameState | null>(K.game(id), null),
  saveGame(g: GameState) {
    write(K.game(g.id), g);
    const list = read<GameSummary[]>(K.games, []).filter((x) => x.id !== g.id);
    list.push({
      id: g.id,
      name: g.name,
      updatedAt: g.updatedAt,
      teams: g.teams.map((t) => t.name),
      scores: g.teams.map((t) => t.score),
      finished: g.finished,
      mode: g.mode,
      tournamentId: g.tournamentId,
    });
    write(K.games, list);
  },
  deleteGame(id: string) {
    try {
      localStorage.removeItem(K.game(id));
    } catch {
      /* ignore */
    }
    write(K.games, read<GameSummary[]>(K.games, []).filter((x) => x.id !== id));
  },
  listTournaments: () => read<Tournament[]>(K.tournaments, []).sort((a, b) => b.createdAt - a.createdAt),
  loadTournament: (id: string) => read<Tournament[]>(K.tournaments, []).find((t) => t.id === id) ?? null,
  saveTournament(t: Tournament) {
    const list = read<Tournament[]>(K.tournaments, []).filter((x) => x.id !== t.id);
    list.push(t);
    write(K.tournaments, list);
  },
  deleteTournament(id: string) {
    write(K.tournaments, read<Tournament[]>(K.tournaments, []).filter((x) => x.id !== id));
  },
  customQuestions: () => read<Question[]>(K.custom, []),
  saveCustomQuestions: (qs: Question[]) => write(K.custom, qs),
  hiddenIds: () => read<string[]>(K.hidden, []),
  saveHiddenIds: (ids: string[]) => write(K.hidden, ids),
  prefs: () => read<{ muted?: boolean; volume?: number; introSeen?: boolean }>(K.prefs, {}),
  savePrefs: (p: { muted?: boolean; volume?: number; introSeen?: boolean }) => write(K.prefs, { ...storage.prefs(), ...p }),
};
