import { useEffect, useState } from 'react';
import { ConfirmButton, Logo, StageBackground } from '../components/common';
import { countByType } from '../lib/bank';
import { audio, play } from '../lib/sound';
import { storage } from '../lib/storage';
import { navigate } from '../App';
import { InstallCard } from '../components/PwaUi';

export function IntroScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'wait' | 'play'>('wait');
  useEffect(() => {
    if (phase !== 'play') return;
    const h = setTimeout(onDone, 4200);
    return () => clearTimeout(h);
  }, [phase, onDone]);
  const go = () => {
    audio.unlock();
    play('intro');
    setPhase('play');
  };
  return (
    <div className={`intro ${phase}`} onClick={phase === 'play' ? onDone : go}>
      <StageBackground />
      <div className="intro-rays" />
      <div className="intro-ball">⚽</div>
      <Logo size="xl" animated={phase === 'play'} />
      {phase === 'wait' ? (
        <button className="btn gold big intro-btn">▶ ادخل إلى الاستوديو</button>
      ) : (
        <div className="intro-tag">المنافسة تبدأ الآن…</div>
      )}
      <button
        className="btn ghost sm intro-skip"
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
      >
        تخطي المقدمة
      </button>
    </div>
  );
}

export function HomeScreen() {
  const [games, setGames] = useState(storage.listGames());
  const tournaments = storage.listTournaments();
  const counts = countByType();
  const total = counts.mcq + counts.auction + counts.bell + counts.career;

  return (
    <div className="page home">
      <div className="home-hero">
        <StageBackground />
        <Logo size="lg" animated />
        <p className="hero-sub">برنامج مسابقات كرة القدم التلفزيوني — أربع جولات، جرس، مزاد، ومسيرة لاعب</p>
      </div>

      <InstallCard />

      <div className="home-actions">
        <button className="action-card primary" onClick={() => navigate('#/new')}>
          <span className="ac-icon">🎬</span>
          <b>مسابقة جديدة</b>
          <small>فريقان، شخصان أو لعب فردي</small>
        </button>
        <button className="action-card" onClick={() => navigate('#/tournament/new')}>
          <span className="ac-icon">🏟️</span>
          <b>بطولة خروج المغلوب</b>
          <small>4 أو 8 فرق مع شجرة البطولة</small>
        </button>
        <button className="action-card" onClick={() => navigate('#/admin')}>
          <span className="ac-icon">🗂️</span>
          <b>بنك الأسئلة</b>
          <small>{total} سؤالاً — إضافة وتعديل وصور</small>
        </button>
        <button
          className="action-card"
          onClick={() => {
            audio.unlock();
            window.open(location.href.split('#')[0] + '#/display', 'cc-display', 'popup=yes,width=1280,height=720');
          }}
        >
          <span className="ac-icon">📺</span>
          <b>شاشة العرض</b>
          <small>افتحها على التلفزيون أو البروجيكتور</small>
        </button>
      </div>

      <div className="bank-stats">
        <span>❓ ماذا تعرف: <b>{counts.mcq}</b></span>
        <span>🔨 المزاد: <b>{counts.auction}</b></span>
        <span>🔔 الجرس: <b>{counts.bell}</b></span>
        <span>🕵️ مسيرة لاعب: <b>{counts.career}</b></span>
      </div>

      {tournaments.length > 0 && (
        <section className="card">
          <h3>البطولات</h3>
          <div className="saved-list">
            {tournaments.map((t) => (
              <div key={t.id} className="saved-row">
                <span className="grow">
                  🏟️ <b>{t.name}</b> <span className="muted">— {t.teams.length} فرق {t.champion !== null ? `· البطل: ${t.teams[t.champion].name}` : '· جارية'}</span>
                </span>
                <button className="btn sm gold" onClick={() => navigate(`#/tournament/${t.id}`)}>فتح</button>
                <ConfirmButton onConfirm={() => { storage.deleteTournament(t.id); setGames(storage.listGames()); }} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h3>المسابقات المحفوظة</h3>
        {!games.length && <div className="muted">لا توجد مسابقات بعد — أنشئ أول مسابقة!</div>}
        <div className="saved-list">
          {games.map((g) => (
            <div key={g.id} className="saved-row">
              <span className="grow">
                <b>{g.name}</b>
                <span className="muted">
                  {' '}
                  — {g.teams.map((t, i) => `${t} (${g.scores[i]})`).join(' × ')} · {new Date(g.updatedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
                {g.finished && <span className="chip gold sm">منتهية</span>}
              </span>
              <button className="btn sm gold" onClick={() => navigate(`#/game/${g.id}`)}>{g.finished ? 'عرض' : 'متابعة'}</button>
              <ConfirmButton onConfirm={() => { storage.deleteGame(g.id); setGames(storage.listGames()); }} />
            </div>
          ))}
        </div>
      </section>
      <footer className="foot muted">يعمل دون اتصال بالإنترنت بعد التحميل · البيانات محفوظة على هذا الجهاز</footer>
    </div>
  );
}
