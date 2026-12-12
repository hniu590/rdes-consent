import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { app, useEmulator } from './firebase';

// 只有後台用到登入，分開放讓家長頁面載入更快
export const auth = getAuth(app);
if (useEmulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
