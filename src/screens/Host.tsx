import { useEffect, useMemo, useState } from 'react';
import { Stage } from '../components/Stage';
import { ORDINAL, TeamLogo } from '../components/common';
import { CATEGORIES, DIFFICULTY, ROUNDS } from '../data/meta';
import { careerValue, currentQuestion, isResolved, roundKey, roundTotal, winners, type Action } from '../game/engine';
import { useHostGame } from '../game/sync';
import { eligible } from '../lib/bank';
import { audio, play } from '../lib/sound';
import { findAnswer } from '../lib/util';
import type { AuctionQuestion, AuctionState, BellQuestion, BellState, CareerQuestion, CareerState, GameState, McqQuestion, McqState } from '../types';
import { navigate } from '../App';
import { recordMatchResult } from '../game/tournament';
import { useWakeLock } from '../lib/pwa';

type D = (a: Action) => void;

export function HostScreen({ id }: { id: string }) {
  const { state, dispatch, hasDisplay, saveError } = useHostGame(id);
  const [presenting, setPresenting] = useState(false);
  const [muted, setMuted] = useState(audio.isMuted());
  const [picker, setPicker] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useHostKeys(state, dispatch);
  useWakeLock(!!state && !state.finished);

  if (!state)
    return (
      <div className="page center">
        <h2>لم يتم العثور على المسابقة</h2>
        <button className="btn" onClick={() => navigate('#/')}>العودة للرئيسية</button>
      </div>
    );

  const openDisplay = () => {
    audio.unlock();
    window.open(location.href.split('#')[0] + '#/display', 'cc-display', 'popup=yes,width=1280,height=720');
  };

  if (presenting)
    return (
      <div className="presenting">
        <Stage state={state} send={dispatch} display />
        <button className="float-ctl" onClick={() => setPresenting(false)} title="إظهار لوحة التحكم">🎛️</button>
      </div>
    );

  const key = roundKey(state);
  return (
    <div className="host" onPointerDown={() => audio.unlock()}>
      <div className="host-top">
        <button className="btn ghost" onClick={() => navigate('#/')}>🏠</button>
        <div className="host-title">
          <b>{state.name}</b>
          <span className="muted">{saveError ? `⚠ ${saveError}` : 'يُحفظ تلقائياً'}</span>
        </div>
        <div className="host-actions">
          <span className={`pill ${hasDisplay ? 'ok' : ''}`}>{hasDisplay ? '📺 شاشة العرض متصلة' : '📺 غير متصلة'}</span>
          <button className="btn" onClick={openDisplay}>فتح شاشة العرض</button>
          <button className="btn" onClick={() => setPresenting(true)}>وضع العرض</button>
          <button
            className="btn ghost"
            onClick={() => {
              audio.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button className={`btn ${state.paused ? 'gold' : ''}`} onClick={() => dispatch({ type: state.paused ? 'RESUME' : 'PAUSE' })}>
            {state.paused ? '▶ استكمال' : '⏸ إيقاف مؤقت'}
          </button>
          <button className="btn danger" onClick={() => setConfirmEnd(true)} disabled={state.stage === 'final'}>
            🏁 إنهاء المسابقة
          </button>
        </div>
      </div>

      <div className="round-tabs">
        {state.settings.rounds.map((r, i) => (
          <button
            key={r}
            className={`round-tab ${i === state.roundIndex && state.stage !== 'lobby' && state.stage !== 'final' ? 'on' : ''} ${i < state.roundIndex ? 'past' : ''}`}
            onClick={() => dispatch({ type: 'GOTO_ROUND', index: i })}
            disabled={state.paused}
          >
            {ROUNDS[r].icon} {ORDINAL[i]}: {ROUNDS[r].title}
          </button>
        ))}
        <button className={`round-tab ${state.stage === 'final' ? 'on' : ''}`} onClick={() => setConfirmEnd(true)} disabled={state.paused}>
          🏆 النهاية
        </button>
      </div>

      <div className="host-grid">
        <div className="host-preview">
          <div className="preview-frame">
            <Stage state={state} send={dispatch} />
          </div>
          <ScorePanel state={state} dispatch={dispatch} />
        </div>
        <div className="host-panel">
          <FlowPanel state={state} dispatch={dispatch} onPick={() => setPicker(true)} />
          {state.stage === 'playing' && state.current && <TimerPanel state={state} dispatch={dispatch} />}
          {state.stage === 'playing' && state.current && key && <RoundPanel state={state} dispatch={dispatch} />}
          <Shortcuts />
          <LogPanel state={state} />
        </div>
      </div>

      {picker && key && <QuestionPicker state={state} onClose={() => setPicker(false)} dispatch={dispatch} />}
      {confirmEnd && (
        <Modal onClose={() => setConfirmEnd(false)} title="إنهاء المسابقة وإعلان الفائز؟">
          <p>سيتم الانتقال إلى شاشة إعلان الفائز. يمكنك العودة لأي جولة لاحقاً من الأعلى.</p>
          <div className="row gap">
            <button
              className="btn gold"
              onClick={() => {
                dispatch({ type: 'FINISH' });
                setConfirmEnd(false);
              }}
            >
              نعم، إلى النهاية
            </button>
            <button className="btn ghost" onClick={() => setConfirmEnd(false)}>إلغاء</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost sm" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FlowPanel({ state, dispatch, onPick }: { state: GameState; dispatch: D; onPick: () => void }) {
  const key = roundKey(state);
  const c = state.current;
  const resolved = isResolved(c);
  const last = state.asked >= roundTotal(state);
  const isLastRound = state.roundIndex + 1 >= state.settings.rounds.length;
  return (
    <section className="panel">
      <h4>سير المسابقة</h4>
      {state.stage === 'lobby' && (
        <button className="btn gold big" onClick={() => dispatch({ type: 'GOTO_ROUND', index: 0 })}>🎬 ابدأ المسابقة</button>
      )}
      {state.stage === 'roundIntro' && key && (
        <div className="col gap">
          <button className="btn gold big" onClick={() => dispatch({ type: 'START_ROUND' })}>▶ ابدأ الجولة: {ROUNDS[key].title}</button>
          <button className="btn ghost" onClick={() => dispatch({ type: 'NEXT_ROUND' })}>تخطي هذه الجولة</button>
        </div>
      )}
      {state.stage === 'playing' && c && (
        <div className="col gap">
          <div className="row gap wrap">
            {!c.shown ? (
              <button className="btn gold big grow" onClick={() => dispatch({ type: 'SHOW_QUESTION' })}>👁 إظهار السؤال <kbd>S</kbd></button>
            ) : (
              <button className="btn grow" onClick={() => dispatch({ type: 'HIDE_QUESTION' })}>🙈 إخفاء السؤال <kbd>S</kbd></button>
            )}
            <button className={`btn grow ${resolved ? 'gold big' : ''}`} onClick={() => dispatch({ type: 'NEXT_QUESTION' })} disabled={!resolved}>
              {resolved && last ? '🏁 إنهاء الجولة' : '⏭ السؤال التالي'} <kbd>N</kbd>
            </button>
          </div>
          <div className="row gap wrap">
            <button className="btn sm" onClick={() => dispatch({ type: 'SKIP_QUESTION' })} disabled={resolved}>↷ تخطي السؤال (استبدال)</button>
            <button className="btn sm" onClick={onPick}>📋 اختيار سؤال محدد</button>
            <button className="btn sm ghost" onClick={() => dispatch({ type: 'END_ROUND' })}>إنهاء الجولة الآن</button>
          </div>
        </div>
      )}
      {state.stage === 'playing' && !c && (
        <button className="btn gold" onClick={() => dispatch({ type: 'NEXT_QUESTION' })}>تحميل سؤال</button>
      )}
      {state.stage === 'roundEnd' && (
        <button className="btn gold big" onClick={() => dispatch({ type: 'NEXT_ROUND' })}>
          {isLastRound ? '🏆 إلى إعلان الفائز' : `▶ الجولة ${ORDINAL[state.roundIndex + 1]}: ${ROUNDS[state.settings.rounds[state.roundIndex + 1]].title}`}
        </button>
      )}
      {state.stage === 'final' && <FinalControls state={state} dispatch={dispatch} />}
    </section>
  );
}

function FinalControls({ state, dispatch }: { state: GameState; dispatch: D }) {
  const w = winners(state);
  const [manualPick, setPick] = useState<number | null>(null);
  const pick = w.length === 1 ? w[0] : manualPick !== null && w.includes(manualPick) ? manualPick : null;
  if (!state.finalRevealed)
    return <button className="btn gold big" onClick={() => dispatch({ type: 'REVEAL_WINNER' })}>🥁 اكشف الفائز</button>;
  return (
    <div className="col gap">
      <div className="muted">تم إعلان النتيجة. المسابقة محفوظة في السجل.</div>
      {state.tournamentId && state.matchRef && (
        <div className="col gap">
          {w.length > 1 && (
            <>
              <div>تعادل — اختر الفريق المتأهل (بعد سؤال فاصل مثلاً):</div>
              <div className="row gap">
                {w.map((i) => (
                  <button key={i} className={`btn ${pick === i ? 'gold' : ''}`} onClick={() => setPick(i)}>{state.teams[i].name}</button>
                ))}
              </div>
            </>
          )}
          <button
            className="btn gold"
            disabled={pick === null}
            onClick={() => {
              recordMatchResult(state, pick!);
              navigate(`#/tournament/${state.tournamentId}`);
            }}
          >
            ✅ اعتماد النتيجة والعودة للبطولة
          </button>
        </div>
      )}
      <div className="row gap wrap">
        <button className="btn" onClick={() => dispatch({ type: 'PLAY_SFX', name: 'applause' })}>👏 تصفيق</button>
        <button className="btn" onClick={() => dispatch({ type: 'PLAY_SFX', name: 'cheer' })}>📣 تشجيع</button>
        <button className="btn ghost" onClick={() => navigate('#/')}>العودة للرئيسية</button>
      </div>
    </div>
  );
}

function TimerPanel({ state, dispatch }: { state: GameState; dispatch: D }) {
  const t = state.timer;
  return (
    <section className="panel">
      <h4>المؤقت</h4>
      <div className="row gap wrap">
        {t.running ? (
          <button className="btn" onClick={() => dispatch({ type: 'TIMER_PAUSE' })}>⏸ إيقاف <kbd>مسافة</kbd></button>
        ) : (
          <button className="btn gold" onClick={() => dispatch({ type: 'TIMER_START' })}>▶ تشغيل <kbd>مسافة</kbd></button>
        )}
        <button className="btn" onClick={() => dispatch({ type: 'TIMER_RESET' })}>↺ إعادة ضبط</button>
        {[5, 10, 15, 30].map((s) => (
          <button key={s} className="btn sm ghost" onClick={() => dispatch({ type: 'TIMER_SET', seconds: s })}>{s}ث</button>
        ))}
      </div>
    </section>
  );
}

function RoundPanel({ state, dispatch }: { state: GameState; dispatch: D }) {
  const c = state.current!;
  const q = currentQuestion(state);
  const [showKey, setShowKey] = useState(true);
  if (!q) return null;
  return (
    <section className="panel answer-key">
      <div className="row between">
        <h4>التحكم في السؤال {ROUNDS[c.kind].icon}</h4>
        <button className="btn sm ghost" onClick={() => setShowKey(!showKey)}>{showKey ? '🙈 إخفاء الإجابة' : '👁 إظهار الإجابة'}</button>
      </div>
      <div className="host-q">{q.type === 'career' ? `مسيرة لاعب (${q.clues.length} تلميحات)` : q.text}</div>
      <div className="chips">
        {q.type !== 'career' && <span className="chip">{CATEGORIES[q.category]}</span>}
        <span className={`chip diff-${q.difficulty}`}>{DIFFICULTY[q.difficulty]}</span>
        {q.custom && <span className="chip">سؤال مضاف</span>}
      </div>
      {c.kind === 'mcq' && <McqControls state={state} c={c} q={q as McqQuestion} dispatch={dispatch} showKey={showKey} />}
      {c.kind === 'auction' && <AuctionControls state={state} c={c} q={q as AuctionQuestion} dispatch={dispatch} showKey={showKey} />}
      {c.kind === 'bell' && <BellControls state={state} c={c} q={q as BellQuestion} dispatch={dispatch} showKey={showKey} />}
      {c.kind === 'career' && <CareerControls state={state} c={c} q={q as CareerQuestion} dispatch={dispatch} showKey={showKey} />}
      {showKey && (
        <div className="source">
          📖 {q.explanation}{' '}
          <a href={q.source.url} target="_blank" rel="noreferrer">المصدر: {q.source.name}</a>
        </div>
      )}
    </section>
  );
}

function TeamPick({ state, value, onPick, label }: { state: GameState; value: number; onPick: (i: number) => void; label: string }) {
  if (state.teams.length < 2) return null;
  return (
    <div className="row gap wrap center-v">
      <span className="muted">{label}</span>
      {state.teams.map((t, i) => (
        <button key={t.id} className={`btn sm ${value === i ? 'on' : 'ghost'}`} style={{ ['--tc' as string]: t.color }} onClick={() => onPick(i)}>
          {t.name}
        </button>
      ))}
    </div>
  );
}

function McqControls({ state, c, q, dispatch, showKey }: { state: GameState; c: McqState; q: McqQuestion; dispatch: D; showKey: boolean }) {
  const open = c.status === 'open';
  return (
    <div className="col gap">
      {open && <TeamPick state={state} value={c.team} label="يجيب الآن:" onPick={(i) => dispatch({ type: 'SET_ACTIVE_TEAM', team: i })} />}
      <div className="opt-grid">
        {c.options.map((o, i) => (
          <button
            key={i}
            className={`btn opt ${showKey && o === q.answer ? 'is-answer' : ''} ${c.eliminated.includes(i) ? 'elim' : ''}`}
            disabled={!open || !c.shown || c.eliminated.includes(i)}
            onClick={() => dispatch({ type: 'MCQ_SELECT', index: i })}
          >
            <kbd>{i + 1}</kbd> {o}
          </button>
        ))}
      </div>
      {!c.shown && <div className="muted">أظهر السؤال أولاً ليتمكن المتسابقون من الإجابة.</div>}
      {open && c.shown && <button className="btn sm ghost" onClick={() => dispatch({ type: 'MCQ_REVEAL' })}>كشف الإجابة دون نقاط</button>}
      {!open && <div className={`status ${c.status}`}>{{ correct: '✅ إجابة صحيحة', wrong: '❌ إجابة خاطئة', timeup: '⏰ انتهى الوقت', skipped: 'تم كشف الإجابة', open: '' }[c.status]}</div>}
    </div>
  );
}

function AuctionControls({ state, c, q, dispatch, showKey }: { state: GameState; c: AuctionState; q: AuctionQuestion; dispatch: D; showKey: boolean }) {
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [amount, setAmount] = useState(Math.max(1, c.highBid + 1));
  useEffect(() => setAmount(Math.min(q.answers.length, Math.max(1, c.highBid + 1))), [c.highBid, q.answers.length]);
  const max = q.answers.length;

  const submit = () => {
    const text = input.trim();
    if (!text) return;
    const idx = findAnswer(text, q.answers);
    if (idx >= 0) {
      const canon = q.answers[idx][0];
      if (c.given.includes(canon)) setMsg({ ok: false, t: `«${canon}» مكررة — لا تُحتسب` });
      else {
        dispatch({ type: 'AUCTION_ANSWER', index: idx });
        setMsg({ ok: true, t: `✔ ${canon}` });
      }
    } else setMsg({ ok: false, t: 'غير موجودة في قائمة الإجابات — يمكنك قبولها يدوياً أو اعتبارها خاطئة' });
    setInput('');
  };

  if (!c.shown) return <div className="muted">أظهر السؤال لبدء المزايدة.</div>;

  return (
    <div className="col gap">
      {c.phase === 'bidding' && (
        <>
          <div className="muted">دور المزايدة: <b>{state.teams[c.bidder].name}</b> — أعلى مزايدة: <b>{c.highBid || 'لا يوجد'}</b> (الحد الأقصى {max})</div>
          <div className="row gap center-v wrap">
            <button className="btn sm" onClick={() => setAmount(Math.max(c.highBid + 1, amount - 1))}>−</button>
            <input className="num-in" type="number" min={c.highBid + 1} max={max} value={amount} onChange={(e) => setAmount(+e.target.value)} />
            <button className="btn sm" onClick={() => setAmount(Math.min(max, amount + 1))}>+</button>
            <button className="btn gold" disabled={amount <= c.highBid || amount > max} onClick={() => dispatch({ type: 'AUCTION_BID', team: c.bidder, amount })}>
              🔨 {state.teams[c.bidder].name} يزايد بـ {amount}
            </button>
            {state.teams.length > 1 && <button className="btn" onClick={() => dispatch({ type: 'AUCTION_PASS', team: c.bidder })}>✋ {state.teams[c.bidder].name} ينسحب</button>}
          </div>
          {c.highTeam !== null && state.teams.length > 1 && (
            <button className="btn sm ghost" onClick={() => dispatch({ type: 'AUCTION_AWARD', team: c.highTeam! })}>إغلاق المزاد لصالح {state.teams[c.highTeam].name} ({c.highBid})</button>
          )}
        </>
      )}
      {c.phase === 'answering' && (
        <>
          <div className="muted">
            {state.teams[c.highTeam!].name}: {c.given.length} / {c.highBid} — اكتب الإجابة أو اضغط عليها من القائمة
          </div>
          <form
            className="row gap"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input className="grow" value={input} onChange={(e) => setInput(e.target.value)} placeholder="اكتب الإجابة التي قالها الفريق…" autoFocus />
            <button className="btn gold" type="submit">تحقق</button>
          </form>
          {msg && <div className={`status ${msg.ok ? 'correct' : 'wrong'}`}>{msg.t}</div>}
          <div className="row gap wrap">
            <button className="btn sm" onClick={() => dispatch({ type: 'AUCTION_WRONG' })}>❌ إجابة خاطئة</button>
            <ManualAccept onAccept={(t) => dispatch({ type: 'AUCTION_CUSTOM_ANSWER', text: t })} />
            <button className="btn sm danger" onClick={() => dispatch({ type: 'AUCTION_FINISH', success: false })}>إعلان الفشل</button>
          </div>
        </>
      )}
      {c.phase === 'done' && (
        <div className="row gap">
          <div className={`status ${c.result === 'success' ? 'correct' : 'wrong'}`}>{c.result === 'success' ? '✅ نجح المزاد' : '❌ فشل المزاد'}</div>
          <button className="btn sm ghost" onClick={() => dispatch({ type: 'AUCTION_REVEAL_ALL' })}>{c.revealAll ? 'إخفاء' : 'عرض'} كل الإجابات</button>
        </div>
      )}
      {showKey && (
        <div className="answers-key">
          {q.answers.map((a, i) => {
            const used = c.given.includes(a[0]);
            return (
              <button
                key={a[0]}
                className={`chip btn-chip ${used ? 'used' : ''}`}
                disabled={c.phase !== 'answering' || used}
                onClick={() => dispatch({ type: 'AUCTION_ANSWER', index: i })}
                title={a.slice(1).join('، ')}
              >
                {used ? '✔ ' : ''}
                {a[0]}
              </button>
            );
          })}
        </div>
      )}
      {c.given.filter((g) => !q.answers.some((a) => a[0] === g)).length > 0 && (
        <div className="muted">
          إجابات مقبولة يدوياً:{' '}
          {c.given
            .filter((g) => !q.answers.some((a) => a[0] === g))
            .map((g) => (
              <button key={g} className="chip btn-chip" onClick={() => dispatch({ type: 'AUCTION_UNDO', text: g })} title="إلغاء">
                {g} ✕
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function ManualAccept({ onAccept }: { onAccept: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState('');
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>➕ قبول إجابة يدوياً</button>;
  return (
    <form
      className="row gap"
      onSubmit={(e) => {
        e.preventDefault();
        if (t.trim()) onAccept(t.trim());
        setT('');
        setOpen(false);
      }}
    >
      <input value={t} onChange={(e) => setT(e.target.value)} placeholder="الإجابة" autoFocus />
      <button className="btn sm gold">قبول</button>
    </form>
  );
}

function BellControls({ state, c, q, dispatch, showKey }: { state: GameState; c: BellState; q: BellQuestion; dispatch: D; showKey: boolean }) {
  return (
    <div className="col gap">
      {showKey && (
        <div className="key-answer">
          الإجابة: <b>{q.answer}</b> {q.aliases?.length ? <span className="muted">({q.aliases.join('، ')})</span> : null}
        </div>
      )}
      {c.phase === 'waiting' && c.shown && (
        <>
          <div className="muted">بانتظار ضغط الجرس… (الفرق: زر L / زر A أو اللمس على الشاشة)</div>
          <div className="row gap wrap">
            {state.teams.map((t, i) => (
              <button key={t.id} className="btn" disabled={c.lockedTeams.includes(i)} onClick={() => dispatch({ type: 'BUZZ', team: i, at: Date.now() })}>
                🔔 جرس {t.name}
              </button>
            ))}
            <button className="btn ghost" onClick={() => dispatch({ type: 'BELL_CLOSE' })}>كشف الإجابة وإغلاق</button>
          </div>
        </>
      )}
      {c.phase === 'buzzed' && c.buzzedTeam !== null && (
        <>
          <div>يجيب الآن: <b>{state.teams[c.buzzedTeam].name}</b>{c.reactionMs !== null && <span className="muted"> — زمن الضغط {(c.reactionMs / 1000).toFixed(2)} ث</span>}</div>
          <div className="row gap">
            <button className="btn ok big grow" onClick={() => dispatch({ type: 'BELL_JUDGE', correct: true })}>✅ صحيحة <kbd>C</kbd></button>
            <button className="btn danger big grow" onClick={() => dispatch({ type: 'BELL_JUDGE', correct: false })}>❌ خاطئة <kbd>X</kbd></button>
          </div>
          <div className="muted">
            عند الخطأ: {state.settings.bellWrong === 'deduct' ? `خصم ${state.settings.bellPenalty}` : state.settings.bellWrong === 'pass' ? 'تنتقل الفرصة للمنافس' : `خصم ${state.settings.bellPenalty} وانتقال الفرصة للمنافس`}
          </div>
        </>
      )}
      {(c.phase === 'correct' || c.phase === 'wrong' || c.phase === 'closed') && (
        <div className={`status ${c.phase === 'correct' ? 'correct' : 'wrong'}`}>{c.phase === 'correct' ? '✅ إجابة صحيحة' : c.phase === 'wrong' ? '❌ لم ينجح أحد' : 'تم إغلاق السؤال'}</div>
      )}
    </div>
  );
}

function CareerControls({ state, c, q, dispatch, showKey }: { state: GameState; c: CareerState; q: CareerQuestion; dispatch: D; showKey: boolean }) {
  const done = c.phase === 'solved' || c.phase === 'failed';
  return (
    <div className="col gap">
      {showKey && (
        <div className="key-answer">
          اللاعب: <b>{q.flag} {q.answer}</b>
        </div>
      )}
      {!done && c.shown && (
        <>
          <div className="muted">
            التلميح {c.cluesShown} من {q.clues.length} — القيمة الحالية <b>{careerValue(state, c.cluesShown)}</b> نقطة
          </div>
          <button className="btn" onClick={() => dispatch({ type: 'CAREER_NEXT_CLUE' })} disabled={c.phase === 'buzzed'}>
            {c.cluesShown >= q.clues.length ? 'لا مزيد من التلميحات — كشف اللاعب' : '💡 التلميح التالي'} <kbd>H</kbd>
          </button>
          {c.phase === 'buzzed' && c.buzzedTeam !== null ? (
            <>
              <div>يجيب الآن: <b>{state.teams[c.buzzedTeam].name}</b></div>
              <div className="row gap">
                <button className="btn ok big grow" onClick={() => dispatch({ type: 'CAREER_JUDGE', correct: true })}>✅ صحيحة <kbd>C</kbd></button>
                <button className="btn danger big grow" onClick={() => dispatch({ type: 'CAREER_JUDGE', correct: false })}>❌ خاطئة <kbd>X</kbd></button>
              </div>
            </>
          ) : (
            <div className="col gap">
              <div className="muted">الفرق تضغط الجرس للإجابة، أو سجّل مباشرة:</div>
              <div className="row gap wrap">
                {state.teams.map((t, i) => (
                  <span key={t.id} className="row gap">
                    <button className="btn sm ok" disabled={c.lockedTeams.includes(i)} onClick={() => dispatch({ type: 'CAREER_JUDGE', correct: true, team: i })}>✅ {t.name}</button>
                    <button className="btn sm danger" disabled={c.lockedTeams.includes(i)} onClick={() => dispatch({ type: 'CAREER_JUDGE', correct: false, team: i })}>❌</button>
                  </span>
                ))}
              </div>
            </div>
          )}
          <button className="btn sm ghost" onClick={() => dispatch({ type: 'CAREER_GIVE_UP' })}>كشف اللاعب دون نقاط</button>
        </>
      )}
      {!c.shown && <div className="muted">اضغط «إظهار السؤال» لعرض التلميح الأول.</div>}
      {done && <div className={`status ${c.phase === 'solved' ? 'correct' : 'wrong'}`}>{c.phase === 'solved' ? `✅ ${state.teams[c.solvedBy!].name} +${c.awarded}` : '❌ لم يعرفه أحد'}</div>}
    </div>
  );
}

function ScorePanel({ state, dispatch }: { state: GameState; dispatch: D }) {
  const [edit, setEdit] = useState<number | null>(null);
  const [val, setVal] = useState('');
  return (
    <section className="panel score-panel">
      <h4>لوحة النقاط (تعديل يدوي)</h4>
      <div className="score-rows">
        {state.teams.map((t, i) => (
          <div key={t.id} className={`score-row ${state.activeTeam === i ? 'active' : ''}`} style={{ ['--tc' as string]: t.color }}>
            <TeamLogo team={t} size={32} />
            <button className="link grow" onClick={() => dispatch({ type: 'SET_ACTIVE_TEAM', team: i })} title="تعيين كفريق نشط">
              {t.name}
            </button>
            {edit === i ? (
              <form
                className="row gap"
                onSubmit={(e) => {
                  e.preventDefault();
                  dispatch({ type: 'SET_SCORE', team: i, score: Number(val) });
                  setEdit(null);
                }}
              >
                <input className="num-in" type="number" value={val} onChange={(e) => setVal(e.target.value)} autoFocus />
                <button className="btn sm gold">حفظ</button>
              </form>
            ) : (
              <button className="score-big" onClick={() => { setEdit(i); setVal(String(t.score)); }} title="تعديل">
                {t.score}
              </button>
            )}
            <div className="row gap">
              {[-10, -5, 5, 10].map((d) => (
                <button key={d} className={`btn sm ${d > 0 ? 'ok' : 'danger'}`} onClick={() => dispatch({ type: 'SCORE_ADJUST', team: i, delta: d })}>
                  {d > 0 ? '+' : ''}
                  {d}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LogPanel({ state }: { state: GameState }) {
  const items = state.log.slice(-8).reverse();
  if (!items.length) return null;
  return (
    <section className="panel">
      <h4>سجل النقاط</h4>
      <ul className="log">
        {items.map((e, i) => (
          <li key={i}>
            <b className={e.delta > 0 ? 'pos' : 'neg'}>{e.delta > 0 ? '+' : ''}{e.delta}</b> {state.teams[e.team]?.name} — {e.reason}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Shortcuts() {
  return (
    <details className="panel shortcuts">
      <summary>⌨️ اختصارات لوحة المفاتيح</summary>
      <ul>
        <li><kbd>S</kbd> إظهار/إخفاء السؤال — <kbd>N</kbd> التالي — <kbd>مسافة</kbd> المؤقت — <kbd>P</kbd> إيقاف مؤقت</li>
        <li><kbd>1</kbd>-<kbd>4</kbd> اختيار الإجابة — <kbd>C</kbd> صحيحة — <kbd>X</kbd> خاطئة — <kbd>H</kbd> تلميح</li>
        <li>جرس الفريق الأول <kbd>L</kbd> — جرس الفريق الثاني <kbd>A</kbd> (يعمل أيضاً على شاشة العرض)</li>
      </ul>
    </details>
  );
}

function QuestionPicker({ state, dispatch, onClose }: { state: GameState; dispatch: D; onClose: () => void }) {
  const key = roundKey(state)!;
  const [qText, setQText] = useState('');
  const list = useMemo(() => eligible(key, { ...state.settings, difficulties: [1, 2, 3], categories: Object.keys(CATEGORIES) as GameState['settings']['categories'] }, new Set([...state.usedIds, ...(state.excludeIds ?? [])])), [key, state.usedIds, state.excludeIds, state.settings]);
  const filtered = list.filter((q) => {
    const t = q.type === 'career' ? q.answer : q.text;
    return !qText || t.includes(qText);
  });
  return (
    <Modal title={`اختيار سؤال — ${ROUNDS[key].title} (${list.length} متاح)`} onClose={onClose} wide>
      <input className="full" placeholder="بحث…" value={qText} onChange={(e) => setQText(e.target.value)} autoFocus />
      <div className="picker-list">
        {filtered.slice(0, 200).map((q) => (
          <button
            key={q.id}
            className="picker-item"
            onClick={() => {
              dispatch({ type: isResolved(state.current) ? 'NEXT_QUESTION' : 'SKIP_QUESTION', qid: q.id });
              onClose();
            }}
          >
            <span className={`chip diff-${q.difficulty}`}>{DIFFICULTY[q.difficulty]}</span>
            {q.type !== 'career' && <span className="chip">{CATEGORIES[q.category]}</span>}
            <span className="grow">{q.type === 'career' ? `مسيرة: ${q.answer}` : q.text}</span>
          </button>
        ))}
        {!filtered.length && <div className="muted">لا توجد أسئلة متاحة</div>}
      </div>
    </Modal>
  );
}

/** Keyboard control for the presenter (and contestant buzzers). */
function useHostKeys(state: GameState | null, dispatch: D) {
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const c = state.current;
      const buzzTeam = buzzKeyTeam(e.code, state.teams.length);
      if (buzzTeam !== null && c && (c.kind === 'bell' || c.kind === 'career')) {
        e.preventDefault();
        dispatch({ type: 'BUZZ', team: buzzTeam, at: Date.now() });
        return;
      }
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (state.stage === 'playing') dispatch({ type: state.timer.running ? 'TIMER_PAUSE' : 'TIMER_START' });
          break;
        case 'KeyS':
          if (c) dispatch({ type: c.shown ? 'HIDE_QUESTION' : 'SHOW_QUESTION' });
          break;
        case 'KeyN':
          if (state.stage === 'playing') dispatch({ type: 'NEXT_QUESTION' });
          else if (state.stage === 'roundIntro') dispatch({ type: 'START_ROUND' });
          else if (state.stage === 'roundEnd') dispatch({ type: 'NEXT_ROUND' });
          else if (state.stage === 'lobby') dispatch({ type: 'GOTO_ROUND', index: 0 });
          else if (state.stage === 'final') dispatch({ type: 'REVEAL_WINNER' });
          break;
        case 'KeyP':
          dispatch({ type: state.paused ? 'RESUME' : 'PAUSE' });
          break;
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
          if (c?.kind === 'mcq') dispatch({ type: 'MCQ_SELECT', index: +e.code.slice(-1) - 1 });
          break;
        case 'KeyC':
          if (c?.kind === 'bell') dispatch({ type: 'BELL_JUDGE', correct: true });
          if (c?.kind === 'career' && c.phase === 'buzzed') dispatch({ type: 'CAREER_JUDGE', correct: true });
          break;
        case 'KeyX':
          if (c?.kind === 'bell') dispatch({ type: 'BELL_JUDGE', correct: false });
          if (c?.kind === 'career' && c.phase === 'buzzed') dispatch({ type: 'CAREER_JUDGE', correct: false });
          break;
        case 'KeyH':
          if (c?.kind === 'career') dispatch({ type: 'CAREER_NEXT_CLUE' });
          break;
        default:
          return;
      }
      play('click');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, dispatch]);
}

export function buzzKeyTeam(code: string, teams: number): number | null {
  if (teams === 1) return code === 'KeyL' || code === 'KeyA' || code === 'Enter' ? 0 : null;
  if (code === 'KeyL') return 0;
  if (code === 'KeyA') return 1;
  return null;
}
