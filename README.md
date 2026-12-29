# RIDGE 山野裝備選物

[開啟網站](https://jacky33226.github.io/web-20261229-ridge-outdoors/) · [English product demo](https://jacky33226.github.io/web-20261229-ridge-outdoors/#gear/tent/en) · [日本語の商品デモ](https://jacky33226.github.io/web-20261229-ridge-outdoors/#gear/lantern/ja)

![雲海上方的山稜營地](assets/ridge.webp)

第一次安排山上過夜，可以從主圖上的帳篷開始，也可以打開「行前清單」直接加入一套裝備。勾選手邊已有的物品，再將缺少的裝備一起加入購物袋。

這是虛構品牌的互動前端作品。商品、價格、重量和排行是示範資料，請勿依據這些數值規劃真實登山行程。結帳只在瀏覽器模擬，沒有金流、實體出貨、帳號或後端庫存。

## 操作導覽

- 從山景圖的加號進入商品頁，或瀏覽場景內的三件裝備。首頁精選八件，全部商品共九件、五類。支援跨語言搜尋、按價格或重量排序、收藏及分享單品網址。
- 用右上角地球切換繁體中文、英文或日文。語言偏好、購物袋、行前清單、收藏及最近十筆模擬訂單保存在當前瀏覽器的 localStorage。請勿在自訂清單填入敏感資料。
- 套用過夜、野餐或健行範本，可加入自備物品。重量只計算本站商品，每款一件。打包進度可列印或另存 PDF。
- 購物袋每款最多九件。宅配運費 NT$100，商品滿 NT$3,000 免運，自取免費。切換配送方式可檢查總價，模擬下單後能重看或清除紀錄。
- 介面包含鍵盤焦點樣式、原生對話框、Escape 關閉、減少動態效果和窄螢幕選單。

## 為什麼做這個網站

2026-12-29 查閱 Upwork 公開分類頁，比較當下顯示的樣本數量。

| 類別 | 頁面樣本數 |
| --- | ---: |
| [電商網站開發](https://www.upwork.com/freelance-jobs/ecommerce-consulting/) | 1,118 |
| [登陸頁設計](https://www.upwork.com/freelance-jobs/landing-pages/) | 589 |
| [儀表板](https://www.upwork.com/freelance-jobs/dashboard/) | 116 |

電商開發在這三類中樣本最多，也列入 [Upwork 2026 年程式與網站開發需求前十名](https://investors.upwork.com/news-releases/news-release-details/upworks-demand-skills-2026-demand-top-ai-skills-more-doubles-ai)。分類會重疊、數量隨時間變動，儀表板還可能包含試算表工作，無法推論全球排名。戶外用品為本作品選定的應用情境。

## 儲存與復原

在同一個瀏覽器中開啟兩個分頁時，商品、收藏、清單和訂單會同步。舊版 v1 資料可直接沿用。新版在支援 Web Locks 的 HTTPS 或 localhost 網站上，會讓各分頁依序套用變更，並用 sessionStorage 暫存等待寫入的操作，避免立即重整中斷寫入。請先重新整理仍停留在舊版的分頁。舊瀏覽器若缺少 Web Locks，仍會讀取最新資料，但無法保證同時寫入的順序。

看到儲存警告時，請保留當前分頁，恢復瀏覽器儲存權限或釋放空間後，選擇「重試儲存」。確認警告消失再關閉或重新整理。未送出的自備物品文字只保留在當前頁面，勾選或移除其他項目時會保留。

## 本機執行

只需要靜態 HTTP 伺服器。以專案根目錄執行下列指令，再開啟 [本機網站](http://127.0.0.1:49168/)。

```sh
python3 -m http.server 49168 --bind 127.0.0.1
```

網站無須編譯、金鑰、外部字型或 CDN。用 GitHub Pages 可直接發布 main 分支根目錄。程式使用相對路徑和雜湊網址。

## 瀏覽器測試

安裝 Node.js 20+ 與 Google Chrome。保持上面的伺服器運行，在另一個終端機執行下列指令。

```sh
npm install --no-save --package-lock=false playwright@1.62.1 axe-core@4.14.1
node tests/store.cjs
node tests/review.cjs
WIDTHS=390,768,1440 node tests/store.cjs https://jacky33226.github.io/web-20261229-ridge-outdoors/
```

測試會使用獨立的 Chrome 環境，檢查多語系、商品圖邊界、橫向溢位、分類與搜尋、收藏、重載、打包與重量清單、運費、模擬下單、訂單紀錄和單品連結。設定 SHOTS 為已存在的資料夾可保留截圖和列印樣張。

[審查回歸測試](tests/review.cjs) 另檢查跨分頁重整、舊版相容、同時加購、額度不足時的警告與重試、清單草稿、三語按鈕的 axe 標籤規則。可將部署網址作為第一個參數傳入。

## 原始碼

- [app.js](app.js) 負責頁面、狀態管理、價格計算與事件。
- [storage.js](storage.js) 管理跨分頁讀寫、未完成的操作及失敗重試。
- [catalog.js](catalog.js) 集中三語文案、商品規格與價格。
- [style.css](style.css) 含桌機、平板、手機及列印版面。
- [圖片製作記錄](image-prompts.md) 含內建 ImageGen 產圖提示詞。圖檔使用 WebP，標誌為自繪 SVG。
- [GitHub Pages 使用限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) 說明實際營業與收款的限制。
