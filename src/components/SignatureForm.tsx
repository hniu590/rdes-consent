import { useMemo, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  CLASSES_PER_GRADE,
  CONSENT_PARAGRAPHS,
  CONSENT_VERSION,
  MAX_SEAT,
  PRIVACY_ITEMS,
  SCHOOL_FULL_NAME,
  SCHOOL_YEAR,
  gradeOptions,
} from '../config';
import { exportSignature, signatureStrokeCount } from '../utils/signature';

const RELATIONS = ['父親', '母親', '監護人', '其他'];
const PEN_COLORS = [
  { value: '#111827', label: '黑' },
  { value: '#1d4ed8', label: '藍' },
];

type Form = {
  grade: string;
  cls: string;
  seat: string;
  studentName: string;
  parentName: string;
  relation: string;
  isAgreed: '' | 'yes' | 'no';
  readPrivacy: boolean;
};

const EMPTY: Form = {
  grade: '', cls: '', seat: '', studentName: '', parentName: '', relation: '', isAgreed: '', readPrivacy: false,
};

const selectCls =
  'w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-3 text-lg font-bold text-slate-800 focus:border-indigo-500 focus:outline-none';
const inputCls = selectCls;

export default function SignatureForm() {
  const sig = useRef<SignatureCanvas>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].value);
  const [penWidth, setPenWidth] = useState(2.5);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [confirming, setConfirming] = useState<null | string>(null); // 待確認的簽名 data URL
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<null | { id: string; signature: string; signedAt: Date; form: Form }>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState('');

  const classCount = form.grade ? CLASSES_PER_GRADE[Number(form.grade)] ?? 0 : 0;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const missing = useMemo(() => {
    const m: string[] = [];
    if (!form.grade) m.push('年級');
    if (!form.cls) m.push('班級');
    if (!form.seat) m.push('座號');
    if (!form.studentName.trim()) m.push('學生姓名');
    if (!form.parentName.trim()) m.push('家長姓名');
    if (!form.relation) m.push('與學生關係');
    if (!form.isAgreed) m.push('同意／不同意');
    if (!form.readPrivacy) m.push('勾選已閱讀個資告知');
    return m;
  }, [form]);

  const startConfirm = () => {
    setError('');
    if (missing.length) {
      setError(`還沒完成：${missing.join('、')}`);
      return;
    }
    const pad = sig.current;
    if (!pad || pad.isEmpty() || signatureStrokeCount(pad) < 1) {
      setError('請在簽名框內簽名');
      return;
    }
    setConfirming(exportSignature(pad.getCanvas()));
  };

  const submit = async () => {
    if (!confirming) return;
    setSaving(true);
    setError('');
    try {
      if (!isFirebaseConfigured) throw new Error('系統尚未設定 Firebase（管理者請看 README）');
      // 基本資料和簽名圖分開存：後台列表只讀小小的基本資料，看簽名或產 PDF 時才讀圖
      const ref = doc(collection(db, 'signatures'));
      const batch = writeBatch(db);
      batch.set(ref, {
        schoolYear: SCHOOL_YEAR,
        consentVersion: CONSENT_VERSION,
        grade: Number(form.grade),
        cls: Number(form.cls),
        seat: Number(form.seat),
        studentName: form.studentName.trim(),
        parentName: form.parentName.trim(),
        relation: form.relation,
        isAgreed: form.isAgreed === 'yes',
        timestamp: serverTimestamp(),
      });
      batch.set(doc(db, 'signatureImages', ref.id), { schoolYear: SCHOOL_YEAR, signature: confirming });
      await batch.commit();
      setDone({ id: ref.id, signature: confirming, signedAt: new Date(), form });
      setConfirming(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      console.error(e);
      setError('送出失敗，請確認網路後再試一次。若一直失敗，請改用紙本同意書。');
      setConfirming(null);
    } finally {
      setSaving(false);
    }
  };

  const downloadPdf = async () => {
    if (!done) return;
    setPdfBusy(true);
    try {
      const f = done.form;
      const data = {
        grade: Number(f.grade), cls: Number(f.cls), seat: Number(f.seat),
        studentName: f.studentName.trim(), parentName: f.parentName.trim(), relation: f.relation,
        isAgreed: f.isAgreed === 'yes', signature: done.signature, signedAt: done.signedAt, recordId: done.id,
      };
      // PDF 工具比較大，按下按鈕才載入，讓家長開頁面更快
      const { renderConsentPdf, consentFileName, downloadBlob } = await import('../utils/pdf');
      downloadBlob(await renderConsentPdf(data), consentFileName(data));
    } catch (e) {
      console.error(e);
      alert('PDF 產生失敗，請直接截圖這個畫面留存。');
    } finally {
      setPdfBusy(false);
    }
  };

  // ───────────── 完成畫面 ─────────────
  if (done) {
    const f = done.form;
    const agreed = f.isAgreed === 'yes';
    return (
      <div className="rounded-3xl bg-white p-6 text-center shadow-xl sm:p-10">
        <div className="text-6xl">✅</div>
        <h2 className="mt-3 text-3xl font-extrabold text-slate-800">簽署完成，謝謝您！</h2>
        <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-slate-50 p-4 text-left text-lg leading-8 text-slate-700">
          <div>{f.grade} 年 {f.cls} 班 {f.seat} 號　{f.studentName}</div>
          <div>家長：{f.parentName}（{f.relation}）</div>
          <div className={agreed ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
            意願：{agreed ? '同意授權' : '不同意授權'}
          </div>
          <div className="text-sm text-slate-500">紀錄編號 {done.id}</div>
        </div>
        <button
          onClick={downloadPdf}
          disabled={pdfBusy}
          className="mt-6 w-full max-w-sm rounded-full bg-indigo-600 px-6 py-4 text-lg font-bold text-white shadow-lg disabled:opacity-60"
        >
          {pdfBusy ? '產生中…' : '📄 下載同意書 PDF 留存'}
        </button>
        <p className="mt-3 text-sm text-slate-500">
          系統不會寄 Email。若手機無法下載，直接截圖這個畫面即可。
          <br />如需更改，請重新填寫一次，學校以最後一次為準。
        </p>
        <button onClick={() => { setDone(null); setForm(EMPTY); }} className="mt-4 text-sm font-bold text-indigo-600 underline">
          幫另一位孩子填寫
        </button>
      </div>
    );
  }

  // ───────────── 填寫畫面 ─────────────
  return (
    <div className="space-y-5">
      {/* 同意書內容 */}
      <section className="rounded-3xl bg-white p-5 shadow-lg sm:p-7">
        <h2 className="mb-3 text-xl font-extrabold text-slate-800">📜 同意書內容</h2>
        <div className="space-y-2 text-base leading-7 text-slate-700">
          <p>親愛的家長您好：</p>
          {CONSENT_PARAGRAPHS.map((p) => <p key={p}>{p}</p>)}
        </div>
      </section>

      {/* 個資告知 */}
      <section className="rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-5 sm:p-7">
        <h2 className="text-xl font-extrabold text-emerald-900">🔒 您的資料會放在哪裡？</h2>
        <ul className="mt-2 space-y-1 text-base text-emerald-900">
          <li>✔ 只存在本校專用資料庫，<b>只有學校承辦人員看得到</b></li>
          <li>✔ 簽名<b>不會產生公開網址</b>，也不會寄 Email</li>
          <li>✔ 學年度結束後統一刪除</li>
        </ul>
        <button type="button" onClick={() => setShowPrivacy((s) => !s)} className="mt-2 text-sm font-bold text-emerald-800 underline">
          {showPrivacy ? '收起完整告知事項' : '看完整個資告知事項'}
        </button>
        {showPrivacy && (
          <dl className="mt-3 space-y-2 rounded-2xl bg-white p-4 text-sm leading-6 text-slate-700">
            {PRIVACY_ITEMS.map((it) => (
              <div key={it.title}>
                <dt className="inline font-bold">{it.title}：</dt>
                <dd className="inline">{it.body}</dd>
              </div>
            ))}
          </dl>
        )}
        <label className="mt-3 flex items-center gap-3 text-base font-bold text-emerald-900">
          <input type="checkbox" className="h-6 w-6 accent-emerald-600" checked={form.readPrivacy} onChange={(e) => set('readPrivacy', e.target.checked)} />
          我已閱讀個人資料蒐集告知事項
        </label>
      </section>

      {/* 意願 */}
      <section className="rounded-3xl bg-white p-5 shadow-lg sm:p-7">
        <h2 className="mb-3 text-xl font-extrabold text-slate-800">✋ 您的意願</h2>
        <div className="grid grid-cols-2 gap-3">
          {(['yes', 'no'] as const).map((v) => {
            const active = form.isAgreed === v;
            const yes = v === 'yes';
            return (
              <button
                key={v}
                type="button"
                onClick={() => set('isAgreed', v)}
                className={`rounded-2xl border-2 px-3 py-4 text-lg font-extrabold transition ${
                  active
                    ? yes ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-slate-200 text-slate-400'
                }`}
                aria-pressed={active}
              >
                {active ? '◉' : '○'} {yes ? '我同意授權' : '我不同意授權'}
              </button>
            );
          })}
        </div>
      </section>

      {/* 基本資料 */}
      <section className="rounded-3xl bg-white p-5 shadow-lg sm:p-7">
        <h2 className="mb-1 text-xl font-extrabold text-slate-800">🧒 學生與家長資料</h2>
        <p className="mb-4 text-sm text-slate-500">{SCHOOL_FULL_NAME}</p>
        <div className="grid grid-cols-3 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-slate-600">年級</span>
            <select className={selectCls} value={form.grade} onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value, cls: '' }))}>
              <option value="">選擇</option>
              {gradeOptions.map((g) => <option key={g} value={g}>{g} 年</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-slate-600">班級</span>
            <select className={selectCls} value={form.cls} disabled={!form.grade} onChange={(e) => set('cls', e.target.value)}>
              <option value="">選擇</option>
              {Array.from({ length: classCount }, (_, i) => i + 1).map((c) => <option key={c} value={c}>{c} 班</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-slate-600">座號</span>
            <select className={selectCls} value={form.seat} onChange={(e) => set('seat', e.target.value)}>
              <option value="">選擇</option>
              {Array.from({ length: MAX_SEAT }, (_, i) => i + 1).map((s) => <option key={s} value={s}>{s} 號</option>)}
            </select>
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-slate-600">學生姓名</span>
            <input className={inputCls} maxLength={20} value={form.studentName} onChange={(e) => set('studentName', e.target.value)} autoComplete="off" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-slate-600">家長姓名</span>
            <input className={inputCls} maxLength={20} value={form.parentName} onChange={(e) => set('parentName', e.target.value)} autoComplete="name" />
          </label>
        </div>
        <div className="mt-3">
          <span className="mb-1 block text-sm font-bold text-slate-600">與學生關係</span>
          <div className="grid grid-cols-4 gap-2">
            {RELATIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => set('relation', r)}
                className={`rounded-xl border-2 py-2.5 font-bold ${form.relation === r ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 簽名 */}
      <section className="rounded-3xl bg-white p-5 shadow-lg sm:p-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-slate-800">✍️ 家長簽名</h2>
          <div className="flex items-center gap-2">
            {PEN_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setPenColor(c.value)}
                className={`h-8 w-8 rounded-full border-4 ${penColor === c.value ? 'border-slate-300' : 'border-transparent'}`}
                style={{ background: c.value }}
                aria-label={`${c.label}色筆`}
              />
            ))}
            {[1.5, 2.5, 4].map((w, i) => (
              <button
                key={w}
                type="button"
                onClick={() => setPenWidth(w)}
                className={`rounded-lg px-2 py-1 text-sm font-bold ${penWidth === w ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-500'}`}
              >
                {['細', '中', '粗'][i]}
              </button>
            ))}
          </div>
        </div>
        <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
          <SignatureCanvas
            ref={sig}
            clearOnResize={false} // 手機捲動時網址列伸縮會觸發 resize，不要清掉簽名
            penColor={penColor}
            minWidth={penWidth * 0.6}
            maxWidth={penWidth * 1.4}
            canvasProps={{ className: 'w-full h-56 sm:h-64 touch-none' }}
          />
          <span className="pointer-events-none absolute bottom-2 left-4 text-sm text-slate-300">請在框內簽名</span>
          <button
            type="button"
            onClick={() => sig.current?.clear()}
            className="absolute right-3 top-3 rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-600 shadow"
          >
            🧽 重簽
          </button>
        </div>
      </section>

      {error && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-base font-bold text-rose-700" role="alert">⚠️ {error}</p>}

      <button
        type="button"
        onClick={startConfirm}
        className="w-full rounded-2xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 py-5 text-xl font-extrabold text-white shadow-xl"
      >
        下一步：確認資料
      </button>

      {/* 確認視窗 */}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-2xl font-extrabold text-slate-800">請確認資料</h3>
            <div className="mt-3 space-y-1 text-lg text-slate-700">
              <div>{form.grade} 年 {form.cls} 班 {form.seat} 號　<b>{form.studentName.trim()}</b></div>
              <div>家長：{form.parentName.trim()}（{form.relation}）</div>
              <div className={form.isAgreed === 'yes' ? 'font-extrabold text-emerald-700' : 'font-extrabold text-rose-700'}>
                {form.isAgreed === 'yes' ? '✅ 同意授權' : '❌ 不同意授權'}
              </div>
            </div>
            <img src={confirming} alt="您的簽名" className="mt-3 h-24 w-full rounded-xl border bg-slate-50 object-contain" />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => setConfirming(null)} disabled={saving} className="rounded-2xl bg-slate-100 py-4 text-lg font-bold text-slate-600">
                返回修改
              </button>
              <button onClick={submit} disabled={saving} className="rounded-2xl bg-indigo-600 py-4 text-lg font-extrabold text-white disabled:opacity-60">
                {saving ? '送出中…' : '確認送出'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
