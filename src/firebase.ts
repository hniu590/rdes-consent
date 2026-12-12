import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

// ============================================================
// 🔧 Firebase 設定：在 Firebase 主控台「專案設定 → 一般 → 您的應用程式」複製貼上
//    （這些值本來就會出現在網頁裡，不是密碼；真正的保護在 firestore.rules）
// ============================================================
const firebaseConfig = {
  apiKey: 'AIzaSyAEqByaO-1Idx-fFpIY8E7WPJx8O4LWCR8',
  authDomain: 'rdes-consent.firebaseapp.com',
  projectId: 'rdes-consent',
  appId: '1:258018876273:web:4f08b7129f61837dfb74d0',
};

// 開發測試用：VITE_EMULATOR=1 npm run dev 會連到本機模擬器，不碰正式資料
export const useEmulator = import.meta.env.VITE_EMULATOR === '1';

export const isFirebaseConfigured = useEmulator || !firebaseConfig.apiKey.startsWith('REPLACE');

export const app = initializeApp(useEmulator ? { ...firebaseConfig, apiKey: 'demo', projectId: 'demo-rdes' } : firebaseConfig);
export const db = getFirestore(app);
if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080);
