# homepage
# Hikari的靜態網頁
前端位置 https://hikari-tsai.github.io/homepage/index.html

# 說明
這是使用付費版型Canvas所製作，不開放改作。如果有需要請直接到他們的頁面購買
https://themeforest.net/item/canvas-the-multipurpose-html5-template/9228123



# 作品集怎麼維護

作品集的卡片不是直接寫在 `index.html`，而是由資料檔產生：

| 檔案 | 用途 |
|---|---|
| `data/works.yml` | 每張作品卡片一筆（頁面上依日期由新到舊排列） |
| `data/authors.yml` | 作者名字 → YouTube 頻道，每位作者只寫一次 |
| `data/playlist.yml` | 新歌要自動加入的 YouTube 播放清單 |
| `data/i18n.yml` | 作品集以外所有文字的中文、英文、日文 |
| `src/index.html` | 頁面其他部分的模板（作品區塊用 `<!-- @works -->` 標記） |
| `data/dates.json` | YouTube 上傳日、Spotify 發行日的快取（自動產生，不用手改） |
| `data/views.json` | YouTube 播放次數的備份，查詢失敗時才會用到（自動產生，不用手改） |
| `data/spotify-tracks.json` | Spotify 單曲、專輯和歌單曲目清單的快取（自動產生，不用手改） |
| `data/voicebanks.json` | 聲庫清單的備份，查詢失敗時才會用到（自動產生，不用手改） |
| `index.html` | **產生出來的結果，不要直接改** |

## 手動追加一首作品

### 步驟 1：在 `data/works.yml` 加一段

用任何文字編輯器打開 `data/works.yml`，在檔案裡任意位置（例如最上面）貼上一段。
**位置不影響順序**，頁面會自動依日期由新到舊排列。

每段以 `- ` 開頭，後面每一行縮排兩個空白，段落之間空一行：

```yaml
- title: 歌名 / 原唱
  type: cover
  youtube: dQw4w9WgXcQ
  authors: [多帕]
  roles: [Vocal Recording, Vocal Mixing]
  note: Ensemble Music Studio，Austrian Audio OC818 + SSL BIG SIX
```

### `type`：卡片右上角的類型標籤

| `type` 寫法 | 卡片上顯示 | 顏色 |
|---|---|---|
| `cover` | COVER | 藍 |
| `original` | ORIGINAL | 桃紅 |
| `bgm` | BGM | 紫 |
| `rearrange` | REARRANGE | 紫 |
| `synthv` | SynthV | 紫 |

- 不寫 `type` 就不顯示類型標籤（專輯、單曲、展覽這類作品通常不寫）。
- 只認得上表的寫法，**要全小寫**；寫錯（例如 `covre`、`Cover`）產生頁面時會報錯並指出是哪一筆。
- 標題不要再寫【COVER】這類前綴，寫了也會報錯。
- 想新增類型：在 `tools/build.mjs` 的 `TYPE_LABEL` 加一行（例如 `mv: 'MV',`），顏色預設是紫色；
  想要專屬顏色，在 `typeClass()` 和 `src/index.html` 的 `.work-type.type-…` 樣式各加一筆。

### 依作品類型複製範本

**YouTube 影片**（最常見）：`youtube` 填影片 ID，也就是網址
`https://www.youtube.com/watch?v=dQw4w9WgXcQ` 裡 `v=` 後面的 11 碼。
縮圖、彈出播放、標題連結、發布日期都會自動處理。

```yaml
- title: 歌名 / 原唱
  type: cover
  youtube: dQw4w9WgXcQ
  authors: [魷魷, 多帕]
  roles: [Vocal Recording, Vocal Mixing]
  note: 宅錄，SHURE MV7
```

**Spotify 專輯或單曲**：在 Spotify 按「分享 → 嵌入」，複製嵌入碼裡 `src="..."` 的網址。
發行日期會自動抓。

```yaml
- title: 專輯名稱
  spotify: https://open.spotify.com/embed/album/xxxxxxxxxxxxxxxxxxxxxx?utm_source=generator
  link: https://open.spotify.com/album/xxxxxxxxxxxxxxxxxxxxxx
  authors: [宋德鶴]
  roles: [Vocal Recording, Full Mixing]
  note: 負責全專輯人聲錄音
```

單曲的嵌入播放器比較矮，可以加 `spotify_height: 152`。

**圖片＋外部連結**（展覽、活動、沒有影片的作品）：這類作品抓不到日期，記得自己填 `date`，
不然會排在最後。

