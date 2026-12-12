import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';

// 用 vite 把 TypeScript 轉成可執行模組再測
const out = await build({ logLevel: 'silent', build: { write: false, lib: { entry: 'src/utils/status.ts', formats: ['es'], fileName: 's' } } });
const code = out[0].output[0].code;
const m = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const sig = (seat, name, agreed, time, id = `${seat}-${time}`) => ({ id, grade: 1, cls: 6, seat, studentName: name, isAgreed: agreed, time });

test('未繳、同意、不同意、重簽取最後一次', () => {
  const roster = [{ seat: 1, name: '王小明' }, { seat: 2, name: '李小華' }, { seat: 3, name: '陳大文' }];
  const rows = m.classStatus(roster, [sig(1, '王小明', true, 1), sig(2, '李小華', true, 1), sig(2, '李小華', false, 5)]);
  assert.deepEqual(rows.map((r) => r.status), ['agreed', 'declined', 'missing']);
  assert.equal(rows[1].count, 2);
  assert.deepEqual(m.summarize(rows), { total: 3, agreed: 1, declined: 1, missing: 1, outside: 0, warnings: 0 });
});

test('姓名不符與名冊外座號會被標出', () => {
  const rows = m.classStatus([{ seat: 1, name: '王小明' }], [sig(1, '王 小名', true, 1), sig(9, '路人', true, 1)]);
  assert.equal(rows[0].nameMismatch, true);
  assert.equal(rows[1].rosterName, null);
  assert.equal(m.summarize(rows).warnings, 2);
});

test('解析 Excel 貼上的名冊（含標題、Tab、重複）', () => {
  const r = m.parseRoster('年級\t班級\t座號\t姓名\n1\t6\t1\t王小明\n1\t6\t2\t李小華\n1\t6\t2\t重複\n亂打');
  assert.equal(r.rows.length, 3);
  assert.equal(r.errors.length, 2);
});
