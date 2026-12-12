// 安全規則測試：要先啟動 Firestore 模擬器（npx firebase emulators:exec --only firestore "node --test scripts/rules.test.mjs"）
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, writeBatch, serverTimestamp, deleteDoc, setDoc, updateDoc } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rdes', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env.cleanup());

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const meta = (o = {}) => ({ schoolYear: '115', consentVersion: '115-1', grade: 1, cls: 6, seat: 3, studentName: '王小明', parentName: '王大明', relation: '父親', isAgreed: true, timestamp: serverTimestamp(), ...o });

async function submit(db, id, m = meta(), img = { schoolYear: '115', signature: PNG }) {
  const b = writeBatch(db);
  b.set(doc(db, 'signatures', id), m);
  if (img) b.set(doc(db, 'signatureImages', id), img);
  return b.commit();
}

const parent = () => env.unauthenticatedContext().firestore();
const admin = () => env.authenticatedContext('a', { email: 'billy20629@ms.tyc.edu.tw' }).firestore();
const stranger = () => env.authenticatedContext('x', { email: 'hacker@gmail.com' }).firestore();

test('家長可以送出（資料＋簽名一起）', async () => { await assertSucceeds(submit(parent(), 'ok1')); });
test('只送資料不送簽名 → 擋', async () => { await assertFails(submit(parent(), 'bad1', meta(), null)); });
test('自己填時間 → 擋', async () => { await assertFails(submit(parent(), 'bad2', meta({ timestamp: new Date(2020, 1, 1) }))); });
test('多塞欄位 → 擋', async () => { await assertFails(submit(parent(), 'bad3', meta({ email: 'a@b.c' }))); });
test('年級超出範圍 → 擋', async () => { await assertFails(submit(parent(), 'bad4', meta({ grade: 9 }))); });
test('簽名不是 PNG → 擋', async () => { await assertFails(submit(parent(), 'bad5', meta(), { schoolYear: '115', signature: 'https://evil' })); });
test('家長讀不到任何資料', async () => {
  await assertFails(getDoc(doc(parent(), 'signatures', 'ok1')));
  await assertFails(getDoc(doc(parent(), 'signatureImages', 'ok1')));
  await assertFails(getDocs(collection(parent(), 'signatures')));
});
test('非管理員登入也讀不到', async () => { await assertFails(getDocs(collection(stranger(), 'signatures'))); });
test('不能覆寫已送出的紀錄', async () => {
  await assertFails(updateDoc(doc(parent(), 'signatures', 'ok1'), { isAgreed: false }));
  await assertFails(submit(parent(), 'ok1', meta({ isAgreed: false })));
  await assertFails(updateDoc(doc(admin(), 'signatures', 'ok1'), { isAgreed: false }));
});
test('家長不能刪', async () => { await assertFails(deleteDoc(doc(parent(), 'signatures', 'ok1'))); });
test('管理員可讀、可刪、可寫名冊', async () => {
  await assertSucceeds(getDocs(collection(admin(), 'signatures')));
  await assertSucceeds(getDoc(doc(admin(), 'signatureImages', 'ok1')));
  await assertSucceeds(setDoc(doc(admin(), 'roster', '1-6'), { grade: 1, cls: 6, students: [] }));
  await assertSucceeds(deleteDoc(doc(admin(), 'signatures', 'ok1')));
});
test('名冊：家長與非管理員都碰不到', async () => {
  await assertFails(getDoc(doc(parent(), 'roster', '1-6')));
  await assertFails(setDoc(doc(stranger(), 'roster', '1-6'), { students: [] }));
});
