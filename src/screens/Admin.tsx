import { useMemo, useState } from 'react';
import { BUILTIN_QUESTIONS } from '../data';
import { CATEGORIES, DIFFICULTY, ROUNDS } from '../data/meta';
import { getBank, invalidateBank } from '../lib/bank';
import { fileToDataUrl } from '../lib/image';
import { storage } from '../lib/storage';
import { uid } from '../lib/util';
import type { Category, Difficulty, Question, QuestionType } from '../types';
import { navigate } from '../App';
import { ConfirmButton } from '../components/common';
import { Modal } from './Host';

const TYPES: QuestionType[] = ['mcq', 'auction', 'bell', 'career'];
const BUILTIN_IDS = new Set(BUILTIN_QUESTIONS.map((q) => q.id));

function blank(type: QuestionType): Question {
  const base = { id: uid(`custom-${type}-`), category: 'history' as Category, difficulty: 1 as Difficulty, explanation: '', source: { name: '', url: '' }, custom: true };
  switch (type) {
    case 'mcq':
      return { ...base, type, text: '', answer: '', options: ['', '', '', ''], points: 10 };
    case 'auction':
      return { ...base, type, text: '', answers: [['']], points: 10 };
    case 'bell':
      return { ...base, type, text: '', answer: '', aliases: [], points: 20 };
    case 'career':
      return { ...base, type, category: 'players', answer: '', aliases: [], flag: '⚽', clues: ['', '', ''], points: 60 };
  }
}

function validate(q: Question): string | null {
  if (q.type !== 'career' && !q.text.trim()) return 'نص السؤال مطلوب';
  if (q.type === 'mcq') {
    if (q.options.some((o) => !o.trim())) return 'يجب إدخال 4 اختيارات';
    if (new Set(q.options.map((o) => o.trim())).size !== 4) return 'الاختيارات يجب أن تكون مختلفة';
  }
  if (q.type === 'auction' && q.answers.filter((a) => a[0]?.trim()).length < 2) return 'أدخل إجابتين على الأقل';
  if ((q.type === 'bell' || q.type === 'career') && !q.answer.trim()) return 'الإجابة مطلوبة';
  if (q.type === 'career' && q.clues.filter((c) => c.trim()).length < 2) return 'أدخل تلميحين على الأقل';
  return null;
}

