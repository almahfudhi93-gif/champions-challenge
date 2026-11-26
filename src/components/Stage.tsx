import { useEffect, useState } from 'react';
import { CATEGORIES, DIFFICULTY, ROUNDS } from '../data/meta';
import { careerValue, currentQuestion, ranking, roundKey, roundTotal, winners, type Action } from '../game/engine';
import type { AuctionQuestion, AuctionState, BellQuestion, BellState, CareerQuestion, CareerState, GameState, McqQuestion, McqState, Question } from '../types';
import { AnimatedNumber, Confetti, LETTERS, Logo, ORDINAL, PlayerAvatar, StageBackground, TeamLogo, TimerRing } from './common';

type Send = (a: Action) => void;

export function Stage({ state, send, display = false }: { state: GameState; send?: Send; display?: boolean }) {
  const key = roundKey(state);
  return (
    <div className={`stage ${display ? 'stage-display' : ''}`}>
      <StageBackground />
      <header className="stage-top">
        <Logo size="sm" />
        {key && state.stage !== 'final' && state.stage !== 'lobby' && (
          <div className="round-badge">
            <span className="rb-icon">{ROUNDS[key].icon}</span>
            <span>الجولة {ORDINAL[state.roundIndex]}: {ROUNDS[key].title}</span>
          </div>
        )}
        {state.stage === 'playing' && <div className="q-counter">سؤال {Math.max(1, state.asked)} / {roundTotal(state)}</div>}
      </header>
      <Scoreboard state={state} />
      <main className="stage-main">
        {state.stage === 'playing' && state.current && <RoundView state={state} send={send} />}
        {state.stage === 'playing' && !state.current && <div className="stage-msg">بانتظار السؤال…</div>}
      </main>
      <FxLayer state={state} />
      {state.stage === 'lobby' && <LobbyOverlay state={state} />}
      {state.stage === 'roundIntro' && <RoundIntroOverlay state={state} />}
      {state.stage === 'roundEnd' && <StandingsOverlay state={state} />}
      {state.stage === 'final' && <FinalOverlay state={state} />}
      {state.paused && (
        <div className="overlay pause-overlay">
          <div className="pause-icon">⏸</div>
          <div className="overlay-title">استراحة قصيرة</div>
          <div className="overlay-sub">ستُستأنف المسابقة بعد قليل</div>
        </div>
      )}
    </div>
  );
}

