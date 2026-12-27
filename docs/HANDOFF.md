# pass-forge 接手紀錄

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**（v001 · Beta）

## 目標與使用情境

- **產品**：強密碼與記憶詞產生器 **Pass Forge**（9 人陪審團公投榜 Top 100 #013｜工具程式與開發隱私）。
- **對標**：1Password Generator / Bitwarden（80/20 純淨核心，免開龐大密碼庫）。
- **分類**：(C) 可泛化全球工具（無 `data-region` 硬地區限定）。
- **裝置範圍**：全裝置 RWD（桌面 `1280×800`、手機直向 `390×844` 與橫向 `844×390`），支援離線單檔 HTML 與 PWA 加入主畫面。

## 施工前查核與適用條件

- 查核日期：2026-12-26（台灣時間）。已讀 `webApp/AGENTS.md`、`webapp-kit/AGENTS.md`、`START.md`、`publishing.md`、`docs/TASTE.md`、`languages.md`、`legal.md` 及模板檔案。
- **授權與模式**：當次使用者明確授權直接完成實作、驗收、本機 Git 首次提交、多語目錄名稱、交接文件、登記 Local 清單與釋放鎖；**嚴守新 App 首發 GH 單線解耦**（未執行 `gh repo create`、未推送 GitHub、未改 `webApps` 公開清單）。
- **版本標記**：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta`）。

## 檔案分工、資料保存與安全機制

- `index.html` / `style.css`：極簡明快無印風排版、等寬數值零抖動、色彩區分字母／數字／符號、安全區與 `--top-gap`、18 語系支援與 `ar` RTL、`#toast` 使用 `popover="manual"`（R098）。
- `words.js`：原創精選 2,048 詞表（2^11，均勻取樣 A–Z，3–7 字母小寫純 ASCII，無重複、無不雅字），每詞精確 `11.000` 位元，約 15.9 KB。
- `forge.js`：純 Web Crypto API（`crypto.getRandomValues` + 拒絕採樣，零模數偏差，無 `Math.random` 退回）、排容原理精確計算密碼熵值、誠實計算記憶詞組熵值（首字母大寫與固定分隔符計 0 位元）、本機啟發式強度檢測（常見密碼／重複／連續／鍵盤序列／年份／短長度）與三種攻擊速度破解時間估算（線上 `100/s`、Argon2 `10K/s`、GPU `100B/s`）。
- `app.js`：僅儲存非敏感偏好至 `localStorage`（`pass-forge.prefs`、`pass-forge.language`）；產生的密碼與檢測輸入僅存記憶體（最多 10 筆本次紀錄），絕不寫入磁碟或網址；分享按鈕僅複製規則參數連結。
- `locales.js`：保留模板 29 個共用鍵並補齊 Pass Forge 74 個介面鍵，全 18 語系 × 103 鍵齊全。
- `tools/icons.mjs`：純 Node 繪製深杉綠盾形鑰匙孔幾何 PNG 圖示（180 / 192 / 512）。
- `tools/directory-names.json`：已填妥 18 語系當地簡短名稱。
- `offline.html`：由 `node tools/prepare-preview.mjs` 產生，內嵌樣式、腳本、詞表與完整 MIT 授權，僅保留意見回饋箱精確前綴白名單。

## 單檔離線版與歷史版本

- 歷史版本：首版 `history/index.json` 為 `[]`，`tools/history.mjs` 封存驗證已通過（已避開 `localStorage` 裸字樣與 `src =` 誤判）。
- 統計：沿用 `site.js` 統一 `https://taione.goatcounter.com/count`，固定路徑 `/pass-forge/` 與標題 `pass-forge`，排除查詢參數、預覽、離線與下載檔。

## GitHub 發布規格（待 GH 發布員接手）

- **預計儲存庫**：`peterkuo/pass-forge`（公開，分支 `main`，Pages 來源 `main` 根目錄）。
- **預計正式網址**：`https://peterkuo.github.io/pass-forge/`
- **英文 About 建議**：`Offline Web Crypto password and Diceware passphrase generator with real-time entropy and crack-time estimation.`
- **公開清單建議介紹（zh-TW / en）**：
  - `zh-TW`：`強密碼產生器` — 瀏覽器端 Web Crypto 真隨機產生密碼與 2,048 詞記憶詞組，即時估算熵值與暴力破解時間，零上傳可離線使用。
  - `en`：`Pass Forge` — Offline Web Crypto password and 2,048-word Diceware passphrase generator with exact entropy and crack-time estimates.
- **目前狀態**：僅完成本機 `git init`（`main`）與首次提交，**尚未建倉、尚未推送、尚未啟用 Pages、尚未投遞 `directory-queue`**。

## 共用測試清單

- 已透過 `webapp-kit` `node tools/catalog.mjs --add pass-forge "強密碼產生器"` 與 `--refresh` 登記並刷新 Local 清單（實際執行結果請見最終回報）。

## 本機預覽、測試與建置指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node ../webapp-kit/tools/stability-lint.mjs pass-forge --strict
node ../webapp-kit/tools/stability-smoke.mjs pass-forge
```

## 已測項目與結果、實機待測項目

- `node tools/prepare-preview.mjs`：`Preview v001` 成功產生 `offline.html`。
- `node --test tools/verify.mjs`：19/19 PASS。
- `stability-lint.mjs pass-forge --strict`：0 error(s), 0 warn(s)。
- `stability-smoke.mjs pass-forge`：5/5 gates PASS。
- 自訂數學與無頭瀏覽器 E2E 驗證（測後已刪除暫存腳本）：
  - `unit & crypto math checks`：PASS（2,048 唯一純小寫詞表、排容原理精確熵值誤差 `< 1e-12`、200 次樣本排除易混淆字元與各類字元保證、分組格式、記憶詞組熵值與常見弱密碼／重複／連續／鍵盤／年份偵測全過）。
  - `headless Edge CDP E2E`：PASS（`1280×800`、`390×844`、`zh-TW`、`de`、`ar` RTL 全 5 組零水平溢位、全控制項 Hit-Test 通過且 ≥ 44px、0 `console.error`/`pageerror`/失敗請求、頁首 `v001 · Beta` 與純文字 `by TaiOne`、密碼與詞組切換／分隔符持久化／強度檢測／眼睛切換／清除、`localStorage` 零密碼外洩、`file://` 直開 `offline.html` 正常互動）。
- **實機待測項目**：iPhone/iPad Safari 加入主畫面與剪貼簿複製、Android Chrome 安裝與鍵盤遮擋、`file://` 手機離線檔實開、正式站 Pages 上線後 GoatCounter 實際入帳、以及轉正式版前之 5 角色黑盒假人驗貨（Persona QA）。

## 已知限制與下一步

- 本版標記為 `v001 · Beta`，轉正前建議補做 Persona QA 與實機檢視各語系長字排版。
- **下一步**：由常駐窗口「**GH 發布員**」依單線佇列建立 `peterkuo/pass-forge`、推送 `main`、啟用 Pages、驗證線上版號與投遞 `directory-queue`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T10:59:30.818Z
- **GitHub 儲存庫**：https://github.com/peterkuo/pass-forge（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/pass-forge/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs pass-forge --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