export function AdminScreen() {
  const [ver, setVer] = useState(0);
  const [type, setType] = useState<QuestionType | 'all'>('all');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [diff, setDiff] = useState<Difficulty | 0>(0);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Question | null>(null);
  const [msg, setMsg] = useState('');

  const bank = useMemo(() => getBank(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = storage.hiddenIds();
  const list = bank.filter(
    (q) =>
      (type === 'all' || q.type === type) &&
      (cat === 'all' || q.category === cat) &&
      (!diff || q.difficulty === diff) &&
      (!search || JSON.stringify(q).includes(search))
  );
  const refresh = () => {
    invalidateBank();
    setVer((v) => v + 1);
  };

  const save = (q: Question) => {
    const custom = storage.customQuestions().filter((x) => x.id !== q.id);
    try {
      storage.saveCustomQuestions([...custom, { ...q, custom: true }]);
      setMsg('✔ تم حفظ السؤال');
      setEditing(null);
      refresh();
    } catch (e) {
      setMsg('⚠ ' + (e as Error).message);
    }
  };
  const remove = (q: Question) => {
    storage.saveCustomQuestions(storage.customQuestions().filter((x) => x.id !== q.id));
    if (BUILTIN_IDS.has(q.id)) storage.saveHiddenIds([...new Set([...storage.hiddenIds(), q.id])]);
    refresh();
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ custom: storage.customQuestions(), hidden: storage.hiddenIds() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'champions-challenge-questions.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      const qs: Question[] = Array.isArray(data) ? data : data.custom ?? [];
      const valid = qs.filter((q) => q && q.id && TYPES.includes(q.type) && !validate(q));
      const map = new Map(storage.customQuestions().map((q) => [q.id, q]));
      valid.forEach((q) => map.set(q.id, { ...q, custom: true }));
      storage.saveCustomQuestions([...map.values()]);
      if (!Array.isArray(data) && Array.isArray(data.hidden)) storage.saveHiddenIds([...new Set([...storage.hiddenIds(), ...data.hidden])]);
      setMsg(`✔ تم استيراد ${valid.length} سؤالاً${qs.length - valid.length ? ` (تجاهل ${qs.length - valid.length} غير صالح)` : ''}`);
      refresh();
    } catch {
      setMsg('⚠ ملف غير صالح');
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate('#/')}>→ رجوع</button>
        <h2>🗂️ إدارة بنك الأسئلة</h2>
      </div>
      <section className="card">
        <div className="row gap wrap">
          {TYPES.map((t) => (
            <button key={t} className="btn gold" onClick={() => setEditing(blank(t))}>
              ➕ {ROUNDS[t].icon} {ROUNDS[t].title}
            </button>
          ))}
        </div>
        <div className="row gap wrap" style={{ marginTop: 12 }}>
          <button className="btn sm" onClick={exportJson}>⬇ تصدير الأسئلة المضافة</button>
          <label className="btn sm">
            ⬆ استيراد JSON
            <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
          {hidden.length > 0 && (
            <button
              className="btn sm ghost"
              onClick={() => {
                storage.saveHiddenIds([]);
                refresh();
              }}
            >
              استعادة {hidden.length} سؤالاً مخفياً
            </button>
          )}
          {msg && <span className="muted">{msg}</span>}
        </div>
      </section>

      <section className="card">
        <div className="filters">
          <select value={type} onChange={(e) => setType(e.target.value as QuestionType | 'all')}>
            <option value="all">كل الجولات</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>{ROUNDS[t].title}</option>
            ))}
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value as Category | 'all')}>
            <option value="all">كل المجالات</option>
            {(Object.keys(CATEGORIES) as Category[]).map((c) => (
              <option key={c} value={c}>{CATEGORIES[c]}</option>
            ))}
          </select>
          <select value={diff} onChange={(e) => setDiff(+e.target.value as Difficulty | 0)}>
            <option value={0}>كل المستويات</option>
            {([1, 2, 3] as Difficulty[]).map((d) => (
              <option key={d} value={d}>{DIFFICULTY[d]}</option>
            ))}
          </select>
          <input placeholder="بحث في الأسئلة…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="muted">{list.length} / {bank.length}</span>
        </div>
        <div className="q-table">
          {list.slice(0, 400).map((q) => (
            <div key={q.id} className="q-item">
              <span className="chip">{ROUNDS[q.type].icon}</span>
              <span className={`chip diff-${q.difficulty}`}>{DIFFICULTY[q.difficulty]}</span>
              <div className="grow">
                <div>{q.type === 'career' ? `${q.flag} ${q.answer}` : q.text}</div>
                <small className="muted">
                  {q.type === 'mcq' && `✔ ${q.answer}`}
                  {q.type === 'bell' && `✔ ${q.answer}`}
                  {q.type === 'auction' && `${q.answers.length} إجابة`}
                  {q.type === 'career' && `${q.clues.length} تلميحات`} · {CATEGORIES[q.category]} · {q.points} نقطة {q.source.name && `· ${q.source.name}`}
                </small>
              </div>
              {q.image && <img src={q.image} alt="" className="q-thumb" />}
              {q.custom && <span className="chip gold sm">مضاف</span>}
              <button className="btn sm" onClick={() => setEditing(structuredClone(q))}>✏️</button>
              <ConfirmButton onConfirm={() => remove(q)} />
            </div>
          ))}
          {list.length > 400 && <div className="muted">… استخدم البحث أو الفلاتر لعرض المزيد</div>}
        </div>
      </section>
      {editing && <QuestionForm q={editing} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}

