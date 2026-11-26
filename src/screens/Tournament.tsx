import { useState } from 'react';
import { Confetti, TeamLogo } from '../components/common';
import { SettingsEditor } from '../components/SettingsEditor';
import { TEAM_COLORS } from '../data/meta';
import { createGame, DEFAULT_SETTINGS } from '../game/engine';
import { storage } from '../lib/storage';
import { shuffle, uid } from '../lib/util';
import type { Settings, Tournament } from '../types';
import { buildBracket } from '../game/tournament';
import { navigate } from '../App';
import { TeamEditor, type TeamDraft } from '../components/TeamEditor';

const DEFAULT_NAMES = ['الصقور', 'النجوم', 'الأسود', 'الفرسان', 'النسور', 'الشهب', 'العمالقة', 'البرق'];

const roundName = (i: number, total: number) => {
  const fromEnd = total - i;
  return fromEnd === 1 ? 'النهائي' : fromEnd === 2 ? 'نصف النهائي' : fromEnd === 3 ? 'ربع النهائي' : `الدور ${i + 1}`;
};

export function TournamentNew() {
  const [name, setName] = useState('بطولة الأبطال');
  const [n, setN] = useState(4);
  const [teams, setTeams] = useState<TeamDraft[]>(DEFAULT_NAMES.map((nm, i) => ({ name: nm, color: TEAM_COLORS[i % TEAM_COLORS.length] })));
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, counts: { mcq: 3, auction: 2, bell: 5, career: 2 } });
  const [rand, setRand] = useState(true);
  const [err, setErr] = useState('');

  const create = () => {
    const ts = teams.slice(0, n).map((t, i) => ({ ...t, name: t.name.trim() || `فريق ${i + 1}` }));
    if (new Set(ts.map((t) => t.name)).size !== ts.length) return setErr('أسماء الفرق يجب أن تكون مختلفة');
    const order = rand ? shuffle(ts.map((_, i) => i)) : ts.map((_, i) => i);
    const t: Tournament = { id: uid('tr'), name: name.trim() || 'بطولة', createdAt: Date.now(), teams: ts, rounds: buildBracket(n, order), settings, usedIds: [], champion: null };
    try {
      storage.saveTournament(t);
    } catch (e) {
      return setErr((e as Error).message);
    }
    navigate(`#/tournament/${t.id}`);
  };

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate('#/')}>→ رجوع</button>
        <h2>بطولة بنظام خروج المغلوب</h2>
      </div>
      <section className="card">
        <label className="field">
          <span>اسم البطولة</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row gap center-v wrap">
          <span>عدد الفرق:</span>
          {[4, 8].map((x) => (
            <button key={x} className={`btn ${n === x ? 'gold' : ''}`} onClick={() => setN(x)}>{x} فرق</button>
          ))}
          <label className="field sm check">
            <input type="checkbox" checked={rand} onChange={(e) => setRand(e.target.checked)} />
            <span>قرعة عشوائية</span>
          </label>
        </div>
      </section>
      <section className="card">
        <h4>الفرق</h4>
        <div className="team-editors">
          {teams.slice(0, n).map((t, i) => (
            <TeamEditor key={i} index={i} label="الفريق" team={t} onChange={(nt) => setTeams(teams.map((x, j) => (j === i ? nt : x)))} />
          ))}
        </div>
      </section>
      <section className="card">
        <h4>إعدادات كل مباراة</h4>
        <SettingsEditor value={settings} onChange={setSettings} teamsCount={2} />
      </section>
      {err && <div className="err big">{err}</div>}
      <div className="sticky-actions">
        <button className="btn gold big" onClick={create}>🏟️ إنشاء البطولة وإجراء القرعة</button>
      </div>
    </div>
  );
}

export function TournamentView({ id }: { id: string }) {
  const [t, setT] = useState(() => storage.loadTournament(id));
  if (!t)
    return (
      <div className="page center">
        <h2>البطولة غير موجودة</h2>
        <button className="btn" onClick={() => navigate('#/')}>الرئيسية</button>
      </div>
    );

  const play = (r: number, i: number) => {
    const m = t.rounds[r][i];
    if (m.a === null || m.b === null) return;
    if (m.gameId && storage.loadGame(m.gameId) && !m.winner) return navigate(`#/game/${m.gameId}`);
    const g = createGame({
      name: `${t.name} — ${roundName(r, t.rounds.length)}`,
      mode: 'tournament',
      teams: [t.teams[m.a], t.teams[m.b]],
      settings: t.settings,
      tournamentId: t.id,
      matchRef: { round: r, index: i },
      excludeIds: t.usedIds,
    });
    storage.saveGame(g);
    const rounds = t.rounds.map((rr) => rr.map((x) => ({ ...x })));
    rounds[r][i].gameId = g.id;
    const nt = { ...t, rounds };
    storage.saveTournament(nt);
    setT(nt);
    navigate(`#/game/${g.id}`);
  };

  const champ = t.champion !== null ? t.teams[t.champion] : null;

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate('#/')}>→ الرئيسية</button>
        <h2>🏟️ {t.name}</h2>
      </div>
      {champ && (
        <section className="card champion" style={{ ['--tc' as string]: champ.color }}>
          <Confetti active />
          <div className="trophy">🏆</div>
          <TeamLogo team={champ} size={90} />
          <h2>بطل البطولة: {champ.name}</h2>
        </section>
      )}
      <div className="bracket">
        {t.rounds.map((round, r) => (
          <div key={r} className="bracket-col">
            <h4>{roundName(r, t.rounds.length)}</h4>
            {round.map((m, i) => {
              const A = m.a !== null ? t.teams[m.a] : null;
              const B = m.b !== null ? t.teams[m.b] : null;
              const ready = A && B && m.winner === null;
              return (
                <div key={i} className={`match ${m.winner !== null ? 'done' : ''}`}>
                  {[{ tm: A, idx: m.a, sc: m.scoreA }, { tm: B, idx: m.b, sc: m.scoreB }].map((x, k) => (
                    <div key={k} className={`match-team ${m.winner !== null && m.winner === x.idx ? 'win' : m.winner !== null ? 'lose' : ''}`} style={{ ['--tc' as string]: x.tm?.color ?? '#555' }}>
                      {x.tm ? <TeamLogo team={x.tm} size={26} /> : <span className="tbd">؟</span>}
                      <span className="grow">{x.tm?.name ?? 'بانتظار المتأهل'}</span>
                      {x.sc !== undefined && <b>{x.sc}</b>}
                    </div>
                  ))}
                  {ready && (
                    <button className="btn sm gold" onClick={() => play(r, i)}>
                      {m.gameId ? '▶ متابعة المباراة' : '▶ العب المباراة'}
                    </button>
                  )}
                  {m.winner !== null && m.gameId && (
                    <button className="btn sm ghost" onClick={() => navigate(`#/game/${m.gameId}`)}>عرض المباراة</button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="muted">تُستبعد الأسئلة المستخدمة في المباريات السابقة تلقائياً، فلا يتكرر أي سؤال داخل البطولة.</p>
    </div>
  );
}
