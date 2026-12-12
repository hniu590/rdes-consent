# 仁德國小｜學生活動肖像使用授權同意書（家長線上簽名）

改寫自阿凱老師的開源專案 [cagoooo/signature](https://github.com/cagoooo/signature)（MIT 授權），針對個資保護與導師實際需求重新設計。

## 和原版差在哪

| 項目 | 原版 | 這一版 |
|---|---|---|
| 簽名、PDF 存放 | 雲端檔案，**有連結就能看** | 只存在資料庫，**只有管理員讀得到**，沒有公開網址 |
| 已送出的資料 | 雲端檔案可能被覆蓋 | 送出後**不能改、不能覆蓋**，要改就重簽，後台取最後一次 |
| 學校、班級 | 自由填寫，要靠程式猜 | 學校固定、年／班／座號用**下拉選單** |
| 誰還沒交 | 不知道 | 匯入名冊 → 自動列出**未繳名單**，可一鍵複製貼到 LINE |
| 個資告知 | 無 | 有完整個資法第 8 條告知，家長要勾選已閱讀 |
| 資料保存 | 永久 | 學年末後台**一鍵清除** |
| Email | 必填，用 EmailJS 寄 | **不收 Email**，簽完當場下載 PDF |
| 費用 | 需要付費方案（Storage、Functions） | **免費方案（Spark）就夠** |

## 資料流

```
家長手機 ──送出──▶ Firestore（台灣機房）
   │                  ├ signatures       基本資料（班級座號、姓名、意願、時間）
   │                  └ signatureImages  簽名圖（同一個 ID）
   └─ 當場在手機產生 PDF 下載（不上傳）

管理員登入後台 ──▶ 讀名冊＋簽署資料 ──▶ 比對出 同意／不同意／未繳
                                     └▶ 需要時在電腦上產生 PDF、整班打包 ZIP、匯出 Excel
```

## 上線步驟（第一次約 30 分鐘）

### 1. 建立 Firebase 專案
1. 到 <https://console.firebase.google.com> → 新增專案（例如 `rdes-consent`），**不用開 Google Analytics**。
2. 左側「Firestore Database」→ 建立資料庫 → 位置選 **`asia-east1`（台灣）** → 以「正式版模式」開始。
3. 左側「Authentication」→ 開始使用 → 登入方式啟用「**電子郵件/密碼**」。
4. Authentication →「使用者」→ 新增使用者：輸入管理員 Email 和密碼（**先建好帳號**，別人就不能搶註這個 Email）。
5. Authentication →「設定」→「使用者動作」→ 取消勾選「**啟用建立（註冊）**」，關閉自行註冊。
6. 專案設定（齒輪）→ 一般 → 您的應用程式 → 點 `</>` 新增網頁應用程式 → 複製 `apiKey`、`authDomain`、`projectId`、`appId`。

### 2. 改設定檔
| 檔案 | 要改什麼 |
|---|---|
| `src/firebase.ts` | 貼上第 1-6 步複製的 4 個值 |
| `src/config.ts` | 學校名稱、學年度、**各年級班級數**、管理員 Email、同意書文字 |
| `firestore.rules` | 第 10 行附近的管理員 Email 名單（要和 config.ts 一致） |

### 3. 上傳安全規則
Firebase 主控台 → Firestore Database →「規則」分頁 → 把 `firestore.rules` 整份貼上 → 發布。
（或用指令：`npx firebase login` → `npx firebase use 專案ID` → `npm run deploy:rules`）

### 4. 發布網站（GitHub Pages）
1. GitHub 新建 repository（例如 `rdes-consent`），把整個資料夾推上去（`main` 分支）。
2. repository → Settings → Pages → Source 選「**GitHub Actions**」。
3. 等 Actions 跑完（約 2 分鐘），網址是 `https://帳號.github.io/rdes-consent/`。
4. 回 Firebase → Authentication → 設定 →「已授權網域」→ 新增 `帳號.github.io`。

### 5. 開始使用
1. 開 `網址/#/admin` 登入 →「👥 名冊」→ 從 Excel 複製「年級、班級、座號、姓名」四欄貼上 → 儲存。
2. 把家長網址（不含 `#/admin`）發給各班導師轉貼到班級 LINE。
3. 後台「📊 全校總覽」看進度；點班級可複製未繳／不同意名單、下載整班 PDF。
4. 學年末：先匯出 Excel 存檔 →「🗑️ 清除資料」。

## 新增管理員
同時改 `src/config.ts` 的 `ADMIN_EMAILS` 和 `firestore.rules` 的名單 → 重新發布規則 → 在 Authentication 幫他建帳號。

## 開發與測試
```bash
npm install
npm test                 # 名冊比對邏輯測試
npm run test:rules       # 安全規則測試（需要 Java）
VITE_EMULATOR=1 npm run dev   # 連本機模擬器開發，不碰正式資料（另開視窗跑 npx firebase emulators:start --project demo-rdes）
```

## 上線前請學校確認
- `src/config.ts` 的同意書本文與個資告知文字（建議學務處看過）。
- 不同意的學生，拍照／發布時如何避開的處理方式。
