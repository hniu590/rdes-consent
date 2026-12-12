import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { db, isFirebaseConfigured } from '../firebase';
import { auth } from '../firebaseAuth';
import {
  ADMIN_EMAILS, CLASSES_PER_GRADE, SCHOOL_FULL_NAME, SCHOOL_YEAR, classKey, classLabel, gradeOptions,
} from '../config';
import type { ClassRoster, ConsentRecord } from '../types';
import { classStatus, parseRoster, summarize, type SigLite, type StatusRow } from '../utils/status';
import { consentFileName, downloadBlob, renderConsentPdf } from '../utils/pdf';

type Sig = SigLite & ConsentRecord & { id: string };
type Tab = 'overview' | 'class' | 'roster' | 'cleanup';

const isAdminEmail = (e?: string | null) => Boolean(e && ADMIN_EMAILS.includes(e.trim().toLowerCase()));

// ───────────────────────── 登入 ─────────────────────────
function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pw);
    } catch {
      setMsg('登入失敗：帳號或密碼錯誤');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={go} className="mx-auto mt-16 max-w-sm space-y-3 rounded-3xl bg-white p-7 shadow-xl">
      <h1 className="text-2xl font-extrabold text-slate-800">🔐 管理後台登入</h1>
      <p className="text-sm text-slate-500">{SCHOOL_FULL_NAME}｜肖像授權同意書</p>
      <input className="w-full rounded-xl border-2 px-3 py-3" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
      <input className="w-full rounded-xl border-2 px-3 py-3" type="password" placeholder="密碼" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
      {msg && <p className="font-bold text-rose-600">{msg}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white disabled:opacity-60">{busy ? '登入中…' : '登入'}</button>
      <a href="#/" className="block text-center text-sm text-slate-500 underline">回家長簽名頁</a>
    </form>
  );
}

// ───────────────────────── 後台 ─────────────────────────
export default function Admin() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (!isFirebaseConfigured) return <p className="p-10 text-center text-lg">尚未設定 Firebase，請依 README 完成設定。</p>;
  if (user === undefined) return <p className="p-10 text-center">載入中…</p>;
  if (!user) return <Login />;
  if (!isAdminEmail(user.email)) {
    return (
      <div className="mx-auto mt-16 max-w-sm rounded-3xl bg-white p-7 text-center shadow-xl">
        <p className="text-lg font-bold text-rose-600">此帳號沒有管理權限</p>
        <button onClick={() => signOut(auth)} className="mt-4 rounded-xl bg-slate-100 px-4 py-2 font-bold">登出</button>
      </div>
    );
  }
  return <Dashboard user={user} />;
}

const allClasses = gradeOptions.flatMap((g) =>
  Array.from({ length: CLASSES_PER_GRADE[g] }, (_, i) => ({ grade: g, cls: i + 1 })),
);

