import { useEffect, useState } from "react";
import { deckLanguage } from "./presentationConfig";

/* ── interface language: start ── */
/* The words around the slides: controls, panels, and hints. The English sentence is the key, so a sentence without a translation
   shows in English and never as a blank. The slides keep the language of the deck, and so does everything that the room reads. */
export type UiLanguage = "en" | "zh-Hant" | "zh-Hans";
const UI_LANGUAGES: UiLanguage[] = ["en", "zh-Hant", "zh-Hans"];
const UI_LANGUAGE_KEY = "slider-ui-language";
/* "English": [Traditional, Simplified]. Keep the {names}. */
const UI_WORDS: Record<string, [string, string]> = {
  "Presentation controls": ["簡報控制列", "演示文稿控制栏"],
  "Last slide": ["最後一張投影片", "最后一张幻灯片"],
  "Previous slide": ["上一張投影片", "上一张幻灯片"],
  "Next slide": ["下一張投影片", "下一张幻灯片"],
  "Slide overview": ["投影片總覽", "幻灯片概览"],
  "Speaker notes": ["講者備註", "演讲者备注"],
  "Laser pointer": ["雷射筆", "激光笔"],
  "Black screen": ["全黑畫面", "全黑画面"],
  "Fullscreen": ["全螢幕", "全屏"],
  "Slides": ["投影片", "幻灯片"],
  "Slide": ["投影片", "幻灯片"],
  "Slide {n}": ["投影片 {n}", "幻灯片 {n}"],
  "Slide {n}: {title}": ["投影片 {n}：{title}", "幻灯片 {n}：{title}"],
  "Slide {n} of {count}: {title}": ["第 {n} 張，共 {count} 張：{title}", "第 {n} 张，共 {count} 张：{title}"],
  ", step {step} of {count}": ["，第 {step} 步，共 {count} 步", "，第 {step} 步，共 {count} 步"],
  "No speaker notes for this slide.": ["這張投影片沒有講者備註。", "这张幻灯片没有演讲者备注。"],
  "Motion": ["動態效果", "动态效果"],
  "Motion graphics": ["動態效果", "动态效果"],
  "Close motion panel": ["關閉動態效果面板", "关闭动态效果面板"],
  "Preset · {name}": ["組合預設 · {name}", "组合默认 · {name}"],
  "Transition": ["轉場", "转场"],
  "Speed": ["速度", "速度"],
  "Theme": ["主題", "主题"],
  "Color": ["顏色", "颜色"],
  "Accent": ["強調色", "强调色"],
  "Text": ["文字", "文字"],
  "Presenter": ["講者", "演讲者"],
  "Next": ["下一步", "下一步"],
  "Black": ["全黑", "全黑"],
  "White": ["全白", "全白"],
  "Reset": ["重設", "重置"],
  "Reset timer": ["計時器歸零", "计时器归零"],
  "End of deck": ["簡報結束", "演示文稿结束"],
  "Keyboard shortcuts": ["鍵盤快速鍵", "键盘快捷键"],
  "Interface language": ["介面語言", "界面语言"],
  "Add comment": ["加入留言", "加入评论"],
  "None": ["無", "无"],
  "Instant cuts": ["直接切換", "直接切换"],
  "Subtle": ["低調", "低调"],
  "Short fades": ["簡短淡入", "简短淡入"],
  "Editorial": ["編輯風", "编辑风"],
  "Flow, self-drawing figures": ["流動轉場，圖會自己畫出來", "流动转场，图会自己画出来"],
  "Kinetic": ["動感", "动感"],
  "Wipes, blur letters": ["擦除轉場，字母由糊變清", "擦除转场，字母由糊变清"],
  "Cinematic": ["電影感", "电影感"],
  "Camera depth, doors": ["鏡頭縱深，開門轉場", "镜头纵深，开门转场"],
  "Digital": ["數位", "数码"],
  "Glitch, scramble": ["故障效果，文字解碼", "故障效果，文字解码"],
  "Title": ["標題", "标题"],
  "Key message": ["關鍵訊息", "关键信息"],
  "Metric": ["指標", "指标"],
  "Previous presenter beat": ["上一步", "上一步"],
  "Next presenter beat": ["下一步", "下一步"],
  "Review comments": ["修改留言", "修改评论"],
  "Visual assets": ["圖片素材", "图片素材"],
  "Design lock": ["設計鎖定", "设计锁定"],
  "Live tweaks": ["即時調整", "实时调整"],
  "Presenter window": ["講者視窗", "演讲者视图"],
  "White screen": ["全白畫面", "全白画面"],
  "Keyboard help": ["鍵盤說明", "键盘说明"],
  "Slide overview: {n} slides": ["投影片總覽：共 {n} 張", "幻灯片概览：共 {n} 张"],
  "Keyboard": ["鍵盤", "键盘"],
  "Close keyboard help": ["關閉鍵盤說明", "关闭键盘说明"],
  "Previous / next presenter beat": ["上一步／下一步", "上一步／下一步"],
  "Space": ["空白鍵", "空格键"],
  "Reveal next build or advance": ["播放下一步或前往下一張", "播放下一步或前往下一张"],
  "Type number": ["輸入數字", "输入数字"],
  "Jump to slide (e.g. 1 2 → slide 12)": ["跳頁（1 2 → 第 12 張）", "跳页（1 2 → 第 12 张）"],
  "First / last slide": ["第一張／最後一張", "第一张／最后一张"],
  "Overview, speaker notes": ["總覽、講者備註", "概览、演讲者备注"],
  "Comments, visuals, design lock": ["留言、圖片素材、設計鎖定", "评论、图片素材、设计锁定"],
  "Presenter, laser, fullscreen": ["講者視窗、雷射筆、全螢幕", "演讲者视图、激光笔、全屏"],
  "Black screen, white screen": ["全黑畫面、全白畫面", "全黑画面、全白画面"],
  "Close panel / clear blackout": ["關閉面板／恢復畫面", "关闭面板／恢复画面"],
  "This help": ["這份說明", "这份说明"],
  "Swipe / Wheel": ["滑動／滾輪", "滑动／滚轮"],
  "Beat-aware navigation": ["逐步前進或後退", "逐步前进或后退"],
  "P · L · F · C · V · D · T are projection-side; B · W · O · N work everywhere.": ["P · L · F · C · V · D · T 只在投影畫面有效。B · W · O · N 在哪裡都能用。", "P · L · F · C · V · D · T 只在投影画面有效。B · W · O · N 在哪里都能用。"],
  "Presenter mode": ["講者模式", "演讲者模式"],
  "Linked": ["已連線", "已连接"],
  "Local preview": ["本機預覽", "本地预览"],
  "Step {step} / {count}": ["步驟 {step} / {count}", "步骤 {step} / {count}"],
  "Now showing": ["目前畫面", "当前画面"],
  "Up next": ["接下來", "接下来"],
  "Jump": ["跳到", "跳到"],
  "Previous": ["上一步", "上一步"],
  "Tweaks": ["調整", "调整"],
  "Live design, saved to this browser": ["即時調整設計，存在這個瀏覽器", "实时调整设计，保存在这个浏览器"],
  "Close tweaks panel": ["關閉調整面板", "关闭调整面板"],
  "Theme preset": ["主題", "主题"],
  "Positive": ["正向色", "正向色"],
  "Negative": ["負向色", "负向色"],
  "Auto": ["自動", "自动"],
  "Reset {name} to theme default": ["{name}恢復主題預設", "{name}恢复主题默认"],
  "Motion preset": ["動態效果組合", "动态效果组合"],
  "Replay slide": ["重播這張", "重播这张"],
  "This system requests reduced motion, so slides change instantly here.": ["這台裝置設定為減少動態，所以投影片在這裡會直接切換。", "这台设备设置为减少动态，所以幻灯片在这里会直接切换。"],
  "Layout": ["版面", "版式"],
  "Text size": ["文字大小", "文字大小"],
  "Progress bar": ["進度條", "进度条"],
  "Export": ["匯出", "导出"],
  "Zinc editorial": ["鋅灰編輯", "锌灰编辑"],
  "Deep navy academic": ["深海軍藍學術", "深海军蓝学术"],
  "Monochrome impeccable": ["黑白極簡", "黑白极简"],
  "Review": ["審閱", "审阅"],
  "Export review comments": ["匯出留言", "导出评论"],
  "Review comment": ["修改留言", "修改评论"],
  "Add a precise revision note...": ["具體寫出要改什麼…", "具体写出要改什么…"],
  "Delete comment": ["刪除留言", "删除评论"],
  "No comments on this slide.": ["這張投影片沒有留言。", "这张幻灯片没有评论。"],
  "Visual Assets": ["圖片素材", "图片素材"],
  "{n} slide-level bindings": ["{n} 張投影片有圖片設定", "{n} 张幻灯片有图片设置"],
  "bound": ["已放圖", "已放图"],
  "placeholder": ["待放圖", "待放图"],
  "missing": ["缺圖", "缺图"],
  "{level} confidence": ["信心：{level}", "置信度：{level}"],
  "high": ["高", "高"],
  "medium": ["中", "中"],
  "low": ["低", "低"],
  "page {n}": ["第 {n} 頁", "第 {n} 页"],
  "No slide-level visual bindings yet.": ["還沒有投影片設定圖片。", "还没有幻灯片设置图片。"],
  "Design Lock": ["設計鎖定", "设计锁定"],
  "Template defaults": ["範本預設", "模板默认"],
  "Configured preset": ["目前的主題", "当前的主题"],
  "Static-first": ["靜態優先", "静态优先"],
  "Template default": ["範本預設", "模板默认"],
  "Semantic palette": ["語意配色", "语义配色"],
  "No embedded deck_design.json. Render with --deck-design to lock a compiled design.": ["沒有嵌入 deck_design.json。產生簡報時加上 --deck-design，就能鎖定設計。", "没有嵌入 deck_design.json。生成演示文稿时加上 --deck-design，就能锁定设计。"],
  "Visual image": ["圖片", "图片"],
  "Visual placeholder": ["圖片位置", "图片位置"],
  "Table placeholder": ["表格位置", "表格位置"],
  "Figure placeholder": ["圖片位置", "图片位置"],
  "Figure caption": ["圖片說明", "图片说明"],
  "Table caption": ["表格說明", "表格说明"],
  "Main number": ["主要數字", "主要数字"],
  "Bullet {n}": ["第 {n} 點", "第 {n} 点"],
  "Step {n}": ["步驟 {n}", "步骤 {n}"],
  "Column {n} header": ["第 {n} 欄標題", "第 {n} 列标题"],
  "Column header": ["欄標題", "列标题"],
  "Row {n} cell {m}": ["第 {n} 列第 {m} 格", "第 {n} 行第 {m} 格"],
  "Chart": ["圖表", "图表"],
  "Scene": ["動態場景", "动态场景"],
  "Callout": ["重點框", "重点框"],
  "Headline": ["標題", "标题"],
  "Label": ["標籤", "标签"],
  "Quote": ["引文", "引文"],
  "Comparison label": ["比較標籤", "比较标签"],
  "Comparison text": ["比較內容", "比较内容"],
  "Attribution": ["引文出處", "引文出处"],
  "Metric detail": ["數字卡細節", "数字卡细节"],
  "Metric label": ["數字卡標籤", "数字卡标签"],
  "Metric value": ["數字卡數值", "数字卡数值"],
  "Reveals the next part": ["顯示下一部分", "显示下一部分"],
  "Plays the next beat": ["播放下一段動畫", "播放下一段动画"],
  "Zooms in on one part": ["放大其中一部分", "放大其中一部分"],
  "Shows the whole slide": ["回到整張投影片", "回到整张幻灯片"],
  "End of the talk": ["演講結束", "演讲结束"],
  "Step {step}/{steps}": ["步驟 {step}/{steps}", "步骤 {step}/{steps}"],
  "Restart the clock": ["重新計時", "重新计时"],
  "Open in a window": ["用新視窗開啟", "用新窗口打开"],
  "Close notes": ["關閉備註", "关闭备注"],
  "Next: {what}": ["接下來：{what}", "接下来：{what}"],
  "Back": ["上一步", "上一步"],
  "Show the slide again": ["恢復投影片畫面", "恢复幻灯片画面"],
  "Help": ["說明", "说明"],
  "Close help": ["關閉說明", "关闭说明"],
  "← / →, Space, PageUp / PageDown: back / next": ["← / →、空白鍵、PageUp / PageDown：上一步／下一步", "← / →、空格键、PageUp / PageDown：上一步／下一步"],
  "Type a number: jump to that slide": ["輸入數字：跳到該張", "输入数字：跳到该张"],
  "Home / End: first or last slide": ["Home / End：第一張或最後一張", "Home / End：第一张或最后一张"],
  "N: speaker notes": ["N：講者備註", "N：演讲者备注"],
  "B / W: black or white screen": ["B / W：全黑或全白畫面", "B / W：全黑或全白画面"],
  "F: fullscreen": ["F：全螢幕", "F：全屏"],
  "M: motion graphics": ["M：動態效果", "M：动态效果"],
  "Ctrl or ⌘ P: print or save as PDF": ["Ctrl 或 ⌘ P：列印或存成 PDF", "Ctrl 或 ⌘ P：打印或保存为 PDF"],
  "Esc: close overlays": ["Esc：關閉面板", "Esc：关闭面板"],
};

