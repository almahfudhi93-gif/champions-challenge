import { useEffect, useRef, useState } from 'react';
import type { Team } from '../types';
import { remainingMs } from '../game/engine';
import type { TimerState } from '../types';

export function Logo({ size = 'md', animated = false }: { size?: 'sm' | 'md' | 'lg' | 'xl'; animated?: boolean }) {
  return (
    <div className={`logo logo-${size} ${animated ? 'logo-anim' : ''}`}>
      <svg className="logo-cup" viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="gold" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff3b0" />
            <stop offset=".45" stopColor="#f5c542" />
            <stop offset="1" stopColor="#a87412" />
          </linearGradient>
        </defs>
        <path
          fill="url(#gold)"
          d="M18 8h28v4h10v6c0 8-6 14-13 15a14 14 0 0 1-8 7v6h8l3 8H18l3-8h8v-6a14 14 0 0 1-8-7C14 32 8 26 8 18v-6h10zM12 16v2c0 5 3 9 7 10.5-.6-2-1-4.3-1-6.5v-6zm40 0h-6v6c0 2.2-.4 4.5-1 6.5 4-1.5 7-5.5 7-10.5z"
        />
        <circle cx="32" cy="20" r="6" fill="#05070d" opacity=".55" />
        <path d="M32 15.5l1.4 2.9 3.2.4-2.3 2.2.6 3.1-2.9-1.5-2.9 1.5.6-3.1-2.3-2.2 3.2-.4z" fill="#fff3b0" />
      </svg>
      <div className="logo-text">
        <div className="logo-ar">تحدي الأبطال</div>
        <div className="logo-en">ULTIMATE FOOTBALL CHALLENGE</div>
      </div>
    </div>
  );
}

export function StageBackground() {
  return (
    <div className="bg" aria-hidden>
      <div className="bg-grid" />
      <div className="beam beam-1" />
      <div className="beam beam-2" />
      <div className="beam beam-3" />
      <div className="bg-glow" />
      <div className="bg-pitch" />
    </div>
  );
}

export function TeamLogo({ team, size = 48 }: { team: Pick<Team, 'name' | 'logo' | 'color'>; size?: number | string }) {
  const s = typeof size === 'number' ? `${size}px` : size;
  if (team.logo) return <img className="team-logo" src={team.logo} alt="" style={{ width: s, height: s, borderColor: team.color }} />;
  const words = team.name.trim().split(/\s+/).map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w));
  const initials = words[0]?.[0] ?? '';
  return (
    <div
      className="team-logo team-logo-gen"
      style={{ width: s, height: s, fontSize: `calc(${s} * 0.5)`, background: `radial-gradient(circle at 30% 30%, ${team.color}, #0b1020 75%)`, borderColor: team.color }}
    >
      <span>{initials || '؟'}</span>
    </div>
  );
}

/** Counts smoothly to the target value. */
export function AnimatedNumber({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(a + (value - a) * e));
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, duration]);
  return <>{shown}</>;
}

export function useNow(active: boolean, interval = 100) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const h = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(h);
  }, [active, interval]);
  return now;
}

export function TimerRing({ timer, label }: { timer: TimerState; label?: string }) {
  const now = useNow(timer.running);
  const ms = remainingMs(timer, now);
  const total = Math.max(1, timer.duration * 1000);
  const frac = Math.max(0, Math.min(1, ms / total));
  const sec = Math.ceil(ms / 1000);
  const urgent = timer.duration > 0 && sec <= 5;
  const R = 44;
  const C = 2 * Math.PI * R;
  if (!timer.duration) return null;
  return (
    <div className={`timer ${urgent ? 'urgent' : ''} ${timer.running ? 'running' : 'stopped'} ${timer.expired ? 'expired' : ''}`}>
      <svg viewBox="0 0 100 100">
        <circle className="timer-track" cx="50" cy="50" r={R} />
        <circle className="timer-bar" cx="50" cy="50" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
      </svg>
      <div className="timer-num">{timer.expired ? '0' : sec}</div>
      {label && <div className="timer-label">{label}</div>}
    </div>
  );
}