function Dashboard({ user }: { user: User }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [sigs, setSigs] = useState<Sig[]>([]);
  const [rosters, setRosters] = useState<Map<string, ClassRoster>>(new Map());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [current, setCurrent] = useState(allClasses[0] ?? { grade: 1, cls: 1 });

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [sigSnap, rosterSnap] = await Promise.all([
        getDocs(query(collection(db, 'signatures'), where('schoolYear', '==', SCHOOL_YEAR))),
        getDocs(collection(db, 'roster')),
      ]);
      setSigs(sigSnap.docs.map((d) => {
        const data = d.data() as ConsentRecord;
        return { ...data, id: d.id, time: data.timestamp?.toMillis() ?? 0 };
      }));
      const m = new Map<string, ClassRoster>();
      rosterSnap.docs.forEach((d) => m.set(d.id, d.data() as ClassRoster));
      setRosters(m);
    } catch (e) {
      console.error(e);
      setErr('讀取資料失敗（可能是權限或網路問題）');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const statusOf = useCallback(
    (grade: number, cls: number) =>
      classStatus(
        rosters.get(classKey(grade, cls))?.students ?? null,
        sigs.filter((s) => s.grade === grade && s.cls === cls),
      ),
    [rosters, sigs],
  );

  const tabs: [Tab, string][] = [['overview', '📊 全校總覽'], ['class', '📋 班級明細'], ['roster', '👥 名冊'], ['cleanup', '🗑️ 清除資料']];

  return (
    <div className="mx-auto max-w-5xl p-3 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800">肖像授權同意書｜管理後台</h1>
          <p className="text-sm text-slate-500">{SCHOOL_FULL_NAME}・{SCHOOL_YEAR} 學年度・{user.email}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="rounded-xl bg-white px-3 py-2 text-sm font-bold shadow">🔄 重新整理</button>
          <button onClick={() => signOut(auth)} className="rounded-xl bg-white px-3 py-2 text-sm font-bold shadow">登出</button>
        </div>
      </header>
      <nav className="mb-4 grid grid-cols-4 gap-1 rounded-2xl bg-white p-1 shadow">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-xl py-2.5 text-sm font-bold sm:text-base ${tab === k ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>
            {label}
          </button>
        ))}
      </nav>
      {loading && (sigs.length > 0 || rosters.size > 0) && <p className="mb-3 text-sm text-slate-500">更新中…</p>}
      {err && <p className="mb-3 rounded-xl bg-rose-50 p-3 font-bold text-rose-700">{err}</p>}
      {loading && !sigs.length && !rosters.size ? (
        <p className="p-10 text-center text-slate-500">載入中…</p>
      ) : tab === 'overview' ? (
        <Overview statusOf={statusOf} rosters={rosters} onPick={(g, c) => { setCurrent({ grade: g, cls: c }); setTab('class'); }} />
      ) : tab === 'class' ? (
        <ClassView current={current} setCurrent={setCurrent} rows={statusOf(current.grade, current.cls)} hasRoster={rosters.has(classKey(current.grade, current.cls))} />
      ) : tab === 'roster' ? (
        <RosterView rosters={rosters} onSaved={load} />
      ) : (
        <Cleanup sigs={sigs} rosterCount={rosters.size} onDone={load} />
      )}
    </div>
  );
}

