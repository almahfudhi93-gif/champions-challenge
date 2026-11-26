import { useEffect, useState } from 'react';
import { Logo, StageBackground } from '../components/common';
import { Stage } from '../components/Stage';
import { useDisplayGame } from '../game/sync';
import { audio } from '../lib/sound';
import { buzzKeyTeam } from './Host';
import { useWakeLock } from '../lib/pwa';

/** Standalone TV / projector screen. Mirrors the host and relays contestant buzzers. */
export function DisplayScreen() {
  const { state, send } = useDisplayGame();
  const [armed, setArmed] = useState(false);
  useWakeLock(true);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      const c = state.current;
      const team = buzzKeyTeam(e.code, state.teams.length);
      if (team !== null && c && (c.kind === 'bell' || c.kind === 'career')) {
        e.preventDefault();
        send({ type: 'BUZZ', team, at: Date.now() });
      }
      if (e.code === 'KeyF') toggleFull();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, send]);

  const arm = () => {
    audio.unlock();
    setArmed(true);
    toggleFull(true);
  };

  return (
    <div className="display-root">
      {state ? (
        <Stage state={state} send={send} display />
      ) : (
        <div className="stage stage-display">
          <StageBackground />
          <div className="overlay lobby">
            <Logo size="xl" animated />
            <div className="overlay-sub">بانتظار بدء مسابقة من لوحة التحكم…</div>
          </div>
        </div>
      )}
      {!armed && (
        <button className="arm-overlay" onClick={arm}>
          <span>📺 اضغط لتفعيل الصوت وملء الشاشة</span>
          <small>يمكنك الضغط على F لاحقاً للتبديل بين ملء الشاشة</small>
        </button>
      )}
    </div>
  );
}

function toggleFull(force?: boolean) {
  try {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (!force) document.exitFullscreen?.();
  } catch {
    /* not supported */
  }
}