export function Confetti({ active, burstKey }: { active: boolean; burstKey?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!active) return;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const colors = ['#f5c542', '#fff3b0', '#1ea7ff', '#00e0ff', '#ffffff', '#ff4d6d', '#2ee59d'];
    type P = { x: number; y: number; vx: number; vy: number; r: number; c: string; a: number; va: number; s: number };
    let parts: P[] = [];
    const resize = () => {
      cv.width = cv.clientWidth * devicePixelRatio;
      cv.height = cv.clientHeight * devicePixelRatio;
    };
    resize();
    const spawn = (n: number, fromSides: boolean) => {
      for (let i = 0; i < n; i++) {
        const left = Math.random() < 0.5;
        parts.push({
          x: fromSides ? (left ? 0 : cv.width) : Math.random() * cv.width,
          y: fromSides ? cv.height * 0.8 : -20,
          vx: fromSides ? (left ? 1 : -1) * (6 + Math.random() * 10) * devicePixelRatio : (Math.random() - 0.5) * 3,
          vy: fromSides ? -(12 + Math.random() * 12) * devicePixelRatio : 2 + Math.random() * 3,
          r: (5 + Math.random() * 7) * devicePixelRatio,
          c: colors[(Math.random() * colors.length) | 0],
          a: Math.random() * Math.PI,
          va: (Math.random() - 0.5) * 0.3,
          s: Math.random() < 0.3 ? 1 : 0,
        });
      }
    };
    spawn(220, true);
    let raf = 0;
    let frames = 0;
    const loop = () => {
      frames++;
      if (frames % 12 === 0 && frames < 60 * 7) spawn(14, false);
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter((p) => p.y < cv.height + 40);
      for (const p of parts) {
        p.vy += 0.25 * devicePixelRatio;
        p.vx *= 0.99;
        p.vy = Math.min(p.vy, 7 * devicePixelRatio);
        p.x += p.vx;
        p.y += p.vy;
        p.a += p.va;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillStyle = p.c;
        if (p.s) {
          ctx.beginPath();
          ctx.arc(0, 0, p.r / 2, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore();
      }
      if (parts.length || frames < 60 * 7) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [active, burstKey]);
  return active ? <canvas ref={ref} className="confetti" /> : null;
}

/** Stylised player card used when no real photo exists. */
export function PlayerAvatar({ name, flag, image, revealed }: { name: string; flag: string; image?: string; revealed: boolean }) {
  return (
    <div className={`player-card ${revealed ? 'revealed' : ''}`}>
      <div className="player-card-inner">
        <div className="player-face player-front">
          <svg viewBox="0 0 100 120" className="silhouette" aria-hidden>
            <circle cx="50" cy="38" r="20" />
            <path d="M12 118c2-28 18-42 38-42s36 14 38 42z" />
          </svg>
          <div className="player-q">؟</div>
        </div>
        <div className="player-face player-back">
          {image ? (
            <img src={image} alt={name} />
          ) : (
            <div className="player-gen">
              <svg viewBox="0 0 100 120" className="silhouette gold" aria-hidden>
                <circle cx="50" cy="38" r="20" />
                <path d="M12 118c2-28 18-42 38-42s36 14 38 42z" />
              </svg>
            </div>
          )}
          <div className="player-name">
            <span className="flag">{flag}</span> {name}
          </div>
        </div>
      </div>
    </div>
  );
}

export const ORDINAL = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'];
export const LETTERS = ['أ', 'ب', 'ج', 'د'];

/** Two-step delete button (browser confirm() dialogs are blocked in some embeds). */
export function ConfirmButton({ onConfirm, label = '🗑', confirmLabel = 'تأكيد الحذف؟' }: { onConfirm: () => void; label?: string; confirmLabel?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const h = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(h);
  }, [armed]);
  return (
    <button
      className={`btn sm ${armed ? 'danger' : 'ghost'}`}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
