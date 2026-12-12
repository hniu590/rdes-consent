import { useEffect, useState, lazy, Suspense } from 'react';
import SignatureForm from './components/SignatureForm';
import { SCHOOL_FULL_NAME, SCHOOL_SHORT_NAME } from './config';

const Admin = lazy(() => import('./components/Admin'));

const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
};

export default function App() {
  const hash = useHash();

  if (hash.startsWith('#/admin')) {
    return (
      <Suspense fallback={<p className="p-10 text-center">載入中…</p>}>
        <Admin />
      </Suspense>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-3 py-6 sm:py-10">
      <header className="mb-6 text-center">
        <p className="text-base font-bold text-indigo-600">{SCHOOL_FULL_NAME}</p>
        <h1 className="mt-1 text-[26px] font-extrabold text-slate-800 sm:text-4xl">學生活動肖像使用授權同意書</h1>
        <p className="mt-2 text-slate-500">家長線上簽名・約 2 分鐘</p>
      </header>
      <main>
        <SignatureForm />
      </main>
      <footer className="mt-10 text-center text-sm text-slate-400">
        © {new Date().getFullYear()} {SCHOOL_SHORT_NAME}・改寫自阿凱老師開源專案（MIT）
        <a href="#/admin" className="ml-2 underline">管理者</a>
      </footer>
    </div>
  );
}
