import { CATEGORIES, DIFFICULTY, ROUNDS } from '../data/meta';
import type { Category, Difficulty, RoundKey, Settings } from '../types';

const ALL_ROUNDS: RoundKey[] = ['mcq', 'auction', 'bell', 'career'];

export function SettingsEditor({ value, onChange, teamsCount }: { value: Settings; onChange: (s: Settings) => void; teamsCount: number }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...value, [k]: v });
  const toggleRound = (r: RoundKey) => {
    const has = value.rounds.includes(r);
    const next = has ? value.rounds.filter((x) => x !== r) : ALL_ROUNDS.filter((x) => x === r || value.rounds.includes(x));
    if (next.length) set('rounds', next);
  };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const num = (k: keyof Settings, label: string, min = 0, max = 300, step = 1) => (
    <label className="field sm">
      <span>{label}</span>
      <input type="number" min={min} max={max} step={step} value={value[k] as number} onChange={(e) => set(k, Math.max(min, Math.min(max, +e.target.value || 0)) as never)} />
    </label>
  );

  return (
    <div className="settings-editor">
      <h4>الجولات وعدد الأسئلة</h4>
      <div className="round-pick">
        {ALL_ROUNDS.map((r) => {
          const on = value.rounds.includes(r);
          return (
            <div key={r} className={`round-opt ${on ? 'on' : ''}`}>
              <button type="button" className="round-opt-head" onClick={() => toggleRound(r)}>
                <span className="ro-check">{on ? '✔' : ''}</span>
                <span className="ro-icon">{ROUNDS[r].icon}</span>
                <span>
                  <b>{ROUNDS[r].title}</b>
                  <small>{ROUNDS[r].desc}</small>
                </span>
              </button>
              {on && (
                <label className="field sm">
                  <span>{r === 'mcq' && teamsCount > 1 ? 'أسئلة لكل فريق' : 'عدد الأسئلة'}</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={value.counts[r]}
                    onChange={(e) => set('counts', { ...value.counts, [r]: Math.max(1, Math.min(50, +e.target.value || 1)) })}
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>

      <h4>مستوى الصعوبة</h4>
      <div className="chips">
        {([1, 2, 3] as Difficulty[]).map((d) => (
          <button
            type="button"
            key={d}
            className={`chip btn-chip diff-${d} ${value.difficulties.includes(d) ? 'sel' : 'off'}`}
            onClick={() => {
              const n = toggle(value.difficulties, d);
              if (n.length) set('difficulties', n);
            }}
          >
            {DIFFICULTY[d]}
          </button>
        ))}
      </div>

      <h4>
        المجالات{' '}
        <button type="button" className="link" onClick={() => set('categories', Object.keys(CATEGORIES) as Category[])}>
          تحديد الكل
        </button>
      </h4>
      <div className="chips">
        {(Object.keys(CATEGORIES) as Category[]).map((c) => (
          <button
            type="button"
            key={c}
            className={`chip btn-chip ${value.categories.includes(c) ? 'sel' : 'off'}`}
            onClick={() => {
              const n = toggle(value.categories, c);
              if (n.length) set('categories', n);
            }}
          >
            {CATEGORIES[c]}
          </button>
        ))}
      </div>

      <details className="advanced">
        <summary>⚙️ إعدادات متقدمة (المؤقتات والنقاط)</summary>
        <div className="grid-fields">
          {num('mcqTime', 'مؤقت «ماذا تعرف» (ث)', 5, 120)}
          {num('auctionTime', 'مؤقت إجابة المزاد (ث)', 5, 180)}
          {num('bellTime', 'مؤقت إجابة الجرس (ث)', 3, 30)}
          {num('careerClueTime', 'زمن كل تلميح بالمسيرة (ث)', 5, 120)}
          {num('auctionPointsPerAnswer', 'نقاط المزاد لكل إجابة', 0, 100)}
          {num('auctionPenalty', 'خصم فشل المزاد', 0, 200)}
          {num('bellPoints', 'نقاط الجرس', 0, 200)}
          {num('bellPenalty', 'خصم خطأ الجرس', 0, 200)}
          {num('careerMaxPoints', 'نقاط المسيرة من التلميح الأول', 10, 300)}
          {num('careerStep', 'نقص النقاط مع كل تلميح', 0, 100)}
          <label className="field sm">
            <span>عند خطأ الجرس</span>
            <select value={value.bellWrong} onChange={(e) => set('bellWrong', e.target.value as Settings['bellWrong'])}>
              <option value="both">خصم + فرصة للمنافس</option>
              <option value="deduct">خصم فقط</option>
              <option value="pass">فرصة للمنافس فقط</option>
            </select>
          </label>
          <label className="field sm check">
            <input type="checkbox" checked={value.mcqPassOnWrong} onChange={(e) => set('mcqPassOnWrong', e.target.checked)} />
            <span>«ماذا تعرف»: تنتقل الفرصة للمنافس عند الخطأ</span>
          </label>
          <label className="field sm check">
            <input type="checkbox" checked={value.autoStartTimer} onChange={(e) => set('autoStartTimer', e.target.checked)} />
            <span>تشغيل المؤقت تلقائياً عند إظهار السؤال</span>
          </label>
        </div>
      </details>
    </div>
  );
}