```yaml
- title: 作品名稱
  image: images/albums/封面.jpg
  link: https://example.com/作品頁面
  authors: [廣原武豪]
  roles: [Full Mixing]
  date: 2025-03-01
```

圖片可以放在 `images/albums/` 資料夾用相對路徑，也可以直接貼圖片網址。

### `roles` 可以識別的寫法（決定作品分類篩選）

`roles` 會變成卡片縮圖左下角的圓角標籤（顯示縮寫，例如 `Vocal Recording` → `Vocal Rec`，見下方「卡片外觀」），同時自動決定這張卡片的分類 class，
讓上方「作品分類」下拉選單可以篩選到它。**只認得下表左欄的寫法**：

| `roles` 寫法 | 卡片上的 class | 「作品分類」選單中的項目 |
|---|---|---|
| `Vocal Recording` | `vocal-recording` | Vocal Recording |
| `Vocal Recording(Remote)` | `vocal-recording-remote` | Vocal Recording(Remote) |
| `Vocal Mixing` | `vocal-mixing` | Vocal Mixing |
| `Vocal Remixing` | `vocal-mixing` | Vocal Mixing |
| `Full Mixing` | `full-mixing` | Full Mixing |
| `Arrangement` | `arrange` | Arrangement |
| `Re-Arrangement` | `arrange` | Arrangement |
| `Composition` | `compose` | Composition |
| `BGM` | `bgm` | BGM |
| `SFX` | `sfx` | SFX |
| `Foley` | `foley` | Foley |
| `SynthV Tune` | `synthv-tune` | SynthV Tune |
| `MIDI Mockup` | `mockup` | MIDI Mockup |
| `Mastering` | `mastering` | Mastering |
| `Recording` | `recording` | （選單沒有這項） |
| `Live Recording` | `recording` | （選單沒有這項） |
| `Producer` | `producer` | （選單沒有這項） |
| `Piano` | `piano` | （選單沒有這項） |
| `Rough Mixing` | （不加 class） | （只顯示在卡片上，篩選不到） |

規則：

- **大小寫、空白、括號都要完全一樣**。例如 `vocal mixing`、`Vocal  Mixing`、`Vocal Recording (Remote)` 都認不得。
- 可以寫多個，用逗號分開：`roles: [Vocal Recording, Vocal Mixing, Mastering]`。
  卡片上會依你寫的順序顯示，分類則是每一項的 class 全部加上去。
- **寫了表上沒有的工作項目，產生頁面時會報錯**（GitHub Actions 會顯示紅色叉叉並指出是哪一筆），不會默默漏掉分類。
  例外：那一筆有寫 `filters` 時，分類以 `filters` 為準，`roles` 可以寫任何文字。
- 想讓分類和顯示的文字不同（例如顯示 `Composition, Arrangement, Full Mixing`，但也要能被 Vocal Recording 篩到），
  可以另外寫 `filters` 覆寫，這時 `roles` 只負責顯示：

  ```yaml
  roles: [Composition, Arrangement, Full Mixing]
  filters: [compose, arrange, full-mixing, vocal-recording]
  ```

- 想新增一種工作項目：
  1. 在 `tools/build.mjs` 的 `ROLE_FILTER` 加一行對照，例如 `'Sound Design': 'sound-design',`
  2. 想讓選單也能篩選它，在 `src/index.html` 的作品分類選單加一個項目：
     `<li><a href="#" class="dropdown-item" data-filter=".sound-design"><span>Sound Design</span></a></li>`

### 步驟 2：作者（第一次合作的人才需要）

`authors` 裡寫的名字，如果在 `data/authors.yml` 找得到，就會自動連到他的 YouTube 頻道。
新的合作對象要在 `data/authors.yml` 加一行：

```yaml
新作者名字: 頻道handle
```

handle 是頻道網址 `https://www.youtube.com/@xxxx` 裡 `@` 後面的部分。不是 YouTube 的話可以直接寫完整網址：

```yaml
新作者名字: https://www.instagram.com/xxxx
```

沒有加進 `authors.yml` 的名字會顯示成純文字，不會出錯。
多位作者用逗號分開：`authors: [魷魷, 多帕]`，頁面上會顯示成「魷魷、多帕」。

### 步驟 3：push 到 GitHub

```bash
git add data
git commit -m "新增作品：歌名"
git push
```

push 後 GitHub Actions 會自動產生頁面並部署，大約 1～2 分鐘後網站就會更新。
進度可以在 GitHub repo 的 **Actions** 分頁看到；如果資料寫錯，那裡會顯示紅色叉叉和錯誤訊息。

### （選用）push 前先在本機預覽