// ───────────────────────── 全校總覽 ─────────────────────────
function Overview({ statusOf, rosters, onPick }: {
  statusOf: (g: number, c: number) => StatusRow<Sig>[];
  rosters: Map<string, ClassRoster>;
  onPick: (g: number, c: number) => void;
}) {
  const data = allClasses.map((c) => ({ ...c, rows: statusOf(c.grade, c.cls), sum: summarize(statusOf(c.grade, c.cls)) }));
  const total = data.reduce(
    (a, d) => ({ total: a.total + d.sum.total, agreed: a.agreed + d.sum.agreed, declined: a.declined + d.sum.declined, missing: a.missing + d.sum.missing }),
    { total: 0, agreed: 0, declined: 0, missing: 0 },
  );

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const label = { agreed: '同意', declined: '不同意', missing: '未繳' } as const;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.map((d) => ({
      班級: classLabel(d.grade, d.cls), 名冊人數: d.sum.total, 同意: d.sum.agreed, 不同意: d.sum.declined, 未繳: d.sum.missing, 需核對: d.sum.warnings,
    }))), '全校總覽');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.flatMap((d) => d.rows.map((r) => ({
      年級: d.grade, 班級: d.cls, 座號: r.seat,
      名冊姓名: r.rosterName ?? '（名冊沒有此座號）',
      狀態: label[r.status],
      家長填的學生姓名: r.latest?.studentName ?? '',
      家長姓名: r.latest?.parentName ?? '',
      關係: r.latest?.relation ?? '',
      簽署時間: r.latest?.time ? new Date(r.latest.time).toLocaleString('zh-TW', { hour12: false }) : '',
      簽署次數: r.count || '',
      備註: [r.nameMismatch ? '姓名與名冊不同' : '', r.count > 1 ? '重簽，以最後一次為準' : ''].filter(Boolean).join('；'),
      紀錄編號: r.latest?.id ?? '',
    })))), '全部明細');
    XLSX.writeFile(wb, `${SCHOOL_YEAR}學年度_肖像授權_全校統計.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="名冊學生" value={total.total} cls="text-slate-800" />
        <Stat label="同意" value={total.agreed} cls="text-emerald-600" />
        <Stat label="不同意" value={total.declined} cls="text-rose-600" />
        <Stat label="未繳" value={total.missing} cls="text-amber-600" />
      </div>
      {rosters.size === 0 && (
        <p className="rounded-2xl bg-amber-50 p-4 font-bold text-amber-800">還沒匯入名冊，系統無法算出「未繳」。請先到「👥 名冊」貼上全校名單。</p>
      )}
      <div className="flex justify-end">
        <button onClick={exportExcel} className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white shadow">📥 匯出全校 Excel</button>
      </div>
      <div className="overflow-hidden rounded-2xl bg-white shadow">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-sm text-slate-500">
            <tr><th className="p-3">班級</th><th className="p-3">進度</th><th className="p-3 text-right">同意</th><th className="p-3 text-right">不同意</th><th className="p-3 text-right">未繳</th></tr>
          </thead>
          <tbody>
            {data.map((d) => {
              const s = d.sum;
              const pct = (n: number) => (s.total ? (n / s.total) * 100 : 0);
              return (
                <tr key={classKey(d.grade, d.cls)} onClick={() => onPick(d.grade, d.cls)} className="cursor-pointer border-t hover:bg-indigo-50">
                  <td className="p-3 font-bold whitespace-nowrap">
                    {classLabel(d.grade, d.cls)}
                    {s.warnings > 0 && <span className="ml-1 text-amber-600" title="有需要核對的資料">⚠️</span>}
                  </td>
                  <td className="w-2/5 p-3">
                    {s.total ? (
                      <div className="flex h-3 overflow-hidden rounded-full bg-amber-200" title={`已繳 ${s.agreed + s.declined}/${s.total}`}>
                        <div className="bg-emerald-500" style={{ width: `${pct(s.agreed)}%` }} />
                        <div className="bg-rose-500" style={{ width: `${pct(s.declined)}%` }} />
                      </div>
                    ) : <span className="text-xs text-slate-400">無名冊</span>}
                  </td>
                  <td className="p-3 text-right font-bold text-emerald-600">{s.agreed}</td>
                  <td className="p-3 text-right font-bold text-rose-600">{s.declined}</td>
                  <td className="p-3 text-right font-bold text-amber-600">{s.total ? s.missing : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-500">點班級可看明細。進度條：綠＝同意、紅＝不同意、黃＝未繳。</p>
    </div>
  );
}

function Stat({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 text-center shadow">
      <div className={`text-3xl font-extrabold ${cls}`}>{value}</div>
      <div className="text-sm font-bold text-slate-500">{label}</div>
    </div>
  );
}

// ───────────────────────── 班級明細 ─────────────────────────
async function loadImage(id: string): Promise<string> {
  const snap = await getDoc(doc(db, 'signatureImages', id));
  return (snap.data()?.signature as string | undefined) ?? '';
}

async function pdfFor(s: Sig): Promise<Blob> {
  return renderConsentPdf({
    grade: s.grade, cls: s.cls, seat: s.seat, studentName: s.studentName, parentName: s.parentName,
    relation: s.relation, isAgreed: s.isAgreed, signature: await loadImage(s.id),
    signedAt: s.time ? new Date(s.time) : new Date(), consentVersion: s.consentVersion, recordId: s.id,
  });
}

function ClassView({ current, setCurrent, rows, hasRoster }: {
  current: { grade: number; cls: number };
  setCurrent: (c: { grade: number; cls: number }) => void;
  rows: StatusRow<Sig>[];
  hasRoster: boolean;
}) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState('');
  const sum = summarize(rows);

  const showImages = async () => {
    setBusy('讀取簽名中…');
    const ids = rows.flatMap((r) => (r.latest ? [r.latest.id] : []));
    const entries = await Promise.all(ids.map(async (id) => [id, await loadImage(id)] as const));
    setImages(Object.fromEntries(entries));
    setBusy('');
  };

  const zipAll = async () => {
    const list = rows.flatMap((r) => (r.latest ? [r.latest] : []));
    if (!list.length) return;
    const zip = new JSZip();
    for (let i = 0; i < list.length; i++) {
      setBusy(`產生 PDF ${i + 1}/${list.length}…`);
      zip.file(consentFileName(list[i]), await pdfFor(list[i]));
    }
    setBusy('打包中…');
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `${current.grade}年${current.cls}班_肖像授權同意書.zip`);
    setBusy('');
  };

  const copyList = (status: 'missing' | 'declined') => {
    const names = rows.filter((r) => r.rosterName && r.status === status).map((r) => `${r.seat}號${r.rosterName}`);
    const title = status === 'missing' ? '尚未繳交' : '不同意授權（拍照請避開）';
    const text = `${classLabel(current.grade, current.cls)} 肖像授權同意書${title}：${names.length ? names.join('、') : '無'}`;
    void navigator.clipboard?.writeText(text);
    setCopied(text);
  };

  const badge = (r: StatusRow<Sig>) =>
    r.status === 'agreed' ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-sm font-bold text-emerald-700">同意</span>
      : r.status === 'declined' ? <span className="rounded-full bg-rose-100 px-2 py-0.5 text-sm font-bold text-rose-700">不同意</span>
        : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-700">未繳</span>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow">
        <select
          className="rounded-xl border-2 px-3 py-2 font-bold"
          value={classKey(current.grade, current.cls)}
          onChange={(e) => { const [g, c] = e.target.value.split('-').map(Number); setCurrent({ grade: g, cls: c }); setImages({}); }}
        >
          {allClasses.map((c) => <option key={classKey(c.grade, c.cls)} value={classKey(c.grade, c.cls)}>{classLabel(c.grade, c.cls)}</option>)}
        </select>
        <span className="text-sm font-bold text-slate-600">
          同意 {sum.agreed}・不同意 {sum.declined}{hasRoster ? `・未繳 ${sum.missing}` : '・（無名冊）'}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button onClick={() => copyList('missing')} disabled={!hasRoster} className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-800 disabled:opacity-40">📋 複製未繳名單</button>
          <button onClick={() => copyList('declined')} className="rounded-xl bg-rose-100 px-3 py-2 text-sm font-bold text-rose-800">📋 複製不同意名單</button>
          <button onClick={showImages} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold">✍️ 顯示簽名</button>
          <button onClick={zipAll} className="rounded-xl bg-indigo-600 px-3 py-2 text-sm font-bold text-white">📦 整班 PDF</button>
        </div>
      </div>
      {copied && <p className="rounded-xl bg-slate-800 p-3 text-sm text-white">已複製：{copied}</p>}
      {busy && <p className="rounded-xl bg-indigo-50 p-3 font-bold text-indigo-700">{busy}</p>}
      {!rows.length && <p className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow">這班還沒有名冊，也還沒有人簽。</p>}
      <div className="grid gap-2">
        {rows.map((r) => (
          <div key={r.seat} className={`flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow ${r.rosterName === null || r.nameMismatch ? 'ring-2 ring-amber-400' : ''}`}>
            <span className="w-12 text-center text-lg font-extrabold text-slate-700">{r.seat}</span>
            <div className="min-w-32 flex-1">
              <div className="font-bold">
                {r.rosterName ?? r.latest?.studentName} {badge(r)}
                {r.count > 1 && <span className="ml-1 text-xs text-slate-500">（簽了 {r.count} 次，取最後一次）</span>}
              </div>
              {r.latest && (
                <div className="text-sm text-slate-500">
                  {r.latest.parentName}（{r.latest.relation}）・{r.latest.time ? new Date(r.latest.time).toLocaleString('zh-TW', { hour12: false }) : ''}
                </div>
              )}
              {r.rosterName === null && <div className="text-sm font-bold text-amber-700">⚠️ 名冊沒有這個座號，請核對</div>}
              {r.nameMismatch && <div className="text-sm font-bold text-amber-700">⚠️ 家長填「{r.latest?.studentName}」，和名冊不同</div>}
            </div>
            {r.latest && images[r.latest.id] && <img src={images[r.latest.id]} alt="簽名" className="h-12 max-w-40 object-contain" />}
            {r.latest && (
              <button
                onClick={async () => { setBusy('產生 PDF…'); downloadBlob(await pdfFor(r.latest!), consentFileName(r.latest!)); setBusy(''); }}
                className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold"
              >
                📄 PDF
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── 名冊 ─────────────────────────
function RosterView({ rosters, onSaved }: { rosters: Map<string, ClassRoster>; onSaved: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const parsed = useMemo(() => parseRoster(text), [text]);
  const groups = useMemo(() => {
    const m = new Map<string, ClassRoster>();
    for (const r of parsed.rows) {
      const k = classKey(r.grade, r.cls);
      if (!m.has(k)) m.set(k, { grade: r.grade, cls: r.cls, students: [] });
      m.get(k)!.students.push({ seat: r.seat, name: r.name });
    }
    return m;
  }, [parsed]);

  const save = async () => {
    if (!groups.size || parsed.errors.length) return;
    if (!window.confirm(`要儲存 ${groups.size} 個班的名冊嗎？這些班原本的名冊會被取代。`)) return;
    try {
      const batch = writeBatch(db);
      groups.forEach((g, k) => batch.set(doc(db, 'roster', k), { ...g, updatedAt: serverTimestamp() }));
      await batch.commit();
    } catch (e) {
      console.error(e);
      setMsg('❌ 儲存失敗，請稍後再試');
      return;
    }
    setMsg(`✅ 已儲存 ${groups.size} 個班`);
    setText('');
    await onSaved();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 shadow">
        <h2 className="text-lg font-extrabold">貼上名冊</h2>
        <p className="mt-1 text-sm text-slate-600">
          從 Excel 選取四欄「<b>年級　班級　座號　姓名</b>」直接複製貼上（第一行標題可有可無）。可以一次貼全校，也可以只貼某幾班；只會取代有貼到的班。
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          placeholder={'年級\t班級\t座號\t姓名\n1\t6\t1\t王小明\n1\t6\t2\t李小華'}
          className="mt-2 w-full rounded-xl border-2 p-3 font-mono text-sm"
        />
        {text && (
          <div className="mt-2 text-sm">
            <p className="font-bold text-slate-700">讀到 {parsed.rows.length} 位學生、{groups.size} 個班</p>
            {parsed.errors.map((e) => <p key={e} className="font-bold text-rose-600">✖ {e}</p>)}
          </div>
        )}
        <button onClick={save} disabled={!groups.size || parsed.errors.length > 0} className="mt-3 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white disabled:opacity-40">
          儲存名冊
        </button>
        {msg && <p className="mt-2 font-bold text-emerald-700">{msg}</p>}
      </div>
      <div className="rounded-2xl bg-white p-4 shadow">
        <h2 className="mb-2 text-lg font-extrabold">目前名冊</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {allClasses.map((c) => {
            const r = rosters.get(classKey(c.grade, c.cls));
            return (
              <div key={classKey(c.grade, c.cls)} className={`rounded-xl p-2 text-center text-sm ${r ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-400'}`}>
                <div className="font-bold">{classLabel(c.grade, c.cls)}</div>
                <div>{r ? `${r.students.length} 人` : '未匯入'}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── 清除資料 ─────────────────────────
function Cleanup({ sigs, rosterCount, onDone }: { sigs: Sig[]; rosterCount: number; onDone: () => Promise<void> }) {
  const [typed, setTyped] = useState('');
  const [withRoster, setWithRoster] = useState(false);
  const [busy, setBusy] = useState('');
  const phrase = `刪除${SCHOOL_YEAR}`;

  const run = async () => {
    if (typed !== phrase) return;
    const refs = [
      ...sigs.flatMap((s) => [doc(db, 'signatures', s.id), doc(db, 'signatureImages', s.id)]),
      ...(withRoster ? (await getDocs(collection(db, 'roster'))).docs.map((d) => d.ref) : []),
    ];
    for (let i = 0; i < refs.length; i += 400) {
      setBusy(`刪除中 ${Math.min(i + 400, refs.length)}/${refs.length}…`);
      const b = writeBatch(db);
      refs.slice(i, i + 400).forEach((r) => b.delete(r));
      await b.commit();
    }
    setBusy('✅ 已刪除');
    setTyped('');
    await onDone();
  };

  return (
    <div className="space-y-3 rounded-2xl bg-white p-5 shadow">
      <h2 className="text-lg font-extrabold text-rose-700">學年末清除資料</h2>
      <p className="text-slate-700">
        會永久刪除 <b>{SCHOOL_YEAR} 學年度</b>的 <b>{sigs.length}</b> 筆簽署（含簽名圖），<b>無法復原</b>。
        建議先到「全校總覽」匯出 Excel、需要的班先下載整班 PDF 存到學校電腦。
      </p>
      <label className="flex items-center gap-2 font-bold">
        <input type="checkbox" className="h-5 w-5" checked={withRoster} onChange={(e) => setWithRoster(e.target.checked)} />
        一併刪除名冊（目前 {rosterCount} 個班）
      </label>
      <p className="text-sm text-slate-600">請輸入「<b>{phrase}</b>」確認：</p>
      <input value={typed} onChange={(e) => setTyped(e.target.value)} className="w-full max-w-xs rounded-xl border-2 px-3 py-2" />
      <div>
        <button onClick={run} disabled={typed !== phrase || Boolean(busy && !busy.startsWith('✅'))} className="rounded-xl bg-rose-600 px-5 py-2.5 font-bold text-white disabled:opacity-40">
          永久刪除
        </button>
      </div>
      {busy && <p className="font-bold">{busy}</p>}
    </div>
  );
}
