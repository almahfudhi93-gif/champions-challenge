import { useState } from 'react';
import { TeamLogo } from './common';
import { TEAM_COLORS } from '../data/meta';
import { fileToDataUrl } from '../lib/image';

export interface TeamDraft {
  name: string;
  members?: string;
  color: string;
  logo?: string;
}

export function TeamEditor({ team, onChange, index, label }: { team: TeamDraft; onChange: (t: TeamDraft) => void; index: number; label: string }) {
  const [err, setErr] = useState('');
  return (
    <div className="team-editor" style={{ ['--tc' as string]: team.color }}>
      <div className="te-head">
        <TeamLogo team={team} size={56} />
        <div className="col grow">
          <label className="field">
            <span>{label} {index + 1}</span>
            <input value={team.name} maxLength={30} onChange={(e) => onChange({ ...team, name: e.target.value })} placeholder="الاسم" />
          </label>
        </div>
      </div>
      <label className="field sm">
        <span>الأعضاء (اختياري)</span>
        <input value={team.members ?? ''} maxLength={80} onChange={(e) => onChange({ ...team, members: e.target.value })} placeholder="مثال: أحمد، سالم، خالد" />
      </label>
      <div className="row gap wrap center-v">
        {TEAM_COLORS.map((c) => (
          <button type="button" key={c} className={`swatch ${team.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => onChange({ ...team, color: c })} aria-label={c} />
        ))}
      </div>
      <div className="row gap center-v">
        <label className="btn sm">
          🖼️ شعار الفريق
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                onChange({ ...team, logo: await fileToDataUrl(f, 200) });
                setErr('');
              } catch (x) {
                setErr((x as Error).message);
              }
            }}
          />
        </label>
        {team.logo && <button type="button" className="btn sm ghost" onClick={() => onChange({ ...team, logo: undefined })}>إزالة</button>}
        {err && <span className="err">{err}</span>}
      </div>
    </div>
  );
}