```bash
npm --prefix tools install   # 第一次才需要
node tools/build.mjs         # 產生 index.html，並補抓新作品的日期
```

然後用瀏覽器打開 `index.html` 確認。產生時如果資料有錯，會直接列出是第幾筆、哪裡有問題。

## 發布日期從哪裡來

- **YouTube**：用 YouTube Data API v3 查詢上傳日期。API 金鑰存在 GitHub repo 的 Secret `YOUTUBE_API_KEY`，
  只在 GitHub Actions 產生頁面時使用，不會出現在網頁上。金鑰在 Google Cloud 專案 `homepage-youtube` 裡，
  名稱是 `homepage-build`，限制只能呼叫 YouTube Data API v3。
- 本機執行時如果沒有設定 `YOUTUBE_API_KEY` 環境變數，會改用讀取影片頁面的方式抓日期。
- **Spotify**：讀取專輯／單曲頁面的發行日期。
- 抓到的日期存在 `data/dates.json`，之後只會查還沒有日期的作品。
- 想重新查詢所有 YouTube 日期：到 GitHub repo 的 **Actions → Build and deploy → Run workflow**，
  勾選「重新查詢所有 YouTube 影片的發布日期」後執行。

## YouTube 播放次數

- 影片來自 YouTube（`youtube` 欄位，或 `link` 是 YouTube 影片）的卡片，會在日期旁邊顯示播放次數，不用另外填。
- 數字在 GitHub Actions 產生頁面時用同一把 `YOUTUBE_API_KEY` 查詢：每次推送，以及每天台灣時間清晨 4 點多自動更新一次。
  時間寫在 `.github/workflows/deploy.yml` 的 `schedule`。repo 連續 60 天沒有任何更新時，GitHub 會停掉這個排程，
  到 **Actions → Build and deploy** 重新啟用即可。
- 影片下架、設為私人或隱藏播放次數時，那張卡片就不顯示。
- 本機沒有金鑰時，只會補查 `data/views.json` 裡還沒有的影片，所以本機看到的數字可能比網站舊。

## 新歌自動加入 YouTube 播放清單

`data/works.yml` 新增 YouTube 作品並 push 後，GitHub Actions 的 **Sync YouTube playlist** 會把它加進
`data/playlist.yml` 列出的播放清單。和網站部署是分開的，失敗時網站照常更新。

- 要同步的清單寫在 `data/playlist.yml`，可以寫好幾個。也可以改用環境變數（GitHub 的 Variable）
  `YOUTUBE_PLAYLIST_ID`，多個用逗號分開，有設就以它為準。
- 每個清單可以用 `types` 只收特定類型，目前 `cover`、`original` 會分別加進語風薯薯的兩個台灣 VTuber 清單。
  不是 VTuber 的歌，在 `works.yml` 那首加上 `shared_playlist: false`，就不會加進別人的清單。
- 影片還沒公開（不公開、私人）時不會加入。公開後要再執行一次才會補上（下次 push `works.yml`，或手動執行）。
- 只加不刪，已經在清單裡的會略過。Spotify 等其他平台不處理。
- 啟用前就有的作品記在 `data/playlist-baseline.json`，一律不處理。
- 先看會加哪些歌：`node tools/sync-playlist.mjs`；真的加入：後面加 `--apply`。
  GitHub 上也可以到 **Actions → Sync YouTube playlist → Run workflow** 手動執行。

第一次設定：

1. 在 Google Cloud 專案 `homepage-youtube` 的 **Google Auth Platform** 設定同意畫面，
   發布狀態改成「**實際運作中**」（留在「測試」的話，授權 7 天就會失效）。
   發布前要在「品牌」頁填首頁網址和隱私權政策網址（`privacy.html`）。
2. 建立 OAuth 用戶端，類型選「**電腦版應用程式**」，下載 JSON（不要放進這個資料夾）。
3. 執行 `node tools/youtube-auth.mjs ~/Downloads/下載的檔名.json --github`，在瀏覽器登入並選對頻道。
   授權會存在這台電腦的 `~/.config/hikari-homepage/youtube.json` 和 GitHub Secrets。
4. 把畫面上列出的播放清單網址貼到 `data/playlist.yml`，push。

這組授權可以管理整個 YouTube 頻道，不要外流。不用了可以到 <https://myaccount.google.com/permissions> 移除。

## 卡片外觀（角落標籤）

- **工作項目**：`roles` 顯示成縮圖左下角的深灰色圓角標籤。縮寫對照在 `tools/build.mjs` 的 `ROLE_SHORT`，沒列在裡面的顯示完整名稱；
  滑鼠停在標籤上會顯示完整名稱，搜尋也找得到完整名稱。
