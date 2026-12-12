// ============================================================
// 🏫 學校設定：上線前只要改這個檔案（以及 firestore.rules 的管理員名單）
// ============================================================

/** 學校全名（顯示在頁面與 PDF 上） */
export const SCHOOL_FULL_NAME = '桃園市仁德國民小學';
/** 學校簡稱 */
export const SCHOOL_SHORT_NAME = '仁德國小';
/** 承辦處室（個資告知與聯絡窗口） */
export const CONTACT_OFFICE = '學務處';

/** 目前學年度（資料會標記這個學年，方便學年末一鍵清除） */
export const SCHOOL_YEAR = '115';

/**
 * 各年級班級數（家長下拉選單用）。
 * 例如一年級有 6 班就寫 1: 6；沒有該年級就寫 0。
 */
export const CLASSES_PER_GRADE: Record<number, number> = {
  1: 6,
  2: 6,
  3: 6,
  4: 6,
  5: 6,
  6: 6,
};

/** 每班最大座號（下拉選單上限） */
export const MAX_SEAT = 35;

/**
 * 後台管理員 Email（要和 firestore.rules 的名單一致）。
 * 前端只用來顯示錯誤訊息，真正的把關在 firestore.rules。
 */
export const ADMIN_EMAILS = [
  'billy20629@ms.tyc.edu.tw',
];

/** 資料保存期限說明（顯示在個資告知與 PDF） */
export const RETENTION_TEXT = `本學年度（${SCHOOL_YEAR} 學年度）結束後，由本校統一刪除線上資料`;

/** 同意書版本（條文有改就改這個，後台可看出家長簽的是哪一版） */
export const CONSENT_VERSION = '115-1';

/** 同意書本文（每段一個字串） */
export const CONSENT_PARAGRAPHS = [
  '為記錄學生在校學習歷程與活動成果，本校將於教育活動範圍內，拍攝或錄製學生之肖像（包含照片及影片）。',
  '依個人資料保護法及著作權法規定，特徵求您的同意，授權本校將含有 貴子弟肖像之照片或影片，用於本校教育推廣、成果發表、學校網站與社群專頁、校內刊物等非營利之教育目的。',
  '本授權僅限上述目的使用，絕不挪作他用。如日後欲撤回同意，請隨時通知導師或' + CONTACT_OFFICE + '，本校將停止後續使用。',
  '若您選擇「不同意」，本校於活動拍攝或對外發布時，將避免出現 貴子弟可辨識之肖像，不影響孩子參加任何活動的權利。',
];

/** 個資告知事項（個資法第 8 條） */
export const PRIVACY_ITEMS: { title: string; body: string }[] = [
  { title: '蒐集機關', body: SCHOOL_FULL_NAME },
  { title: '蒐集目的', body: '確認與管理學生活動肖像之使用授權（教育行政）。' },
  { title: '蒐集項目', body: '學生班級、座號、姓名，家長姓名、與學生關係、簽名。不蒐集電話、Email 或身分證字號。' },
  { title: '存放地點', body: '本校專用之 Google Firebase 雲端資料庫（機房位於臺灣），簽名不會產生公開網址。' },
  { title: '誰看得到', body: `僅本校指定之行政承辦人員可登入查看；其他家長、一般民眾都看不到。` },
  { title: '保存期間', body: RETENTION_TEXT + '。' },
  { title: '您的權利', body: `可向${CONTACT_OFFICE}申請查詢、更正或刪除您的資料。` },
  { title: '不提供的影響', body: '無法完成線上簽署，可向導師索取紙本同意書。' },
];

export const gradeOptions = Object.entries(CLASSES_PER_GRADE)
  .filter(([, count]) => count > 0)
  .map(([grade]) => Number(grade));

export const classKey = (grade: number | string, cls: number | string) => `${grade}-${cls}`;
export const classLabel = (grade: number | string, cls: number | string) => `${grade} 年 ${cls} 班`;
