// 名冊比對（純函式，方便測試）

export interface SigLite {
  id: string;
  grade: number;
  cls: number;
  seat: number;
  studentName: string;
  isAgreed: boolean;
  time: number; // 毫秒；伺服器時間還沒回來時用 0
}

export type RowStatus = 'agreed' | 'declined' | 'missing';

export interface StatusRow<S extends SigLite = SigLite> {
  seat: number;
  rosterName: string | null; // null = 名冊沒有這個座號
  status: RowStatus;
  latest: S | null;
  /** 同一座號簽了幾次（>1 代表重簽，以最後一次為準） */
  count: number;
  /** 家長填的姓名和名冊不一樣 */
  nameMismatch: boolean;
}

const norm = (s: string) => s.replace(/\s+/g, '').replace(/臺/g, '台');

/** 同一座號只保留最後一次簽署 */
export function latestBySeat<S extends SigLite>(sigs: S[]): Map<number, { latest: S; count: number }> {
  const map = new Map<number, { latest: S; count: number }>();
  for (const s of sigs) {
    const cur = map.get(s.seat);
    if (!cur) map.set(s.seat, { latest: s, count: 1 });
    else map.set(s.seat, { latest: s.time >= cur.latest.time ? s : cur.latest, count: cur.count + 1 });
  }
  return map;
}

/** 一個班：名冊每位學生的狀態 + 名冊外的簽署 */
export function classStatus<S extends SigLite>(
  roster: { seat: number; name: string }[] | null,
  sigs: S[],
): StatusRow<S>[] {
  const bySeat = latestBySeat(sigs);
  const rows: StatusRow<S>[] = [];
  const seen = new Set<number>();

  for (const st of [...(roster ?? [])].sort((a, b) => a.seat - b.seat)) {
    seen.add(st.seat);
    const hit = bySeat.get(st.seat);
    rows.push({
      seat: st.seat,
      rosterName: st.name,
      status: hit ? (hit.latest.isAgreed ? 'agreed' : 'declined') : 'missing',
      latest: hit?.latest ?? null,
      count: hit?.count ?? 0,
      nameMismatch: Boolean(hit && norm(hit.latest.studentName) !== norm(st.name)),
    });
  }
  for (const [seat, hit] of [...bySeat].sort((a, b) => a[0] - b[0])) {
    if (seen.has(seat)) continue;
    rows.push({
      seat,
      rosterName: null,
      status: hit.latest.isAgreed ? 'agreed' : 'declined',
      latest: hit.latest,
      count: hit.count,
      nameMismatch: false,
    });
  }
  return rows;
}

export function summarize(rows: StatusRow[]) {
  const inRoster = rows.filter((r) => r.rosterName !== null);
  return {
    total: inRoster.length,
    agreed: inRoster.filter((r) => r.status === 'agreed').length,
    declined: inRoster.filter((r) => r.status === 'declined').length,
    missing: inRoster.filter((r) => r.status === 'missing').length,
    outside: rows.length - inRoster.length,
    warnings: rows.filter((r) => r.nameMismatch || r.rosterName === null).length,
  };
}

/**
 * 解析從 Excel 複製貼上的名冊。
 * 支援每行「年級 班級 座號 姓名」或「座號 姓名」（後者要另外指定班級）。
 * 分隔可以是 Tab、逗號或空白。
 */
export function parseRoster(
  text: string,
  fallback?: { grade: number; cls: number },
): { rows: { grade: number; cls: number; seat: number; name: string }[]; errors: string[] } {
  const rows: { grade: number; cls: number; seat: number; name: string }[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const raw = line.trim();
    if (!raw) return;
    const parts = raw.split(/[\t,，]+|\s{1,}/).map((p) => p.trim()).filter(Boolean);
    const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
    if (parts.length >= 4 && !isNaN(nums[0]) && !isNaN(nums[1]) && !isNaN(nums[2])) {
      rows.push({ grade: nums[0], cls: nums[1], seat: nums[2], name: parts.slice(3).join('') });
    } else if (parts.length >= 2 && !isNaN(nums[0]) && fallback) {
      rows.push({ ...fallback, seat: nums[0], name: parts.slice(1).join('') });
    } else if (i === 0 && isNaN(nums[0])) {
      // 第一行是標題（年級、班級…），略過
    } else {
      errors.push(`第 ${i + 1} 行看不懂：「${raw}」`);
    }
  });
  const dup = new Set<string>();
  for (const r of rows) {
    const k = `${r.grade}-${r.cls}-${r.seat}`;
    if (dup.has(k)) errors.push(`${r.grade} 年 ${r.cls} 班 ${r.seat} 號重複`);
    dup.add(k);
  }
  return { rows, errors };
}