- **類型**：`type` 欄位顯示成縮圖右上角的方角色塊：`COVER` 藍色、`ORIGINAL` 桃紅色，
  其他類型（`BGM`、`REARRANGE`、`SynthV`）紫色。可用的值見上方「`type`：卡片右上角的類型標籤」，不寫就不顯示。
- **播放器卡片**（`spotify`、`disco`、`media_html`）：疊在上面會擋住播放鍵，所以標籤改放在播放器下方。
- **作者和日期**合成一行；**描述**只顯示兩行，被截掉時點一下可以展開／收合。
- 樣式在 `src/index.html` 的 `<style>` 裡，搜尋「作品卡片（精簡版）」。

## 作品區上方的統計數字

「合作藝人」和「歌曲作品」是 `node tools/build.mjs` 產生頁面時從 `data/works.yml` 算的，「自製聲庫」則是查 GitHub repo
`svs-voicebank-release`，都不用手動改。點數字會跳出完整的列表，和數字用同一份資料產生：

- 歌曲作品＝沒有 `hidden: true` 的作品加總，依嵌入的內容計算：
  - YouTube、DISCO、Spotify 單曲等：每張卡片算 1 首。
  - 一張卡片是合輯、程式又查不到數量時（例如圖書館的有聲書），在作品加 `songs: 數量`。列表裡會合併成一列，標題後面用括弧寫數量。
  - Spotify 專輯、歌單：算裡面的全部曲目。
  - Spotify 上重複的歌只算一次：編號相同，或歌名和歌手都相同。版本不同（例如「清純版」和「鴨肉版」）歌名不一樣，會分開算。
  - 曲目清單查過就記在 `data/spotify-tracks.json`；歌單每次產生頁面都會重新查。
    查不到時沿用上次的清單，從來沒查到過就先算 1 首。
- 自製聲庫＝`svs-voicebank-release` 的 `voicebanks/<藝人>/<聲庫>/` 裡有 `VOICEBANK.md` 的資料夾數，開發中的也算。
  名稱、語言和狀態來自該藝人的 `artist.yaml`。每次推送和每天早上的自動部署都會重新查，查不到時沿用 `data/voicebanks.json` 的清單。
- 合作藝人＝這些作品 `authors` 裡不重複的名字。自己（Hikari、Hikari Tsai、小光）和「群星」不算，清單在 `tools/build.mjs` 的 `STATS_EXCLUDE`。
- 列表裡藝人的連結來自 `data/authors.yml`，沒有寫的就只顯示名字；順序是最近合作的排前面。
  括弧裡是歌曲數，算法和歌曲作品一樣；合唱的歌每位都各算一首，所以加起來會比總數多。
- 同一個人有兩種寫法時，在 `STATS_ALIAS` 把別名對到同一個名字（目前：艾因莉思 → 艾茵莉思Aynlice、RENASCIMENTO文藝復興樂團 → 文藝復興）。

## 作品區的搜尋與載入更多

頁面上的作品區一開始顯示最新 24 張，捲到作品區底部時會自動再多顯示 24 張（也可以按「載入更多」）；搜尋框可以找標題、類型（如 cover）、作者、工作項目（縮寫或完整名稱）、日期和描述，
空白分開的多個關鍵字要全部符合。
作曲、編曲、錄音、混音（以及英文、日文的說法）會找出整個類別的作品；點上面的服務圖示就是把這個關鍵字填進搜尋框。
這部分由 `js/portfolio.js` 處理，想改一次顯示的張數，改裡面的 `PAGE_SIZE`。

還沒顯示的卡片不會下載任何圖片、影片或播放器：卡片裡的媒體網址寫在 `data-src`，卡片真的顯示時才由
`js/portfolio.js` 換成 `src`（再加上 `loading="lazy"`，捲到附近才載入）。`youtube`、`spotify`、`disco`、`image`
這些欄位會自動處理；自己寫 `media_html` 時，把圖片、影片 `<source>` 的 `src` 改寫成 `data-src` 就有一樣的效果。
推文不用加 Twitter 的 `<script>`，卡片顯示時會自動載入。

## 網站文字與多語系（中文／English／日本語）

作品集以外的文字（自我介紹、服務、推薦、部落格、價目表、獎項、頁尾等）都放在 `data/i18n.yml`，
每段文字有一個 key，並列中、英、日三種語言：

```yaml
contact.01:
  zh: "找Hikari混音"
  en: "Work with Hikari"
  ja: "Hikariにミックスを依頼"
```

