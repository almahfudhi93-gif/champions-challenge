import { useState } from 'react';
import { TeamEditor, type TeamDraft } from '../components/TeamEditor';
import { SettingsEditor } from '../components/SettingsEditor';
import { TEAM_COLORS } from '../data/meta';
import { createGame, DEFAULT_SETTINGS } from '../game/engine';
import { storage } from '../lib/storage';
import type { GameMode, Settings } from '../types';
import { navigate } from '../App';

const MODES: { id: Exclude<GameMode, 'tournament'>; title: string; icon: string; desc: string; teams: number }[] = [
  { id: 'teams', title: 'فريقان', icon: '👥', desc: 'منافسة بين فريقين', teams: 2 },
  { id: 'duel', title: 'شخصان', icon: '🤺', desc: 'مواجهة فردية بين متسابقين', teams: 2 },
  { id: 'solo', title: 'فردي', icon: '🧍', desc: 'تحدَّ نفسك واجمع أعلى نقاط', teams: 1 },
];

export function SetupScreen() {
  const [name, setName] = useState('تحدي الأبطال — الحلقة 1');
  const [mode, setMode] = useState<Exclude<GameMode, 'tournament'>>('teams');
  const [teams, setTeams] = useState<TeamDraft[]>([
    { name: 'الصقور', color: TEAM_COLORS[0] },
    { name: 'النجوم', color: TEAM_COLORS[1] },
  ]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [error, setError] = useState('');

  const m = MODES.find((x) => x.id === mode)!;
  const activeTeams = teams.slice(0, m.teams);
  const label = mode === 'teams' ? 'الفريق' : 'المتسابق';

  const start = () => {
    const ts = activeTeams.map((t, i) => ({ ...t, name: t.name.trim() || `${label} ${i + 1}` }));
    if (ts.length === 2 && ts[0].name === ts[1].name) return setError('يجب أن يكون لكل فريق اسم مختلف');
    const g = createGame({ name: name.trim() || 'مسابقة جديدة', mode, teams: ts, settings });
    try {
      storage.saveGame(g);
    } catch (e) {
      return setError((e as Error).message);
    }
    navigate(`#/game/${g.id}`);
  };

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate('#/')}>→ رجوع</button>
        <h2>إنشاء مسابقة جديدة</h2>
      </div>

      <section className="card">
        <label className="field">
          <span>اسم المسابقة</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <h4>نمط اللعب</h4>
        <div className="mode-pick">
          {MODES.map((x) => (
            <button key={x.id} type="button" className={`mode-card ${mode === x.id ? 'on' : ''}`} onClick={() => setMode(x.id)}>
              <span className="mode-icon">{x.icon}</span>
              <b>{x.title}</b>
              <small>{x.desc}</small>
            </button>
          ))}
          <button type="button" className="mode-card" onClick={() => navigate('#/tournament/new')}>
            <span className="mode-icon">🏟️</span>
            <b>بطولة</b>
            <small>خروج المغلوب لـ 4 أو 8 فرق</small>
          </button>
        </div>
      </section>

      <section className="card">
        <h4>{mode === 'teams' ? 'الفرق' : 'المتسابقون'}</h4>
        <div className="team-editors">
          {activeTeams.map((t, i) => (
            <TeamEditor key={i} index={i} label={label} team={t} onChange={(nt) => setTeams(teams.map((x, j) => (j === i ? nt : x)))} />
          ))}
        </div>
      </section>

      <section className="card">
        <SettingsEditor value={settings} onChange={setSettings} teamsCount={activeTeams.length} />
      </section>

      {error && <div className="err big">{error}</div>}
      <div className="sticky-actions">
        <button className="btn gold big" onClick={start}>🚀 إنشاء المسابقة والدخول للوحة التحكم</button>
      </div>
    </div>
  );
}