function chineseScript(tag: string | null | undefined): UiLanguage | "" {
  const text = String(tag || "").toLowerCase();
  return !/^zh\b/.test(text) ? "" : /hant|-(?:tw|hk|mo)\b/.test(text) ? "zh-Hant" : "zh-Hans";
}

function knownLanguage(tag: string | null | undefined): UiLanguage | "" {
  return UI_LANGUAGES.find((language) => language === tag) || chineseScript(tag) || (/^en\b/i.test(tag || "") ? "en" : "");
}

function savedLanguage(): UiLanguage | "" {
  try {
    return knownLanguage(window.localStorage.getItem(UI_LANGUAGE_KEY));
  } catch {
    return "";
  }
}

/* ?ui=zh-Hant wins, then the choice made in this browser, then a browser in Chinese, then a deck in Chinese. */
function startUiLanguage(): UiLanguage {
  if (typeof window === "undefined") return chineseScript(deckLanguage) || "en";
  const asked = new URLSearchParams(window.location.search).get("ui");
  return knownLanguage(asked) || savedLanguage() || chineseScript(navigator.languages?.[0] ?? navigator.language) || chineseScript(deckLanguage) || "en";
}

let uiLanguage = startUiLanguage();
const uiListeners = new Set<() => void>();

function changeUiLanguage(language: UiLanguage) {
  if (language === uiLanguage) return;
  uiLanguage = language;
  uiListeners.forEach((listener) => listener());
}