- **改文字**：直接改 `data/i18n.yml` 對應語言的內容，可以用 HTML（例如 `<b>`、`<br>`）。
  `zh` 就是頁面預設顯示的中文，不用再去改 `src/index.html`。
- **某個語言沒寫**：會顯示中文，產生頁面時會提醒。
- **要找某段文字的 key**：在 `data/i18n.yml` 搜尋那段中文，或在 `src/index.html` 找 `data-i18n="..."`。
- **新增一段要翻譯的文字**：在 `src/index.html` 的元素加上 `data-i18n="自訂key"`（例如 `<p data-i18n="contact.45">…</p>`），
  再到 `data/i18n.yml` 加同名的 key。屬性可以用 `data-i18n-placeholder`、`data-i18n-aria-label`。
- 專有名詞、價格、證書英文名稱等三種語言都一樣的文字沒有加 key，直接寫在 `src/index.html`。
- 作品卡片的內容（歌名、描述）不翻譯；作品區的按鈕與提示文字有翻譯（`ui.*` 開頭的 key 給程式使用）。

切換方式：右上角的「中／EN／日」，切換時不會重新載入頁面，並會記住訪客的選擇。
第一次造訪時依瀏覽器語言決定（中文→中文、日文→日文、英文或其他→English）。
也可以直接分享指定語言的網址：`index.html?lang=ja`、`?lang=en`、`?lang=zh`。
切換的程式在 `js/i18n.js`。

## 修改、隱藏、刪除作品

- **修改**：在 `data/works.yml` 找到那一段直接改。
- **暫時不顯示**：在那一段加一行 `hidden: true`。
- **刪除**：把整段（從 `- title:` 到下一個空行）刪掉。

## 所有欄位

| 欄位 | 必填 | 說明 |
|---|---|---|
| `title` | ✓ | 卡片標題（只寫歌名，不要加【COVER】這類前綴），可以用 HTML |
| `type` | | 類型標籤：`cover` / `original` / `bgm` / `rearrange` / `synthv`，不寫就不顯示（見「`type`：卡片右上角的類型標籤」） |
| `shared_playlist` | | 寫 `false` 就不會自動加進別人分享的 YouTube 播放清單（見「新歌自動加入 YouTube 播放清單」） |
| `songs` | | 這張卡片算幾首（合輯用），不寫就是 1。Spotify 專輯和歌單會自動算，不用寫 |
| `youtube` / `spotify` / `disco` / `image` / `media_html` | 擇一 | 卡片上方的媒體。`disco` 是 disco.ac 嵌入網址；`media_html` 給特殊情況直接寫 HTML |
| `authors` | | 作者名字列表。要連到特定網址可寫 `{name: 名字, url: 網址}` |
| `roles` | ✓ | 工作項目，寫法見「`roles` 可以識別的寫法」 |
| `note` | | 卡片下方的描述，可以用 HTML（例如 `<br>` 換行）。提到「強力錄音室」會自動連到 Megaforce 官網（清單在 `tools/build.mjs` 的 `AUTO_LINKS`，`data/i18n.yml` 的文字也適用） |
| `link` | | 標題的連結。YouTube 作品不用寫，預設連到影片 |
| `date` | | 手動指定日期（`2025-03-01`，也可以只寫 `2025`）。YouTube、Spotify 會自動抓，不用寫 |
| `popup` | | 標題點了是否用彈出視窗開（YouTube 預設 `true`，其他預設 `false`） |
| `image_link` | | 圖片的連結，預設和 `link` 相同 |
| `spotify_height` | | Spotify 播放器高度，預設 352 |
| `filters` | | 想覆寫自動分類時才寫，例如 `[full-mixing, compose]` |
| `hidden` | | 寫 `true` 就不顯示 |

## YAML 常見錯誤

- **縮排**：每段第一行是 `- `，後面的欄位要剛好縮排兩個空白，不能用 Tab。
- **冒號後要有空白**：`title: 歌名` 可以，`title:歌名` 不行。
- **需要加引號的情況**：文字裡有「`: `」（冒號加空白）、「` #`」（空白加井號），
  或開頭是 `[`、`{`、`#`、`*`、`&`、`!`、`|`、`>`、`'`、`"`、`%`、`@` 時，前後加雙引號：
  `note: "比例 1: 2"`。
- **列表**：`authors` 和 `roles` 用中括號、逗號分隔：`[A, B]`。名字裡有逗號的話那個名字要加引號。
- `#` 後面是註解，可以用來寫備註：`date: 2025-06-24  # 影片檔名上的日期`。