function Scoreboard({ state }: { state: GameState }) {
  const playing = state.stage === 'playing';
  return (
    <div className={`scoreboard n${state.teams.length}`}>
      {state.teams.map((t, i) => {
        const f = state.fx && state.fx.team === i && state.fx.delta ? state.fx : null;
        return (
          <div key={t.id} className={`team-card ${playing && state.activeTeam === i ? 'active' : ''}`} style={{ ['--tc' as string]: t.color }}>
            <TeamLogo team={t} size="2.6em" />
            <div className="team-info">
              <div className="team-name">{t.name}</div>
              {t.members && <div className="team-members">{t.members}</div>}
            </div>
            <div className="team-score">
              <AnimatedNumber value={t.score} />
            </div>
            {f && (
              <div key={f.n} className={`delta ${f.delta! > 0 ? 'up' : 'down'}`}>
                {f.delta! > 0 ? '+' : ''}
                {f.delta}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FxLayer({ state }: { state: GameState }) {
  const f = state.fx;
  const [vis, setVis] = useState<number | null>(null);
  useEffect(() => {
    if (!f) return;
    setVis(f.n);
    const h = setTimeout(() => setVis(null), f.kind === 'buzz' ? 1600 : 1300);
    return () => clearTimeout(h);
  }, [f?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f || vis !== f.n) return null;
  const team = f.team !== undefined ? state.teams[f.team] : undefined;
  const label =
    f.kind === 'correct' ? 'إجابة صحيحة!' : f.kind === 'wrong' ? 'إجابة خاطئة' : f.kind === 'timeup' ? 'انتهى الوقت!' : f.kind === 'buzz' ? 'الأسرع!' : '';
  if (f.kind === 'points' && !f.text) return null;
  return (
    <div key={f.n} className={`fx fx-${f.kind}`} style={{ ['--tc' as string]: team?.color ?? '#f5c542' }}>
      <div className="fx-flash" />
      <div className="fx-card">
        {label && <div className="fx-label">{label}</div>}
        {f.kind === 'buzz' && team && <div className="fx-team">{team.name}</div>}
        {f.text && f.kind !== 'buzz' && <div className="fx-text">{f.text}</div>}
      </div>
    </div>
  );
}

function RoundView({ state, send }: { state: GameState; send?: Send }) {
  const c = state.current!;
  const q = currentQuestion(state);
  if (!q) return <div className="stage-msg">السؤال غير موجود في البنك</div>;
  if (!c.shown) return <HiddenQuestion q={q} state={state} />;
  switch (c.kind) {
    case 'mcq':
      return <McqView state={state} c={c} q={q as McqQuestion} send={send} />;
    case 'auction':
      return <AuctionView state={state} c={c} q={q as AuctionQuestion} />;
    case 'bell':
      return <BellView state={state} c={c} q={q as BellQuestion} send={send} />;
    case 'career':
      return <CareerView state={state} c={c} q={q as CareerQuestion} send={send} />;
  }
}

function HiddenQuestion({ q, state }: { q: Question; state: GameState }) {
  const key = roundKey(state)!;
  return (
    <div className="hidden-q">
      <div className="hidden-q-icon">{ROUNDS[key].icon}</div>
      <div className="hidden-q-title">استعدوا للسؤال…</div>
      <div className="chips">
        {q.type !== 'career' && <span className="chip">{CATEGORIES[q.category]}</span>}
        <span className={`chip diff-${q.difficulty}`}>{DIFFICULTY[q.difficulty]}</span>
        {q.type === 'mcq' && <span className="chip gold">{q.points} نقطة</span>}
      </div>
      {state.teams.length > 1 && (key === 'mcq' || key === 'auction') && (
        <div className="turn-banner" style={{ ['--tc' as string]: state.teams[state.activeTeam].color }}>
          {key === 'mcq' ? 'السؤال لـ' : 'يبدأ المزايدة'}: <b>{state.teams[state.activeTeam].name}</b>
        </div>
      )}
    </div>
  );
}

function QuestionText({ text, sub }: { text: string; sub?: React.ReactNode }) {
  return (
    <div className="q-card">
      <div className="q-sweep" />
      <div className={`q-text ${text.length > 55 ? 'long' : ''}`}>{text}</div>
      {sub && <div className="q-sub">{sub}</div>}
    </div>
  );
}

function McqView({ state, c, q, send }: { state: GameState; c: McqState; q: McqQuestion; send?: Send }) {
  const done = c.status !== 'open';
  const team = state.teams[c.team];
  return (
    <div className="round-mcq">
      <div className="q-row">
        <QuestionText
          text={q.text}
          sub={
            <>
              <span className="chip">{CATEGORIES[q.category]}</span>
              <span className={`chip diff-${q.difficulty}`}>{DIFFICULTY[q.difficulty]}</span>
              <span className="chip gold">{q.points} نقطة</span>
            </>
          }
        />
        <TimerRing timer={state.timer} />
      </div>
      {state.teams.length > 1 && !done && (
        <div className="turn-banner" style={{ ['--tc' as string]: team.color }}>
          الإجابة الآن لـ <b>{team.name}</b>
        </div>
      )}
      <div className="options">
        {c.options.map((o, i) => {
          const isAns = o === q.answer;
          const cls = [
            'option',
            c.eliminated.includes(i) ? 'eliminated' : '',
            done && isAns ? 'correct' : '',
            done && c.selected === i && !isAns ? 'wrong' : '',
            done && !isAns && c.selected !== i ? 'dim' : '',
          ].join(' ');
          return (
            <button
              key={i}
              className={cls}
              style={{ animationDelay: `${i * 90}ms` }}
              disabled={done || c.eliminated.includes(i) || !send || state.paused}
              onClick={() => send?.({ type: 'MCQ_SELECT', index: i })}
            >
              <span className="opt-letter">{LETTERS[i]}</span>
              <span className="opt-text">{o}</span>
            </button>
          );
        })}
      </div>
      {done && (
        <div className="explain">
          <b>✔ {q.answer}</b> — {q.explanation}
        </div>
      )}
    </div>
  );
}

function AuctionView({ state, c, q }: { state: GameState; c: AuctionState; q: AuctionQuestion }) {
  const total = q.answers.length;
  return (
    <div className="round-auction">
      <div className="q-row">
        <QuestionText text={q.text} sub={<span className="chip gold">عدد الإجابات الممكنة: {total}</span>} />
        {c.phase === 'answering' && <TimerRing timer={state.timer} />}
      </div>
      {c.phase === 'bidding' && (
        <div className={`bids n${state.teams.length}`}>
          {state.teams.map((t, i) => (
            <div
              key={t.id}
              className={`bid-card ${c.bidder === i ? 'turn' : ''} ${c.passed[i] ? 'passed' : ''} ${c.highTeam === i ? 'high' : ''}`}
              style={{ ['--tc' as string]: t.color }}
            >
              <div className="bid-team">{t.name}</div>
              <div className="bid-value" key={c.bids[i]}>
                {c.bids[i] || '—'}
              </div>
              <div className="bid-state">{c.passed[i] ? 'انسحب' : c.bidder === i ? 'دوره في المزايدة' : c.highTeam === i ? 'أعلى مزايدة' : ''}</div>
            </div>
          ))}
          <div className="gavel">🔨</div>
        </div>
      )}
      {c.phase !== 'bidding' && c.highTeam !== null && (
        <>
          <div className="turn-banner" style={{ ['--tc' as string]: state.teams[c.highTeam].color }}>
            <b>{state.teams[c.highTeam].name}</b> تعهّد بـ <b>{c.highBid}</b> إجابات — المحقق: <b>{c.given.length}</b>
          </div>
          <div className="slots" style={{ ['--cols' as string]: Math.min(5, Math.max(3, c.highBid)) }}>
            {Array.from({ length: c.highBid }).map((_, i) => (
              <div key={i} className={`slot ${c.given[i] ? 'filled' : ''}`}>
                <span className="slot-n">{i + 1}</span>
                <span className="slot-t">{c.given[i] ?? ''}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {c.phase === 'done' && (
        <div className={`result-banner ${c.result}`}>{c.result === 'success' ? `نجح المزاد! +${c.highBid * state.settings.auctionPointsPerAnswer}` : `فشل المزاد  −${state.settings.auctionPenalty}`}</div>
      )}
      {c.revealAll && (
        <div className="all-answers">
          {q.answers.map((a) => (
            <span key={a[0]} className={`chip ${c.given.includes(a[0]) ? 'gold' : ''}`}>
              {a[0]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Buzzers({ state, locked, buzzed, send, active }: { state: GameState; locked: number[]; buzzed: number | null; send?: Send; active: boolean }) {
  return (
    <div className={`buzzers n${state.teams.length}`}>
      {state.teams.map((t, i) => {
        const isLocked = locked.includes(i) || (buzzed !== null && buzzed !== i);
        return (
          <button
            key={t.id}
            className={`buzzer ${buzzed === i ? 'hit' : ''} ${isLocked ? 'locked' : ''} ${active && !isLocked ? 'armed' : ''}`}
            style={{ ['--tc' as string]: t.color }}
            disabled={!send || !active || isLocked || state.paused}
            onPointerDown={(e) => {
              e.preventDefault();
              send?.({ type: 'BUZZ', team: i, at: Date.now() });
            }}
          >
            <span className="buzzer-cap">{isLocked && buzzed !== i ? '🔒' : '🔔'}</span>
            <span className="buzzer-name">{t.name}</span>
            <span className="buzzer-key">{state.teams.length === 1 ? 'زر L' : i === 0 ? 'زر L' : 'زر A'}</span>
          </button>
        );
      })}
    </div>
  );
}

function BellView({ state, c, q, send }: { state: GameState; c: BellState; q: BellQuestion; send?: Send }) {
  return (
    <div className="round-bell">
      <div className="q-row">
        <QuestionText text={q.text} sub={<span className="chip gold">{state.settings.bellPoints} نقطة</span>} />
        <TimerRing timer={state.timer} label={c.phase === 'buzzed' ? 'وقت الإجابة' : 'اضغط الجرس'} />
      </div>
      {c.phase === 'buzzed' && c.buzzedTeam !== null && (
        <div className="fastest" style={{ ['--tc' as string]: state.teams[c.buzzedTeam].color }}>
          ⚡ الأسرع: <b>{state.teams[c.buzzedTeam].name}</b>
          {c.reactionMs !== null && <span className="rt">{(c.reactionMs / 1000).toFixed(2)} ث</span>}
        </div>
      )}
      <Buzzers state={state} locked={c.lockedTeams} buzzed={c.phase === 'buzzed' ? c.buzzedTeam : null} send={send} active={c.phase === 'waiting'} />
      {c.revealAnswer && (
        <div className={`answer-reveal ${c.phase}`}>
          الإجابة: <b>{q.answer}</b>
          <div className="explain-sm">{q.explanation}</div>
        </div>
      )}
    </div>
  );
}

function CareerView({ state, c, q, send }: { state: GameState; c: CareerState; q: CareerQuestion; send?: Send }) {
  const done = c.phase === 'solved' || c.phase === 'failed';
  return (
    <div className="round-career">
      <div className="career-left">
        <PlayerAvatar name={q.answer} flag={q.flag} image={q.image} revealed={done} />
        {!done && (
          <div className="career-value">
            قيمة الإجابة الآن
            <b>{careerValue(state, c.cluesShown)}</b>
          </div>
        )}
        {c.phase === 'solved' && c.solvedBy !== null && (
          <div className="result-banner success">
            {state.teams[c.solvedBy].name} +{c.awarded}
          </div>
        )}
        {c.phase === 'failed' && <div className="result-banner fail">لم يعرفه أحد</div>}
        {!done && (
          <Buzzers state={state} locked={c.lockedTeams} buzzed={c.phase === 'buzzed' ? c.buzzedTeam : null} send={send} active={c.phase === 'guessing'} />
        )}
      </div>
      <div className="career-right">
        <div className="career-head">
          <div className="career-title">من هو اللاعب؟</div>
          {!done && <TimerRing timer={state.timer} label={c.phase === 'buzzed' ? 'وقت الإجابة' : 'التلميح التالي'} />}
        </div>
        <ol className="clues">
          {q.clues.map((cl, i) => (
            <li key={i} className={i < c.cluesShown || done ? 'shown' : 'hidden'}>
              <span className="clue-n">{i + 1}</span>
              <span className="clue-t">{i < c.cluesShown || done ? cl : '••••••••'}</span>
            </li>
          ))}
        </ol>
        {done && <div className="explain">{q.explanation}</div>}
      </div>
    </div>
  );
}

// ───────────────────────── overlays ─────────────────────────

function LobbyOverlay({ state }: { state: GameState }) {
  return (
    <div className="overlay lobby">
      <Logo size="xl" animated />
      <div className="vs-row">
        {state.teams.map((t, i) => (
          <div key={t.id} className="vs-team" style={{ ['--tc' as string]: t.color, animationDelay: `${0.4 + i * 0.25}s` }}>
            <TeamLogo team={t} size="5em" />
            <div className="vs-name">{t.name}</div>
            {t.members && <div className="vs-members">{t.members}</div>}
          </div>
        )).flatMap((el, i) => (i ? [<div key={'vs' + i} className="vs">VS</div>, el] : [el]))}
      </div>
      <div className="overlay-sub">{state.name}</div>
    </div>
  );
}

function RoundIntroOverlay({ state }: { state: GameState }) {
  const key = roundKey(state)!;
  const r = ROUNDS[key];
  return (
    <div className="overlay round-intro" key={state.roundIndex}>
      <div className="ri-flare" />
      <div className="ri-num">الجولة {ORDINAL[state.roundIndex]}</div>
      <div className="ri-icon">{r.icon}</div>
      <div className="ri-title">{r.title}</div>
      <div className="ri-en">{r.en}</div>
      <div className="ri-desc">{r.desc}</div>
    </div>
  );
}

function StandingsOverlay({ state }: { state: GameState }) {
  const key = roundKey(state);
  const order = ranking(state);
  const rp = key ? state.roundScores[key] ?? state.teams.map(() => 0) : [];
  const max = Math.max(1, ...state.teams.map((t) => Math.abs(t.score)));
  return (
    <div className="overlay standings">
      <div className="overlay-title">ترتيب الفرق بعد الجولة {ORDINAL[state.roundIndex]}</div>
      <div className="stand-list">
        {order.map((i, pos) => {
          const t = state.teams[i];
          return (
            <div key={t.id} className="stand-row" style={{ ['--tc' as string]: t.color, animationDelay: `${pos * 0.2}s` }}>
              <div className="stand-pos">{pos + 1}</div>
              <TeamLogo team={t} size="2.2em" />
              <div className="stand-name">{t.name}</div>
              <div className="stand-bar">
                <div style={{ width: `${(Math.max(0, t.score) / max) * 100}%` }} />
              </div>
              <div className="stand-round">{(rp[i] ?? 0) >= 0 ? '+' : ''}{rp[i] ?? 0}</div>
              <div className="stand-score">
                <AnimatedNumber value={t.score} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FinalOverlay({ state }: { state: GameState }) {
  const w = winners(state);
  const tie = w.length > 1;
  const solo = state.teams.length === 1;
  if (!state.finalRevealed)
    return (
      <div className="overlay final suspense">
        <div className="drum">🥁</div>
        <div className="overlay-title">ومن هو البطل؟</div>
        <div className="suspense-teams">
          {state.teams.map((t) => (
            <div key={t.id} className="suspense-team" style={{ ['--tc' as string]: t.color }}>
              <TeamLogo team={t} size="3em" />
              <div>{t.name}</div>
            </div>
          ))}
        </div>
      </div>
    );
  const team = state.teams[w[0]];
  return (
    <div className="overlay final revealed" style={{ ['--tc' as string]: tie ? '#f5c542' : team.color }}>
      <Confetti active />
      <div className="trophy">🏆</div>
      {solo ? (
        <>
          <div className="win-label">النتيجة النهائية</div>
          <div className="win-name">{team.name}</div>
          <div className="win-score">{team.score} نقطة</div>
        </>
      ) : tie ? (
        <>
          <div className="win-label">تعادل مثير!</div>
          <div className="win-name">{w.map((i) => state.teams[i].name).join(' و ')}</div>
          <div className="win-score">{team.score} نقطة لكل منهما</div>
        </>
      ) : (
        <>
          <div className="win-label">البطل هو</div>
          <TeamLogo team={team} size="4em" />
          <div className="win-name">{team.name}</div>
          <div className="win-score">{team.score} نقطة</div>
        </>
      )}
      <div className="final-table">
        {ranking(state).map((i, p) => (
          <div key={i} className="ft-row">
            <span>{p + 1}. {state.teams[i].name}</span>
            <b>{state.teams[i].score}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