/** The interface words in the language that the speaker reads. */
export function ui(english: string, values?: Record<string, string | number>): string {
  const words = uiLanguage === "en" ? undefined : UI_WORDS[english];
  const text = words ? words[uiLanguage === "zh-Hant" ? 0 : 1] : english;
  return values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole)) : text;
}

/** Call it once at the root: a new language then draws the whole interface again, in every window of this deck. */
export function useUiLanguage(): UiLanguage {
  const [language, setLanguage] = useState(uiLanguage);
  useEffect(() => {
    const listener = () => setLanguage(uiLanguage);
    const onStorage = (event: StorageEvent) => {
      const saved = event.key === UI_LANGUAGE_KEY ? savedLanguage() : "";
      if (saved) changeUiLanguage(saved);
    };
    uiListeners.add(listener);
    window.addEventListener("storage", onStorage);
    listener();
    return () => {
      uiListeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return language;
}

export function LanguageSwitch() {
  const names: Record<UiLanguage, string> = { en: "English", "zh-Hant": "繁體中文", "zh-Hans": "简体中文" };
  return (
    <div role="group" aria-label={ui("Interface language")} style={{ display: "flex", gap: 6, marginTop: 14 }}>
      {UI_LANGUAGES.map((language) => {
        const chosen = language === uiLanguage;
        return (
          <button
            key={language}
            type="button"
            lang={language}
            data-ui-language={language}
            aria-pressed={chosen}
            style={{ flex: 1, padding: "5px 6px", border: `1px solid ${chosen ? "currentColor" : "color-mix(in srgb, currentColor 28%, transparent)"}`, borderRadius: 8, background: "none", color: "inherit", font: "inherit", fontSize: 12, fontWeight: chosen ? 700 : 500, whiteSpace: "nowrap", cursor: "pointer" }}
            onClick={() => {
              try {
                window.localStorage.setItem(UI_LANGUAGE_KEY, language);
              } catch {
                // Without storage the choice lasts until the page closes.
              }
              changeUiLanguage(language);
            }}
          >
            {names[language]}
          </button>
        );
      })}
    </div>
  );
}
/* ── interface language: end ── */