function QuestionForm({ q: initial, onSave, onClose }: { q: Question; onSave: (q: Question) => void; onClose: () => void }) {
  const [q, setQ] = useState<Question>(initial);
  const [err, setErr] = useState('');
  const up = (patch: Partial<Question>) => setQ({ ...q, ...patch } as Question);

  const submit = () => {
    let out = q;
    if (out.type === 'mcq') out = { ...out, options: out.options.map((o) => o.trim()), answer: out.options[0].trim() };
    if (out.type === 'auction') out = { ...out, answers: out.answers.map((a) => a.map((s) => s.trim()).filter(Boolean)).filter((a) => a.length) };
    if (out.type === 'career') out = { ...out, clues: out.clues.map((c) => c.trim()).filter(Boolean) };
    const e = validate(out);
    if (e) return setErr(e);
    onSave(out);
  };

  return (
    <Modal title={`${ROUNDS[q.type].icon} ${initial.custom || !BUILTIN_IDS.has(initial.id) ? 'سؤال' : 'تعديل سؤال أساسي'} — ${ROUNDS[q.type].title}`} onClose={onClose} wide>
      <div className="form">
        {q.type !== 'career' && (
          <label className="field">
            <span>نص السؤال</span>
            <textarea rows={2} value={q.text} onChange={(e) => up({ text: e.target.value } as Partial<Question>)} />
          </label>
        )}
        {q.type === 'mcq' && (
          <div className="grid-fields">
            {q.options.map((o, i, arr) => (
              <label key={i} className={`field ${i === 0 ? 'is-answer' : ''}`}>
                <span>{i === 0 ? '✔ الإجابة الصحيحة' : `اختيار خاطئ ${i}`}</span>
                <input
                  value={o}
                  onChange={(e) => {
                    const opts = arr.slice();
                    opts[i] = e.target.value;
                    up({ options: opts, answer: opts[0] } as Partial<Question>);
                  }}
                />
              </label>
            ))}
          </div>
        )}
        {q.type === 'auction' && (
          <div className="col gap">
            <span className="muted">الإجابات المقبولة — اكتب الصيغ البديلة مفصولة بـ | (مثال: ألمانيا|ألمانيا الغربية)</span>
            {q.answers.map((a, i) => (
              <div key={i} className="row gap">
                <input
                  className="grow"
                  value={a.join('|')}
                  onChange={(e) => {
                    const answers = q.answers.slice();
                    answers[i] = e.target.value.split('|');
                    up({ answers } as Partial<Question>);
                  }}
                />
                <button className="btn sm ghost" onClick={() => up({ answers: q.answers.filter((_, j) => j !== i) } as Partial<Question>)}>✕</button>
              </div>
            ))}
            <button className="btn sm" onClick={() => up({ answers: [...q.answers, ['']] } as Partial<Question>)}>➕ إجابة</button>
          </div>
        )}
        {(q.type === 'bell' || q.type === 'career') && (
          <div className="grid-fields">
            <label className="field">
              <span>{q.type === 'career' ? 'اسم اللاعب' : 'الإجابة'}</span>
              <input value={q.answer} onChange={(e) => up({ answer: e.target.value } as Partial<Question>)} />
            </label>
            <label className="field">
              <span>صيغ بديلة (مفصولة بفاصلة)</span>
              <input value={(q.aliases ?? []).join('، ')} onChange={(e) => up({ aliases: e.target.value.split(/[،,]/).map((s) => s.trim()).filter(Boolean) } as Partial<Question>)} />
            </label>
            {q.type === 'career' && (
              <label className="field sm">
                <span>علم الدولة (رمز تعبيري)</span>
                <input value={q.flag} onChange={(e) => up({ flag: e.target.value } as Partial<Question>)} maxLength={8} />
              </label>
            )}
          </div>
        )}
        {q.type === 'career' && (
          <div className="col gap">
            <span className="muted">التلميحات بالترتيب من الأصعب إلى الأسهل</span>
            {q.clues.map((c, i) => (
              <div key={i} className="row gap">
                <span className="clue-n">{i + 1}</span>
                <input
                  className="grow"
                  value={c}
                  onChange={(e) => {
                    const clues = q.clues.slice();
                    clues[i] = e.target.value;
                    up({ clues } as Partial<Question>);
                  }}
                />
                <button className="btn sm ghost" onClick={() => up({ clues: q.clues.filter((_, j) => j !== i) } as Partial<Question>)}>✕</button>
              </div>
            ))}
            {q.clues.length < 10 && <button className="btn sm" onClick={() => up({ clues: [...q.clues, ''] } as Partial<Question>)}>➕ تلميح</button>}
          </div>
        )}
        <div className="grid-fields">
          <label className="field sm">
            <span>المجال</span>
            <select value={q.category} onChange={(e) => up({ category: e.target.value as Category })}>
              {(Object.keys(CATEGORIES) as Category[]).map((c) => (
                <option key={c} value={c}>{CATEGORIES[c]}</option>
              ))}
            </select>
          </label>
          <label className="field sm">
            <span>الصعوبة</span>
            <select value={q.difficulty} onChange={(e) => up({ difficulty: +e.target.value as Difficulty })}>
              {([1, 2, 3] as Difficulty[]).map((d) => (
                <option key={d} value={d}>{DIFFICULTY[d]}</option>
              ))}
            </select>
          </label>
          <label className="field sm">
            <span>النقاط</span>
            <input type="number" min={0} max={500} value={q.points} onChange={(e) => up({ points: +e.target.value || 0 })} />
          </label>
        </div>
        <label className="field">
          <span>شرح مختصر للإجابة</span>
          <input value={q.explanation} onChange={(e) => up({ explanation: e.target.value })} />
        </label>
        <div className="grid-fields">
          <label className="field sm">
            <span>اسم المصدر</span>
            <input value={q.source.name} onChange={(e) => up({ source: { ...q.source, name: e.target.value } })} placeholder="FIFA / UEFA / Wikipedia" />
          </label>
          <label className="field sm">
            <span>رابط المصدر</span>
            <input value={q.source.url} onChange={(e) => up({ source: { ...q.source, url: e.target.value } })} placeholder="https://" dir="ltr" />
          </label>
        </div>
        <div className="row gap center-v">
          <label className="btn sm">
            🖼️ {q.type === 'career' ? 'صورة اللاعب' : 'صورة / شعار'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  up({ image: await fileToDataUrl(f, 480) });
                } catch (x) {
                  setErr((x as Error).message);
                }
              }}
            />
          </label>
          {q.image && (
            <>
              <img src={q.image} alt="" className="q-thumb" />
              <button className="btn sm ghost" onClick={() => up({ image: undefined })}>إزالة الصورة</button>
            </>
          )}
        </div>
        {err && <div className="err">{err}</div>}
        <div className="row gap">
          <button className="btn gold" onClick={submit}>💾 حفظ</button>
          <button className="btn ghost" onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </Modal>
  );
}
