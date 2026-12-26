# pass-forge 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 ../webapp-kit/AGENTS.md 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新。已登記時從共用庫執行 `node tools/audit.mjs changes pass-forge`，核對收件匣和適用範圍。再按順序查 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區。
- 討論定案、技術取捨、解坑或換題時依共用庫 `docs/KNOWLEDGE.md` 自動記錄重點；說「`收尾`」時依標準收尾 SOP 辦理。
- App 交付內容修改後先核對 `origin/main`，第一次預覽前執行 `node tools/prepare-preview.mjs` 編下一版並建置單檔，再跑 `node --test tools/verify.mjs` 與共用庫 `stability-lint.mjs` / `stability-smoke.mjs`。
- 明確同意 Git 與 GH 後才依共用流程發布（新 App 首發採 GH 單線發布解耦模式，由「GH 發布員」單線建倉與 Pages 發布）。

## 本專案特有需求與安全紅線

- **產品定位**：強密碼與記憶詞產生器 **Pass Forge**（Top 100 #013｜工具程式與開發隱私），屬 **(C) 可泛化全球工具**（不加 `data-region` 硬地區限定）。
- **密碼學底線**：一律使用 Web Crypto API（`crypto.getRandomValues` + 拒絕採樣，零模數偏差），禁止退回 `Math.random()`。
- **隱私底線**：產生的密碼、記憶詞組與「強度檢測」輸入值**絕不寫入 `localStorage`、`sessionStorage`、網址參數或統計端點**；僅非敏感的產生規則偏好寫入 `localStorage`（`pass-forge.prefs`、`pass-forge.language`），本次紀錄（最多 10 筆）僅存記憶體。
- **分享規則二分（R053）**：主頁分享按鈕只複製規則參數連結（`?mode=...&len=...`），絕不含密碼本身。
- **詞表與熵值誠實原則**：`words.js` 為原創精選 2,048 詞表（每詞精確 11.000 位元）；隨機密碼採排容原理精確計算真實熵值；記憶詞組之首字母大寫與固定分隔符誠實計為 0 額外位元。
- **離線單檔相容**：`words.js` / `forge.js` / `app.js` / `locales.js` 內避免出現 `href=`、`src=`、`localStorage` 裸字樣（僅允許 `localStorage.getItem/setItem/removeItem(`）與 `</script`，確保 `tools/verify.mjs` 與 `tools/history.mjs` 封存檢查全過。
- **目前標記**：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta`）。轉正式版前須依規定通過 5 角色黑盒假人驗貨（Persona QA）。
