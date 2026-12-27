# Slider

**把論文做成一場可以用手機操控的簡報。**

Slider 是給 Codex、Claude Code、Gemini CLI 與 ChatGPT 使用的 agent skill。把論文的 PDF、arXiv 連結、DOI 或標題交給 agent，再說明聽眾和時間長度，它會整理出論證順序，讓每張圖表與數字都能追回論文出處，寫好講者備註，最後交付一個用瀏覽器就能開的 HTML 檔。在簡報上按 `R`，用手機掃 QR code，手機就會顯示備註、計時與下一張投影片。

**[線上試玩](https://voidful.github.io/Slider/)** · [English README](README.md) · [安裝](#安裝與使用)

![投影幕上的 Slider 投影片，旁邊是手機遙控器顯示講者備註、計時與下一張投影片](assets/readme/hero.jpg)

## 看投影片怎麼動

[![一分鐘預覽：論文裡的圖、方程式和表格飛進投影片；逐列算完一步 attention；Transformer 的 BLEU 長條超過先前的結果；一份指令清單依序描線、打亮並放大一個網路](assets/readme/motion-preview.gif)](https://voidful.github.io/Slider/motion-demo.mp4)

每一格都由簡報即時畫出，按一次播一拍。點預覽可以看 [110 秒完整影片](https://voidful.github.io/Slider/motion-demo.mp4)，也可以在[線上試玩](https://voidful.github.io/Slider/)裡自己按。

## 一分鐘試用

用筆電開啟[線上試玩](https://voidful.github.io/Slider/)，按 `R`，再用手機掃畫面上的 QR code。也可以在本機跑示範簡報，只需要 Python 3：

```bash
git clone https://github.com/voidful/Slider.git && cd Slider
python3 scripts/serve_deck.py
```

這個指令會用電腦在 Wi-Fi 上的位址開啟簡報，同一個網路裡的手機掃 QR code 就能連上。自己的簡報也一樣：`python3 scripts/serve_deck.py deck.html`。它只會分享簡報本身和簡報引用到的檔案。

### 先用一台裝置練習第 6 張

手機或電腦都能開啟[單機練習](https://voidful.github.io/Slider/?practice&ui=zh-Hant#/6/0)。按兩次「下一步」再按「上一步」，觀察數字、講稿和下一拍預覽。想直接到某一張，按「跳到」依標題選擇，或用鍵盤輸入頁碼再按 Enter。會從該頁第一個動作前開始，輸入時按 Esc 可取消。練習時無需配對，只控制本頁。自己的 HTML 簡報也能在網址後加 `?practice`。

展開講稿上方的「核對出處」就能看到比較條件及論文連結。電腦上按 `N` 也能找到，聽眾可用[文字講義](https://voidful.github.io/Slider/?handout#slide-6)核對。

示範取自 [Vaswani 等人的 arXiv 第 7 版第 8 頁表 2](https://arxiv.org/pdf/1706.03762v7#page=8)，選列 WMT 2014 的結果，BLEU 越高越好。

| 翻譯方向 | Transformer (big) | ConvS2S ensemble | 相差幾個 BLEU 點 |
| --- | ---: | ---: | ---: |
| 英翻德 | 28.4 | 26.36 | +2.04 |
| 英翻法 | 41.8 | 41.29 | +0.51 |

同頁第 6.1 節與[會議論文表 2](https://papers.nips.cc/paper_files/paper/2017/file/3f5ee243547dee91fbd053c1c4a845aa-Paper.pdf#page=8)的英翻法數值是 41.0，差距會變成 −0.29。引用時請註明版本與表號。上方預覽影片錄製於這項註記加入之前。

## 用手機上台

<img src="assets/readme/phone-present.jpg" alt="手機遙控器：講者備註、計時、投影片預覽與上一步、下一步按鈕" width="260" align="right">

手機打開的是同一個網頁，不用安裝 App。

- 講者備註用大字顯示，跟著投影幕上的投影片換頁
- 依照演講時長計時；剩 5 分鐘、2 分鐘時時鐘會閃，Android 手機也會震動
- 同時看到投影幕上的畫面，以及下一個漸進出現的項目或下一張投影片
- 大顆的上一步、下一步按鈕，也可以在備註上左右滑動換頁
- 問答時可以讓投影幕全黑或全白；也能在投影片上畫重點，或把一段文字推到投影幕
- 手機橫拿時，備註在左邊，按鈕在右邊

配對會先經過公開的 PeerJS 伺服器，之後的控制資料走 WebRTC。手機用行動網路，或場地 Wi-Fi 隔離了裝置時，需要設定 TURN relay，做法見 [phone remote relay](references/artifact-rendering.md#phone-remote-relay)。掃過 QR code 的人都看得到你的講者備註，只分享給一起上台的人。

<br clear="right">

## 給台下聽眾

按 `U`，投影幕上會出現另一個 QR code，台下每個人都能用自己的手機跟著看：目前這張投影片、可以放大的圖，以及整張投影片的文字版，螢幕報讀軟體和翻譯工具都讀得到。聽眾可以往回看，再回到現場進度；他們不能操控簡報，也收不到你的講者備註。演講結束後，`?handout` 會把整份簡報變成無障礙的文字講義（`?handout=notes` 會附上講者備註當逐字稿）；要分享檔案時，用 Ctrl/⌘ K › Download audience copy 下載拿掉備註的版本。

## 用說的修改，從提問開始

- **先問再做**：如果你沒說報告多長、給誰聽、聽眾該記住什麼，agent 會先一次問一題，問清楚才開始做。說「直接做」就會跳過。
- **指出來，再交給 agent**：在簡報上按 `E`，點選要改的地方，寫下想怎麼改。Slider 會把所有要求整理成一段 prompt，附上投影片、欄位和目前的文字，複製後直接貼給 agent。雙擊文字可以當場改錯字，這個修改也會寫進 prompt，讓 agent 那邊的內容保持一致。（完整的版面編輯器還在指令選單裡。）
- **用動態講解**：投影片可以帶著聽眾看圖：每按一次，就放大下一個區塊，或把下一列、下一個數字打亮，其他地方變暗；手機上同時顯示這一步要講的那句話。跳頁、列印和總覽永遠顯示完整的投影片。

## 讓 agent 幫你做動畫圖

直接說你想看到什麼動作，例如「演示一個 query 怎麼找到對應的 key」、「先讓 baseline 的長條長出來，再加上我們的」。agent 會把動畫寫成投影片資料，數字改了也不用重錄影片。

- **場景**：agent 畫一張 SVG，再逐拍指揮它：描線、移動、換色、數字跳動、打亮重點、鏡頭推近。每按一次播一拍，手機同時顯示這一拍要講的話。
- **會論證的圖表**：給數字和出處就好。baseline 先出場，接著你的結果超過其中最好的一個，再標出差距。支援長條圖、點圖、折線圖和散佈圖。
- **自己畫出來的圖**：SVG 依閱讀順序描出來，多格的點陣圖一格一格組起來，方程式一項一項寫出來。
- **agent 看得到自己的動畫**：`scripts/film_strip.py` 把任何一拍攤成連續影格，agent 可以先發現重疊或跳動，並在交給你之前修好。

[線上 demo](https://voidful.github.io/Slider/) 就是這樣做的：在畫面上算完一步 attention、比較兩組語言的 BLEU，還有一份指令清單，旁邊就是它指揮的動畫。HTML 簡報、React 元件與 Vite 專案都能播放同一份 scene 與 chart。寫法見 [scenes and charts](references/scenes-and-charts.md)。

## 安裝與使用

在 Codex 裡，把整個資料夾放進專案的 skill 目錄：

```bash
mkdir -p .agents/skills
git clone https://github.com/voidful/Slider.git .agents/skills/slider
```

想在每個專案都能用，就改放到 `~/.agents/skills/slider`。`scripts/`、`references/`、`assets/`、`agents/` 要和 `SKILL.md` 放在一起。Claude Code、Gemini CLI 與 ChatGPT 的設定方式見英文 README 的 [Other agent platforms](README.md#other-agent-platforms)。

接著直接跟 agent 說：

```text
$slider 將這篇論文做成 10 分鐘的研討會報告，聽眾是 ML 研究者。保留核心方法圖、主要比較與限制，附講者備註。產生 HTML 後在瀏覽器檢查，修掉排版問題。
```

也可以只做其中一段：

```text
$slider 將這篇論文做成 6 張、5 分鐘的繁體中文簡報，保留核心圖表與講者備註。
$slider 修改第 4 張的用詞，並確認它還放得下。
$slider 對照論文檢查這份簡報，只列出問題，不要修改。
$slider 規劃一場 8 張投影片的報告，先停在大綱與證據對應。
```

你指定的聽眾、語言、時長、張數與格式，優先於 Slider 的預設。沒有特別說明時，它假設聽眾是研究者、長度約 15 分鐘。

## 會交付什麼

| 交付物 | 適合的情況 |
|:---|:---|
| HTML 簡報 | 預設。一個檔案，含簡報模式、編輯器、講者視窗與手機遙控 |
| React 元件 | 要把投影片放進既有的網頁應用 |
| Vite React 專案 | 要長期維護一份簡報，內容、元件與講者工具分開管理 |
| 報告規劃 | 先確認論證、節奏與證據，再開始做投影片 |
| 檢查結果 | 找出缺少證據的主張、遺漏的限制或排版問題 |

## 做得到與做不到的事

- 圖、表與方程式來自論文，並保留出處；生成的規劃仍需要你對照論文確認。
- 每張投影片在固定的 1200×675 畫布上排版。瀏覽器檢查會找出被截斷、超出畫面、互相重疊，或在不同視窗大小下排版不同的投影片；31 張刻意塞滿內容的測試投影片都要通過。
- 工具列、面板、講者視窗與手機遙控都有繁體中文、简体中文與英文。介面會跟著瀏覽器的語言，中文簡報也會直接用中文介面打開。想換語言，按 `?` 打開說明，再選一種；也可以在網址加上 `?ui=zh-Hant`、`?ui=zh-Hans` 或 `?ui=en`。投影片的內容不會被翻譯。
- `scripts/simulate_users.py` 讓 200 位模擬使用者用自己的語言、裝置和習慣操作三種輸出，並列出每個人做不到的事。它用來找出缺陷，不代表真人的滿意度。
- 不會輸出可編輯的 PowerPoint 檔，產出是 HTML 或 React。
- 手機遙控需要手機連得到的網址，以及公開的 PeerJS 伺服器。

指令、驗證方式與設計細節，請看 [English README](README.md)、[SKILL.md](SKILL.md) 與 [reference index](references/README.md)。
