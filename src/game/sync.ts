import { useCallback, useEffect, useRef, useState } from 'react';
import { play } from '../lib/sound';
import { storage, StorageFullError } from '../lib/storage';
import type { GameState } from '../types';
import { reduce, remainingMs, type Action } from './engine';

type Msg =
  | { t: 'state'; state: GameState }
  | { t: 'hello' }
  | { t: 'ping' }
  | { t: 'action'; action: Action }
  | { t: 'closed'; id: string };

const CHANNEL = 'champions-challenge-sync';
const ACTIVE_KEY = 'cc.active';

function openChannel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  } catch {
    return null;
  }
}

/** Plays queued sound effects whenever `sfx.n` changes, plus countdown ticks. */
function useSoundEffects(state: GameState | null, enabled: () => boolean) {
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!state) return;
    if (last.current === null) {
      last.current = state.sfx.n; // don't replay the backlog on mount
      return;
    }
    if (state.sfx.n !== last.current) {
      last.current = state.sfx.n;
      if (enabled()) state.sfx.names.forEach((n, i) => setTimeout(() => play(n), i * 120));
    }
  }, [state?.sfx.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // ticking during the last seconds
  const tickRef = useRef<number>(-1);
  useEffect(() => {
    if (!state?.timer.running) return;
    const id = setInterval(() => {
      const sec = Math.ceil(remainingMs(state.timer) / 1000);
      if (sec !== tickRef.current) {
        tickRef.current = sec;
        if (enabled() && sec > 0 && sec <= 5) play(sec <= 3 ? 'tickUrgent' : 'tick');
      }
    }, 100);
    return () => clearInterval(id);
  }, [state?.timer.running, state?.timer.endsAt, state?.timer.token]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The host owns the authoritative game state, saves it, and broadcasts it to display screens. */
export function useHostGame(id: string) {
  const [state, setState] = useState<GameState | null>(() => storage.loadGame(id));
  const [saveError, setSaveError] = useState<string | null>(null);
  const chan = useRef<BroadcastChannel | null>(null);
  const lastDisplayPing = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  const dispatch = useCallback((a: Action) => setState((s) => (s ? reduce(s, a) : s)), []);

  useEffect(() => {
    const ch = openChannel();
    chan.current = ch;
    if (!ch) return;
    ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t === 'hello' || m.t === 'ping') {
        lastDisplayPing.current = Date.now();
        if (m.t === 'hello' && stateRef.current) ch.postMessage({ t: 'state', state: stateRef.current } satisfies Msg);
      } else if (m.t === 'action') {
        // displays may only send contestant actions
        if (['BUZZ', 'MCQ_SELECT'].includes(m.action.type)) dispatch(m.action);
      }
    };
    return () => {
      ch.close();
      chan.current = null;
    };
  }, [dispatch]);

  // persist + broadcast
  useEffect(() => {
    if (!state) return;
    try {
      storage.saveGame(state);
      setSaveError(null);
    } catch (e) {
      if (e instanceof StorageFullError) setSaveError(e.message);
    }
    try {
      localStorage.setItem(ACTIVE_KEY, state.id);
    } catch {
      /* ignore */
    }
    chan.current?.postMessage({ t: 'state', state } satisfies Msg);
  }, [state]);

  // authoritative timer expiry
  useEffect(() => {
    const t = state?.timer;
    if (!t?.running || !t.endsAt) return;
    const ms = Math.max(0, t.endsAt - Date.now());
    const h = setTimeout(() => dispatch({ type: 'TIME_UP', token: t.token }), ms + 30);
    return () => clearTimeout(h);
  }, [state?.timer.running, state?.timer.endsAt, state?.timer.token, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayConnected = () => Date.now() - lastDisplayPing.current < 3500;
  const [hasDisplay, setHasDisplay] = useState(false);
  useEffect(() => {
    const h = setInterval(() => setHasDisplay(displayConnected()), 1000);
    return () => clearInterval(h);
  }, []);

  // the host only plays sounds itself when no display screen is connected
  useSoundEffects(state, () => !displayConnected());

  return { state, dispatch, hasDisplay, saveError };
}

/** Read-only mirror used by the TV / projector screen. */
export function useDisplayGame() {
  const [state, setState] = useState<GameState | null>(() => {
    try {
      const id = localStorage.getItem(ACTIVE_KEY);
      return id ? storage.loadGame(id) : null;
    } catch {
      return null;
    }
  });
  const chan = useRef<BroadcastChannel | null>(null);
  const [connected, setConnected] = useState(false);
  const lastMsg = useRef(0);

  useEffect(() => {
    const ch = openChannel();
    chan.current = ch;
    if (!ch) return;
    ch.onmessage = (e: MessageEvent<Msg>) => {
      if (e.data.t === 'state') {
        lastMsg.current = Date.now();
        setState(e.data.state);
      }
    };
    ch.postMessage({ t: 'hello' } satisfies Msg);
    const ping = setInterval(() => {
      ch.postMessage({ t: 'ping' } satisfies Msg);
      setConnected(Date.now() - lastMsg.current < 60_000);
    }, 1500);
    // fallback for browsers without BroadcastChannel delivery: storage events
    const onStorage = (ev: StorageEvent) => {
      if (ev.key?.startsWith('cc.game.') && ev.newValue) {
        try {
          const g = JSON.parse(ev.newValue) as GameState;
          setState((s) => (!s || s.id === g.id || localStorage.getItem(ACTIVE_KEY) === g.id ? g : s));
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(ping);
      window.removeEventListener('storage', onStorage);
      ch.close();
    };
  }, []);

  const send = useCallback((action: Action) => chan.current?.postMessage({ t: 'action', action } satisfies Msg), []);

  useSoundEffects(state, () => true);
  return { state, send, connected };
}
