import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Image as ImageIcon,
  Maximize,
  Play,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";

/* ────────────────────────── Types ────────────────────────── */

type Mood = "cinematic" | "editorial" | "gradient-mesh" | "glass" | "warm" | "navy" | "minimal" | "celebration";
type Layout = "cover" | "takeaway" | "experiment-headline" | "problem-framing" | "prior-gap" | "contribution" | "objective" | "ablation" | "qualitative-evidence" | "result-table" | "result-table-focus" | "split" | "bullets" | "metrics" | "limitations" | "diagram" | "comparison" | "timeline" | "hero-stat" | "table-focus" | "method-overview";
type Venue = string;

type Metric = { label: string; value: string; detail?: string; delta?: "positive" | "negative" | "neutral" };
type VisualAsset = { src: string; alt?: string; caption?: string; pageNumber?: number; storyRole?: string; score?: number; cropMode?: string; confidence?: "high" | "medium" | "low" };
type TableRow = { cells: string[]; best?: boolean };

type PageRole = "hook" | "bottleneck" | "method overview" | "method detail" | "setup" | "headline result" | "evidence" | "analysis" | "limitation" | "future" | "close";

type Slide = {
  id: number;
  title: string;
  layout: Layout;
  mood?: Mood;
  pageRole?: PageRole;
  purpose: string;
  keyMessage: string;
  speakerNote: string;
  visualIntent?: string;
  subtitle?: string;
  /* A layout shows the fields it has a place for; the others follow it as blocks (ExtraBlocks), so none is dropped. */
  bullets?: Array<string | { text: string }>;
  metrics?: Metric[];
  figureLabel?: string;
  visual?: VisualAsset;
  visualBinding?: { label?: string; pageNumber?: number; caption?: string; storyRole?: string };
  visualBindingStatus?: { status?: "bound" | "placeholder"; confidence?: "high" | "medium" | "low"; reason?: string };
  /** The table in the React project's form; tableHeaders and tableRows say the same. */
  table?: { headers: string[]; rows: Array<string[] | TableRow>; caption?: string; highlightRow?: number };
  tableHeaders?: string[];
  tableRows?: TableRow[];
  equation?: string;
  equationExplain?: string;
  callout?: string;
  calloutStyle?: "accent" | "positive" | "negative";
  timelineSteps?: string[];
  comparisonLeft?: { label: string; items: string[] };
  comparisonRight?: { label: string; items: string[] };
  appendix?: boolean;
  label?: string;
  evidenceNote?: string;
  /** The HTML deck's blocks. They replace the layout, except when the only blocks are scenes and charts: those take its figure slot. */
  contentBlocks?: BlockData[];
  gridTemplate?: string;
  /** Picks the mood of a contentBlocks slide that names none: warm, cool, vibrant, dramatic, or minimal. */
  atmosphere?: string;
  customCSS?: Record<string, string | number>;
  /** Presenter steps: a target name reveals it, { beat: "contentBlocks.N" } places a scene's next beat, { focus, region } dims the rest and can zoom the figure. */
  revealOrder?: Array<string | { reveal?: string; beat?: string; focus?: string; region?: number[]; note?: string }>;
  /** Transition into this slide; overrides the deck default (see Motion graphics below). */
  transition?: string;
  /** Motion preset name, or channel overrides such as { title: "scramble" }, for this slide. */
  motion?: string | Record<string, string | number>;
  /** Force or suppress the deck's stronger accent transition for this slide. */
  accent?: boolean;
  /** Morph ids by build target, e.g. { visual: "fig-2" }; the same id on the next slide flies there with the morph transition. */
  morph?: Record<string, string>;
};

/* ────────────────────────── Pro-Max Mood Definitions ────────────────────────── */

type MoodStyle = {
  background: string;
  color: string;
  accent: string;
  muted: string;
  labelColor: string;
  cardBg: string;
  cardBorder: string;
  titleColor: string;
  titleShadow?: string;
  calloutBg: string;
  calloutBorder: string;
  calloutColor: string;
  tableBg: string;
  tableHeaderBg: string;
  tableBestBg: string;
  bestValueColor: string;
  metricValueColor: string;
  heroNumberColor: string;
  heroNumberShadow?: string;
  timelineStepBg: string;
  timelineStepBorder: string;
  timelineStepColor: string;
  timelineArrowColor: string;
  bulletDotColor: string;
  limitationBg: string;
  limitationBorder: string;
  pseudoBefore?: CSSProperties;
  noiseOverlay?: boolean;
  /** A solid color close to the background; scenes and charts paint with it. */
  frame: string;
  toolbarTone: "light" | "dark";
};

const moodStyles: Record<Mood, MoodStyle> = {
  cinematic: {
    background: "radial-gradient(ellipse at 30% 50%, #1a1a3e 0%, #0a0a1a 100%)",
    frame: "#12122a",
    noiseOverlay: true,
    color: "#f0f0f0",
    accent: "#00d4ff",
    muted: "#b0b8c4",
    labelColor: "#00d4ff",
    cardBg: "rgba(255,255,255,0.05)",
    cardBorder: "rgba(0,212,255,0.15)",
    titleColor: "#fff",
    titleShadow: "0 2px 20px rgba(0,212,255,0.15)",
    calloutBg: "rgba(0,212,255,0.1)",
    calloutBorder: "#00d4ff",
    calloutColor: "#e8ecf0",
    tableBg: "transparent",
    tableHeaderBg: "rgba(0,212,255,0.1)",
    tableBestBg: "rgba(0,212,255,0.08)",
    bestValueColor: "#00d4ff",
    metricValueColor: "#00d4ff",
    heroNumberColor: "#00d4ff",
    heroNumberShadow: "0 0 30px rgba(0,212,255,0.4)",
    timelineStepBg: "rgba(0,212,255,0.12)",
    timelineStepBorder: "rgba(0,212,255,0.25)",
    timelineStepColor: "#e8ecf0",
    timelineArrowColor: "rgba(0,212,255,0.5)",
    bulletDotColor: "#00d4ff",
    limitationBg: "rgba(220,38,38,0.1)",
    limitationBorder: "#ef4444",
    toolbarTone: "dark",
  },
  editorial: {
    background: "#fafaf8",
    frame: "#fafaf8",
    color: "#1a1a2e",
    accent: "#2563eb",
    muted: "#525a68",
    labelColor: "#2563eb",
    cardBg: "#ffffff",
    cardBorder: "rgba(226,232,240,0.6)",
    titleColor: "#1a1a2e",
    calloutBg: "rgba(37,99,235,0.06)",
    calloutBorder: "#2563eb",
    calloutColor: "#1a1a2e",
    tableBg: "transparent",
    tableHeaderBg: "rgba(37,99,235,0.06)",
    tableBestBg: "rgba(5,150,105,0.07)",
    bestValueColor: "#065f46",
    metricValueColor: "#2563eb",
    heroNumberColor: "#2563eb",
    timelineStepBg: "rgba(37,99,235,0.06)",
    timelineStepBorder: "rgba(37,99,235,0.12)",
    timelineStepColor: "#1a1a2e",
    timelineArrowColor: "#2563eb",
    bulletDotColor: "#2563eb",
    limitationBg: "rgba(220,38,38,0.05)",
    limitationBorder: "#dc2626",
    toolbarTone: "light",
  },
  "gradient-mesh": {
    background: "linear-gradient(135deg, #4350b8 0%, #5f3688 50%, #4350b8 100%)",
    frame: "#5143a0",
    color: "#fff",
    accent: "#c4b5fd",
    muted: "rgba(255,255,255,0.93)",
    labelColor: "rgba(255,255,255,0.93)",
    cardBg: "rgba(255,255,255,0.12)",
    cardBorder: "rgba(255,255,255,0.25)",
    titleColor: "#fff",
    titleShadow: "0 2px 16px rgba(0,0,0,0.25)",
    calloutBg: "rgba(255,255,255,0.14)",
    calloutBorder: "rgba(255,255,255,0.5)",
    calloutColor: "#fff",
    tableBg: "transparent",
    tableHeaderBg: "rgba(255,255,255,0.12)",
    tableBestBg: "rgba(255,255,255,0.15)",
    bestValueColor: "#fff",
    metricValueColor: "#fff",
    heroNumberColor: "#fff",
    heroNumberShadow: "0 0 30px rgba(255,255,255,0.3)",
    timelineStepBg: "rgba(255,255,255,0.14)",
    timelineStepBorder: "rgba(255,255,255,0.25)",
    timelineStepColor: "#fff",
    timelineArrowColor: "rgba(255,255,255,0.6)",
    bulletDotColor: "#fde68a",
    limitationBg: "rgba(255,255,255,0.12)",
    limitationBorder: "rgba(255,255,255,0.5)",
    toolbarTone: "dark",
  },
  glass: {
    background: "linear-gradient(160deg, #e0f2fe 0%, #f0fdf4 100%)",
    frame: "#e8f8f7",
    color: "#1e293b",
    accent: "#047857",
    muted: "#475569",
    labelColor: "#047857",
    cardBg: "rgba(255,255,255,0.6)",
    cardBorder: "rgba(255,255,255,0.3)",
    titleColor: "#1e293b",
    calloutBg: "rgba(16,185,129,0.08)",
    calloutBorder: "#047857",
    calloutColor: "#1e293b",
    tableBg: "transparent",
    tableHeaderBg: "rgba(16,185,129,0.08)",
    tableBestBg: "rgba(5,150,105,0.1)",
    bestValueColor: "#065f46",
    metricValueColor: "#047857",
    heroNumberColor: "#047857",
    heroNumberShadow: "0 0 30px rgba(5,150,105,0.3)",
    timelineStepBg: "rgba(16,185,129,0.08)",
    timelineStepBorder: "rgba(16,185,129,0.15)",
    timelineStepColor: "#1e293b",
    timelineArrowColor: "#047857",
    bulletDotColor: "#047857",
    limitationBg: "rgba(220,38,38,0.05)",
    limitationBorder: "#dc2626",
    toolbarTone: "light",
  },
  warm: {
    background: "linear-gradient(135deg, #fef3c7 0%, #fce7f3 100%)",
    frame: "#fdeddd",
    color: "#292524",
    accent: "#92400e",
    muted: "#57534e",
    labelColor: "#92400e",
    cardBg: "rgba(255,255,255,0.7)",
    cardBorder: "rgba(217,119,6,0.12)",
    titleColor: "#292524",
    calloutBg: "rgba(217,119,6,0.08)",
    calloutBorder: "#92400e",
    calloutColor: "#292524",
    tableBg: "transparent",
    tableHeaderBg: "rgba(217,119,6,0.08)",
    tableBestBg: "rgba(5,150,105,0.07)",
    bestValueColor: "#065f46",
    metricValueColor: "#92400e",
    heroNumberColor: "#92400e",
    heroNumberShadow: "0 4px 20px rgba(217,119,6,0.2)",
    timelineStepBg: "rgba(217,119,6,0.1)",
    timelineStepBorder: "rgba(217,119,6,0.2)",
    timelineStepColor: "#57534e",
    timelineArrowColor: "#92400e",
    bulletDotColor: "#92400e",
    limitationBg: "rgba(220,38,38,0.05)",
    limitationBorder: "#dc2626",
    toolbarTone: "light",
  },
  navy: {
    background: "linear-gradient(180deg, #0f172a 0%, #1e293b 100%)",
    frame: "#162033",
    noiseOverlay: true,
    color: "#e2e8f0",
    accent: "#2dd4bf",
    muted: "#cbd5e1",
    labelColor: "#2dd4bf",
    cardBg: "rgba(30,41,59,0.8)",
    cardBorder: "rgba(148,163,184,0.15)",
    titleColor: "#f1f5f9",
    calloutBg: "rgba(20,184,166,0.1)",
    calloutBorder: "#2dd4bf",
    calloutColor: "#e2e8f0",
    tableBg: "transparent",
    tableHeaderBg: "rgba(20,184,166,0.12)",
    tableBestBg: "rgba(20,184,166,0.12)",
    bestValueColor: "#5eead4",
    metricValueColor: "#2dd4bf",
    heroNumberColor: "#2dd4bf",
    heroNumberShadow: "0 0 30px rgba(20,184,166,0.3)",
    timelineStepBg: "rgba(20,184,166,0.1)",
    timelineStepBorder: "rgba(20,184,166,0.2)",
    timelineStepColor: "#e2e8f0",
    timelineArrowColor: "#2dd4bf",
    bulletDotColor: "#2dd4bf",
    limitationBg: "rgba(220,38,38,0.1)",
    limitationBorder: "#ef4444",
    toolbarTone: "dark",
  },
  minimal: {
    background: "#ffffff",
    frame: "#ffffff",
    color: "#111827",
    accent: "#374151",
    muted: "#525a68",
    labelColor: "#374151",
    cardBg: "#ffffff",
    cardBorder: "#e5e7eb",
    titleColor: "#111827",
    calloutBg: "rgba(55,65,81,0.04)",
    calloutBorder: "#525a68",
    calloutColor: "#4b5563",
    tableBg: "transparent",
    tableHeaderBg: "rgba(55,65,81,0.04)",
    tableBestBg: "rgba(5,150,105,0.06)",
    bestValueColor: "#065f46",
    metricValueColor: "#374151",
    heroNumberColor: "#374151",
    timelineStepBg: "rgba(55,65,81,0.04)",
    timelineStepBorder: "#e5e7eb",
    timelineStepColor: "#111827",
    timelineArrowColor: "#525a68",
    bulletDotColor: "#ef4444",
    limitationBg: "rgba(220,38,38,0.04)",
    limitationBorder: "#ef4444",
    toolbarTone: "light",
  },
  celebration: {
    background: "linear-gradient(135deg, #065f46 0%, #1d4ed8 50%, #6d28d9 100%)",
    frame: "#1d4ed8",
    noiseOverlay: true,
    color: "#fff",
    accent: "#fef3c7",
    muted: "rgba(255,255,255,0.90)",
    labelColor: "rgba(255,255,255,0.90)",
    cardBg: "rgba(255,255,255,0.12)",
    cardBorder: "rgba(255,255,255,0.25)",
    titleColor: "#fff",
    titleShadow: "0 2px 20px rgba(0,0,0,0.35)",
    calloutBg: "rgba(255,255,255,0.14)",
    calloutBorder: "#fef3c7",
    calloutColor: "#fff",
    tableBg: "transparent",
    tableHeaderBg: "rgba(255,255,255,0.12)",
    tableBestBg: "rgba(255,255,255,0.12)",
    bestValueColor: "#fff",
    metricValueColor: "#fff",
    heroNumberColor: "#fff",
    heroNumberShadow: "0 0 40px rgba(255,255,255,0.4)",
    timelineStepBg: "rgba(255,255,255,0.12)",
    timelineStepBorder: "rgba(255,255,255,0.25)",
    timelineStepColor: "#fff",
    timelineArrowColor: "rgba(255,255,255,0.6)",
    bulletDotColor: "#fef3c7",
    limitationBg: "rgba(255,255,255,0.12)",
    limitationBorder: "rgba(255,255,255,0.5)",
    toolbarTone: "dark",
  },
};

const defaultMood: Mood = "editorial";

const toolbarPalettes = {
  light: {
    background: "#ffffff",
    text: "#111111",
    muted: "#52525b",
    border: "rgba(17,17,17,0.16)",
    hover: "rgba(17,17,17,0.08)",
    shadow: "0 12px 30px rgba(0,0,0,0.14)",
  },
  dark: {
    background: "#000000",
    text: "#ffffff",
    muted: "#d4d4d8",
    border: "rgba(255,255,255,0.2)",
    hover: "rgba(255,255,255,0.14)",
    shadow: "0 12px 30px rgba(0,0,0,0.3)",
  },
} as const;

/* ────────────────────────── Venue config ────────────────────────── */

const venuePreset: Venue = "iclr"; // @render-venue
const deckLanguage: string = "en"; // @render-language
const deckMotion: DeckMotion = {"preset":"editorial"}; // @render-motion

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

/* ────────────────────────── Slide data (18-slide Pro-Max starter) ────────────────────────── */

const slideData: Slide[] = [
  { id: 1, title: "Paper Title Goes Here", layout: "cover", mood: "cinematic", purpose: "Introduce the paper.", keyMessage: "One-sentence TL;DR.", speakerNote: "Open with the problem.", subtitle: "Authors · Venue · Year" },
  { id: 2, title: "Why this problem matters", layout: "split", mood: "editorial", purpose: "Frame the motivation.", keyMessage: "Current methods fail in an important regime.", speakerNote: "Spend one sentence on context.", bullets: ["Context sentence.", "Pain point sentence.", "Impact sentence."], revealOrder: ["bullets.0", "bullets.1", "bullets.2"], figureLabel: "Insert Figure: motivating comparison" },
  { id: 3, title: "The gap in prior work", layout: "bullets", mood: "editorial", purpose: "Show limitations of existing approaches.", keyMessage: "Prior methods miss a key opportunity.", speakerNote: "Name 2-3 concrete prior-work gaps.", bullets: ["Prior approach A limitation.", "Prior approach B limitation.", "Opportunity for improvement."] },
  { id: 4, title: "What came before", layout: "comparison", mood: "editorial", purpose: "Compare prior work.", keyMessage: "Existing solutions have clear tradeoffs.", speakerNote: "Use a concrete comparison.", comparisonLeft: { label: "Prior Work", items: ["Approach A", "Approach B"] }, comparisonRight: { label: "This Paper", items: ["Our approach", "Key difference"] } },
  { id: 5, title: "The core idea in one slide", layout: "diagram", mood: "glass", purpose: "Explain the conceptual leap.", keyMessage: "The paper changes the framing.", speakerNote: "Keep it conceptual.", bullets: ["Prior assumption.", "New mechanism.", "Consequence."], figureLabel: "Insert Figure: core idea diagram" },
  { id: 6, title: "Three-stage architecture", layout: "timeline", mood: "glass", purpose: "Show the full pipeline.", keyMessage: "The method has three stages.", speakerNote: "Walk through the flow.", timelineSteps: ["Stage A", "Stage B", "Stage C", "Output"] },
  { id: 7, title: "Architecture deep dive", layout: "split", mood: "glass", purpose: "Show the architecture figure.", keyMessage: "Each component plays a specific role.", speakerNote: "Let the figure dominate.", figureLabel: "Insert Figure: full architecture diagram" },
  { id: 8, title: "Key mechanism detail", layout: "bullets", mood: "navy", purpose: "Explain a key component.", keyMessage: "This mechanism enables the breakthrough.", speakerNote: "One mechanism per slide.", bullets: ["How it works.", "Why it helps.", "Key insight."], callout: "This is the critical design decision.", calloutStyle: "accent" },
  { id: 9, title: "Training objective", layout: "bullets", mood: "navy", purpose: "Explain the loss/objective.", keyMessage: "The training objective aligns representation with the goal.", speakerNote: "Keep the equation simple.", equation: "L = L_main + λ · L_aux", equationExplain: "Main loss + auxiliary regularization" },
  { id: 10, title: "Experimental setup", layout: "bullets", mood: "glass", purpose: "Describe evaluation.", keyMessage: "Evaluation covers N datasets and M baselines.", speakerNote: "Be specific about setup.", bullets: ["Datasets: X, Y, Z", "Metrics: A, B, C", "Baselines: D, E, F", "Implementation: framework, hardware"] },
  { id: 11, title: "The strongest result", layout: "hero-stat", mood: "celebration", purpose: "Headline achievement.", keyMessage: "The method delivers the clearest gain.", speakerNote: "Anchor on one number.", metrics: [{ label: "Main gain", value: "+4.2%", detail: "Accuracy on Dataset X", delta: "positive" }] },
  { id: 12, title: "Full comparison table", layout: "table-focus", mood: "glass", purpose: "Detailed comparison.", keyMessage: "Our method outperforms across metrics.", speakerNote: "Highlight the best row.", tableHeaders: ["Method", "Metric A", "Metric B", "Metric C"], tableRows: [{ cells: ["Baseline A", "81.3", "72.1", "0.89"] }, { cells: ["Baseline B", "83.7", "74.5", "0.91"] }, { cells: ["Ours", "85.5", "78.2", "0.94"], best: true }] },
  { id: 13, title: "Qualitative evidence", layout: "split", mood: "glass", purpose: "Show visual examples.", keyMessage: "The improvements are visible.", speakerNote: "Let the visual speak.", figureLabel: "Insert Figure: qualitative comparison" },
  { id: 14, title: "Ablation study", layout: "table-focus", mood: "navy", purpose: "Component isolation.", keyMessage: "Each component contributes.", speakerNote: "Highlight the full-method row.", tableHeaders: ["Configuration", "Metric A", "Metric B"], tableRows: [{ cells: ["w/o Component A", "82.1", "73.4"] }, { cells: ["w/o Component B", "83.9", "75.1"] }, { cells: ["Full method", "85.5", "78.2"], best: true }] },
  { id: 15, title: "Why the method succeeds", layout: "bullets", mood: "editorial", purpose: "Explain the analysis.", keyMessage: "The success stems from the key design choice.", speakerNote: "Connect results back to the core idea.", bullets: ["Design insight A.", "Design insight B.", "Connection to core idea."] },
  { id: 16, title: "Limitations of the current work", layout: "limitations", mood: "minimal", purpose: "End honestly.", keyMessage: "Clear boundaries exist.", speakerNote: "Be honest.", bullets: ["Limitation A.", "Limitation B.", "Limitation C."] },
  { id: 17, title: "Future directions", layout: "bullets", mood: "editorial", purpose: "Forward-looking.", keyMessage: "Several promising directions remain.", speakerNote: "Keep it concrete.", bullets: ["Direction A.", "Direction B.", "Direction C."] },
  { id: 18, title: "Final takeaway", layout: "cover", mood: "cinematic", purpose: "Close memorably.", keyMessage: "One sentence the audience should remember.", speakerNote: "End strong.", subtitle: "Code & samples: github.com/example" },
]; // @render-slide-data

/* ────────────────────────── Animation CSS ────────────────────────── */

const animationCSS = `
:root {
  --spring: cubic-bezier(0.16, 1, 0.3, 1);
  /* Motion discipline tokens; mirror MOTION_TOKENS below. */
  --motion-stagger-item:65ms;
  --motion-stagger-line:80ms;
  --motion-overlap:320ms;
  --motion-near-still:400ms;
  --motion-hold-result:800ms;
  --motion-exit-min:400ms;
  --motion-travel-min:600ms;
  --motion-ease-out:cubic-bezier(.22,1,.36,1);
  --motion-ease-expo:cubic-bezier(.16,1,.3,1);
  --motion-ease-in-out:cubic-bezier(.65,0,.35,1);
  --motion-ease-in:cubic-bezier(.55,0,1,.45);
  --noise-url: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

body {
  font-family: "Avenir Next", "Segoe UI", "SF Pro Text", system-ui, -apple-system, sans-serif;
  font-feature-settings: 'cv01', 'cv02', 'ss01';
  font-optical-sizing: auto;
}

/* Static-first motion: only brief entrance animations, no ambient bg loops */
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes floatIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes slideInLeft {
  from { opacity: 0; transform: translateX(-12px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes slideInRight {
  from { opacity: 0; transform: translateX(12px); }
  to { opacity: 1; transform: translateX(0); }
}

.slide-enter { animation: fadeUp 400ms var(--spring) both; }
.stagger-1 { animation: floatIn 400ms 100ms var(--spring) both; }
.stagger-2 { animation: floatIn 400ms 200ms var(--spring) both; }
.stagger-3 { animation: floatIn 400ms 300ms var(--spring) both; }
.stagger-4 { animation: floatIn 400ms 400ms var(--spring) both; }
.slide-in-left { animation: slideInLeft 400ms 150ms var(--spring) both; }
.slide-in-right { animation: slideInRight 400ms 250ms var(--spring) both; }

.metric-card-anim { transition: box-shadow 160ms ease; }
.timeline-step-anim { transition: box-shadow 160ms ease; }
.comparison-panel-anim > div:first-child { animation: slideInLeft 400ms 150ms var(--spring) both; }
.comparison-panel-anim > div:last-child { animation: slideInRight 400ms 250ms var(--spring) both; }
.comparison-panel-anim > div { transition: box-shadow 160ms ease; }
.grid-card-anim { transition: box-shadow 160ms ease; }

.noise-overlay::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--noise-url);
  opacity: 0.03;
  mix-blend-mode: overlay;
  pointer-events: none;
  z-index: 1;
}

.progress-shimmer { background: var(--accent, #2563eb); }

/* The 1200x675 stage math assumes border-box; do not rely on the host app to set it. */
:is(.app-shell, .print-deck), :is(.app-shell, .print-deck) *, :is(.app-shell, .print-deck) *::before, :is(.app-shell, .print-deck) *::after { box-sizing: border-box; }
body:has(> * > .app-shell) { margin: 0; } /* the shell is as high as the window */
:where(.app-shell, .print-deck) :where(h1, h2, h3, p, ul, ol, figure, blockquote) { margin: 0; } /* each class sets its own distance */

.app-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #f5f5f4;
  font-family: "Avenir Next", "Segoe UI", "SF Pro Text", system-ui, -apple-system, sans-serif;
  padding: 24px;
  overflow: hidden;
}

.slide-label {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--deck-label, #2563eb);
  overflow-wrap: break-word;
  text-shadow: var(--deck-copy-shadow, none);
}

.slide-label-negative { color: var(--deck-negative, #dc2626); }

/* Layout: flexible spacers center a slide but collapse first, so long content overflows at the bottom
   (where fitStage measures it) instead of pushing the label above the stage. */
.slide-stack { display: flex; flex-direction: column; height: 100%; }
.slide-stack-center { align-items: center; text-align: center; }
.slide-stack-center .bullet-list { width: fit-content; max-width: 100%; text-align: left; }
.slide-stack::before, .slide-stack::after, .slide-split-copy::before, .slide-split-copy::after { content: ""; flex: 1 1 0; }
.slide-split { display: flex; gap: 32px; height: 100%; }
.slide-split-copy { flex: 0 1 40%; min-width: 0; display: flex; flex-direction: column; }
.slide-split-visual { flex: 1 1 65%; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.slide-split-visual > * { flex: 0 1 auto; min-height: 0; }
.figure-frame { margin: 0; display: flex; flex-direction: column; max-height: 100%; }
.figure-frame img { flex: 0 1 auto; }
.figure-frame figcaption { flex-shrink: 0; }
.scene-split .slide-split-copy { flex-basis: 38%; }
.scene-slot { display: flex; flex: 1 1 0; flex-direction: column; gap: 20px; min-width: 0; min-height: 0; }
.scene-split > .scene-slot { flex: 1 1 62%; }
.scene-layout { display: flex; flex-direction: column; height: 100%; }
.scene-layout > .scene-slot { flex-direction: row; gap: 34px; margin-top: 22px; }
.scene-layout .slide-title { max-width: none; }
.scene-layout > .slide-label, .scene-layout > .slide-title, .scene-layout > .slide-body, .scene-split .slide-title { margin-bottom: 0; }
.scene-row { display: grid; flex: 1 1 0; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 34px; min-height: 0; margin-top: 22px; }
.scene-row > :first-child { align-self: center; min-width: 0; }
.scene-frame { display: flex; flex: 1 1 0; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; margin: 0; }
.scene-stage { position: relative; flex: 1 1 0; min-width: 0; min-height: 200px; }
.scene-stage > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; font-family: inherit; }
.scene-unit { transform-box: fill-box; transform-origin: 50% 50%; }
.scene-caption { flex-shrink: 0; color: var(--deck-muted); font-size: 14px; line-height: 1.4; overflow-wrap: break-word; text-wrap: pretty; }

/* ── block styles: start ── */
/* Blocks, equations, and focus steps (ContentBlocks.tsx, math.tsx, focus.ts), painted with the color names both React decks define. */
.block-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 18px;
}

.build-block {
  display: contents;
}

/* The slide fields a layout has no place for (ExtraBlocks). */
.block-extras {
  display: flex;
  flex-direction: column;
  align-self: stretch;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  margin-top: 20px;
  text-align: left;
}

.block-extras[data-figure] {
  flex: 1 1 auto;
}

.block-extras > .build-block > * {
  min-width: 0;
  min-height: 0;
  margin-block: 0 !important;
}

.hero-stat {
  margin-top: 22px;
}

.hero-stat .hero-number {
  margin: 0 0 10px;
  font-size: 112px;
}

/* The gap spaces the blocks, so the hosts' own margins are off here. */
.block-layout > .build-block > * {
  min-width: 0;
  min-height: 0;
  margin-block: 0 !important;
}

.block-layout > .build-block > .slide-title {
  max-width: none;
}
.block-layout > .build-block:not(:first-child) > .slide-title {
  margin-top: -6px !important;
}

.block-layout > .build-block > p {
  max-width: 62ch;
}

.block-layout > .build-block[data-place="full"] > *,
.block-layout > .build-block[data-place="center"] > * {
  grid-column: 1 / -1;
}

.block-layout > .build-block[data-place="center"] > * {
  justify-self: center;
}

.block-layout > .build-block[data-place="left"] > * {
  grid-column: 1;
}

.block-layout > .build-block[data-place="right"] > * {
  grid-column: -2;
}

.block-bleed {
  position: absolute;
  inset: 0;
  padding: inherit;
  color: var(--text);
}

.block-html {
  display: contents;
}

.block-html .row {
  display: flex;
  align-items: center;
  gap: 24px;
}

.block-html .stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.block-html .grid-2,
.block-html .grid-3 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.block-html .grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.label.positive,
.metric-value.positive,
.hero-number.positive {
  color: var(--positive);
}

.label.negative,
.metric-value.negative,
.hero-number.negative {
  color: var(--negative);
}

.hero-text {
  color: var(--text);
  font-size: 48px;
  font-weight: 750;
  letter-spacing: -0.03em;
  line-height: 1.12;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.hero-number {
  color: var(--accent);
  font-size: 76px;
  font-weight: 900;
  letter-spacing: -0.03em;
  line-height: 1;
}

:is(.block-layout, .block-extras) .figure-frame {
  overflow: hidden;
  margin-inline: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card, var(--panel));
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  max-height: 100%;
}

.figure-media {
  display: flex;
  overflow: hidden;
  align-items: center;
  justify-content: center;
  min-height: 0;
}

:is(.block-layout, .block-extras) .figure-media {
  flex: 1 1 0;
  min-height: 120px;
}

:is(.block-layout, .block-extras) .figure-media img {
  width: 100%;
  height: 100%;
  max-height: 100%;
  object-fit: contain;
}

.block-layout .figure-placeholder {
  flex: 1 1 auto;
  min-height: 160px;
}

.block-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 16px;
}

.block-card {
  min-width: 0;
  min-height: 0;
  padding: 18px 20px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card, var(--panel));
}

.block-card .metric-value {
  overflow-wrap: break-word;
}

.block-table {
  min-width: 0;
}

.block-table table {
  width: 100%;
  border-collapse: collapse;
  color: var(--text);
  font-size: 18px;
}

.block-table th {
  padding: 11px 16px;
  border-bottom: 2px solid var(--border);
  background: color-mix(in srgb, var(--accent) 9%, transparent);
  font-weight: 650;
  text-align: left;
}

.block-table td {
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  overflow-wrap: break-word;
}

.block-table tbody tr > :not(:first-child),
.block-table thead tr > :not(:first-child) {
  text-align: left;
}

.block-table thead tr > .num,
.block-table tbody tr > .num {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.block-table tr.highlight td {
  background: color-mix(in srgb, var(--accent) 9%, transparent);
  font-weight: 650;
}

.block-table tr.best td {
  background: color-mix(in srgb, var(--positive) 12%, transparent);
  color: var(--positive);
  font-weight: 800;
}

.table-caption {
  margin-top: 8px;
  color: var(--muted);
  font-size: 14px;
}

.equation-block {
  overflow: hidden;
  width: 100%;
  margin: 24px auto;
  padding: 20px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 7%, transparent);
  color: var(--text);
  font-family: "Times New Roman", "Latin Modern Math", serif;
  font-size: 26px;
  text-align: center;
}

.equation-block.equation-compact {
  padding: 14px 16px;
  font-size: 20px;
}

.equation-block.equation-tight {
  padding: 10px 12px;
  font-size: 17px;
}

.equation-explain {
  color: var(--muted);
  font-size: 18.4px;
  text-align: center;
}

.math .katex-display {
  margin: 0;
}

.callout-box {
  padding: 18px 22px;
  border-left: 4px solid var(--accent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 7%, transparent);
  color: var(--text);
  font-size: 20.8px;
  line-height: 1.5;
}

.callout-box.positive {
  border-left-color: var(--positive);
  background: color-mix(in srgb, var(--positive) 8%, transparent);
}

.callout-box.negative {
  border-left-color: var(--negative);
  background: color-mix(in srgb, var(--negative) 8%, transparent);
}

.quote-block {
  max-width: 52ch;
  margin: 0;
  padding-left: 20px;
  border-left: 3px solid var(--accent);
  color: var(--text);
  font-size: 24px;
  font-style: italic;
  font-weight: 300;
  line-height: 1.5;
}

/* Han, kana, and hangul have no italic; browsers slant them by force. */
/* Korean breaks between words and Japanese titles between phrases, never inside one. */
:is(.slide-stage, .app-shell, .print-deck):lang(ko) {
  word-break: keep-all;
}

:is(.slide-title, .hero-text):lang(ja) {
  word-break: auto-phrase;
}

:is(:lang(zh), :lang(ja), :lang(ko)) .quote-block {
  font-style: normal;
}

.quote-attr {
  margin-top: 8px;
  color: var(--muted);
  font-size: 14px;
  font-style: normal;
  font-weight: 600;
}

.comparison-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
}

.comparison-side {
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card, var(--panel));
  color: var(--text);
  font-size: 18px;
  line-height: 1.5;
  overflow-wrap: break-word;
}

.comparison-side .comparison-label {
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.comparison-side .comparison-accent {
  color: var(--accent);
}

.comparison-items {
  margin: 0;
  padding-left: 1.1em;
}

.timeline-flow {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
}

.timeline-step {
  flex: 1;
  min-width: 0;
  padding: 12px 16px;
  border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--border));
  border-radius: 10px;
  background: color-mix(in srgb, var(--accent) 7%, transparent);
  color: var(--text);
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  overflow-wrap: break-word;
}

.timeline-flow .timeline-arrow {
  flex-shrink: 0;
  color: var(--accent);
  font-size: 18px;
  transform-origin: 0 50%;
}

.emphasis-secondary {
  opacity: 0.75;
}

.emphasis-background {
  opacity: 0.55;
}

.atmosphere-warm {
  background: radial-gradient(circle at top right, rgba(251, 146, 60, 0.12), transparent 50%), radial-gradient(circle at bottom left, rgba(251, 191, 36, 0.12), transparent 50%), var(--frame);
}

.atmosphere-cool {
  background: radial-gradient(circle at top right, rgba(99, 102, 241, 0.15), transparent 50%), radial-gradient(circle at bottom left, rgba(59, 130, 246, 0.15), transparent 50%), var(--frame);
}

.atmosphere-vibrant {
  background: radial-gradient(circle at 10% 20%, rgba(236, 72, 153, 0.1), transparent 40%), radial-gradient(circle at 90% 80%, rgba(59, 130, 246, 0.12), transparent 40%), var(--frame);
}

:has(> .atmosphere-dramatic) {
  --frame: #1a1a2e;
  --text: #f0f0f5;
  --muted: #b9bccb;
  --border: #45465c;
  --panel: #26273d;
  --accent: #8ab4ff;
  --positive: #34d399;
  --negative: #f87171;
}

.atmosphere-dramatic {
  background: radial-gradient(circle at top right, rgba(37, 99, 235, 0.2), transparent 50%), radial-gradient(circle at bottom left, rgba(139, 92, 246, 0.15), transparent 50%), var(--frame);
}

[data-density] .block-layout {
  gap: 13px;
}

[data-density] .block-extras {
  gap: 12px;
  margin-top: 14px;
}

[data-density] .hero-stat .hero-number {
  font-size: 84px;
}

[data-density] .hero-text {
  font-size: 40px;
}

[data-density] .hero-number {
  font-size: 58px;
}

[data-density] .equation-block {
  padding: 12px;
}

[data-density] .callout-box {
  padding: 13px 18px;
  font-size: 18px;
  line-height: 1.42;
}

[data-density] .quote-block {
  font-size: 20px;
  line-height: 1.4;
}

[data-density] .comparison-side {
  padding: 12px 15px;
  font-size: 16.5px;
  line-height: 1.42;
}

[data-density] .block-table table {
  font-size: 16.5px;
}

[data-density] .block-table th,
[data-density] .block-table td {
  padding: 7px 13px;
}

[data-density] .block-card {
  padding: 13px 16px;
}

[data-density] :is(.block-layout, .block-extras) .figure-media {
  min-height: 90px;
}

[data-density="tight"] .block-layout {
  gap: 9px;
}

[data-density="tight"] .block-extras {
  gap: 9px;
  margin-top: 10px;
}

[data-density="tight"] .hero-text {
  font-size: 34px;
}

[data-density="tight"] .callout-box {
  padding: 10px 15px;
  font-size: 16.5px;
}

[data-density="tight"] .quote-block {
  font-size: 18px;
}

[data-density="tight"] .comparison-side {
  padding: 10px 13px;
  font-size: 15.5px;
}

[data-density="tight"] .block-table table {
  font-size: 15px;
}

[data-density="tight"] .block-table th,
[data-density="tight"] .block-table td {
  padding: 4px 11px;
}

[data-density="tight"] .block-card {
  padding: 9px 13px;
}

[data-density="tight"] .timeline-step {
  padding: 9px 11px;
  font-size: 15px;
}

/* Focus steps: a veil with a hole over the target, and a figure that zooms into one region. */
.focus-spot {
  position: absolute;
  z-index: 6;
  border-radius: 14px;
  box-shadow: 0 0 0 2400px color-mix(in srgb, var(--frame) 70%, transparent), 0 0 0 3px color-mix(in srgb, var(--accent) 70%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease, left 0.5s cubic-bezier(0.2, 0.7, 0.2, 1), top 0.5s cubic-bezier(0.2, 0.7, 0.2, 1), width 0.5s cubic-bezier(0.2, 0.7, 0.2, 1), height 0.5s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.focus-spot.on {
  opacity: 1;
}

.figure-media img[data-focus-zoom] {
  transform-origin: 0 0;
}

@media (prefers-reduced-motion: reduce) {
  .focus-spot {
    transition: none;
  }
}
/* ── block styles: end ── */

/* Fitting (fitStage): compact, then tight density, before a slide is flagged with data-overflow. */
[data-density] .slide-title { margin-top: 8px; font-size: 39.2px; line-height: 1.12; }
[data-density] .slide-title-hero { font-size: 42px; }
[data-density] .slide-body, [data-density] .bullet-item, [data-density] .callout-box, [data-density] .comparison-item { margin-top: 12px; font-size: 18.6px; line-height: 1.48; }
[data-density] .bullet-list { gap: 10px; margin-top: 12px; }
[data-density] .metric-value { font-size: 34px; }
[data-density] .slide-hero-number { font-size: 60px; }
[data-density] .equation-block { margin: 12px auto; padding: 14px 20px; }
[data-density] .figure-frame img { max-height: 400px !important; }
[data-density="tight"] .slide-title { margin-top: 6px; font-size: 35.2px; line-height: 1.08; }
[data-density="tight"] .slide-title-hero { font-size: 36px; }
[data-density="tight"] .slide-body, [data-density="tight"] .bullet-item, [data-density="tight"] .callout-box, [data-density="tight"] .comparison-item { margin-top: 10px; font-size: 17px; line-height: 1.42; }
[data-density="tight"] .bullet-list { gap: 8px; margin-top: 10px; }
[data-density="tight"] .bullet-dot { margin-top: 7px; }
[data-density="tight"] .metric-value { font-size: 30px; }
[data-density="tight"] .result-table-base th, [data-density="tight"] .result-table-base td { padding: 7px 14px !important; }
[data-density="tight"] .figure-frame img { max-height: 320px !important; }
[data-fit-wide] .slide-split-copy, [data-fit-wide] .slide-split-visual { flex-basis: 50%; }

.slide-title {
  margin-top: 10px;
  font-size: 44.8px;
  line-height: 1.15;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--deck-title, #111827);
  text-shadow: var(--deck-title-shadow, none);
  text-wrap: balance;
  overflow-wrap: break-word;
  hyphens: auto;
}

.slide-title-hero {
  margin-top: 16px;
  font-size: 48px;
  font-weight: 800;
}

.slide-body {
  margin-top: 14px;
  font-size: 20.8px;
  line-height: 1.6;
  color: var(--deck-muted, #6b7280);
  max-width: 56ch;
  overflow-wrap: break-word;
  text-shadow: var(--deck-copy-shadow, none);
}

.slide-body-wide { max-width: none; }
.slide-body-tight { margin-top: 12px; }
.slide-body-center { text-align: center; text-wrap: balance; }

.slide-hero-number {
  margin-top: 20px;
  font-size: 72px;
  font-weight: 900;
  letter-spacing: -0.03em;
  color: var(--deck-hero-number, var(--deck-accent, #2563eb));
  text-shadow: var(--deck-hero-number-shadow, none);
}

.figure-caption {
  border-top: 1px solid var(--deck-card-border, rgba(226,232,240,0.8));
  padding: 8px 12px;
  font-size: 14px;
  line-height: 1.4;
  color: var(--deck-muted, #6b7280);
  overflow-wrap: break-word;
}

.figure-placeholder {
  color: var(--deck-muted, #6b7280);
}

.placeholder-label {
  font-size: 15px;
  color: var(--deck-muted, #6b7280);
}

.bullet-list {
  margin-top: 14px;
  display: grid;
  gap: 12px;
  list-style: none;
  padding: 0;
}

.bullet-item {
  display: grid;
  grid-template-columns: 8px 1fr;
  gap: 10px;
  align-items: start;
  font-size: 20.8px;
  line-height: 1.5;
  color: var(--deck-muted, #6b7280);
  overflow-wrap: break-word;
  text-shadow: var(--deck-copy-shadow, none);
}

.bullet-dot {
  width: 8px;
  height: 8px;
  margin-top: 8px;
  border-radius: 999px;
  background: var(--bullet-dot-color, var(--deck-bullet-dot, var(--deck-accent, #2563eb)));
  flex-shrink: 0;
}

.callout-box {
  font-size: 20.8px;
  line-height: 1.6;
  color: var(--deck-callout-color, var(--deck-text, #111827));
  text-shadow: var(--deck-copy-shadow, none);
}

.metric-label {
  font-size: 16px;
  color: var(--deck-muted, #6b7280);
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: break-word;
  text-shadow: var(--deck-copy-shadow, none);
}

.metric-value {
  margin-top: 6px;
  font-size: 40px;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: var(--deck-metric-value, var(--deck-accent, #2563eb));
  text-shadow: var(--deck-copy-shadow, none);
}

.metric-detail {
  margin-top: 4px;
  font-size: 15px;
  color: var(--deck-muted, #6b7280);
  overflow-wrap: break-word;
  text-shadow: var(--deck-copy-shadow, none);
}

.timeline-step-card {
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  color: var(--deck-timeline-step-color, var(--deck-text, #111827));
  text-shadow: var(--deck-copy-shadow, none);
}

.timeline-arrow {
  color: var(--deck-timeline-arrow-color, var(--deck-muted, #6b7280));
  font-size: 18px;
  font-weight: 700;
}

.result-table-base {
  width: 100%;
  border-collapse: collapse;
  font-size: 18px;
  table-layout: auto;
}

.result-table-head {
  font-weight: 600;
  color: var(--deck-title, #111827);
  text-shadow: var(--deck-copy-shadow, none);
}

.table-cell {
  color: var(--deck-text, #111827);
  text-shadow: var(--deck-copy-shadow, none);
}

.table-cell-best {
  color: var(--deck-best-value, var(--deck-accent, #2563eb));
  font-weight: 800;
}

.comparison-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 14px;
}

.comparison-label {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  margin-bottom: 8px;
  text-shadow: var(--deck-copy-shadow, none);
}

.comparison-label-muted { color: var(--deck-muted, #6b7280); }
.comparison-label-accent { color: var(--deck-label, #2563eb); }

.comparison-list {
  list-style: none;
  padding: 0;
}

.comparison-item {
  font-size: 20.8px;
  line-height: 1.6;
  color: var(--deck-text, #111827);
  margin-bottom: 4px;
  text-shadow: var(--deck-copy-shadow, none);
}

.equation-block {
  text-align: center;
  margin: 16px auto;
  padding: 20px 28px;
  font-size: 25.6px;
  font-family: "Times New Roman", "Latin Modern Math", Georgia, serif;
  color: var(--deck-text, #111827);
  text-shadow: var(--deck-copy-shadow, none);
}

.equation-explain {
  text-align: center;
  max-width: none;
  margin-top: 8px;
  font-size: 18.4px;
  color: var(--deck-muted, #6b7280);
  text-shadow: var(--deck-copy-shadow, none);
}

.help-overlay {
  position: absolute;
  right: 20px;
  top: 20px;
  z-index: 40;
  width: 320px;
  border-radius: 12px;
  padding: 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--deck-muted, #6b7280);
  box-shadow: 0 12px 32px rgba(0,0,0,0.08);
  backdrop-filter: blur(16px);
}

.help-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.help-title {
  font-weight: 700;
  color: var(--deck-title, #111827);
}

.help-close {
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--deck-muted, #6b7280);
  padding: 4px;
}

.help-list {
  margin-top: 12px;
  padding-left: 16px;
  font-size: 13px;
  color: var(--deck-muted, #6b7280);
}

.controls-bar {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--toolbar-border);
  border-radius: 999px;
  background: var(--toolbar-bg);
  box-shadow: var(--toolbar-shadow);
  backdrop-filter: blur(12px);
  z-index: 20;
  font-size: 13px;
  opacity: 0.18;
  transition: opacity 160ms ease, background-color 240ms ease, border-color 240ms ease, color 240ms ease;
}

.control-button {
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--toolbar-text, #111111);
  padding: 6px 8px;
  border-radius: 999px;
}

.control-button:hover {
  background: var(--toolbar-hover);
}

.control-counter {
  min-width: 56px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--toolbar-muted, #52525b);
}

/* Speaker notes (N) stay on this screen: they sit below the deck and never inside it. */
.notes-panel { position: fixed; z-index: 60; right: 0; bottom: 0; left: 0; max-height: 34vh; display: flex; flex-direction: column; gap: 8px; padding: 14px 24px 16px; background: #15171c; color: #f4f4f5; font-size: 18px; line-height: 1.5; box-shadow: 0 -12px 32px rgba(0,0,0,0.18); }
.notes-head { display: flex; align-items: center; gap: 16px; color: #a1a1aa; font-size: 14px; font-variant-numeric: tabular-nums; }
.notes-head span { flex: 1; }
.notes-clock { border: none; background: transparent; color: #ffffff; font-size: 20px; font-weight: 700; font-family: inherit; cursor: pointer; padding: 4px 0; }
.notes-button { border: 1px solid #3f3f46; border-radius: 8px; background: transparent; color: #e4e4e7; font-size: 13px; font-weight: 600; font-family: inherit; padding: 7px 10px; cursor: pointer; }
.notes-body { overflow-y: auto; min-height: 0; }
.notes-panel p { margin: 0; }
.notes-now { color: #fde68a; font-size: 22px; line-height: 1.4; }
.notes-text { white-space: pre-wrap; color: #e4e4e7; }
.notes-next { color: #a1a1aa; font-size: 15px; overflow-wrap: break-word; }
.deck-live { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.deck-blank { position: absolute; inset: 0; z-index: 50; border: none; cursor: pointer; }

.metrics-with-visual { display: grid; flex: 0 1 auto; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: center; gap: 28px; min-height: 0; margin-top: 14px; }

/* Printed pages. They are laid out off screen first, so fitting can measure them. */
.print-deck { position: absolute; top: 0; left: 0; z-index: -1; width: 1200px; visibility: hidden; }
.print-page { border-radius: 0 !important; box-shadow: none !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; }
  .app-shell { display: none !important; }
  .print-deck { visibility: visible; z-index: auto; }
  .print-page { break-after: page; break-inside: avoid; }
  .print-page:last-child { break-after: auto; }
  .print-page [data-build-state] { transition: none !important; }
}

.deck-container { position: relative; width: 1200px; height: 675px; overflow: hidden; border-radius: 16px; box-shadow: 0 16px 48px rgba(0,0,0,0.1); transform-origin: center center; }

/* Fullscreen: wrapper fills screen, deck stays 1200×675 inside it */
.deck-wrapper:fullscreen, .deck-wrapper:-webkit-full-screen { background: #000; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
.deck-wrapper:fullscreen .deck-container, .deck-wrapper:-webkit-full-screen .deck-container { border: none; border-radius: 0; box-shadow: none; }
.deck-wrapper::backdrop { background: #000; }

/* Fullscreen controls: auto-hide */
.deck-wrapper:fullscreen .controls-bar, .deck-wrapper:-webkit-full-screen .controls-bar { opacity: 0; transition: opacity 200ms, background-color 240ms ease, border-color 240ms ease, color 240ms ease; }
.deck-wrapper:fullscreen .controls-bar:hover, .deck-wrapper:-webkit-full-screen .controls-bar:hover,
.deck-wrapper:fullscreen .controls-bar:focus-within, .deck-wrapper:-webkit-full-screen .controls-bar:focus-within { opacity: 1; }
.deck-container:hover .controls-bar, .deck-container:focus-within .controls-bar { opacity: 1; }
/* A resting pointer and its toolbar leave the slide (usePointerRest). */
:root[data-pointer="rest"] .deck-container { cursor: none; }
:root[data-pointer="rest"] .controls-bar:not(:hover):not(:has(:focus-visible)) { opacity: 0 !important; }

@media (prefers-reduced-motion: reduce) {
  .slide-enter, .stagger-1, .stagger-2, .stagger-3, .stagger-4 { animation: none; }
  .metric-card-anim, .timeline-step-anim, [data-build-target] { transition: none; }
}
[data-build-target] { transition: opacity 180ms cubic-bezier(0, 0, 0.2, 1); }
[data-build-state="pending"] { opacity: 0 !important; visibility: hidden; pointer-events: none; }
[data-build-state="revealed"] { opacity: 1; visibility: visible; }

/* Motion graphics: the engine drives entrances in .motion-managed stages, so their CSS entrances are off */
.motion-managed .stagger-1, .motion-managed .stagger-2, .motion-managed .stagger-3, .motion-managed .stagger-4,
.motion-managed .slide-in-left, .motion-managed .slide-in-right, .motion-managed .comparison-panel-anim > div { animation: none; }
.motion-managed [data-build-target] { transition: none; }
.motion-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.motion-under { z-index: 0; }
.motion-over { z-index: 3; }
.motion-piece { position: absolute; inset: 0; }
.mo-curtain { position: absolute; top: 0; bottom: 0; }
.mo-wipe-edge { position: absolute; left: 0; top: -8%; bottom: -8%; width: 6px; margin-left: -3px; background: var(--accent); box-shadow: 0 0 22px var(--accent); }
.mo-ring { position: absolute; left: 50%; top: 50%; border: 4px solid var(--accent); border-radius: 50%; box-shadow: 0 0 24px var(--accent), inset 0 0 24px var(--accent); }
.mo-pixels { position: absolute; inset: 0; }
.mo-pixels i { position: absolute; width: calc(100% / 16 + 1px); height: calc(100% / 9 + 1px); background: var(--deck-text, #111827); }
.mo-pixels i.hot { background: var(--accent); }
.mo-w, .mo-c, .mo-m { display: inline-block; }
.mo-w, :has(> .mo-br) { white-space: nowrap; }
.mo-m { clip-path: inset(-0.22em -0.12em -0.3em -0.12em); }
.mo-l, .mo-li, .mo-half { display: block; }
.mo-lm { clip-path: inset(-0.25em -1em -0.35em -1em); }
.mo-li { transform-origin: 0 100%; }
.mo-merge { position: relative; }
.mo-top { clip-path: inset(-0.4em -0.6em calc(50% - 0.5px) -0.6em); }
.mo-bottom { position: absolute; top: 0; right: 0; left: 0; clip-path: inset(calc(50% - 0.5px) -0.6em -0.5em -0.6em); }
.mo-scr { position: relative; -webkit-text-fill-color: transparent; }
.mo-scr::after { content: attr(data-g); position: absolute; top: 0; left: 50%; transform: translateX(-50%); color: var(--accent); -webkit-text-fill-color: var(--accent); }
.mo-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.mo-masking { -webkit-mask-image: linear-gradient(90deg, #000 calc(var(--mo-p, 130%) - 26%), transparent var(--mo-p, 130%)); mask-image: linear-gradient(90deg, #000 calc(var(--mo-p, 130%) - 26%), transparent var(--mo-p, 130%)); }
.mo-backdrop, .mo-band, .mo-space { position: absolute; inset: 0; }
.mo-space { background: radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--deck-text, #111827) 14%, #94a3b8), color-mix(in srgb, var(--deck-text, #111827) 36%, #64748b)); }
.mo-plane { box-shadow: 0 34px 90px rgba(15,23,42,.28); backface-visibility: hidden; }
.mo-wait { opacity: 0 !important; }
.mo-host { position: relative; }
.mo-vector { all: initial; position: absolute; display: block; pointer-events: none; }
.mo-tile { position: absolute; max-width: none; max-height: none; pointer-events: none; }
.mo-roll { position: relative; clip-path: inset(0 -0.12em); -webkit-text-fill-color: transparent; }
.mo-reel { position: absolute; top: 0; left: -0.5em; right: -0.5em; text-align: center; -webkit-text-fill-color: currentColor; }
.mo-reel > span { display: block; }
.timeline-arrow { transform-origin: 0 50%; }

.motion-panel { position: absolute; right: 20px; bottom: 72px; z-index: 35; width: 320px; padding: 14px 16px 16px; border: 1px solid var(--toolbar-border); border-radius: 12px; background: var(--toolbar-bg); color: var(--toolbar-text); box-shadow: var(--toolbar-shadow); font-size: 13px; line-height: 1.4; }
.motion-head { display: flex; align-items: center; justify-content: space-between; }
.motion-title { font-weight: 800; font-size: 15px; }
.motion-panel .help-close { color: var(--toolbar-muted); }
.motion-presets { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
.motion-chip { border: 1px solid var(--toolbar-border); border-radius: 8px; padding: 7px 8px; background: transparent; color: inherit; cursor: pointer; text-align: left; font-weight: 750; font-size: 12px; line-height: 1.2; }
.motion-chip small { display: block; margin-top: 3px; font-weight: 500; font-size: 10.5px; color: var(--toolbar-muted); }
.motion-chip[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.motion-row { display: grid; grid-template-columns: 74px minmax(0, 1fr) auto; align-items: center; gap: 8px; margin-top: 10px; font-size: 12px; font-weight: 700; color: var(--toolbar-muted); }
.motion-row select { grid-column: 2 / 4; min-width: 0; border: 1px solid var(--toolbar-border); border-radius: 6px; background: transparent; color: var(--toolbar-text); padding: 5px 6px; font-size: 12px; }
.motion-row output { min-width: 34px; text-align: right; color: var(--toolbar-text); font-variant-numeric: tabular-nums; }
.motion-replay { display: inline-flex; align-items: center; gap: 6px; margin-top: 12px; border: 1px solid var(--toolbar-border); border-radius: 8px; padding: 6px 10px; background: transparent; color: inherit; cursor: pointer; font-weight: 700; font-size: 12px; }
.motion-note { margin-top: 8px; font-size: 11px; color: var(--toolbar-muted); }
@media (max-width: 900px) {
  .deck-container { border-radius: 0; }
}
`;

/* ────────────────────────── Helper: get mood for slide ────────────────────────── */

const atmosphereMoods: Record<string, Mood> = { warm: "warm", cool: "glass", vibrant: "gradient-mesh", dramatic: "cinematic", minimal: "minimal", editorial: "editorial" };

function getMood(slide: Slide): MoodStyle {
  return moodStyles[slide.mood || atmosphereMoods[slide.atmosphere ?? ""] || defaultMood];
}

const sceneIndexes = (slide: Slide) => (slide.contentBlocks ?? []).flatMap((block, index) => (Motion.scenes.isBlock(block) ? [index] : []));

/* Whether contentBlocks compose the slide. Scenes with at most a label and a heading use the slide's layout instead. */
function drawsBlocks(slide: Slide) {
  const blocks = slide.contentBlocks ?? [];
  return blocks.length > 0 && (!sceneIndexes(slide).length || blocks.some((block) => !["scene", "chart", "label", "heading"].includes(block?.type ?? "")));
}

function isSplitLayout(layout: string) {
  return ["split", "diagram", "method-overview", "ablation", "qualitative-evidence"].includes(layout);
}

/* What stands beside the slide's scenes: whatever the same layout shows without a scene. Nothing gives them the full width. */
function besideScene(slide: Slide): "copy" | "metrics" | "table" | null {
  if (["metrics", "hero-stat", "result-table", "result-table-focus"].includes(slide.layout)) return slide.metrics?.length ? "metrics" : null;
  if (slide.layout === "table-focus") return tableOf(slide) ? "table" : null;
  return isSplitLayout(slide.layout) || slide.bullets?.length ? "copy" : null;
}

function sceneAt(slide: Slide, index: number) {
  const block = slide.contentBlocks?.[index];
  const narrow = drawsBlocks(slide) ? ["left", "right"].includes(block?.placement ?? "") : besideScene(slide) !== null || sceneIndexes(slide).length > 1;
  return block ? Motion.scenes.compile(block, narrow) : null;
}

/* The slide's presses in order: reveal a target, play the next beat of the scene at that target, look at one place, or show the
   whole slide again. A scene plays its first beat when it appears; later beats go where revealOrder places them, and the rest
   follow at the end. A slide that ends on a focus step gets a last press that shows it whole. */
type Step = { kind: "reveal" | "beat" | "focus" | "clear"; target: string; beat?: number; region?: number[]; note: string };

function getSteps(slide: Slide): Step[] {
  const available = new Set<string>();
  const beats = new Map<string, { next: number; notes: string[] }>();
  for (const index of sceneIndexes(slide)) {
    available.add(`contentBlocks.${index}`);
    beats.set(`contentBlocks.${index}`, { next: 1, notes: sceneAt(slide, index)?.beats.map((beat) => beat.note) ?? [] });
  }
  if (drawsBlocks(slide)) slide.contentBlocks?.forEach((_, index) => available.add(`contentBlocks.${index}`));
  else {
    if (slide.keyMessage) available.add("keyMessage");
    const beside = beats.size ? { copy: "bullets.", metrics: "metrics.", table: "table." }[besideScene(slide) ?? "copy"] : "";
    fieldTargets(slide).forEach((target) => target.startsWith(beside) && available.add(target));
    if (!beats.size && slide.figureLabel) available.add("visual");
  }
  const steps: Step[] = [];
  const pushBeat = (target: string, note: string) => {
    const scene = beats.get(target);
    if (!scene || scene.next >= scene.notes.length) return false;
    steps.push({ kind: "beat", target, beat: scene.next, note: note || scene.notes[scene.next] });
    scene.next++;
    return true;
  };
  for (const entry of slide.revealOrder ?? []) {
    const item: { reveal?: string; beat?: string; focus?: string; region?: number[]; note?: string } = typeof entry === "string" ? { reveal: entry } : entry ?? {};
    const note = typeof item.note === "string" ? item.note.trim() : "";
    if (typeof item.beat === "string") pushBeat(item.beat.trim(), note);
    else if (typeof item.focus === "string" && item.focus.trim()) steps.push({ kind: "focus", target: item.focus.trim(), region: readRegion(item.region), note });
    else if (typeof item.reveal === "string" && available.has(item.reveal) && !steps.some((step) => step.kind === "reveal" && step.target === item.reveal)) steps.push({ kind: "reveal", target: item.reveal, note: note || beats.get(item.reveal)?.notes[0] || "" });
  }
  for (const target of beats.keys()) while (pushBeat(target, ""));
  if (steps[steps.length - 1]?.kind === "focus") steps.push({ kind: "clear", target: "", note: "" });
  return steps;
}

/* Where the slide looks after `revealed` presses, or null when it shows whole. */
function currentFocus(slide: Slide, revealed: number): FocusTarget | null {
  const step = revealed > 0 ? getSteps(slide)[revealed - 1] : undefined;
  return step?.kind === "focus" ? step : null;
}

/* What to say now: the note of the last press, or of the opening beat of a scene the slide starts with. */
function currentNote(slide: Slide, revealed: number) {
  const steps = getSteps(slide);
  if (revealed > 0) return steps[Math.min(revealed, steps.length) - 1]?.note ?? "";
  const later = new Set(steps.filter((step) => step.kind === "reveal").map((step) => step.target));
  for (const index of sceneIndexes(slide)) {
    const note = later.has(`contentBlocks.${index}`) ? "" : sceneAt(slide, index)?.beats[0]?.note;
    if (note) return note;
  }
  return "";
}

function buildProps(slide: Slide, target: string, revealed?: number) {
  const index = getSteps(slide).findIndex((step) => step.kind === "reveal" && step.target === target);
  const visible = revealed === undefined || index < 0 || index < revealed;
  return {
    "data-build-target": target,
    "data-build-state": visible ? "revealed" : "pending",
    "data-morph": slide.morph?.[target] || undefined,
    "aria-hidden": visible ? undefined : true,
  } as const;
}

/* ────────────────────────── Motion graphics ────────────────────────── */
/* Slide transitions plus text, figure, card, and number entrances modeled on effects catalogued at
   kittenjam-motion-library.vercel.app. Mirrors the engines in assets/html-slideshow-starter/paper-presentation.html
   and assets/react-project-starter/src/lib/motion.ts: same ids, presets, and timings (references/motion-graphics.md).
   Every effect ends on the static layout, text is split only when its line breaks stay identical, React-owned
   text nodes are restored rather than replaced, and navigation finishes running motion before it commits. */

const MOTION_PRESET_IDS = ["none", "subtle", "editorial", "kinetic", "cinematic", "digital"] as const;
const MOTION_TRANSITIONS = ["none", "fade", "flow", "rise", "push", "wipe", "swell", "curtain", "circle", "doors", "slices", "zoom", "depth", "glitch", "pixel", "morph"] as const;
const MOTION_TEXT_EFFECTS = ["none", "fade-up", "rise", "blur", "spread", "merge", "scramble", "typewriter", "lines", "soft"] as const;
const MOTION_CHANNELS = {
  kicker: MOTION_TEXT_EFFECTS,
  title: MOTION_TEXT_EFFECTS,
  hero: MOTION_TEXT_EFFECTS,
  text: MOTION_TEXT_EFFECTS,
  media: ["none", "fade-up", "clip", "mask", "zoom", "draw"],
  data: ["none", "count", "roll", "scramble"],
  group: ["none", "fade-up", "stagger"],
  emphasis: ["none", "sweep"],
} as const;

type MotionPresetId = (typeof MOTION_PRESET_IDS)[number];
type MotionTransition = (typeof MOTION_TRANSITIONS)[number];
type MotionChannel = keyof typeof MOTION_CHANNELS;
type MotionProfile = { transition: MotionTransition; accent: MotionTransition } & { [K in MotionChannel]: string };
type DeckMotion = Partial<MotionProfile> & { preset: MotionPresetId; speed?: number };
type ResolvedMotion = MotionProfile & { speed: number; reduced?: boolean };
type NavKind = "next" | "prev" | "goto";

const MOTION_PRESETS: Record<MotionPresetId, MotionProfile & { name: string; note: string }> = {
  none: { name: "None", note: "Instant cuts", transition: "none", accent: "none", kicker: "none", title: "none", hero: "none", text: "none", media: "none", data: "none", group: "none", emphasis: "none" },
  subtle: { name: "Subtle", note: "Short fades", transition: "fade", accent: "rise", kicker: "fade-up", title: "fade-up", hero: "fade-up", text: "fade-up", media: "fade-up", data: "none", group: "fade-up", emphasis: "none" },
  editorial: { name: "Editorial", note: "Flow, self-drawing figures", transition: "flow", accent: "swell", kicker: "fade-up", title: "rise", hero: "rise", text: "soft", media: "draw", data: "roll", group: "stagger", emphasis: "sweep" },
  kinetic: { name: "Kinetic", note: "Wipes, blur letters", transition: "wipe", accent: "circle", kicker: "rise", title: "blur", hero: "merge", text: "lines", media: "draw", data: "roll", group: "stagger", emphasis: "sweep" },
  cinematic: { name: "Cinematic", note: "Camera depth, doors", transition: "depth", accent: "doors", kicker: "fade-up", title: "spread", hero: "spread", text: "soft", media: "zoom", data: "count", group: "stagger", emphasis: "none" },
  digital: { name: "Digital", note: "Glitch, scramble", transition: "glitch", accent: "pixel", kicker: "typewriter", title: "scramble", hero: "scramble", text: "blur", media: "clip", data: "scramble", group: "stagger", emphasis: "sweep" },
};

/* ────────────────────────── Scenes and charts ────────────────────────── */
/* contentBlocks of type "scene" and "chart" (references/scenes-and-charts.md). The text between the markers is the same as in
   assets/react-project-starter/src/lib/scene.ts; change it there, then run scripts/test_react_scenes.py --sync. */

/* ── scene engine: start ── */
/* A scene is one SVG plus beats. A beat is a list of cues, and each press plays one beat. What the slide shows after beat k is
   a pure fold of the cues up to k, so back, jumps, print, and the presenter view are exact without replaying. Every cue target
   gets its own wrapper group: the wrapper holds state (place, size, dimming), the element inside it plays entrances, and the
   two never fight over a property. */
type SceneBlock = { type?: string; content?: unknown; placement?: string };
type SceneTo = { x?: number; y?: number; scale?: number; rotate?: number; opacity?: number; strokeWidth?: number; fill?: string; stroke?: string; d?: string; text?: string; over?: string; arc?: number };
type SceneCue = { target?: string; effect?: string; at?: number | string; dur?: number; stagger?: number; ease?: string; to?: SceneTo; region?: number[]; pad?: number; count?: number; repeat?: number; color?: string; r?: number; from?: number | string; ride?: number[] };
type SceneBeat = { note?: string; cues?: string | SceneCue | (string | SceneCue)[] };
type SceneContent = { svg?: string; beats?: (string | string[] | SceneBeat)[] };
type UnitState = { on: boolean; dim: boolean; x: number; y: number; scale: number; rotate: number; opacity: number; fill?: string; stroke?: string; strokeWidth?: number; d?: string; text?: string };
type SceneState = { cam: number[] | null; u: UnitState[] };
type CompiledCue = { effect: string; at?: number | string; dur: number; stagger: number | null; ease?: string; count?: number; repeat?: number; color?: string; r?: number; from?: number | string; ride?: number[]; to?: SceneTo; over?: number[][]; view?: number[] | null; all?: boolean; units: number[]; dark: number[] };
type Scene = { markup: string; view: number[]; beats: { note: string; cues: CompiledCue[] }[]; states: SceneState[]; units: { d: string; text: string }[]; fold: (from: SceneState, cue: CompiledCue) => SceneState };
type ChartRow = { label?: unknown; value?: unknown; highlight?: boolean };
type ChartAxis = { label?: string; unit?: string; scale?: string; min?: number; max?: number; ticks?: number[] };
type ChartSeries = { name?: string; highlight?: boolean; points?: unknown[][] };
type ChartContent = { kind?: string; data?: ChartRow[]; frames?: { name?: string; data?: ChartRow[] }[]; series?: ChartSeries[]; x?: ChartAxis; y?: ChartAxis; unit?: string; min?: number; max?: number; height?: number; size?: string; delta?: boolean | string; lowerIsBetter?: boolean; pace?: string; notes?: string | string[] };
type SceneJob = { stop: () => void; done: boolean };
type EnterOptions = { dur?: number; ease?: string };
/* What the motion engine lends to scenes: its animation bookkeeping and its SVG entrances. */
type SceneKit<C extends { S: (ms: number) => number }> = {
  animate: (el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions) => Animation | null;
  job: (stop: () => void) => SceneJob;
  endJob: (entry: SceneJob) => void;
  after: (anims: (Animation | null)[], stop: () => void) => void;
  parseSvg: (source: string) => SVGSVGElement | null;
  svgBox: (el: SVGGraphicsElement) => { x: number; y: number; w: number; h: number };
  drawVector: (svg: SVGSVGElement, t: number, ctx: C, scope?: Element) => number;
  vectorEnter: (el: SVGGraphicsElement, kind: string, at: number, ctx: C, options?: EnterOptions) => number;
  graphemes: (text: string) => string[];
  font: () => string;
  ease: Record<string, string>;
  number: RegExp;
  cjk: RegExp;
  skip: string;
  shapes: string;
};

const SCENE_ENTER = ["auto", "fade", "rise", "pop", "draw", "grow-up", "grow-down", "grow-right", "grow-left", "wipe", "count"];
const SCENE_EFFECTS = [...SCENE_ENTER, "to", "out", "dim", "undim", "spotlight", "camera", "pulse", "flow"];
const CHART_KINDS = ["bar", "hbar", "dot", "line", "scatter"];
const SCENE_ID = "__scene__";

function createScenes<C extends { S: (ms: number) => number }>(kit: SceneKit<C>) {
  const SVG = "http://www.w3.org/2000/svg";
  const DIM = 0.14;
  const cache = new WeakMap<object, Map<boolean, Scene | null>>();
  const bound = new WeakMap<Element, { scene: Scene; beat: number }>();
  let serial = 0;

  const list = <T,>(value: T | T[] | null | undefined): T[] => (Array.isArray(value) ? value : value == null || value === "" ? [] : [value]) as T[];
  const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const finite = (value: unknown) => value != null && Number.isFinite(Number(value));

  function isBlock(block: SceneBlock | null | undefined): boolean {
    return Boolean(block && (block.type === "scene" || block.type === "chart") && block.content && typeof block.content === "object");
  }
  /* narrow: the block sits in a column, so a chart is laid out for half the slide. */
  function compile(block: SceneBlock, narrow: boolean): Scene | null {
    if (!isBlock(block) || typeof document === "undefined") return null;
    const content = block.content as object;
    const known = cache.get(content) ?? new Map<boolean, Scene | null>();
    const hit = known.get(narrow);
    if (hit !== undefined) return hit;
    let scene: Scene | null = null;
    try {
      scene = build(block.type === "chart" ? compileChart(content as ChartContent, narrow) : (content as SceneContent));
    } catch (error) {
      console.error("Scene could not be built", error);
    }
    cache.set(content, known.set(narrow, scene));
    return scene;
  }

  /* ── Compiling ── */
  function node<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    return el;
  }
  /* The SVG lives in the page, so a <style> element would restyle the deck: its rules become attributes instead. */
  function flattenStyles(svg: SVGSVGElement) {
    for (const style of Array.from(svg.querySelectorAll("style"))) {
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(style.textContent ?? "");
        for (const rule of Array.from(sheet.cssRules)) {
          if (!(rule instanceof CSSStyleRule)) continue;
          svg.querySelectorAll<SVGElement>(rule.selectorText).forEach((el) => {
            for (const prop of Array.from(rule.style)) if (!el.style.getPropertyValue(prop)) el.style.setProperty(prop, rule.style.getPropertyValue(prop));
          });
        }
      } catch {
        /* an unreadable rule leaves the drawing as it is */
      }
      style.remove();
    }
    svg.querySelectorAll<SVGElement>("[style]").forEach((el) => {
      for (const prop of ["fill", "stroke", "stroke-width"]) {
        const value = el.style.getPropertyValue(prop);
        if (!value) continue;
        el.setAttribute(prop, value);
        el.style.removeProperty(prop);
      }
    });
  }
  function readBeats(beats: SceneContent["beats"]): { note: string; cues: SceneCue[] }[] {
    return (Array.isArray(beats) ? beats : []).map((entry) => {
      const beat: SceneBeat = Array.isArray(entry) || typeof entry === "string" ? { cues: entry } : entry && typeof entry === "object" ? entry : {};
      const cues = list<string | SceneCue>(beat.cues).map((cue) => (typeof cue === "string" ? { target: cue } : cue));
      return { note: typeof beat.note === "string" ? beat.note.trim() : "", cues: cues.filter((cue) => cue && typeof cue === "object") };
    });
  }
  function build(content: SceneContent | null): Scene | null {
    const svg = kit.parseSvg(String(content?.svg || ""));
    if (!content || !svg) return null;
    const view = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (view.length !== 4 || !view.every(Number.isFinite) || view[2] <= 0 || view[3] <= 0) return null;
    const [vx, vy, W, H] = view;
    const cam = node("g", { class: "scene-cam" });
    const hud: Element[] = [];
    flattenStyles(svg);
    for (const el of Array.from(svg.children)) {
      if (el.matches(kit.skip)) continue;
      if (el.hasAttribute("data-hud")) hud.push(el);
      else cam.appendChild(el);
    }
    if (hud.length) {
      /* A zoomed drawing must not show in the margin beside a fixed panel. */
      const clip = node("clipPath", { id: "scene-view" });
      const frame = node("g", { "clip-path": "url(#scene-view)" });
      clip.appendChild(node("rect", { x: vx, y: vy, width: W, height: H }));
      frame.appendChild(cam);
      svg.append(clip, frame, ...hud);
    } else svg.append(cam);
    const host = document.createElement("div");
    host.style.cssText = `position:absolute;left:-99999px;top:0;width:${W}px;height:${H}px;visibility:hidden`;
    host.appendChild(svg);
    document.body.appendChild(host);
    try {
      const units: { d: string; text: string }[] = [];
      const index = new Map<Element, number>();
      const find = (selector: unknown): SVGGraphicsElement[] => {
        if (typeof selector !== "string" || !selector.trim()) return [];
        try {
          const found = Array.from(svg.querySelectorAll(selector)).map((el) => el.closest("text") ?? el);
          return [...new Set(found)].filter((el) => el !== cam && !el.closest(kit.skip)) as SVGGraphicsElement[];
        } catch {
          return [];
        }
      };
      const box = (el: SVGGraphicsElement) => {
        const b = kit.svgBox(el);
        return { x: b.x + vx, y: b.y + vy, w: b.w, h: b.h };
      };
      const centre = (el: SVGGraphicsElement) => {
        const b = box(el);
        return [b.x + b.w / 2, b.y + b.h / 2];
      };
      const unit = (el: Element) => {
        const known = index.get(el);
        if (known !== undefined) return known;
        const n = units.length;
        const wrap = node("g", { class: "scene-unit", "data-unit": n });
        el.replaceWith(wrap);
        if (el.hasAttribute("transform")) {
          const inner = node("g");
          inner.appendChild(el);
          wrap.appendChild(inner);
        } else wrap.appendChild(el);
        const label = el.matches("text") ? el : el.querySelector("text");
        const shape = el.matches("path") ? el : el.querySelector("path");
        index.set(el, n);
        units.push({ d: shape?.getAttribute("d") || "", text: label?.textContent || "" });
        return n;
      };
      /* Everything a spotlight leaves in the dark: the largest groups that hold none of its targets. */
      const rest = (parent: Element, keep: Element[], out: Element[] = []) => {
        for (const el of Array.from(parent.children)) {
          if (keep.includes(el) || el.matches(kit.skip)) continue;
          if (!keep.some((k) => el.contains(k))) out.push(el);
          else if (/^(?:g|a|svg)$/.test(el.localName)) rest(el, keep, out);
        }
        return out;
      };
      const compileCue = (cue: SceneCue): CompiledCue | null => {
        const effect = cue.effect || (cue.to ? "to" : "auto");
        const els = find(cue.target);
        if (!SCENE_EFFECTS.includes(effect)) return null;
        const { at, ease, count, repeat, color, r, from, ride } = cue;
        const out: CompiledCue = { effect, at, dur: Number(cue.dur) || 0, stagger: finite(cue.stagger) ? Number(cue.stagger) : null, ease, count, repeat, color, r, from, ride, units: [], dark: [] };
        if (effect === "camera") {
          out.view = null;
          if (Array.isArray(cue.region) && cue.region.length === 4 && cue.region.every((v) => Number.isFinite(Number(v)))) out.view = cue.region.map(Number);
          else if (els.length) {
            const pad = Number(cue.pad ?? 28);
            const boxes = els.map(box);
            const x = Math.min(...boxes.map((b) => b.x)) - pad;
            const y = Math.min(...boxes.map((b) => b.y)) - pad;
            out.view = [x, y, Math.max(...boxes.map((b) => b.x + b.w)) + pad - x, Math.max(...boxes.map((b) => b.y + b.h)) + pad - y];
          }
          return out;
        }
        if (effect === "undim" && !cue.target) return { ...out, all: true };
        if (!els.length) return null;
        if (effect === "to") {
          out.to = { ...cue.to };
          const over = find(cue.to?.over)[0];
          if (over) {
            const to = centre(over);
            out.over = els.map((el) => {
              const own = centre(el);
              return [to[0] - own[0] + (Number(cue.to?.x) || 0), to[1] - own[1] + (Number(cue.to?.y) || 0)];
            });
          }
        }
        const dark = effect === "spotlight" ? rest(cam, els) : [];
        out.units = els.map(unit);
        out.dark = dark.map(unit);
        return out;
      };
      const beats = readBeats(content.beats).map((beat) => ({ note: beat.note, cues: beat.cues.map(compileCue).filter((cue): cue is CompiledCue => Boolean(cue)) }));

      /* Fold the cues into one state per beat. states[0] is the scene before its first beat. */
      const first: SceneState = { cam: null, u: units.map(() => ({ on: true, dim: false, x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 })) };
      const decided = new Set<number>();
      for (const beat of beats) {
        for (const cue of beat.cues) {
          for (const n of cue.units) {
            if (decided.has(n)) continue;
            if (SCENE_ENTER.includes(cue.effect)) {
              first.u[n].on = false;
              decided.add(n);
            } else if (cue.effect === "out") decided.add(n);
          }
        }
      }
      const fold = (from: SceneState, cue: CompiledCue): SceneState => {
        const state: SceneState = { cam: from.cam, u: from.u.map((u) => ({ ...u })) };
        const set = (which: number[], patch: Partial<UnitState> | ((i: number) => Partial<UnitState>)) => which.forEach((n, i) => Object.assign(state.u[n], typeof patch === "function" ? patch(i) : patch));
        const light = () => state.u.forEach((u) => (u.dim = false));
        if (SCENE_ENTER.includes(cue.effect)) set(cue.units, { on: true });
        else if (cue.effect === "out") set(cue.units, { on: false });
        else if (cue.effect === "dim") set(cue.units, { dim: true });
        else if (cue.effect === "undim") {
          if (cue.all) light();
          else set(cue.units, { dim: false });
        } else if (cue.effect === "spotlight") {
          light();
          set(cue.dark, { dim: true });
        } else if (cue.effect === "camera") state.cam = cue.view ?? null;
        else if (cue.effect === "to") {
          const to = cue.to ?? {};
          set(cue.units, (i) => {
            const patch: Partial<UnitState> = {};
            for (const key of ["x", "y", "scale", "rotate", "opacity", "strokeWidth"] as const) if (finite(to[key])) patch[key] = Number(to[key]);
            for (const key of ["fill", "stroke", "d", "text"] as const) if (to[key] != null) patch[key] = String(to[key]);
            if (cue.over) [patch.x, patch.y] = cue.over[i];
            return patch;
          });
        }
        return state;
      };
      const states = [first];
      beats.forEach((beat) => states.push(beat.cues.reduce(fold, states[states.length - 1])));
      /* Like a slide that ends on a focus: a scene that ends zoomed in or dimmed gets one closing beat, so the complete slide is whole. */
      const last = states[states.length - 1];
      if (last.cam || last.u.some((u) => u.dim)) {
        const bare = { dur: 0, stagger: null, units: [], dark: [] };
        const cues: CompiledCue[] = [{ ...bare, effect: "camera", view: null }, { ...bare, effect: "undim", all: true, at: 0 }];
        beats.push({ note: "", cues });
        states.push(cues.reduce(fold, last));
      }
      const ids = new Set(Array.from(svg.querySelectorAll("[id]"), (el) => el.id));
      if (ids.size) {
        for (const el of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
          for (const attr of Array.from(el.attributes)) {
            if (attr.name === "id") el.setAttribute("id", SCENE_ID + attr.value);
            else if (attr.value.includes("#")) el.setAttribute(attr.name, attr.value.replace(/#([\w:.-]+)/g, (all, id) => (ids.has(id) ? `#${SCENE_ID}${id}` : all)));
          }
        }
      }
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      return { markup: svg.outerHTML, view, beats, states, units, fold };
    } finally {
      host.remove();
    }
  }

  /* ── Showing a beat ── */
  const PAINT = ["fill", "stroke", "strokeWidth"] as const;
  const MS: Record<string, number> = { to: 700, out: 320, dim: 420, undim: 420, spotlight: 460 };
  const shown = (u: UnitState) => (u.on ? (u.dim ? DIM : 1) * u.opacity : 0);
  /* A view is [centre x, centre y, width], in viewBox units. */
  function centred(scene: Scene, view: number[] | null) {
    const [vx, vy, W, H] = scene.view;
    if (!view) return [vx + W / 2, vy + H / 2, W];
    const [x, y, w, h] = view;
    return [x + w / 2, y + h / 2, W / Math.min(W / Math.max(1, w), H / Math.max(1, h))];
  }
  function cameraTransform(scene: Scene, [cx, cy, w]: number[]) {
    const [vx, vy, W, H] = scene.view;
    const z = W / w;
    return `translate(${(vx + W / 2 - z * cx).toFixed(2)}px,${(vy + H / 2 - z * cy).toFixed(2)}px) scale(${z.toFixed(4)})`;
  }
  const inside = (wrap: Element) => wrap.firstElementChild as SVGGraphicsElement | null;
  function painted(wrap: Element): SVGElement[] {
    const inner = inside(wrap);
    const el = inner?.localName === "g" && !inner.attributes.length && inner.children.length === 1 ? (inner.firstElementChild as SVGElement) : inner;
    return !el ? [] : el.localName === "g" ? Array.from(el.querySelectorAll<SVGElement>(kit.shapes)) : [el];
  }
  /* Sets the stage to the state after `beat` (-1: before the first one) without motion. */
  function apply(stage: Element, scene: Scene, beat: number) {
    const state = scene.states[Math.max(0, Math.min(scene.states.length - 1, beat + 1))];
    const cam = stage.querySelector<SVGElement>(".scene-cam");
    if (cam) cam.style.transform = state.cam ? cameraTransform(scene, centred(scene, state.cam)) : "";
    stage.querySelectorAll<SVGElement>("[data-unit]").forEach((wrap) => {
      const n = Number(wrap.dataset.unit);
      const u = state.u[n];
      const own = scene.units[n];
      if (!u) return;
      const opacity = shown(u);
      wrap.style.opacity = opacity === 1 ? "" : String(opacity);
      wrap.style.translate = u.x || u.y ? `${u.x}px ${u.y}px` : "";
      wrap.style.scale = u.scale === 1 ? "" : String(u.scale);
      wrap.style.rotate = u.rotate ? `${u.rotate}deg` : "";
      if (PAINT.some((key) => u[key] != null) || wrap.dataset.painted) {
        wrap.dataset.painted = "1";
        painted(wrap).forEach((el) => PAINT.forEach((key) => (el.style[key] = String(u[key] ?? ""))));
      }
      if (own.d) {
        const shape = wrap.querySelector("path");
        const d = u.d ?? own.d;
        if (shape && shape.getAttribute("d") !== d) shape.setAttribute("d", d);
      }
      if (own.text) {
        const label = wrap.querySelector("text");
        const text = u.text ?? own.text;
        if (label && label.textContent !== text) label.textContent = text;
      }
    });
    bound.set(stage, { scene, beat });
  }

  /* ── Playing a beat ── */
  /* One rAF tween that the engine can complete: update(p) runs from 0 to 1, done() writes the resting value. */
  function tween(at: number, ms: number, ctx: C, update: (p: number) => void, done: () => void) {
    const start = performance.now() + ctx.S(at);
    const duration = Math.max(1, ctx.S(ms));
    let frame = 0;
    const entry = kit.job(() => {
      cancelAnimationFrame(frame);
      done();
    });
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / duration));
      if (p >= 1) {
        kit.endJob(entry);
        return;
      }
      update(p);
      frame = requestAnimationFrame(step);
    };
    update(0);
    frame = requestAnimationFrame(step);
  }
  /* The CSS curves as functions, so a counting number and the bar beside it agree at every frame. */
  function bezier(x1: number, y1: number, x2: number, y2: number) {
    const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s;
    const solve = (a: number, b: number, v: number) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (at(a, b, mid) < v) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const curve = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : at(y1, y2, solve(x1, x2, p)));
    const when = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : at(x1, x2, solve(y1, y2, v))); // the time at which the curve reaches v
    return Object.assign(curve, { when });
  }
  const TRAVEL = "cubic-bezier(.6,0,.12,1)";
  const curveTravel = bezier(0.6, 0, 0.12, 1);
  const curveGrow = bezier(0.16, 1, 0.3, 1);
  const curveDraw = bezier(0.65, 0, 0.35, 1);
  function numberTween(text: string) {
    const match = text.match(kit.number);
    if (!match) return null;
    const [, prefix, sign, whole, fraction = "", suffix] = match;
    const decimals = Math.max(0, fraction.length - 1);
    const format = (v: number) => {
      let s = v.toFixed(decimals);
      if (whole.includes(",")) {
        const [i, f] = s.split(".");
        s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? `.${f}` : "");
      }
      return prefix + sign + s + suffix;
    };
    return { value: Number(whole.replace(/,/g, "") + fraction), format };
  }
  function changeText(label: Element, from: string, to: string, at: number, ms: number, ctx: C, curve = curveTravel) {
    const a = numberTween(from);
    const b = numberTween(to);
    const rest = () => void (label.textContent = to);
    if (a && b) {
      tween(at, ms, ctx, (p) => void (label.textContent = p <= 0 ? from : b.format(a.value + (b.value - a.value) * curve(p))), rest);
      return;
    }
    tween(at, ms, ctx, (p) => {
      const text = p < 0.5 ? from : to;
      if (label.textContent !== text) label.textContent = text;
    }, rest);
    kit.animate(label, [{ opacity: 1 }, { opacity: 0, offset: 0.48 }, { opacity: 0, offset: 0.52 }, { opacity: 1 }], { duration: ctx.S(ms), delay: ctx.S(at), easing: "linear" });
  }
  /* Two paths with the same commands blend number by number; otherwise the shape changes halfway. */
  function morph(shape: Element, from: string, to: string, at: number, ms: number, ctx: C) {
    const number = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
    const a = from.match(number) ?? [];
    const b = to.match(number) ?? [];
    const bones = (d: string) => d.replace(number, "#").replace(/[\s,]+/g, "");
    const same = a.length === b.length && bones(from) === bones(to);
    const blend = (e: number) => {
      let i = 0;
      return to.replace(number, () => {
        const k = i++;
        return (Number(a[k]) + (Number(b[k]) - Number(a[k])) * e).toFixed(2);
      });
    };
    tween(at, ms, ctx, (p) => shape.setAttribute("d", same ? blend(curveTravel(p)) : p < 0.5 ? from : to), () => shape.setAttribute("d", to));
  }
  /* Dots travel along an edge: how data moves, not only that two boxes are connected. */
  function flow(inner: SVGGraphicsElement, at: number, cue: CompiledCue, ctx: C) {
    const line = (inner.matches(kit.shapes) ? inner : inner.querySelector(kit.shapes)) as SVGGeometryElement | null;
    let length = 0;
    try {
      length = line?.getTotalLength() ?? 0;
    } catch {
      /* nothing to follow */
    }
    if (!line || !length) return 0;
    const count = Math.max(1, Math.min(12, Number(cue.count) || 3));
    const repeat = Math.max(1, Math.min(6, Number(cue.repeat) || 1));
    const lap = cue.dur || Math.max(700, Math.min(1800, length * 2.6));
    const n = 20;
    const track = Array.from({ length: n + 1 }, (_, i) => {
      const p = line.getPointAtLength((length * i) / n);
      return { translate: `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`, opacity: i === 0 || i === n ? 0 : 1 };
    });
    const dots = Array.from({ length: count }, () => node("circle", { r: Number(cue.r) || 6, fill: cue.color || "var(--accent)" }));
    line.parentNode?.append(...dots);
    const anims = dots.map((dot, i) => kit.animate(dot, track, { duration: ctx.S(lap), delay: ctx.S(at + (i * lap) / count), iterations: repeat, easing: "linear", fill: "both" }));
    kit.after(anims, () => dots.forEach((dot) => dot.remove()));
    return lap * repeat + ((count - 1) * lap) / count;
  }
  /* The smoothest path between two views zooms out while it pans, then back in (van Wijk and Nuij, 2003). */
  function zoomPath([x0, y0, w0]: number[], [x1, y1, w1]: number[]) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d2 = dx * dx + dy * dy;
    const rho = 1.3;
    const r2 = rho * rho;
    if (d2 < 1e-6 * w0 * w0) {
      const S = Math.log(w1 / w0) / rho;
      return { length: Math.abs(S), at: (p: number) => [x0 + p * dx, y0 + p * dy, w0 * Math.exp(rho * p * S)] };
    }
    const d = Math.sqrt(d2);
    const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d);
    const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d);
    const a0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
    const S = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - a0) / rho;
    const at = (p: number) => {
      const s = p * S;
      const u = (w0 / (r2 * d)) * (Math.cosh(a0) * Math.tanh(rho * s + a0) - Math.sinh(a0));
      return [x0 + u * dx, y0 + u * dy, (w0 * Math.cosh(a0)) / Math.cosh(rho * s + a0)];
    };
    return { length: S, at };
  }
  const zoomTime = (length: number) => Math.max(620, Math.min(1500, 520 + length * 430));
  const zoomFrames = (path: { at: (p: number) => number[] }) => Array.from({ length: 29 }, (_, i) => path.at(0.5 - Math.cos((Math.PI * i) / 28) / 2));
  /* Plays beat b on a stage that already shows its result. Returns when the last cue ends. */
  function playBeat(stage: Element, scene: Scene, b: number, t: number, ctx: C) {
    type Segment = { t0: number; t1: number; to?: string | number; path?: string[]; ease?: string };
    const beat = scene.beats[b];
    const svg = stage.querySelector<SVGSVGElement>("svg");
    if (!beat || !svg) return t;
    const wraps = new Map(Array.from(stage.querySelectorAll<SVGGElement>("[data-unit]"), (wrap) => [Number(wrap.dataset.unit), wrap]));
    const before = scene.states[b];
    const tracks = new Map<Element, Record<string, { from: string | number; list: Segment[] }>>();
    const segment = (el: Element | null | undefined, key: string, from: string | number, seg: Segment) => {
      if (!el) return;
      const own = tracks.get(el) ?? {};
      tracks.set(el, own);
      (own[key] ??= { from, list: [] }).list.push(seg);
    };
    let now = before;
    let start = t;
    let end = t;
    let last = t;
    const ready = new Map<number, number>(); // when each part has arrived: dots and pulses wait for the line or shape they belong to

    const enter = (cue: CompiledCue, n: number, wrap: Element, inner: SVGGraphicsElement, s: number, next: SceneState) => {
      if (!now.u[n].on) segment(wrap, "opacity", shown(before.u[n]), { t0: s, t1: s, to: shown(next.u[n]) });
      let done = 0;
      if (cue.effect === "count") {
        const label = inner.matches("text") ? inner : inner.querySelector("text");
        const text = next.u[n].text ?? scene.units[n].text;
        const number = numberTween(text);
        done = s + kit.vectorEnter(inner, "fade", s, ctx, { dur: 260 });
        if (label && number) {
          const ms = cue.dur || 900;
          changeText(label, number.format(Number(cue.from) || 0), text, s, ms, ctx, curveGrow);
          done = s + ms;
          if (Array.isArray(cue.ride)) kit.animate(inner, [{ translate: `${Number(cue.ride[0]) || 0}px ${Number(cue.ride[1]) || 0}px` }, { translate: "0px 0px" }], { duration: ctx.S(ms), delay: ctx.S(s), easing: kit.ease.expo });
        }
      } else if (cue.effect === "auto") done = kit.drawVector(svg, s, ctx, wrap) || s + kit.vectorEnter(inner, "fade", s, ctx);
      else done = s + kit.vectorEnter(inner, cue.effect, s, ctx, { dur: cue.dur, ease: cue.ease });
      ready.set(n, done);
      end = Math.max(end, done);
    };
    const change = (cue: CompiledCue, n: number, wrap: Element, s: number, ms: number, next: SceneState) => {
      const a = now.u[n];
      const z = next.u[n];
      const rest = before.u[n];
      const own = scene.units[n];
      const seg = { t0: s, t1: s + ms, ease: kit.ease[cue.ease ?? ""] || TRAVEL };
      const place = (u: UnitState) => `${u.x}px ${u.y}px`;
      if (a.x !== z.x || a.y !== z.y) {
        const arc = Number(cue.to?.arc) || 0;
        const dx = z.x - a.x;
        const dy = z.y - a.y;
        const far = Math.hypot(dx, dy) || 1;
        const bend = (k: number) => {
          const p = curveTravel(k / 20);
          const lift = 4 * p * (1 - p) * arc;
          return `${(a.x + dx * p - (dy / far) * lift).toFixed(2)}px ${(a.y + dy * p + (dx / far) * lift).toFixed(2)}px`;
        };
        segment(wrap, "translate", place(rest), { ...seg, to: place(z), path: arc ? Array.from({ length: 21 }, (_, k) => bend(k)) : undefined });
      }
      if (a.scale !== z.scale) segment(wrap, "scale", String(rest.scale), { ...seg, to: String(z.scale) });
      if (a.rotate !== z.rotate) segment(wrap, "rotate", `${rest.rotate}deg`, { ...seg, to: `${z.rotate}deg` });
      if (shown(a) !== shown(z)) segment(wrap, "opacity", shown(rest), { ...seg, to: shown(z) });
      for (const key of PAINT) {
        if (a[key] === z[key]) continue;
        const fallback = { fill: "#000", stroke: "none", strokeWidth: "1" }[key];
        painted(wrap).forEach((el) => segment(el, key, rest[key] ?? el.getAttribute(key === "strokeWidth" ? "stroke-width" : key) ?? fallback, { ...seg, to: z[key] }));
      }
      const shape = own.d ? wrap.querySelector("path") : null;
      const label = own.text ? wrap.querySelector("text") : null;
      if (shape && z.d != null && (a.d ?? own.d) !== z.d) morph(shape, a.d ?? own.d, z.d, s, ms, ctx);
      if (label && z.text != null && (a.text ?? own.text) !== z.text) changeText(label, a.text ?? own.text, z.text, s, ms, ctx);
      end = Math.max(end, s + ms);
    };

    beat.cues.forEach((cue, c) => {
      const next = scene.fold(now, cue);
      const relative = typeof cue.at === "string" ? /^([+<])\s*(-?\d+(?:\.\d+)?)?$/.exec(cue.at.trim()) : null;
      if (relative) start = (relative[1] === "+" ? end : start) + (Number(relative[2]) || 0);
      else start = finite(cue.at) ? t + Number(cue.at) : c ? start + 140 : t;
      start = Math.max(t, start);
      end = start;
      const ms = cue.dur || MS[cue.effect] || 700;
      const step = cue.stagger ?? (cue.effect === "spotlight" || cue.effect === "dim" ? 0 : 70);
      if (cue.effect === "camera") {
        const path = zoomPath(centred(scene, now.cam), centred(scene, next.cam));
        const duration = cue.dur || zoomTime(path.length);
        const views = zoomFrames(path).map((view) => cameraTransform(scene, view));
        if (path.length > 0.001) segment(stage.querySelector(".scene-cam"), "transform", cameraTransform(scene, centred(scene, before.cam)), { t0: start, t1: start + duration, path: views });
        end = start + duration;
      } else if (["dim", "undim", "spotlight", "out"].includes(cue.effect)) {
        const leaving = cue.effect === "out";
        (leaving ? cue.units : next.u.map((_, n) => n)).forEach((n, i) => {
          if (shown(now.u[n]) === shown(next.u[n]) || !wraps.has(n)) return;
          const s = start + (leaving ? i * step : 0);
          segment(wraps.get(n), "opacity", shown(before.u[n]), { t0: s, t1: s + ms, to: shown(next.u[n]), ease: "ease-out" });
          end = Math.max(end, s + ms);
        });
      } else {
        cue.units.forEach((n, i) => {
          const wrap = wraps.get(n);
          const inner = wrap && inside(wrap);
          const follows = cue.effect === "flow" || cue.effect === "pulse";
          const s = Math.max(start + i * step, follows ? (ready.get(n) ?? 0) : 0);
          if (!wrap || !inner) return;
          if (SCENE_ENTER.includes(cue.effect)) enter(cue, n, wrap, inner, s, next);
          else if (cue.effect === "to") change(cue, n, wrap, s, ms, next);
          else if (cue.effect === "flow") end = Math.max(end, s + flow(inner, s, cue, ctx));
          else {
            const beatMs = cue.dur || 900;
            kit.animate(inner, [1, 1.14, 1, 1.08, 1].map((v) => ({ transformBox: "fill-box", transformOrigin: "50% 50%", scale: String(v) })), { duration: ctx.S(beatMs), delay: ctx.S(s), easing: "ease-in-out", fill: "none" });
            end = Math.max(end, s + beatMs);
          }
        });
      }
      now = next;
      last = Math.max(last, end);
    });
    /* One animation per property, holding every change of the beat, so a later cue never overrides an earlier one while it waits. */
    for (const [el, own] of tracks) {
      for (const [key, { from, list: segments }] of Object.entries(own)) {
        const total = Math.max(...segments.map((seg) => seg.t1));
        if (total <= 0) continue;
        const frames: Keyframe[] = [{ offset: 0, [key]: from }];
        let value = from;
        let clock = 0;
        for (const seg of segments.sort((x, y) => x.t0 - y.t0)) {
          const t0 = Math.max(clock, seg.t0);
          const t1 = Math.max(t0, seg.t1);
          const path = seg.path ?? [];
          frames.push({ offset: t0 / total, [key]: value, easing: path.length ? "linear" : seg.ease || "linear" });
          path.slice(1, -1).forEach((v, i) => frames.push({ offset: (t0 + ((t1 - t0) * (i + 1)) / (path.length - 1)) / total, [key]: v }));
          value = seg.to ?? path[path.length - 1];
          clock = t1;
          frames.push({ offset: t1 / total, [key]: value });
        }
        kit.animate(el, frames, { duration: ctx.S(total), easing: "linear" });
      }
    }
    return last;
  }
  /* Plays one beat of a stage that apply() has set. */
  function play(stage: Element, beat: number, ctx: C) {
    const own = bound.get(stage);
    if (own) playBeat(stage, own.scene, beat, 0, ctx);
  }
  /* A scene arriving with its slide plays its first beat; without beats it draws itself. */
  function arrive(frame: Element, t: number, ctx: C) {
    const stage = frame.querySelector(".scene-stage");
    const own = stage && bound.get(stage);
    const caption = frame.querySelector("figcaption");
    if (!stage || !own) return t;
    kit.animate(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: ctx.S(360), delay: ctx.S(t), easing: "ease-out" });
    let end = t + 360;
    const svg = stage.querySelector<SVGSVGElement>("svg");
    if (!own.scene.beats.length) end = (svg && kit.drawVector(svg, t, ctx)) || end;
    else if (own.beat === 0) end = playBeat(stage, own.scene, 0, t, ctx);
    if (caption) kit.animate(caption, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(t + Math.min(700, Math.max(200, (end - t) * 0.6))), easing: kit.ease.out });
    return end;
  }

  /* ── Charts: data in, storyboard out ──
     compileChart turns numbers into an SVG with beats, so a chart plays, dims, prints, and steps back like any scene. The
     choreography is the argument: prior results first, then the highlighted one passes the best of them and the gap is measured.
     Bars always start at zero; use "dot" when the interesting range is far from it. */
  const COLORS = ["var(--accent)", "#f47230", "#00b894", "#6a4ce2", "#f2a600"];
  const QUIET = "color-mix(in srgb,var(--muted) 38%,var(--frame))";
  type Num = { text: string; value: number; ok: boolean; decimals: number };
  type Row = { label: string; highlight: boolean; cells: (Num & { highlight: boolean })[] };
  type Line = { name: string; highlight: boolean; i: number; points: [Num, Num, unknown][] };
  let pen: CanvasRenderingContext2D | null = null;
  const f1 = (v: number) => v.toFixed(1);
  const maxOf = (values: number[]) => Math.max(...values);
  const minOf = (values: number[]) => Math.min(...values);
  function widthOf(text: unknown, size: number, weight = 500) {
    pen = pen ?? document.createElement("canvas").getContext("2d");
    if (!pen) return String(text).length * size * 0.55;
    pen.font = `${weight} ${size}px ${kit.font() || "sans-serif"}`;
    return pen.measureText(String(text)).width;
  }
  function wrapLabel(text: string, size: number, room: number) {
    const lines = [""];
    for (const word of kit.cjk.test(text) && !/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(text) ? kit.graphemes(text) : text.split(/(?<=\s)/)) {
      if (lines[lines.length - 1] && widthOf(lines[lines.length - 1] + word.trimEnd(), size) > room && lines.length < 2) lines.push(word);
      else lines[lines.length - 1] += word;
    }
    return lines.map((line) => line.trim());
  }
  function readNumber(value: unknown): Num {
    const text = String(value ?? "").trim();
    const number = text === "" ? NaN : Number(text.replace(/,/g, ""));
    return { text, value: number, ok: Number.isFinite(number), decimals: (text.split(".")[1] || "").length };
  }
  function ticksFor(min: number, max: number, count: number) {
    const raw = (max - min) / count || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw - 1e-12) || raw;
    const lo = Math.floor(min / step + 1e-9) * step;
    const hi = Math.ceil(max / step - 1e-9) * step;
    const ticks: number[] = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
    return { lo, hi, ticks };
  }
  function tickText(v: number, most = 0) {
    const a = Math.abs(v);
    if (a >= 1e9) return `${+(v / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${+(v / 1e6).toFixed(2)}M`;
    return a >= 1e4 || (a >= 1e3 && most >= 1e4) ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toPrecision(6));
  }
  /* One or more readings of the same rows: frames replay the chart on the next metric, on the same axis. */
  function readRows(c: ChartContent): { frames: string[]; rows: Row[] } {
    const frames = Array.isArray(c.frames) && c.frames.length ? c.frames : [{ name: "", data: c.data }];
    const labels: string[] = [];
    for (const frame of frames) for (const row of frame.data ?? []) if (row && !labels.includes(String(row.label))) labels.push(String(row.label));
    const rows = labels.map((label) => {
      const cells = frames.map((frame) => {
        const row = (frame.data ?? []).find((r) => r && String(r.label) === label);
        return { ...readNumber(row?.value), highlight: Boolean(row?.highlight) };
      });
      return { label, cells, highlight: cells.some((cell) => cell.highlight) };
    });
    return { frames: frames.map((frame) => String(frame.name || "")), rows };
  }
  function summary(content: unknown) {
    const c = content as ChartContent;
    if (c.series) return `Chart of ${c.series.map((s) => s.name).filter(Boolean).join(", ")}${c.y?.label ? `: ${c.y.label}` : ""}`;
    const { frames, rows } = readRows(c);
    const reading = (f: number) => rows.filter((row) => row.cells[f].ok).map((row) => `${row.label} ${row.cells[f].text}${c.unit || ""}`).join("; ");
    return frames.map((name, f) => `${name ? `${name}: ` : ""}${reading(f)}`).join(". ");
  }
  function sourceLine(content: unknown) {
    const { caption, source } = content as { caption?: unknown; source?: unknown };
    if (!source) return "";
    const cap = String(caption || "").trim();
    const zh = /[\u3400-\u9fff]/.test(cap || String(source));
    const stop = !cap ? "" : /[.!?。！？]$/.test(cap) ? (zh ? "" : " ") : zh ? "。" : ". ";
    return `${stop}${zh ? "來源：" : "Source: "}${source}`;
  }
  function compileChart(c: ChartContent, narrow: boolean): SceneContent | null {
    if (!CHART_KINDS.includes(c.kind ?? "")) return null;
    const W = narrow ? 620 : 1040;
    const H = Math.max(200, Math.min(900, Number(c.height) || (narrow ? 470 : 430)));
    return c.kind === "line" || c.kind === "scatter" ? compileSeries(c, W, H) : compileRows(c, W, H);
  }
  function label(x: number, y: number, text: string, { size = 18, weight = 500, fill = "var(--text)", anchor = "start", id = "" } = {}) {
    return `<text${id ? ` id="${id}"` : ""} x="${f1(x)}" y="${f1(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(text)}</text>`;
  }
  /* A bar is square on its baseline and round at its data end. Every bar has the same commands, so one can become another. */
  function barPath(vertical: boolean, at: number, size: number, from: number, to: number) {
    const r = Math.min(5, Math.abs(to - from) / 2, size / 2) * Math.sign(to - from || 1);
    const f = (v: number) => v.toFixed(2);
    const a = at;
    const b = at + size;
    const q = Math.abs(r);
    return vertical
      ? `M${f(a)} ${f(from)}L${f(a)} ${f(to - r)}Q${f(a)} ${f(to)} ${f(a + q)} ${f(to)}L${f(b - q)} ${f(to)}Q${f(b)} ${f(to)} ${f(b)} ${f(to - r)}L${f(b)} ${f(from)}Z`
      : `M${f(from)} ${f(a)}L${f(to - r)} ${f(a)}Q${f(to)} ${f(a)} ${f(to)} ${f(a + q)}L${f(to)} ${f(b - q)}Q${f(to)} ${f(b)} ${f(to - r)} ${f(b)}L${f(from)} ${f(b)}Z`;
  }
  function pill(x: number, y: number, w: number, text: string, size: number) {
    const h = size + 14;
    return `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${h}" rx="${h / 2}" fill="var(--accent)"/>${label(x, y + (size + 2) * 0.36, text, { size: size + 2, weight: 800, anchor: "middle", fill: "var(--frame)" })}`;
  }
  function gridLine(x1: number | string, x2: number | string, y1: number | string, y2: number | string, stroke: string) {
    return `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${stroke}"/>`;
  }
  function compileRows(c: ChartContent, W: number, H: number): SceneContent | null {
    const { frames, rows } = readRows(c);
    const values = rows.flatMap((row) => row.cells.filter((v) => v.ok).map((v) => v.value));
    const unit = String(c.unit || "");
    const percent = unit.trim() === "%" ? "%" : "";
    const dots = c.kind === "dot";
    const vertical = c.kind === "bar";
    const n = rows.length;
    if (!n || !values.length) return null;
    const better = (a: number, b: number) => (c.lowerIsBetter ? a < b : a > b);
    const hasOurs = rows.some((row) => row.highlight) && rows.some((row) => !row.highlight);
    const named = frames.length > 1 || frames[0] !== "";
    let lo = minOf(values);
    let hi = maxOf(values);
    if (dots) {
      const pad = (hi - lo || Math.abs(hi) || 1) * 0.14;
      lo = c.min ?? lo - pad;
      hi = c.max ?? hi + pad;
    } else {
      lo = Math.min(0, lo);
      hi = Math.max(0, hi);
    }
    const axis = ticksFor(lo, hi, vertical ? 4 : 5);
    const valueText = (v: Num) => (v.ok ? v.text + unit : vertical ? "n/a" : "not reported");
    const size = Math.max(15, Math.min(20, vertical ? W / n / 7 : H / n / 2.2));
    const small = Math.max(14, size - 3);
    const top = named ? 46 : vertical ? 16 : 10;
    const grid: string[] = [];
    const parts: string[] = [];
    const base: number[] = [];
    const ours: number[] = [];
    /* The best earlier result per frame, and the gap to it: this is what the slide is about. */
    const gaps = frames.map((_, f) => {
      const pick = (some: Row[]) => some.filter((row) => row.cells[f].ok).reduce<Row | null>((best, row) => (!best || better(row.cells[f].value, best.cells[f].value) ? row : best), null);
      const old = pick(rows.filter((row) => !row.highlight));
      const best = pick(rows.filter((row) => row.highlight));
      if (!old || !best || c.delta === false) return null;
      const a = old.cells[f];
      const b = best.cells[f];
      const diff = b.value - a.value;
      const measured = `${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${Math.abs(diff).toFixed(Math.min(100, Math.max(a.decimals, b.decimals)))}${percent ? " pts" : unit}`;
      return { old, best, a: a.value, b: b.value, text: typeof c.delta === "string" && f === frames.length - 1 ? c.delta : measured };
    });
    const gapWidth = (text: string) => widthOf(text, size + 2, 800) + 22;
    const measuredGap = gaps.some(Boolean);
    let place: (v: number) => number;
    let at: (i: number) => number;
    let thick: number;
    let labels: string[][];
    let left: number;
    let right: number;
    let bottom: number;
    if (vertical) {
      left = 8 + maxOf(axis.ticks.map((v) => widthOf(tickText(v) + percent, 14))) + 10;
      right = W - 8;
      bottom = H - small * 2.6;
      const roof = top + (measuredGap ? 66 : 30);
      const band = (right - left) / n;
      thick = Math.min(84, band * 0.56);
      at = (i) => left + band * i + (band - thick) / 2;
      place = (v) => bottom - ((v - axis.lo) / (axis.hi - axis.lo)) * (bottom - roof);
      labels = rows.map((row) => wrapLabel(row.label, small, band - 10));
      for (const v of axis.ticks) {
        const y = f1(place(v));
        grid.push(`<g class="grid"><line x1="${f1(left)}" x2="${right}" y1="${y}" y2="${y}" stroke="${v === 0 ? "var(--muted)" : "var(--border)"}" stroke-width="${v === 0 ? 1.5 : 1}"/>${label(left - 10, place(v) + 5, tickText(v) + percent, { size: 14, fill: "var(--muted)", anchor: "end" })}</g>`);
      }
    } else {
      labels = rows.map((row) => wrapLabel(row.label, size, W * 0.36));
      const roof = top + 4;
      const widest = maxOf(rows.flatMap((row) => row.cells.map((v) => widthOf(valueText(v), size, 700))));
      left = maxOf(labels.flat().map((line) => widthOf(line, size, 650))) + 18;
      right = W - widest - 24 - (measuredGap ? maxOf(gaps.map((gap) => (gap ? gapWidth(gap.text) : 0))) + 14 : 0);
      bottom = H - (dots ? 34 : 8);
      const band = (bottom - roof) / n;
      thick = dots ? 18 : Math.min(38, band * 0.6);
      at = (i) => roof + band * i + (band - thick) / 2;
      place = (v) => left + ((v - axis.lo) / (axis.hi - axis.lo)) * (right - left);
      if (dots) {
        for (const v of axis.ticks) grid.push(`<g class="grid">${gridLine(f1(place(v)), f1(place(v)), roof, bottom, "var(--border)")}${label(place(v), H - 10, tickText(v) + percent, { size: 14, fill: "var(--muted)", anchor: "middle" })}</g>`);
      } else grid.push(`<line class="grid" x1="${f1(place(0))}" x2="${f1(place(0))}" y1="${roof}" y2="${bottom}" stroke="var(--muted)" stroke-width="1.5"/>`);
    }
    const zero = dots ? left : place(0);
    const valueAt = (v: number) => (vertical ? { x: 0, y: place(v) - (v < 0 ? -size - 4 : 10) } : { x: place(v) + (v < 0 ? -10 : dots ? 16 : 12), y: 0 });
    const order = rows.map((row, i) => ({ row, i })).sort((a, b) => (hasOurs ? Number(a.row.highlight) - Number(b.row.highlight) : 0)); // highlighted marks are drawn on top
    for (const { row, i } of order) {
      const own = row.cells[0].ok ? row.cells[0] : (row.cells.find((v) => v.ok) ?? { text: "", value: 0, ok: false, decimals: 0 });
      const mid = at(i) + thick / 2;
      const color = row.highlight || !hasOurs ? "var(--accent)" : QUIET;
      const spot = valueAt(own.value);
      const ink = { weight: row.highlight ? 700 : 500, fill: row.highlight ? "var(--text)" : "var(--muted)" };
      const tip = `<title>${esc(row.label)}: ${row.cells.map((v, f) => `${frames[f] ? `${frames[f]} ` : ""}${valueText(v)}`).join(", ")}</title>`;
      const name = labels[i].map((line, k) =>
        vertical
          ? label(mid, bottom + small * 1.35 + k * small * 1.15, line, { size: small, ...ink, anchor: "middle" })
          : label(left - 14, mid + size * 0.35 + (k - (labels[i].length - 1) / 2) * size * 1.1, line, { size, ...ink, anchor: "end" }),
      );
      parts.push(`<g id="l${i}">${name.join("")}</g>`);
      if (dots) {
        parts.push(`<line id="t${i}" x1="${left}" x2="${right}" y1="${f1(mid)}" y2="${f1(mid)}" stroke="var(--border)" stroke-dasharray="2 5"/>`);
        parts.push(`<circle id="b${i}" cx="${f1(place(own.value))}" cy="${f1(mid)}" r="${row.highlight ? 10 : 8}" fill="${color}" stroke="var(--frame)" stroke-width="2">${tip}</circle>`);
      } else parts.push(`<path id="b${i}" d="${barPath(vertical, at(i), thick, zero, place(own.value))}" fill="${color}">${tip}</path>`);
      parts.push(label(vertical ? mid : spot.x, vertical ? spot.y : mid + size * 0.35, valueText(own), { id: `v${i}`, size, weight: (row.highlight ? 700 : 500) + 100, anchor: vertical ? "middle" : place(own.value) < zero ? "end" : "start" }));
      (row.highlight && hasOurs ? ours : base).push(i);
    }
    /* Reference line and bracket for each frame. */
    gaps.forEach((gap, f) => {
      if (!gap) return;
      const a = place(gap.a);
      const b = place(gap.b);
      const oi = rows.indexOf(gap.best);
      const ob = rows.indexOf(gap.old);
      const tw = gapWidth(gap.text);
      const ruler = (x1: number, x2: number, y1: number, y2: number) => `<line id="r${f}" x1="${f1(x1)}" x2="${f1(x2)}" y1="${f1(y1)}" y2="${f1(y2)}" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="5 5"/>`;
      if (vertical) {
        const x1 = at(oi) + thick;
        parts.push(`<g id="g${f}">${ruler(Math.min(at(ob) + thick / 2, x1), Math.min(W - 6, x1 + 12), a, a)}<g id="k${f}">${pill(at(oi) + thick / 2, b - size - 28, tw, gap.text, size)}</g></g>`);
        return;
      }
      const y0 = at(ob) + (dots ? thick / 2 : 0);
      const y1 = at(oi) + (dots ? thick / 2 : thick);
      const mid = f1(at(oi) + thick / 2);
      const span = dots ? `<line id="s${f}" x1="${f1(a)}" x2="${f1(b - 10 * Math.sign(b - a || 1))}" y1="${mid}" y2="${mid}" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" opacity=".45"/>` : "";
      const end = valueAt(gap.b).x + widthOf(valueText(gap.best.cells[f]), size, 800) + 14 + tw / 2;
      parts.push(`<g id="g${f}">${ruler(a, a, Math.min(y0, y1), Math.max(y0, y1))}${span}<g id="k${f}">${pill(end, at(oi) + thick / 2, tw, gap.text, size)}</g></g>`);
    });
    if (named) frames.forEach((name, f) => parts.push(label(vertical ? left : 0, 24, name, { id: `n${f}`, size: 20, weight: 700 })));

    const notes = list(c.notes);
    const once = c.pace === "once" || !hasOurs;
    const all = (which: number[], key: string) => which.map((i) => `#${key}${i}`).join(",");
    const reported = (which: number[], f: number) => which.filter((i) => rows[i].cells[f].ok);
    const grow = dots ? "pop" : vertical ? "grow-up" : "grow-right";
    const rails = (which: number[]): SceneCue[] => (dots && which.length ? [{ target: all(which, "t"), effect: "fade", at: 120, stagger: 40 }] : []);
    const enter = (which: number[], f: number, from: number | string): SceneCue[] =>
      which.flatMap((i, k) => {
        const spot = place((rows[i].cells[0].ok ? rows[i].cells[0] : rows[i].cells[f]).value);
        const ride = dots ? {} : { ride: vertical ? [0, zero - spot] : [zero - spot, 0] };
        return [{ target: `#b${i}`, effect: grow, at: typeof from === "number" ? from + k * 85 : k ? "<85" : from }, { target: `#v${i}`, effect: "count", at: "<0", ...ride }];
      });
    const reveal = (f: number, from: number | string): SceneCue[] => {
      const gap = gaps[f];
      const win = reported(ours, f);
      const cues: SceneCue[] = gap ? [{ target: `#r${f}`, effect: "wipe", at: from, dur: 420 }] : [];
      cues.push({ target: all(ours, "l"), effect: "rise", at: gap ? "<60" : from }, ...rails(ours).map((cue) => ({ ...cue, at: "<0" })));
      if (win.length) cues.push(...enter(win, f, gap ? "<160" : "<80"));
      if (gap && dots) cues.push({ target: `#s${f}`, effect: "draw", at: "<160" });
      if (gap) cues.push({ target: `#k${f}`, effect: "pop", at: "+-260" }, { target: `#k${f}`, effect: "pulse", at: "+80", dur: 620 });
      return cues;
    };
    const opening: SceneCue[] = [{ target: ".grid", effect: "fade", at: 0, stagger: 30 }];
    if (named) opening.push({ target: "#n0", effect: "rise", at: 60 });
    opening.push({ target: all(base, "l"), effect: "rise", at: 100, stagger: 45 }, ...rails(base), ...enter(reported(base, 0), 0, 180));
    if (once && hasOurs) opening.push(...reveal(0, "+-250"));
    const beats: SceneBeat[] = [{ note: notes[0] || "", cues: opening }];
    if (!once) beats.push({ note: notes[1] || "", cues: reveal(0, 0) });
    /* The next frame: every mark travels to its new value on the same axis. */
    for (let f = 1; f < frames.length; f++) {
      const cues: SceneCue[] = [{ target: `#n${f - 1}`, effect: "out", at: 0 }, { target: `#n${f}`, effect: "rise", at: 160 }];
      if (gaps[f - 1]) cues.push({ target: `#g${f - 1}`, effect: "out", at: 0 });
      rows.forEach((row, i) => {
        const cell = row.cells[f];
        const start = row.cells.find((v) => v.ok);
        const delay = 200 + i * 45;
        if (!cell.ok) {
          if (!row.cells[f - 1].ok || !start) return;
          const from = valueAt(start.value);
          cues.push({ target: `#b${i}`, effect: "out", at: delay }, { target: `#v${i}`, to: { x: vertical ? 0 : zero + 12 - from.x, y: vertical ? zero - 10 - from.y : 0, text: "not reported", opacity: 0.6 }, at: delay });
          return;
        }
        if (!start || !row.cells.slice(0, f).some((v) => v.ok)) {
          cues.push(...enter([i], f, delay));
          return;
        }
        const from = valueAt(start.value);
        const to = valueAt(cell.value);
        if (!row.cells[f - 1].ok) cues.push({ target: `#b${i}`, effect: "fade", at: delay });
        cues.push({ target: `#b${i}`, to: dots ? { x: place(cell.value) - place(start.value) } : { d: barPath(vertical, at(i), thick, zero, place(cell.value)) }, at: delay, dur: 900 });
        cues.push({ target: `#v${i}`, to: { x: to.x - from.x, y: to.y - from.y, text: valueText(cell), opacity: 1 }, at: delay, dur: 900 });
      });
      if (gaps[f]) {
        cues.push({ target: `#r${f}`, effect: "wipe", at: 900, dur: 420 });
        if (dots) cues.push({ target: `#s${f}`, effect: "draw", at: "<160" });
        cues.push({ target: `#k${f}`, effect: "pop", at: "<220" }, { target: `#k${f}`, effect: "pulse", at: "+80", dur: 620 });
      }
      beats.push({ note: notes[once ? f : f + 1] || "", cues });
    }
    return { svg: `<svg xmlns="${SVG}" viewBox="0 0 ${W} ${H}">${grid.join("")}${parts.join("")}</svg>`, beats };
  }
  function compileSeries(c: ChartContent, W: number, H: number): SceneContent | null {
    const series: Line[] = (c.series ?? [])
      .filter((s) => s && Array.isArray(s.points))
      .map((s, i) => {
        const points = (s.points ?? []).map((p): [Num, Num, unknown] => [readNumber(p[0]), readNumber(p[1]), p[2]]);
        return { name: String(s.name || ""), highlight: Boolean(s.highlight), i, points: points.filter((p) => p[0].ok && p[1].ok) };
      })
      .filter((s) => s.points.length);
    if (!series.length) return null;
    const line = c.kind === "line";
    const hasOurs = series.some((s) => s.highlight) && series.some((s) => !s.highlight);
    const X = c.x ?? {};
    const Y = c.y ?? {};
    const scaleFor = (axis: ChartAxis, values: number[], count: number, from: number, to: number) => {
      const log = axis.scale === "log" && minOf(values) > 0;
      const f = log ? Math.log10 : (v: number) => v;
      const lo = axis.min ?? minOf(values);
      const hi = axis.max ?? maxOf(values);
      let ticks: number[] = [];
      let a: number;
      let b: number;
      if (log) {
        a = axis.min ? f(axis.min) : Math.floor(f(lo) + 1e-9);
        b = axis.max ? f(axis.max) : Math.ceil(f(hi) - 1e-9);
        const every = Math.max(1, Math.ceil((b - a) / 6));
        for (let e = Math.ceil(a); e <= b + 1e-9; e += every) ticks.push(Math.pow(10, e));
      } else {
        const nice = ticksFor(lo, hi, count);
        ticks = nice.ticks;
        a = axis.min ?? nice.lo;
        b = axis.max ?? nice.hi;
      }
      if (Array.isArray(axis.ticks)) ticks = axis.ticks.map(Number).filter(Number.isFinite);
      return { place: (v: number) => from + ((f(v) - a) / (b - a || 1)) * (to - from), ticks: ticks.filter((v) => f(v) >= a - 1e-9 && f(v) <= b + 1e-9) };
    };
    type Scale = ReturnType<typeof scaleFor>;
    const tick = (v: number, scale: Scale, unit?: string) => tickText(v, maxOf(scale.ticks.map(Math.abs))) + (String(unit || "").trim() === "%" ? "%" : "");
    const pinned = (s: Line) => line && s.points.some((p) => p[2]);
    const endRoom = line ? Math.min(W * 0.3, Math.max(18, ...series.map((s) => (pinned(s) ? 0 : widthOf(s.name, 17, s.highlight ? 700 : 500) + 18)))) : 12;
    const legend = !line && series.length > 1;
    const top = (Y.label ? 28 : 8) + (legend ? 28 : 0);
    const bottom = H - (X.label ? 58 : 32);
    const y = scaleFor(Y, series.flatMap((s) => s.points.map((p) => p[1].value)), 4, bottom, top + 12);
    const left = maxOf(y.ticks.map((v) => widthOf(tick(v, y, Y.unit), 14))) + 16;
    const right = W - endRoom - 6;
    const x = scaleFor(X, series.flatMap((s) => s.points.map((p) => p[0].value)), W < 800 ? 4 : 6, left + (line ? 0 : 10), right - (line ? 0 : 10));
    const at = (p: [Num, Num, unknown]) => [x.place(p[0].value), y.place(p[1].value)];
    const quiet = { size: 14, fill: "var(--muted)" };
    const parts: string[] = [];
    for (const v of y.ticks) parts.push(`<g class="grid">${gridLine(left, right, f1(y.place(v)), f1(y.place(v)), "var(--border)")}${label(left - 10, y.place(v) + 5, tick(v, y, Y.unit), { ...quiet, anchor: "end" })}</g>`);
    for (const v of x.ticks) parts.push(`<g class="grid">${label(x.place(v), bottom + 22, tick(v, x, X.unit), { ...quiet, anchor: "middle" })}</g>`);
    parts.push(`<line class="grid" x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="var(--muted)" stroke-width="1.5"/>`);
    if (Y.label) parts.push(`<g class="axis">${label(0, 16, Y.label, { size: 15, weight: 600, fill: "var(--muted)" })}</g>`);
    if (X.label) parts.push(`<g class="axis">${label((left + right) / 2, H - 8, X.label, { size: 15, weight: 600, fill: "var(--muted)", anchor: "middle" })}</g>`);
    const color = (s: Line) => (hasOurs ? (s.highlight ? "var(--accent)" : "color-mix(in srgb,var(--muted) 55%,var(--frame))") : COLORS[s.i % COLORS.length]);
    const ink = (s: Line) => (s.highlight || !hasOurs ? "var(--text)" : "var(--muted)");
    /* End labels keep a line's height apart and stay beside their line. */
    const ends = series.filter((s) => !pinned(s)).map((s) => ({ s, y: at(s.points[s.points.length - 1])[1] })).sort((a, b) => a.y - b.y);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < ends.length; i++) {
        const gap = ends[i].y - ends[i - 1].y;
        if (gap >= 20) continue;
        ends[i - 1].y -= (20 - gap) / 2;
        ends[i].y += (20 - gap) / 2;
      }
    }
    let legendX = 0;
    for (const s of [...series].sort((a, b) => Number(a.highlight) - Number(b.highlight))) {
      const pts = s.points.map(at);
      const weight = s.highlight ? 700 : 500;
      if (line) parts.push(`<path id="p${s.i}" d="M${pts.map((p) => p.map(f1).join(" ")).join("L")}" fill="none" stroke="${color(s)}" stroke-width="${s.highlight || !hasOurs ? 3.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round"><title>${esc(s.name)}</title></path>`);
      if (!line || pts.length <= 12) {
        const mark = (p: number[], k: number) => `<circle id="m${s.i}-${k}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${line ? (s.highlight ? 5.5 : 4) : 6}" fill="${color(s)}" stroke="var(--frame)" stroke-width="2"><title>${esc([s.name, s.points[k][2]].filter(Boolean).join(" · "))}: ${esc(s.points[k][0].text)}, ${esc(s.points[k][1].text)}</title></circle>`;
        parts.push(`<g id="m${s.i}">${pts.map(mark).join("")}</g>`);
      }
      if (pinned(s)) {
        /* A labeled point names its line there, for lines that meet at the end. The text sits on the side the line leaves free. */
        const pins = s.points.map((p, k) => {
          if (!p[2]) return "";
          const climbs = pts[k + 1] && pts[k + 1][1] < pts[k][1];
          return label(pts[k][0] + (climbs ? -12 : 12), pts[k][1] - 8, String(p[2]), { size: 17, weight, anchor: climbs ? "end" : "start", fill: ink(s) });
        });
        parts.push(`<g id="e${s.i}">${pins.join("")}</g>`);
      } else if (line && s.name) parts.push(label(right + 12, (ends.find((e) => e.s === s)?.y ?? 0) + 6, s.name, { id: `e${s.i}`, size: 17, weight, fill: ink(s) }));
      if (legend) {
        parts.push(`<g id="e${s.i}"><circle cx="${legendX + 8}" cy="${top - 16}" r="6" fill="${color(s)}"/>${label(legendX + 22, top - 11, s.name, { size: 16, weight })}</g>`);
        legendX += widthOf(s.name, 16, 600) + 52;
      }
    }
    const base = series.filter((s) => !hasOurs || !s.highlight);
    const ours = series.filter((s) => hasOurs && s.highlight);
    const notes = list(c.notes);
    const span = (s: Line) => (line ? Math.max(900, Math.min(1500, s.points.length * 150)) : Math.min(700, s.points.length * 50));
    /* The share of the line drawn when it reaches each point: a marker lands as the line passes it. */
    const reach = (s: Line) => {
      const pts = s.points.map(at);
      if (!line) return pts.map((_, k) => k / Math.max(1, pts.length - 1));
      let sum = 0;
      const lengths = pts.map((p, k) => (sum += k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0));
      return lengths.map((v) => v / (sum || 1));
    };
    const enter = (which: Line[], from: number): SceneCue[] =>
      which.flatMap((s, order) => {
        const start = from + order * 260;
        const ms = span(s);
        const cues: SceneCue[] = line ? [{ target: `#p${s.i}`, effect: "draw", at: start, dur: ms }] : [];
        if (!line || s.points.length <= 12) reach(s).forEach((share, k) => cues.push({ target: `#m${s.i}-${k}`, effect: "pop", at: line ? start + ms * curveDraw.when(share) - 60 * Number(k > 0) : start + ms * share, dur: 360 }));
        const named = !line ? start : pinned(s) ? start + ms * curveDraw.when(reach(s)[s.points.findIndex((p) => p[2])]) : start + ms * 0.7;
        if (pinned(s) || (s.name && (line || legend))) cues.push({ target: `#e${s.i}`, effect: "rise", at: named });
        return cues;
      });
    const beats: SceneBeat[] = [{ note: notes[0] || "", cues: [{ target: ".grid", effect: "fade", at: 0, stagger: 25 }, { target: ".axis", effect: "rise", at: 80 }, ...enter(base, 260), ...(c.pace === "once" ? enter(ours, 560 + base.length * 260) : [])] }];
    if (ours.length && c.pace !== "once") beats.push({ note: notes[1] || "", cues: enter(ours, 0) });
    return { svg: `<svg xmlns="${SVG}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`, beats };
  }

  /* Ids in the markup carry a placeholder: every copy on the page needs its own. */
  const nextId = () => `sc${++serial}-`;
  const markupFor = (scene: Scene, id: string) => scene.markup.split(SCENE_ID).join(id);
  return { isBlock, compile, apply, play, arrive, summary, sourceLine, nextId, markupFor, zoomPath, zoomFrames, zoomTime };
}
/* ── scene engine: end ── */

/* ── focus steps: start ── */
/* A focus step ({ focus, region, note } in revealOrder) keeps the layout and moves attention: a veil dims everything but the
   target, and a figure can zoom into region [x, y, w, h], given as fractions of the image. The veil and the zoom are laid
   out on the committed slide, so they run after fitting. Port of layoutFocus and playFocusMotion in the HTML deck. */
type FocusTarget = { target: string; region?: number[] };
type FocusCamera = { img: HTMLElement; matrix: DOMMatrix } | null;
type FocusKit = {
  animate: (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => Animation | null;
  zoomPath: (from: number[], to: number[]) => { length: number; at: (p: number) => number[] };
  zoomFrames: (path: { at: (p: number) => number[] }) => number[][];
  zoomTime: (length: number) => number;
};

function readRegion(region: unknown): number[] | undefined {
  const values = Array.isArray(region) ? region.map(Number) : [];
  return values.length === 4 && values.every(Number.isFinite) ? values : undefined;
}

function focusElements(stage: Element, target: string): HTMLElement[] {
  const key = CSS.escape(target);
  let found = Array.from(stage.querySelectorAll<HTMLElement>(`[data-build-target="${key}"],[data-bind="${key}"]`));
  if (!found.length) found = Array.from(stage.querySelectorAll<HTMLElement>("[data-bind]")).filter((el) => el.dataset.bind?.startsWith(`${target}.`)); // a table row: its cells
  return found.flatMap((el) => (getComputedStyle(el).display === "contents" ? (Array.from(el.children) as HTMLElement[]) : [el])).filter((el) => el.getClientRects().length);
}

/* The picture inside the image box: object-fit: contain can leave bands around it. */
function pictureBox(img: HTMLImageElement) {
  const { offsetWidth: w, offsetHeight: h, naturalWidth: nw, naturalHeight: nh } = img;
  const fit = nw && nh ? Math.min(w / nw, h / nh) : 0;
  return fit ? { x: (w - nw * fit) / 2, y: (h - nh * fit) / 2, w: nw * fit, h: nh * fit } : { x: 0, y: 0, w, h };
}

function clearFocus(stage: Element) {
  stage.querySelectorAll<HTMLElement>("img[data-focus-zoom]").forEach((img) => {
    img.style.transform = "";
    img.removeAttribute("data-focus-zoom");
  });
}

/* Draws the veil and the zoom for the step the slide shows now, or removes them. `live` fades the veil in. */
function layoutFocus(stage: HTMLElement, focus: FocusTarget | null, live = false) {
  clearFocus(stage);
  let spot = stage.querySelector<HTMLElement>(":scope > .focus-spot");
  const found = focus ? focusElements(stage, focus.target) : [];
  if (!focus || !found.length) {
    spot?.classList.remove("on");
    return;
  }
  const box = stage.getBoundingClientRect();
  const scale = box.width / (stage.offsetWidth || 1) || 1;
  const img = focus.region ? found[0].querySelector<HTMLImageElement>(".figure-media img") : null;
  if (img && focus.region && img.offsetWidth && img.parentElement) {
    const media = img.parentElement.getBoundingClientRect();
    const own = img.getBoundingClientRect();
    const [x, y, w, h] = focus.region.map((v) => Math.max(0, Math.min(1, v)));
    const picture = pictureBox(img);
    const mw = media.width / scale;
    const mh = media.height / scale;
    const zoom = Math.max(1, Math.min(4, mw / Math.max(1, w * picture.w), mh / Math.max(1, h * picture.h)));
    const tx = mw / 2 - (own.left - media.left) / scale - zoom * (picture.x + (x + w / 2) * picture.w);
    const ty = mh / 2 - (own.top - media.top) / scale - zoom * (picture.y + (y + h / 2) * picture.h);
    img.dataset.focusZoom = "1";
    img.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${zoom.toFixed(3)})`;
  }
  const rects = found.map((el) => el.getBoundingClientRect());
  const left = Math.max(4, (Math.min(...rects.map((r) => r.left)) - box.left) / scale - 10);
  const top = Math.max(4, (Math.min(...rects.map((r) => r.top)) - box.top) / scale - 10);
  const right = Math.min(stage.offsetWidth - 4, (Math.max(...rects.map((r) => r.right)) - box.left) / scale + 10);
  const bottom = Math.min(stage.offsetHeight - 4, (Math.max(...rects.map((r) => r.bottom)) - box.top) / scale + 10);
  const fresh = !spot;
  if (!spot) {
    spot = document.createElement("div");
    spot.className = "focus-spot";
    spot.setAttribute("aria-hidden", "true");
    stage.appendChild(spot);
  }
  Object.assign(spot.style, { left: `${left.toFixed(1)}px`, top: `${top.toFixed(1)}px`, width: `${(right - left).toFixed(1)}px`, height: `${(bottom - top).toFixed(1)}px` });
  if (fresh && live) void spot.offsetWidth; // commit the transparent veil first, so it fades in
  spot.classList.add("on");
}

/* Where the camera is now. Read it before the next step changes the page. */
function focusCamera(stage: Element | null | undefined): FocusCamera {
  const img = stage?.querySelector<HTMLElement>("img[data-focus-zoom]");
  return img ? { img, matrix: new DOMMatrix(getComputedStyle(img).transform) } : null;
}

/* The figure travels between focus regions, and back to the whole, along one camera path. A focused number answers with a pulse. */
function playFocus(stage: HTMLElement, from: FocusCamera, focus: FocusTarget | null, ctx: { S: (ms: number) => number }, kit: FocusKit) {
  for (const img of new Set([from?.img, stage.querySelector<HTMLElement>("img[data-focus-zoom]")])) {
    const media = img?.parentElement;
    if (!img?.isConnected || !img.offsetWidth || !media) continue;
    const mw = media.clientWidth;
    const mh = media.clientHeight;
    const inside = img.offsetParent === media;
    const left = img.offsetLeft - (inside ? 0 : media.offsetLeft);
    const top = img.offsetTop - (inside ? 0 : media.offsetTop);
    const view = (m: DOMMatrix) => [(mw / 2 - left - m.e) / m.a, (mh / 2 - top - m.f) / m.a, mw / m.a];
    const path = kit.zoomPath(view(from?.img === img ? from.matrix : new DOMMatrix()), view(new DOMMatrix(img.style.transform || "none")));
    if (!(path.length > 0.001)) continue;
    const frames = kit.zoomFrames(path).map(([cx, cy, w]) => ({ transformOrigin: "0 0", transform: `translate(${(mw / 2 - left - (mw / w) * cx).toFixed(2)}px,${(mh / 2 - top - (mw / w) * cy).toFixed(2)}px) scale(${(mw / w).toFixed(4)})` }));
    kit.animate(img, frames, { duration: ctx.S(kit.zoomTime(path.length)), easing: "linear" });
  }
  if (!focus) return;
  for (const el of focusElements(stage, focus.target)) {
    el.querySelectorAll(".metric-value,.hero-number,.slide-hero-number").forEach((value) => kit.animate(value, [1, 1.12, 1].map((v) => ({ transformOrigin: "0% 60%", scale: String(v) })), { duration: ctx.S(620), delay: ctx.S(160), easing: "ease-in-out", fill: "none" }));
  }
}
/* ── focus steps: end ── */

/* KaTeX comes from the same CDN as in the HTML deck, and only for a deck that contains math. Until it is there, or without a
   network, equations show their LaTeX. A host that bundles KaTeX can set window.katex instead. */
type Typesetter = { renderToString: (tex: string, options: { displayMode: boolean; throwOnError: boolean }) => string };
const KATEX_CDN = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
const typesetter = () => (typeof window === "undefined" ? undefined : (window as { katex?: Typesetter }).katex);
let mathLoading: Promise<void> | null = null;

function loadMath() {
  mathLoading ??= new Promise((resolve) => {
    if (typesetter()) return resolve();
    let waiting = 2;
    const done = () => { if (--waiting === 0) resolve(); };
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${KATEX_CDN}katex.min.css`, onload: done, onerror: done });
    const js = Object.assign(document.createElement("script"), { src: `${KATEX_CDN}katex.min.js`, onload: done, onerror: done });
    document.head.append(css, js);
  });
  return mathLoading;
}

/* ── math: start ── */
/* Text can hold LaTeX between $…$, $$…$$, \(…\), or \[…\], as in the HTML deck. A single $ opens math only before ink, and the
   next $ closes it only after ink and not before a digit, so "$5M to $10M" stays text. \$ is always a plain dollar sign. */
type MathPart = { tex: string; display: boolean; source: string };
const MATH_CLOSE: Record<string, string> = { $$: "$$", $: "$", "\\(": "\\)", "\\[": "\\]" };

function splitMath(text: string): (string | MathPart)[] {
  const parts: (string | MathPart)[] = [];
  let plain = "";
  const closeAt = (from: number, close: string) => {
    let depth = 0;
    for (let i = from; i < text.length; i++) {
      if (depth <= 0 && text.startsWith(close, i)) return i;
      if (text[i] === "\\") i++;
      else if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
    }
    return -1;
  };
  for (let i = 0; i < text.length; ) {
    if (text.startsWith("\\$", i)) {
      plain += "$";
      i += 2;
      continue;
    }
    const open = ["$$", "$", "\\(", "\\["].find((mark) => text.startsWith(mark, i));
    const from = i + (open?.length ?? 0);
    const end = open ? closeAt(from, MATH_CLOSE[open]) : -1;
    const tex = end < 0 ? "" : text.slice(from, end);
    const spaced = /^\s/.test(tex) && /\s$/.test(tex);
    const math = open === "$" ? (spaced ? /[\\^_]/.test(tex) : !/^\s|\s$/.test(tex) && !/\d/.test(text[end + 1] ?? "")) : true;
    if (!open || !tex.trim() || !math) {
      plain += text[i++];
      continue;
    }
    if (plain) parts.push(plain);
    plain = "";
    i = end + MATH_CLOSE[open].length;
    parts.push({ tex, display: open === "$$" || open === "\\[", source: text.slice(from - open.length, i) });
  }
  if (plain) parts.push(plain);
  return parts;
}

/* An equation may leave the delimiters out: a LaTeX command tells it from a plain-text equation, and so does a script such as
   x_t or mc^2 when no word stands beside it (loss_total = task_loss + 1 stays text). */
function equationSource(value: unknown) {
  const text = String(value ?? "").trim();
  const bare = /[\w)\]}][\^_][\w{(+-]/.test(text) && !/[A-Za-z]{3}/.test(text);
  return (bare || /\\[a-zA-Z]+/.test(text)) && splitMath(text).every((part) => typeof part === "string") ? `$$${text}$$` : text;
}

function hasMath(value: unknown, equation = false): boolean {
  if (typeof value === "string") return splitMath(equation ? equationSource(value) : value).some((part) => typeof part !== "string");
  if (!value || typeof value !== "object") return false;
  const isEquation = (key: string) => key === "equation" || (key === "content" && (value as { type?: unknown }).type === "equation");
  return Object.entries(value).some(([key, item]) => hasMath(item, isEquation(key)));
}

/* A browser loads a font when it is first shown. Loaded ahead, equations are fitted and printed with their own glyphs.
   A slow connection does not hold the deck for more than a second. */
function loadMathFonts(): Promise<unknown> {
  const faces = Array.from(document.fonts ?? []).filter((face) => /KaTeX_(Main|Math|AMS|Size|Caligraphic)/.test(face.family));
  return Promise.race([Promise.allSettled(faces.map((face) => face.load())), new Promise((done) => window.setTimeout(done, 1000))]);
}

/* Slide text: a plain string stays one, and math becomes KaTeX output, or its source until KaTeX is there. */
function rich(value: unknown): ReactNode {
  const text = String(value ?? "");
  if (!/[$\\]/.test(text)) return text;
  const parts = splitMath(text);
  if (parts.every((part) => typeof part === "string")) return parts.join("");
  return parts.map((part, index) => {
    if (typeof part === "string") return part;
    const html = typeset(part);
    return html ? <span key={index} className="math" dangerouslySetInnerHTML={{ __html: html }} /> : <span key={index} className="math">{part.source}</span>;
  });
}
/* ── math: end ── */

function typeset(part: MathPart): string | null {
  return typesetter()?.renderToString(part.tex, { displayMode: part.display, throwOnError: false }) ?? null;
}

/* ── content blocks: start ── */
/* The HTML deck's blocks (references/slide-data-generation.md), one for one: `classes` names what the host already styles, and
   the rest is styled by the "block styles" section of the stylesheet. Text is bound to its data path, so focus steps and
   comments can point at it. A block's path is contentBlocks.N, or the name of the slide field it draws (see ExtraBlocks). */
type BlockData = { type?: string; content?: unknown; placement?: string; style?: string; emphasis?: string; explanation?: string; attribution?: string; size?: number };
type BlockSlide = { contentBlocks?: BlockData[]; gridTemplate?: string; customCSS?: Record<string, string | number> };
type SideField = { label?: string; items?: string[] };
type FieldSlide = {
  bullets?: unknown[];
  metrics?: unknown[];
  table?: { headers?: unknown[]; rows?: unknown[]; caption?: string; highlightRow?: number };
  tableHeaders?: unknown[];
  tableRows?: unknown[];
  comparisonLeft?: SideField;
  comparisonRight?: SideField;
  timelineSteps?: string[];
  equation?: string;
  equationExplain?: string;
  visual?: { src?: string; alt?: string; caption?: string };
  figureLabel?: string;
  callout?: string;
  calloutStyle?: string;
};
type BlockHost = {
  classes: Record<"root" | "label" | "text" | "bullet" | "card" | "table" | "caption", string>;
  build: (target: string) => Record<string, unknown>;
  bind: (path: string, label: string) => Record<string, unknown>;
  scene: (index: number) => ReactNode;
};
type Fields = Record<string, unknown>;

const fields = (value: unknown) => (value && typeof value === "object" ? value : {}) as Fields;
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null || value === "" ? [] : [value]);
/* A bullet is a string or { text }. */
const bulletText = (value: unknown) => (value && typeof value === "object" ? fields(value).text : value);
const toneOf = (value: unknown) => (value === "positive" || value === "negative" ? ` ${value}` : "");
/* A cell that reads as a number: 28.4, +4,000, 2.3e19, 3.3·10^18, 81.2 ± 0.3, 12.5%, ×2. A column of them is set flush right, header included;
   the first column names the rows. */
const NUMERIC = /^[~≈<>≤≥+\-−–±$]*\d[\d.,\s]*(?:[eE][+-]?\d+|\s*[·×x]\s*10\^?\{?[-−]?\d+\}?)?(?:\s*(?:±|\+\/-)\s*[\d.]+)?\s*[%×xKMBTkmst$]?\*?$/;
function numericColumns(rows: unknown[][]) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, column) => {
    const cells = rows.map((row) => String(row[column] ?? "").trim()).filter((cell) => !/^(?:[-–—]|n\/?a)?$/i.test(cell));
    return column > 0 && cells.length > 0 && cells.every((cell) => NUMERIC.test(cell));
  });
}

/* Rows are lists of cells, or { cells, best, highlight }; highlightRow marks the best one by its index. */
function tableRows(table: unknown) {
  const own = fields(table);
  return asList(own.rows).map((entry, index) => {
    const row = fields(entry);
    return { cells: asList(Array.isArray(entry) ? entry : row.cells), best: Boolean(row.best) || own.highlightRow === index, highlight: Boolean(row.highlight) };
  });
}
/* The slide's table, written as table: { headers, rows } or as tableHeaders and tableRows. */
function tableOf(slide: FieldSlide) {
  const table = slide.table ?? { headers: slide.tableHeaders, rows: slide.tableRows };
  return table.rows?.length ? { headers: asList(table.headers), rows: tableRows(table), caption: table.caption } : null;
}

/* Type size follows what is printed: \mathrm{Attention} counts as nine letters, not eighteen. */
function equationSize(tex: string) {
  const printed = tex.replace(/\\(?:mathrm|mathbf|mathcal|mathbb|mathit|text|textbf|operatorname|left|right|d?frac|sqrt|[,;:!])(?![a-zA-Z])/g, "").replace(/\\[a-zA-Z]+/g, "x").replace(/[\s{}$^_\\]/g, "").length;
  return printed > 90 ? " equation-tight" : printed > 46 ? " equation-compact" : "";
}

/* Percent tracks plus the gap would overrun the slide; they are read as shares of the free space. Quoted area names are kept.
   A template with fewer rows than the full-width blocks on top (`lead`) plus one gets auto rows in front, so its last row stays
   the content's. */
function gridTracks(template: string, lead: number) {
  const [rows, columns] = template.split("/");
  const count = /["(]/.test(rows) || columns === undefined ? Infinity : rows.trim().split(/\s+/).length;
  return `${"auto ".repeat(Math.max(0, lead + 1 - count))}${template}`.split(/("[^"]*")/).map((part, index) => (index % 2 ? part : part.replace(/(\d+(?:\.\d+)?)%/g, "minmax(0,$1fr)"))).join("");
}

function inlineStyle(css: BlockSlide["customCSS"]) {
  return Object.fromEntries(Object.entries(css ?? {}).map(([name, value]) => [name.startsWith("--") ? name : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
}

function drawEquation(value: unknown, explanation: unknown, extra = "") {
  const source = equationSource(value);
  const className = `equation-block${equationSize(source)}${extra}`;
  return (
    <>
      {/^\s*<[a-z!]/i.test(source) ? <div className={className} dangerouslySetInnerHTML={{ __html: source }} /> : <div className={className}>{rich(source)}</div>}
      {explanation ? <div className="equation-explain">{rich(explanation)}</div> : null}
    </>
  );
}

function drawCard(value: unknown, base: string, host: BlockHost, extra = "", big = false, step: Record<string, unknown> = {}) {
  const card = fields(value);
  return (
    <div key={base} className={`${host.classes.card} block-card${extra}`} {...step}>
      <div className="metric-label" {...host.bind(`${base}.label`, "Metric label")}>{rich(card.label)}</div>
      <div className={`${big ? "hero-number" : "metric-value"}${toneOf(card.delta)}`} {...host.bind(`${base}.value`, "Metric value")}>{rich(card.value)}</div>
      {card.detail ? <div className="metric-detail" {...host.bind(`${base}.detail`, "Metric detail")}>{rich(card.detail)}</div> : null}
    </div>
  );
}

function drawSide(value: unknown, label: unknown, base: string, side: "left" | "right", host: BlockHost, accent: boolean) {
  const items = asList(value);
  return (
    <div className="comparison-side">
      <div className={`comparison-label${accent ? " comparison-accent" : ""}`} {...host.bind(`${base}.${side}Label`, "Comparison label")}>{rich(label)}</div>
      {items.length > 1 ? <ul className="comparison-items">{items.map((item, index) => <li key={index}>{rich(item)}</li>)}</ul> : <div {...host.bind(`${base}.${side}`, "Comparison text")}>{rich(items[0])}</div>}
    </div>
  );
}

function drawBlock(block: BlockData, base: string, host: BlockHost): ReactNode {
  const { classes, bind } = host;
  const { content } = block;
  const field = !base.startsWith("contentBlocks.");
  const at = field ? base : `${base}.content`;
  /* A block appears as a whole. The items of a slide field are presenter steps of their own, as in every layout. */
  const step = (path: string) => (field ? host.build(path) : {});
  const emphasis = block.emphasis ? ` emphasis-${block.emphasis}` : "";
  const tone = toneOf(block.style);
  const c = fields(content);
  switch (block.type) {
    case "label":
      return <p className={`${classes.label}${tone && ` label${tone}`}`} {...bind(`${at}`, "Label")}>{rich(content)}</p>;
    case "heading":
      return <h2 className={`slide-title${emphasis}`} {...bind(`${at}`, "Title")}>{rich(content)}</h2>;
    case "hero-text":
      return <div className={`hero-text${emphasis}`} {...bind(`${at}`, "Headline")}>{rich(content)}</div>;
    case "bullets":
      return (
        <ul className={`bullet-list${emphasis}`}>
          {asList(content).map((item, index) => {
            const object = Boolean(item) && typeof item === "object";
            return (
              <li key={index} className={classes.bullet || undefined} {...step(`${at}.${index}`)}>
                <span className="bullet-dot" aria-hidden="true" />
                <span {...bind(`${at}.${index}${object ? ".text" : ""}`, `Bullet ${index + 1}`)}>{rich(bulletText(item))}</span>
              </li>
            );
          })}
        </ul>
      );
    case "figure":
      if (!c.src) return <div className={`figure-placeholder${emphasis}`} {...bind(`${at}.placeholder`, "Figure placeholder")}>{rich(c.placeholder || "Insert figure")}</div>;
      return (
        <figure className={`figure-frame${emphasis}`}>
          <div className="figure-media"><img src={String(c.src)} alt={String(c.alt || c.caption || "Paper figure")} /></div>
          {c.caption ? <figcaption className={classes.caption || undefined} {...bind(`${at}.caption`, "Figure caption")}>{rich(c.caption)}</figcaption> : null}
        </figure>
      );
    case "metric":
      return drawCard(content, `${at}`, host, emphasis, block.emphasis === "dramatic");
    case "metric-grid":
      return <div className={`metric-grid block-cards${emphasis}`}>{asList(content).map((item, index) => drawCard(item, `${at}.${index}`, host, "", false, step(`${at}.${index}`)))}</div>;
    case "table": {
      const rows = tableRows(c);
      const numeric = numericColumns(rows.map((row) => row.cells));
      return (
        <div className={`block-table${emphasis}`}>
          <table className={classes.table}>
            <thead><tr>{asList(c.headers).map((head, index) => <th key={index} scope="col" className={numeric[index] ? "num" : undefined} {...bind(`${at}.headers.${index}`, "Column header")}>{rich(head)}</th>)}</tr></thead>
            <tbody>
              {rows.map(({ cells, best, highlight }, row) => (
                <tr key={row} className={best ? "best" : highlight ? "highlight" : undefined} {...step(`${at}.rows.${row}`)}>
                  {cells.map((cell, index) => <td key={index} className={numeric[index] ? "num" : undefined} {...bind(`${at}.rows.${row}.cells.${index}`, `Row ${row + 1} cell ${index + 1}`)}>{rich(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {c.caption ? <div className="table-caption" {...bind(`${at}.caption`, "Table caption")}>{rich(c.caption)}</div> : null}
        </div>
      );
    }
    case "equation":
      return drawEquation(content, block.explanation, emphasis);
    case "callout":
      return <div className={`callout-box${tone}${emphasis}`} {...bind(`${at}`, "Callout")}>{rich(content)}</div>;
    case "quote":
      return (
        <blockquote className={`quote-block${emphasis}`}>
          <span {...bind(`${at}`, "Quote")}>{rich(content)}</span>
          {block.attribution ? <div className="quote-attr" {...bind(`${base}.attribution`, "Attribution")}>— {rich(block.attribution)}</div> : null}
        </blockquote>
      );
    case "comparison":
      return (
        <div className={`comparison-panel${emphasis}`}>
          {drawSide(c.left, c.leftLabel || "Ours", at, "left", host, c.accent !== "right")}
          {drawSide(c.right, c.rightLabel || "Baseline", at, "right", host, c.accent === "right")}
        </div>
      );
    case "timeline":
      return (
        <div className={`timeline-flow${emphasis}`}>
          {asList(content).flatMap((step, index) => [
            ...(index ? [<div key={`arrow-${index}`} className="timeline-arrow" aria-hidden="true">→</div>] : []),
            <div key={index} className="timeline-step" {...bind(`${at}.${index}`, `Step ${index + 1}`)}>{rich(step)}</div>,
          ])}
        </div>
      );
    case "spacer":
      return <div style={{ flex: block.size || 1 }} />;
    case "custom-html":
      return <div className="block-html" dangerouslySetInnerHTML={{ __html: String(content ?? "") }} />;
    default:
      return <p className={`${classes.text}${emphasis}`} {...bind(`${at}`, "Text")}>{rich(content)}</p>;
  }
}

/* Nothing a plan fills in is dropped: the fields a layout has no place for (all but the `drawn` ones) follow it as blocks. */
function extraFields(slide: FieldSlide, drawn: string[]): [string, BlockData][] {
  const table = tableOf(slide);
  const { comparisonLeft: left, comparisonRight: right, visual } = slide;
  const found: [string, BlockData | false | null | undefined | "" | 0][] = [
    ["metrics", slide.metrics?.length && { type: "metric-grid", content: slide.metrics }],
    ["table", table && { type: "table", content: table }],
    ["comparison", (left || right) && { type: "comparison", content: { leftLabel: left?.label, left: left?.items, rightLabel: right?.label, right: right?.items, accent: "right" } }],
    ["timeline", slide.timelineSteps?.length && { type: "timeline", content: slide.timelineSteps }],
    ["equation", slide.equation && { type: "equation", content: slide.equation, explanation: slide.equationExplain }],
    ["visual", visual?.src && { type: "figure", content: { src: visual.src, alt: visual.alt, caption: visual.caption || slide.figureLabel } }],
    ["bullets", slide.bullets?.length && { type: "bullets", content: slide.bullets }],
    ["callout", slide.callout && { type: "callout", content: slide.callout, style: slide.calloutStyle }],
  ];
  return found.filter((entry): entry is [string, BlockData] => Boolean(entry[1]) && !drawn.includes(entry[0]));
}
/* The presenter steps those fields offer: one per bullet, card, and table row, and one for each of the others. */
function fieldTargets(slide: FieldSlide) {
  return extraFields(slide, []).flatMap(([name, block]) =>
    name === "bullets" || name === "metrics" ? asList(block.content).map((_, index) => `${name}.${index}`) : name === "table" ? asList(fields(block.content).rows).map((_, index) => `table.rows.${index}`) : [name],
  );
}
function ExtraBlocks({ slide, host, drawn }: { slide: FieldSlide; host: BlockHost; drawn: string[] }) {
  const extras = extraFields(slide, drawn);
  if (!extras.length) return null;
  return (
    <div className="block-extras" data-figure={extras.some(([name]) => name === "visual") || undefined}>
      {extras.map(([name, block]) => (
        <div key={name} className="build-block" {...(["metrics", "table", "bullets"].includes(name) ? {} : host.build(name))}>
          {drawBlock(block, name, host)}
        </div>
      ))}
    </div>
  );
}

/* A slide made of blocks. `atmosphere` and customCSS reach the edges of the stage, as they do in the HTML deck. */
function ContentBlocks({ slide, host, atmosphere }: { slide: BlockSlide; host: BlockHost; atmosphere?: string }) {
  const placeOf = (block?: BlockData) => {
    const asked = ["left", "right", "full", "center"].includes(block?.placement ?? "") ? block?.placement : undefined;
    return asked ?? (slide.gridTemplate && ["label", "heading"].includes(block?.type ?? "") ? "full" : undefined);
  };
  const narrow = (slide.contentBlocks ?? []).findIndex((block) => !["full", "center"].includes(placeOf(block) ?? ""));
  const grid: CSSProperties = slide.gridTemplate ? { display: "grid", gridTemplate: gridTracks(slide.gridTemplate, Math.max(0, narrow)), gap: 24 } : {};
  const bleed = atmosphere ? ` block-bleed atmosphere-${atmosphere}` : slide.customCSS ? " block-bleed" : "";
  return (
    <div className={`${host.classes.root} block-layout${bleed}`} data-slide-layout="blocks" style={{ ...grid, ...inlineStyle(slide.customCSS) }}>
      {slide.contentBlocks?.map((block, index) => {
        if (!block || typeof block !== "object") return null;
        const target = `contentBlocks.${index}`;
        const scene = block.type === "scene" || block.type === "chart";
        return (
          <div key={index} className="build-block" data-place={placeOf(block)} {...(scene ? {} : host.build(target))}>
            {scene ? host.scene(index) : drawBlock(block, target, host)}
          </div>
        );
      })}
    </div>
  );
}
/* ── content blocks: end ── */

const Motion = (() => {
  /* This component's markup (SlideRenderer below). */
  const SEL = {
    targets: ".slide-label,.slide-title,.hero-text,.slide-body,.bullet-item,.quote-block,.callout-box,.limitation-panel,.slide-hero-number,figure,.figure-placeholder,.equation-block,.equation-explain,.metric-card-anim,.comparison-grid>div,.comparison-side,.timeline-step-card,.timeline-step,.timeline-arrow,.result-table-base tr,.table-caption",
    owners: ".metric-card-anim,figure,.figure-placeholder,.equation-block,.comparison-grid>div,.comparison-side,.timeline-step-card,.timeline-step,.quote-block,.callout-box",
    kicker: ".slide-label",
    hero: ".slide-title-hero,.hero-text",
    title: ".slide-title",
    media: "figure,.figure-placeholder,.equation-block",
    group: ".metric-card-anim,.comparison-grid>div,.comparison-side,.timeline-step-card,.timeline-step,.timeline-arrow,.result-table-base tr,.slide-hero-number",
    emphasis: ".callout-box,.limitation-panel",
    bullet: ".bullet-item",
    data: ".metric-value,.hero-number,.slide-hero-number",
    best: "tr:has(.table-cell-best),tr.best,tr.highlight",
  };
  const KEYS = ["transition", "accent", ...Object.keys(MOTION_CHANNELS)] as (keyof MotionProfile)[];
  /* Spring curves as CSS linear() easings; zeta is the damping ratio (1 = no overshoot). Browsers without linear() get the closest bezier. */
  function spring(zeta: number, fallback: string) {
    if (typeof CSS === "undefined" || !CSS.supports?.("transition-timing-function", "linear(0,1)")) return fallback;
    const w = 6.6 / zeta;
    const wd = w * Math.sqrt(1 - zeta * zeta);
    const at = (t: number) => 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
    return `linear(${Array.from({ length: 33 }, (_, i) => (i === 32 ? 1 : +at(i / 32).toFixed(4))).join(",")})`;
  }
  /* Motion discipline tokens (ms): one vocabulary across all three engines. Item/line staggers stay in 50-80ms; transitions overlap 200-500ms with no empty frame; a result holds 600-1000ms before the next move; exits take at least 400ms and a move across more than half the stage at least 600ms. See references/motion-graphics.md. */
  const MOTION_TOKENS = { staggerItem: 65, staggerLine: 80, overlap: 320, nearStill: 400, holdResult: 800, holdReadBase: 500, exitMin: 400, travelMin: 600, springZeta: 0.82, popZeta: 0.6 };
  const EASE = { out: "cubic-bezier(.22,1,.36,1)", expo: "cubic-bezier(.16,1,.3,1)", inOut: "cubic-bezier(.65,0,.35,1)", in: "cubic-bezier(.55,0,1,.45)", soft: "cubic-bezier(.33,1,.68,1)", card: "cubic-bezier(.215,.61,.355,1)", spring: spring(0.82, "cubic-bezier(.22,1,.36,1)"), pop: spring(0.6, "cubic-bezier(.34,1.56,.64,1)") };
  const easeOf = (name?: string): string | undefined => (name ? (EASE as Record<string, string>)[name] : undefined);
  type PlayChannel = MotionChannel | "scene"; // a scene follows the media setting, but directs itself
  const GAPS: Record<PlayChannel, number> = { kicker: 70, title: 120, hero: 150, text: 110, media: 150, group: 95, emphasis: 110, data: 0, scene: 200 };
  const BLOCKERS = ".katex,img,svg,canvas,video,iframe,table,input,textarea,select,button,br";
  const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/; // Korean is set in words, as Latin is
  const CJK = /[\u2e80-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef\uac00-\ud7af]/;
  const CLOSE = /^[、。，．・：；？！ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ」』）】〉》〕｝〗〙〛’”…‥,.;:!?)\]}%％]$/;
  const OPEN = /^[「『（【〈《〔｛〖〘〚‘“(\[{]$/;
  const GLYPHS = { latin: "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=?", digit: "0123456789", cjk: "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン", other: "#%&*+=<>/|" };
  const NUMBER = /^(\D*?)([+\-−–]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\D*)$/;
  const GLITCH = "drop-shadow(5px 0 0 rgba(255,0,92,.75)) drop-shadow(-5px 0 0 rgba(0,224,255,.75))";
  type Job = { stop: () => void; done: boolean };
  type Ctx = { S: (ms: number) => number; accent: string };
  type Fx = (el: HTMLElement, t: number, ctx: Ctx) => number;
  type Token = { space: boolean; text: string };
  type Layers = { deck: HTMLElement; under: HTMLElement; over: HTMLElement };
  type TransitionCtx = Ctx & Layers & { ghost: HTMLElement; incoming: HTMLElement; dir: number; add: (anim: Animation | null) => void };
  const engine = { anims: new Set<Animation>(), jobs: new Set<Job>(), lastNavAt: -1e9 };
  let segmenter: Intl.Segmenter | null | undefined;
  let maskSupport: boolean | null = null;

  /* ── Configuration ── */
  function sanitize(src: unknown, withPreset = true): Partial<DeckMotion> {
    const out: Partial<DeckMotion> = {};
    if (!src || typeof src !== "object") return out;
    const value = src as Record<string, unknown>;
    if (withPreset && typeof value.preset === "string" && value.preset in MOTION_PRESETS) out.preset = value.preset as MotionPresetId;
    for (const key of KEYS) {
      const allowed: readonly string[] = key === "transition" || key === "accent" ? MOTION_TRANSITIONS : MOTION_CHANNELS[key as MotionChannel];
      if (typeof value[key] === "string" && allowed.includes(value[key] as string)) (out as Record<string, unknown>)[key] = value[key];
    }
    const speed = Number(value.speed);
    if (Number.isFinite(speed) && speed > 0) out.speed = Math.max(0.25, Math.min(4, speed));
    return out;
  }
  function normalize(next: unknown): DeckMotion {
    const clean = sanitize(typeof next === "string" ? { preset: next } : next);
    return { ...clean, preset: clean.preset ?? "editorial" };
  }
  function reduced() {
    return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  /* ?motion=<preset> previews or disables motion (e.g. ?motion=none for captures) without saving it. */
  function urlPreset(): MotionPresetId | null {
    try {
      const id = new URLSearchParams(window.location.search).get("motion");
      return id && id in MOTION_PRESETS ? (id as MotionPresetId) : null;
    } catch {
      return null;
    }
  }
  function isAccent(slides: Slide[], index: number) {
    const slide = slides[index];
    if (!slide) return false;
    if (typeof slide.accent === "boolean") return slide.accent;
    if (slide.layout === "cover" || slide.layout === "limitations" || slide.layout === "hero-stat") return true;
    if (["title", "main-result", "limitation", "takeaway", "headline result", "close"].includes(slide.pageRole ?? "")) return true;
    return Boolean(slide.appendix && index > 0 && !slides[index - 1]?.appendix);
  }
  function resolve(deck: DeckMotion, slides: Slide[], index: number, ignoreReduced = false): ResolvedMotion {
    if (!ignoreReduced && reduced()) return { ...MOTION_PRESETS.none, speed: 1, reduced: true };
    const accent = isAccent(slides, index);
    const forced = urlPreset();
    if (forced) {
      const preset = MOTION_PRESETS[forced];
      return { ...preset, transition: accent ? preset.accent : preset.transition, speed: 1 };
    }
    let profile: MotionProfile & { speed?: number } = { ...(MOTION_PRESETS[deck.preset] ?? MOTION_PRESETS.editorial), ...sanitize(deck, false) };
    const own = slides[index]?.motion;
    if (typeof own === "string" && own in MOTION_PRESETS) profile = { ...MOTION_PRESETS[own as MotionPresetId], speed: profile.speed };
    else if (own && typeof own === "object") {
      const patch = sanitize(own);
      profile = { ...(patch.preset ? { ...MOTION_PRESETS[patch.preset], speed: profile.speed } : profile), ...patch };
    }
    const slideTransition = slides[index]?.transition ?? "";
    const transition = (MOTION_TRANSITIONS as readonly string[]).includes(slideTransition) ? (slideTransition as MotionTransition) : accent ? profile.accent : profile.transition;
    return { ...profile, transition, speed: profile.speed ?? 1 };
  }
  function context(profile: ResolvedMotion, scope: Element): Ctx {
    const speed = Math.max(0.25, Math.min(4, Number(profile.speed) || 1));
    return { S: (ms) => Math.max(0, ms) / speed, accent: getComputedStyle(scope).getPropertyValue("--accent").trim() || "#2563eb" };
  }

  /* ── Bookkeeping: every animation and timer job can be finished synchronously ── */
  function animate(el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
    if (!el || typeof (el as HTMLElement).animate !== "function") return null;
    const anim = (el as HTMLElement).animate(frames, { fill: "backwards", easing: EASE.out, ...opts });
    engine.anims.add(anim);
    const done = () => engine.anims.delete(anim);
    anim.finished.then(done, done);
    return anim;
  }
  function job(stop: () => void): Job {
    const entry = { stop, done: false };
    engine.jobs.add(entry);
    return entry;
  }
  function endJob(entry: Job) {
    if (entry.done) return;
    entry.done = true;
    engine.jobs.delete(entry);
    try {
      entry.stop();
    } catch {
      /* restoring must never break the deck */
    }
  }
  function waitFor(entry: Job, anims: (Animation | null)[]) {
    const list = anims.filter((anim): anim is Animation => Boolean(anim));
    if (!list.length) return endJob(entry);
    void Promise.all(list.map((anim) => anim.finished.catch(() => undefined))).then(() => endJob(entry));
  }
  function after(anims: (Animation | null)[], stop: () => void) {
    waitFor(job(stop), anims);
  }
  function trackSplit(split: { restore: () => void }, make: () => (Animation | null)[]) {
    const entry = job(split.restore);
    try {
      waitFor(entry, make());
    } catch {
      endJob(entry);
    }
  }
  /** Snap all running motion to its final frame and restore split text and layers. */
  function finish() {
    for (const anim of [...engine.anims]) {
      try {
        anim.finish();
      } catch {
        try {
          anim.cancel();
        } catch {
          /* already gone */
        }
      }
    }
    engine.anims.clear();
    for (const entry of [...engine.jobs]) endJob(entry);
  }
  if (typeof window !== "undefined") window.addEventListener("beforeprint", finish);

  /* ── Text splitting: units keep the static line breaks or the split is undone ── */
  function graphemes(text: string) {
    if (segmenter === undefined) segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
    return segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : Array.from(text);
  }
  function tokens(text: string): Token[] {
    const out: Token[] = [];
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        out.push({ space: true, text: part });
        continue;
      }
      const units: string[] = [];
      let latin = "";
      for (const g of graphemes(part)) {
        if (CJK.test(g) && !HANGUL.test(g)) {
          if (latin) units.push(latin);
          latin = "";
          units.push(g);
        } else latin += g;
      }
      if (latin) units.push(latin);
      let prefix = "";
      for (const unit of units) {
        const last = out[out.length - 1];
        if (OPEN.test(unit)) {
          prefix += unit;
          continue;
        }
        if (!prefix && CLOSE.test(unit) && last && !last.space) {
          last.text += unit;
          continue;
        }
        out.push({ space: false, text: prefix + unit });
        prefix = "";
      }
      if (prefix) out.push({ space: false, text: prefix });
    }
    return out;
  }
  /* Only a single React text node is split, so React's node references stay valid. */
  function soleText(el: HTMLElement): Text | null {
    if (!el.isConnected || el.childNodes.length !== 1 || el.firstChild?.nodeType !== Node.TEXT_NODE || el.querySelector(BLOCKERS)) return null;
    const text = el.textContent ?? "";
    return text.trim() && text.length <= 420 ? (el.firstChild as Text) : null;
  }
  function srOnly(text: string) {
    const sr = document.createElement("span");
    sr.className = "mo-sr";
    sr.textContent = text;
    return sr;
  }
  function lineIndices(tops: number[]) {
    let line = 0;
    let last: number | null = null;
    return tops.map((top) => {
      if (last !== null && Math.abs(top - last) > 3) line++;
      last = top;
      return line;
    });
  }
  function rangeTops(node: Text, list: Token[]) {
    const range = document.createRange();
    const tops: number[] = [];
    let offset = 0;
    for (const token of list) {
      if (!token.space) {
        range.setStart(node, offset);
        range.setEnd(node, offset + token.text.length);
        const rects = range.getClientRects();
        if (rects.length !== 1) return null;
        tops.push(rects[0].top);
      }
      offset += token.text.length;
    }
    return tops;
  }
  function splitText(el: HTMLElement, { chars = false, mask = false } = {}) {
    const node = soleText(el);
    if (!node) return null;
    const text = node.data;
    const list = tokens(text);
    const tops = rangeTops(node, list);
    if (!tops) return null;
    const height = el.offsetHeight;
    const width = el.offsetWidth;
    const rows = lineIndices(tops);
    const nodes: Node[] = [srOnly(text)];
    const units: HTMLElement[] = [];
    const words: HTMLElement[] = [];
    for (const token of list) {
      if (token.space) {
        nodes.push(document.createTextNode(token.text));
        continue;
      }
      const word = document.createElement("span");
      word.className = "mo-w";
      word.setAttribute("aria-hidden", "true");
      for (const part of chars ? graphemes(token.text) : [token.text]) {
        const unit = document.createElement("span");
        unit.className = "mo-c";
        unit.textContent = part;
        if (mask) {
          const holder = document.createElement("span");
          holder.className = "mo-m";
          holder.appendChild(unit);
          word.appendChild(holder);
        } else word.appendChild(unit);
        units.push(unit);
      }
      // Loose words would wrap by their own rules, so the lines of the plain text are kept.
      if (words.length && rows[words.length] !== rows[words.length - 1]) {
        const row = document.createElement("br");
        row.className = "mo-br";
        nodes.push(row);
      }
      nodes.push(word);
      words.push(word);
    }
    el.replaceChildren(...nodes);
    const restore = () => el.replaceChildren(node);
    const same =
      Math.abs(el.offsetHeight - height) <= 1 &&
      Math.abs(el.offsetWidth - width) <= 1 &&
      rows.join() === lineIndices(words.map((word) => word.getBoundingClientRect().top)).join();
    if (!same) {
      restore();
      return null;
    }
    return { units, restore };
  }
  function splitLines(el: HTMLElement, { mask = false } = {}) {
    const node = soleText(el);
    if (!node || getComputedStyle(el).display.startsWith("inline")) return null;
    const text = node.data;
    const height = el.offsetHeight;
    const width = el.offsetWidth;
    const restore = () => el.replaceChildren(node);
    const pieces: (Text | HTMLElement)[] = tokens(text).map((token) => {
      if (token.space) return document.createTextNode(token.text);
      const span = document.createElement("span");
      span.textContent = token.text;
      return span;
    });
    el.replaceChildren(...pieces);
    const groups: Node[][] = [];
    let top: number | null = null;
    for (const piece of pieces) {
      if (piece instanceof HTMLElement) {
        if (piece.getClientRects().length > 1) {
          restore();
          return null;
        }
        if (top === null || Math.abs(piece.offsetTop - top) > 2) {
          groups.push([]);
          top = piece.offsetTop;
        }
      }
      if (!groups.length) groups.push([]);
      groups[groups.length - 1].push(piece);
    }
    const lines: HTMLElement[] = [];
    const blocks = groups.map((group) => {
      const line = document.createElement("span");
      line.className = mask ? "mo-l mo-lm" : "mo-l";
      line.setAttribute("aria-hidden", "true");
      let inner = line;
      if (mask) {
        inner = document.createElement("span");
        inner.className = "mo-li";
        line.appendChild(inner);
      }
      inner.append(...group);
      lines.push(inner);
      return line;
    });
    el.replaceChildren(srOnly(text), ...blocks);
    if (Math.abs(el.offsetHeight - height) > 1 || Math.abs(el.offsetWidth - width) > 1) {
      restore();
      return null;
    }
    return { lines, blocks, restore };
  }

  /* ── Text effects: (element, start ms, context) -> end ms, all at 1x speed ── */
  const fxFadeUp = (el: HTMLElement, t: number, ctx: Ctx, distance = 18) => {
    animate(el, [{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: "none" }], { duration: ctx.S(640), delay: ctx.S(t), easing: EASE.out });
    return t + 640;
  };
  const fxSoft: Fx = (el, t, ctx) => {
    const split = splitLines(el);
    const lines = split ? split.lines : [el];
    const make = () => lines.map((line, i) => animate(line, [{ opacity: 0, transform: "translateY(10px)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }], { duration: ctx.S(900), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.out }));
    if (split) trackSplit(split, make);
    else make();
    return t + (lines.length - 1) * MOTION_TOKENS.staggerLine + 900;
  };
  const fxRise: Fx = (el, t, ctx) => {
    const split = splitText(el, { mask: true });
    if (!split) return fxFadeUp(el, t, ctx);
    const n = split.units.length;
    const step = Math.min(42, 420 / Math.max(1, n - 1));
    trackSplit(split, () => split.units.map((unit, i) => animate(unit, [{ transform: "translateY(122%)" }, { transform: "none" }], { duration: ctx.S(780), delay: ctx.S(t + i * step), easing: EASE.expo })));
    return t + (n - 1) * step + 780;
  };
  const fxBlur: Fx = (el, t, ctx) => {
    const short = (el.textContent ?? "").length <= 60;
    const split = splitText(el, { chars: short });
    if (!split) return fxSoft(el, t, ctx);
    const n = split.units.length;
    const step = Math.min(short ? 28 : 46, (short ? 520 : 620) / Math.max(1, n - 1));
    trackSplit(split, () =>
      split.units.map((unit, i) =>
        animate(unit, [{ opacity: 0, filter: "blur(10px)", transform: "translateY(.25em) scale(1.15)" }, { opacity: 1, filter: "blur(0px)", transform: "none" }], { duration: ctx.S(720), delay: ctx.S(t + i * step), easing: EASE.out }),
      ),
    );
    return t + (n - 1) * step + 720;
  };
  const fxSpread: Fx = (el, t, ctx) => {
    const split = (el.textContent ?? "").length <= 90 ? splitText(el, { chars: true }) : null;
    if (!split) return fxSoft(el, t, ctx);
    const rows: { top: number; min: number; max: number; units: HTMLElement[] }[] = [];
    for (const unit of split.units) {
      const top = unit.offsetTop;
      const left = unit.offsetLeft;
      let row = rows.find((candidate) => Math.abs(candidate.top - top) <= 4);
      if (!row) rows.push((row = { top, min: left, max: left + unit.offsetWidth, units: [] }));
      row.min = Math.min(row.min, left);
      row.max = Math.max(row.max, left + unit.offsetWidth);
      row.units.push(unit);
    }
    trackSplit(split, () =>
      rows.flatMap((row, r) => {
        const center = (row.min + row.max) / 2;
        const half = Math.max(1, (row.max - row.min) / 2);
        return row.units.map((unit) => {
          const off = unit.offsetLeft + unit.offsetWidth / 2 - center;
          const delay = t + r * 90 + (Math.abs(off) / half) * 190;
          return animate(unit, [{ opacity: 0, filter: "blur(5px)", transform: `translateX(${(-off * 0.16).toFixed(1)}px)` }, { opacity: 1, filter: "blur(0px)", offset: 0.6 }, { opacity: 1, filter: "blur(0px)", transform: "none" }], { duration: ctx.S(1050), delay: ctx.S(delay), easing: EASE.out });
        });
      }),
    );
    return t + (rows.length - 1) * 90 + 1240;
  };
  const fxMerge: Fx = (el, t, ctx) => {
    const split = splitLines(el);
    if (!split) return fxFadeUp(el, t, ctx);
    trackSplit(split, () =>
      split.blocks.flatMap((line, i) => {
        line.classList.add("mo-merge");
        const top = document.createElement("span");
        top.className = "mo-half mo-top";
        top.append(...Array.from(line.childNodes));
        const bottom = top.cloneNode(true) as HTMLElement;
        bottom.className = "mo-half mo-bottom";
        line.append(top, bottom);
        const timing = { duration: ctx.S(880), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.expo };
        return [
          animate(top, [{ opacity: 0, transform: "translateX(-26%)" }, { opacity: 1, transform: "none" }], timing),
          animate(bottom, [{ opacity: 0, transform: "translateX(26%)" }, { opacity: 1, transform: "none" }], timing),
        ];
      }),
    );
    return t + (split.blocks.length - 1) * MOTION_TOKENS.staggerLine + 880;
  };
  const glyph = (ch: string) => {
    const pool = /\d/.test(ch) ? GLYPHS.digit : /[A-Za-z]/.test(ch) ? GLYPHS.latin : CJK.test(ch) ? GLYPHS.cjk : GLYPHS.other;
    return pool[Math.floor(Math.random() * pool.length)];
  };
  const fxScramble: Fx = (el, t, ctx) => {
    const split = (el.textContent ?? "").length <= 64 ? splitText(el, { chars: true }) : null;
    if (!split) return fxBlur(el, t, ctx);
    const chars = split.units.filter((unit) => unit.textContent?.trim());
    chars.forEach((unit) => {
      unit.dataset.g = glyph(unit.textContent ?? "");
      unit.classList.add("mo-scr");
    });
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: ctx.S(160), delay: ctx.S(t), easing: "linear" });
    const start = performance.now() + ctx.S(t);
    const total = ctx.S(820);
    let timer = 0;
    const entry = job(() => {
      window.clearTimeout(timer);
      split.restore();
    });
    const tick = () => {
      const p = (performance.now() - start) / total;
      if (p >= 0) {
        chars.forEach((unit, i) => {
          if (!unit.classList.contains("mo-scr")) return;
          if (p >= 0.25 + (0.75 * i) / Math.max(1, chars.length - 1)) unit.classList.remove("mo-scr");
          else if (Math.random() < 0.55) unit.dataset.g = glyph(unit.textContent ?? "");
        });
      }
      if (p < 1) timer = window.setTimeout(tick, 45);
      else endJob(entry);
    };
    tick();
    return t + 820;
  };
  const fxTypewriter: Fx = (el, t, ctx) => {
    const split = (el.textContent ?? "").length <= 160 ? splitText(el, { chars: true }) : null;
    if (!split) return fxSoft(el, t, ctx);
    const n = split.units.length;
    const step = Math.max(10, Math.min(34, 1100 / Math.max(1, n)));
    const on = `2px 0 0 0 ${ctx.accent}`;
    const off = "0 0 0 0 transparent";
    const blink: Keyframe[] = [{ boxShadow: on }, { boxShadow: on, offset: 0.3 }, { boxShadow: off, offset: 0.31 }, { boxShadow: off, offset: 0.6 }, { boxShadow: on, offset: 0.61 }, { boxShadow: on, offset: 0.9 }, { boxShadow: off, offset: 0.91 }, { boxShadow: off }];
    trackSplit(split, () =>
      split.units.flatMap((unit, i) => {
        const at = ctx.S(t + i * step);
        const last = i === n - 1;
        return [
          animate(unit, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: at, easing: "steps(1,end)" }),
          animate(unit, last ? blink : [{ boxShadow: on }, { boxShadow: on }], { duration: ctx.S(last ? 900 : step), delay: at, easing: "linear", fill: "none" }),
        ];
      }),
    );
    return t + n * step + 300;
  };
  const fxLines: Fx = (el, t, ctx) => {
    const split = splitLines(el, { mask: true });
    if (!split) return fxFadeUp(el, t, ctx);
    trackSplit(split, () => split.lines.map((line, i) => animate(line, [{ transform: "translateY(118%) rotate(2.5deg)" }, { transform: "none" }], { duration: ctx.S(820), delay: ctx.S(t + i * MOTION_TOKENS.staggerLine), easing: EASE.expo })));
    return t + (split.lines.length - 1) * MOTION_TOKENS.staggerLine + 820;
  };
  const TEXT_FX: Record<string, Fx> = { "fade-up": fxFadeUp, rise: fxRise, blur: fxBlur, spread: fxSpread, merge: fxMerge, scramble: fxScramble, typewriter: fxTypewriter, lines: fxLines, soft: fxSoft };

  /* ── Figure, card, number, and panel effects ── */
  const fxClip: Fx = (el, t, ctx) => {
    const across = el.matches(".equation-block");
    const media = el.querySelector("img,svg");
    animate(el, [{ clipPath: across ? "inset(0% 100% 0% 0%)" : "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)" }], { duration: ctx.S(980), delay: ctx.S(t), easing: "cubic-bezier(.7,0,.2,1)" });
    if (media) animate(media, [{ transform: "scale(1.18)" }, { transform: "none" }], { duration: ctx.S(1300), delay: ctx.S(t), easing: EASE.out });
    return t + 1300;
  };
  function maskReady() {
    if (maskSupport !== null) return maskSupport;
    maskSupport = false;
    try {
      const supported = CSS.supports("mask-image", "linear-gradient(#000,transparent)") || CSS.supports("-webkit-mask-image", "linear-gradient(#000,transparent)");
      if (supported && "registerProperty" in CSS) {
        CSS.registerProperty({ name: "--mo-p", syntax: "<percentage>", inherits: false, initialValue: "130%" });
        maskSupport = true;
      }
    } catch (error) {
      maskSupport = error instanceof DOMException && error.name === "InvalidModificationError";
    }
    return maskSupport;
  }
  const fxMask: Fx = (el, t, ctx) => {
    if (!maskReady()) return fxClip(el, t, ctx);
    const media = el.querySelector("img,svg");
    el.classList.add("mo-masking");
    waitFor(job(() => el.classList.remove("mo-masking")), [
      animate(el, [{ "--mo-p": "0%" } as Keyframe, { "--mo-p": "130%" } as Keyframe], { duration: ctx.S(1150), delay: ctx.S(t), easing: EASE.inOut }),
      media && animate(media, [{ transform: "translateX(-10px) scale(1.08)" }, { transform: "none" }], { duration: ctx.S(1400), delay: ctx.S(t), easing: EASE.out }),
    ]);
    return t + 1400;
  };
  const fxZoom: Fx = (el, t, ctx) => {
    animate(el, [{ opacity: 0, transform: "scale(1.06)", filter: "blur(8px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }], { duration: ctx.S(900), delay: ctx.S(t), easing: EASE.out });
    return t + 900;
  };
  /* ── Figures that draw themselves ──
     draw reads the figure and picks the motion its content calls for: an SVG figure traces its strokes, grows its bars, and
     pops its boxes in the order they were authored; a bitmap assembles panel by panel along its own white gutters. React keeps
     its <img>: the drawing plays in nodes laid over it, and the untouched original is what stays. */
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SVG_SKIP = "defs,clipPath,mask,marker,symbol,pattern,linearGradient,radialGradient,filter,title,desc,metadata,style";
  const SVG_SHAPES = "path,line,polyline,polygon,rect,circle,ellipse";
  /* Hides el until t, then measures and runs: images have decoded by then, and nothing is measured that may not play. */
  function defer(el: HTMLElement, t: number, ctx: Ctx, run: () => void) {
    let timer = 0;
    el.classList.add("mo-wait");
    const entry = job(() => {
      window.clearTimeout(timer);
      el.classList.remove("mo-wait");
    });
    const img = el.querySelector("img");
    const deadline = performance.now() + ctx.S(t) + 500;
    const tick = () => {
      if (img && !img.complete && performance.now() < deadline) {
        timer = window.setTimeout(tick, 30);
        return;
      }
      endJob(entry);
      if (!el.isConnected) return;
      try {
        run();
      } catch {
        /* a failed drawing leaves the figure static */
      }
    };
    timer = window.setTimeout(tick, ctx.S(t));
  }
  /* Equations are written left to right: glyphs arrive in the accent color and dry to the text color, bars and roots are drawn. */
  const fxWrite: Fx = (el, t, ctx) => {
    const math = el.querySelector(".katex-html");
    fxFadeUp(el, t, ctx, 12);
    if (!math) return t + 640;
    const terms: { node: Element; rule: boolean; x: number; y: number }[] = [];
    math.querySelectorAll("*").forEach((node) => {
      const rule = node.matches(".frac-line,.overline-line,.underline-line,svg");
      if (!rule && (node.children.length || !node.textContent?.trim() || node.closest("svg"))) return;
      const target = node.localName === "svg" ? node.parentElement : node;
      if (!target) return;
      const box = target.getBoundingClientRect();
      terms.push({ node: target, rule, x: box.left + (rule ? 0 : box.width / 2), y: box.top });
    });
    if (!terms.length || terms.length > 260) return t + 640;
    terms.sort((a, b) => (Math.abs(a.x - b.x) > 2 ? a.x - b.x : a.y - b.y));
    const span = Math.min(1300, terms.length * 48);
    terms.forEach(({ node, rule }, i) => {
      const delay = ctx.S(t + 160 + span * (terms.length > 1 ? i / (terms.length - 1) : 0));
      if (rule) animate(node, [{ clipPath: "inset(-10% 100% -10% 0%)" }, { clipPath: "inset(-10% 0% -10% 0%)" }], { duration: ctx.S(520), delay, easing: EASE.out });
      else animate(node, [{ opacity: 0, color: ctx.accent }, { opacity: 1, color: ctx.accent, offset: 0.35 }, { opacity: 1, color: getComputedStyle(node).color }], { duration: ctx.S(620), delay, easing: "ease-out" });
    });
    return t + 160 + span + 620;
  };
  const fxDraw: Fx = (el, t, ctx) => {
    if (!el.querySelector("img")) return fxMask(el, t, ctx);
    defer(el, t, ctx, () => {
      const img = el.querySelector("img");
      const caption = el.querySelector("figcaption");
      if (!img) return;
      animate(el, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(560), easing: EASE.out });
      const end = drawVectorImage(img, 120, ctx) || assembleImage(img, 100, ctx) || revealImage(img, 60, ctx);
      if (caption) animate(caption, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(Math.max(260, end - 420)), easing: EASE.out });
    });
    return t + 1500;
  };
  function revealImage(img: HTMLElement, t: number, ctx: Ctx) {
    animate(img, [{ clipPath: "inset(0% 100% 0% 0%)", transform: "scale(1.05)" }, { clipPath: "inset(0% 0% 0% 0%)", transform: "none" }], { duration: ctx.S(1050), delay: ctx.S(t), easing: EASE.inOut });
    return t + 1050;
  }
  function parseSvg(source: string): SVGSVGElement | null {
    const text = source.replace(/<svg\b(?![^>]*\sxmlns=)/i, `<svg xmlns="${SVG_NS}"`);
    const parser = new DOMParser();
    let svg: Element | null = parser.parseFromString(text, "image/svg+xml").documentElement;
    if (!svg || svg.localName !== "svg" || svg.querySelector("parsererror")) svg = parser.parseFromString(text, "text/html").querySelector("svg");
    if (!svg) return null;
    svg.querySelectorAll("script,foreignObject,iframe,animate,animateTransform,animateMotion,set").forEach((node) => node.remove());
    for (const node of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
      for (const attr of Array.from(node.attributes)) {
        if (/^on/i.test(attr.name) || (/^(?:xlink:)?href$/i.test(attr.name) && !/^(?:#|data:image\/)/i.test(attr.value.trim()))) node.removeAttribute(attr.name);
      }
    }
    svg.querySelectorAll("style").forEach((node) => {
      node.textContent = (node.textContent ?? "").replace(/@import[^;]*;?/gi, "").replace(/url\(\s*['"]?(?!#|data:)[^)]*\)/gi, "none");
    });
    if (!svg.getAttribute("viewBox")) {
      const w = parseFloat(svg.getAttribute("width") ?? "");
      const h = parseFloat(svg.getAttribute("height") ?? "");
      if (w && h) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    return document.importNode(svg, true) as unknown as SVGSVGElement;
  }
  /* A sanitized copy of the SVG plays in a shadow root exactly over the <img>, then dissolves into it. */
  function drawVectorImage(img: HTMLImageElement, t: number, ctx: Ctx) {
    const src = img.getAttribute("src") ?? "";
    const head = /^data:image\/svg\+xml([^,]*),/i.exec(src);
    const parent = img.parentElement;
    if (!head || !img.offsetWidth || !parent) return 0;
    let text = "";
    try {
      const body = src.slice(head[0].length);
      text = /;base64/i.test(head[1]) ? new TextDecoder().decode(Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0))) : decodeURIComponent(body);
    } catch {
      return 0;
    }
    const svg = parseSvg(text);
    if (!svg) return 0;
    const host = document.createElement("div");
    host.className = "mo-vector";
    host.setAttribute("aria-hidden", "true");
    parent.classList.add("mo-host");
    Object.assign(host.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, background: getComputedStyle(img).backgroundColor });
    host.attachShadow({ mode: "open" }).appendChild(svg);
    parent.appendChild(host);
    const drop = () => {
      host.remove();
      parent.classList.remove("mo-host");
    };
    const end = drawVector(svg, t, ctx);
    if (!end) {
      drop();
      return 0;
    }
    const total = end + 200;
    after(
      [
        animate(img, [{ opacity: 0 }, { opacity: 0, offset: 1 - 200 / total }, { opacity: 1, offset: 1 - 100 / total }, { opacity: 1 }], { duration: ctx.S(total), easing: "linear" }),
        animate(host, [{ opacity: 1 }, { opacity: 1, offset: 1 - 100 / total }, { opacity: 0 }], { duration: ctx.S(total), easing: "linear", fill: "both" }),
      ],
      drop,
    );
    return end;
  }
  function svgBox(el: SVGGraphicsElement) {
    const b = el.getBBox();
    const m = el.getCTM() ?? { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  type VectorUnit = { el: SVGGraphicsElement; kind: string; x: number; y: number; w: number; h: number; order: number; at: number; end: number };
  /* Classifies every visible leaf from its geometry, then staggers the leaves in document order. Authors can override with
     data-motion="draw|pop|grow-up|grow-right|wipe|fade|none" and data-motion-order. Returns 0 when the figure is too dense.
     scope limits the drawing to one group: a scene draws itself group by group. */
  function drawVector(svg: SVGSVGElement, t: number, ctx: Ctx, scope: Element = svg) {
    const leaves: SVGGraphicsElement[] = [];
    const walk = (node: Element) => {
      for (const el of Array.from(node.children)) {
        if (el.matches(SVG_SKIP)) continue;
        if (/^(?:g|a|svg|switch)$/.test(el.localName) && el.children.length && !el.matches('[data-motion],[id^="text_"]')) walk(el);
        else if (el.localName !== "g" || el.children.length) leaves.push(el as SVGGraphicsElement);
      }
    };
    walk(scope);
    const frame = svg.getBoundingClientRect();
    const W = svg.clientWidth || frame.width;
    const H = svg.clientHeight || frame.height;
    if (!leaves.length || leaves.length > 420 || !W) return 0;
    const units: VectorUnit[] = leaves
      .map((el, i) => {
        const box = svgBox(el);
        const cs = getComputedStyle(el);
        const hint = el.getAttribute("data-motion");
        const filled = cs.fill !== "none" && Number(cs.fillOpacity) > 0 && !/^rgba\(.*, 0\)$/.test(cs.fill);
        const stroked = cs.stroke !== "none" && parseFloat(cs.strokeWidth) > 0;
        const area = box.w * box.h;
        let kind = "box";
        if (hint) kind = hint;
        else if (el.localName === "text" || /^text_/.test(el.id)) kind = "text";
        else if (el.localName === "image" || (el.localName === "use" && area > 0.2 * W * H)) kind = "fade";
        else if (area > 0.8 * W * H) kind = "base";
        else if (!filled && stroked) kind = "draw";
        else if (Math.max(box.w, box.h) < 0.035 * W) kind = "dot";
        return { el, kind, ...box, order: Number(el.getAttribute("data-motion-order") ?? i), at: t, end: 0 };
      })
      .filter((unit) => unit.kind !== "none")
      .sort((a, b) => a.order - b.order);
    if (!units.length) return 0;
    /* Boxes that share a baseline and a thickness but differ in length are bars, so they grow from that baseline. */
    const boxes = units.filter((unit) => unit.kind === "box");
    const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
    const varies = (list: VectorUnit[], key: "w" | "h") => {
      const sizes = list.map((unit) => unit[key]);
      return list.length > 1 && Math.max(...sizes) - Math.min(...sizes) > 0.05 * Math.max(...sizes);
    };
    for (const u of boxes) {
      const column = boxes.filter((o) => near(o.y + o.h, u.y + u.h, 1.5) && near(o.w, u.w, Math.max(1.5, u.w * 0.12)));
      const row = boxes.filter((o) => near(o.x, u.x, 1.5) && near(o.h, u.h, Math.max(1.5, u.h * 0.12)));
      if (varies(column, "h")) u.kind = "grow-up";
      else if (varies(row, "w")) u.kind = "grow-right";
    }
    const paced = units.filter((unit) => unit.kind !== "base");
    const span = Math.max(240, Math.min(900, paced.length * 46));
    let previous: VectorUnit | null = null;
    for (const u of units) {
      if (u.kind !== "base") {
        u.at = t + span * (paced.length > 1 ? paced.indexOf(u) / (paced.length - 1) : 0);
        if (u.kind === "text") {
          const cx = u.x + u.w / 2;
          const cy = u.y + u.h / 2;
          const home = boxes.filter((b) => cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
          if (home && home.end) u.at = Math.max(u.at, home.at + 90);
        }
        /* An arrowhead lands when its line reaches it. */
        if (u.kind === "dot" && previous?.kind === "draw") u.at = Math.max(u.at, previous.end - 140);
      }
      u.end = u.at + vectorEnter(svgHost(u.el), u.kind, u.at, ctx);
      previous = u;
    }
    return Math.max(...units.map((unit) => unit.end));
  }
  /* Scale and translate use the individual CSS properties, which compose with a transform attribute only from outside it. */
  function svgHost(el: SVGGraphicsElement): SVGGraphicsElement {
    if (!el.hasAttribute("transform")) return el;
    const wrap = document.createElementNS(SVG_NS, "g");
    el.replaceWith(wrap);
    wrap.appendChild(el);
    return wrap;
  }
  /* One SVG entrance: shared by self-drawing figures, scenes, and charts. Returns its duration at 1x speed. */
  function vectorEnter(el: SVGGraphicsElement, kind: string, at: number, ctx: Ctx, options: EnterOptions = {}): number {
    const shown = getComputedStyle(el).opacity;
    const boxed = !/^(?:draw|fade|base|wipe)$/.test(kind);
    const go = (frames: Keyframe[], ms: number, easing: string) => {
      const duration = options.dur || ms;
      animate(el, boxed ? frames.map((frame) => ({ transformBox: "fill-box", transformOrigin: "50% 50%", ...frame })) : frames, { duration: ctx.S(duration), delay: ctx.S(at), easing: easeOf(options.ease) ?? easing });
      return duration;
    };
    switch (kind) {
      case "base":
        return go([{ opacity: 0 }, { opacity: shown }], 320, "ease-out");
      case "text":
      case "rise":
        return go([{ opacity: 0, translate: "0 12px" }, { opacity: shown, translate: "0 0" }], 480, EASE.out);
      case "dot":
        return go([{ opacity: 0, scale: "0" }, { opacity: shown, offset: 0.3 }, { opacity: shown, scale: "1" }], 460, EASE.pop);
      case "box":
      case "pop":
        return go([{ opacity: 0, scale: ".72" }, { opacity: shown, offset: 0.35 }, { opacity: shown, scale: "1" }], 660, EASE.pop);
      case "grow-up":
        return go([{ scale: "1 0", transformOrigin: "50% 100%" }, { scale: "1 1", transformOrigin: "50% 100%" }], 900, EASE.expo);
      case "grow-down":
        return go([{ scale: "1 0", transformOrigin: "50% 0%" }, { scale: "1 1", transformOrigin: "50% 0%" }], 900, EASE.expo);
      case "grow-right":
        return go([{ scale: "0 1", transformOrigin: "0% 50%" }, { scale: "1 1", transformOrigin: "0% 50%" }], 900, EASE.expo);
      case "grow-left":
        return go([{ scale: "0 1", transformOrigin: "100% 50%" }, { scale: "1 1", transformOrigin: "100% 50%" }], 900, EASE.expo);
      case "wipe":
        return go([{ clipPath: "inset(-20% 100% -20% -2%)" }, { clipPath: "inset(-20% -2% -20% -2%)" }], 700, EASE.inOut);
      case "draw": {
        const strokes = el instanceof SVGGeometryElement ? [el] : Array.from(el.querySelectorAll<SVGGeometryElement>(SVG_SHAPES));
        const longest = Math.max(0, ...strokes.map((line) => traceStroke(line, at, ctx, options)));
        el.querySelectorAll<SVGGraphicsElement>("text").forEach((node) => vectorEnter(node, "text", at + longest * 0.5, ctx));
        return longest || go([{ opacity: 0 }, { opacity: shown }], 420, "ease-out");
      }
      default:
        return go([{ opacity: 0 }, { opacity: shown }], 420, "ease-out");
    }
  }
  /* Traces one outline with a dash as long as the path; a fill, dash pattern, or arrow marker arrives with the end of the line. */
  function traceStroke(line: SVGGeometryElement, at: number, ctx: Ctx, options: EnterOptions = {}) {
    const cs = getComputedStyle(line);
    let length = 0;
    try {
      length = Number(line.getAttribute("pathLength")) || line.getTotalLength();
    } catch {
      /* nothing to trace */
    }
    const ms = options.dur || Math.max(320, Math.min(1100, 280 + length * 0.9 * Math.min(1.5, Math.abs(line.getCTM()?.a || 1))));
    const timing = { duration: ctx.S(ms), delay: ctx.S(at), easing: easeOf(options.ease) ?? EASE.inOut };
    if (!length || cs.stroke === "none" || cs.strokeDasharray !== "none" || cs.vectorEffect === "non-scaling-stroke") {
      animate(line, [{ opacity: 0 }, { opacity: cs.opacity }], { ...timing, easing: "ease-out" });
      return ms;
    }
    const pad = (parseFloat(cs.strokeWidth) || 1) * 2 + 2;
    const dash = `${length} ${length + pad * 2}`;
    animate(line, [{ strokeDasharray: dash, strokeDashoffset: length + pad }, { strokeDasharray: dash, strokeDashoffset: 0 }], timing);
    if (cs.fill !== "none" && Number(cs.fillOpacity) > 0) animate(line, [{ fillOpacity: 0 }, { fillOpacity: 0, offset: 0.5 }, { fillOpacity: cs.fillOpacity }], { ...timing, easing: "linear" });
    for (const key of ["markerStart", "markerEnd"] as const) {
      const lands = key === "markerEnd" ? 0.9 : 0.05;
      if (cs[key] && cs[key] !== "none") animate(line, [{ [key]: "none" }, { [key]: "none", offset: lands }, { [key]: cs[key], offset: lands + 0.001 }, { [key]: cs[key] }], { ...timing, easing: "linear" });
    }
    return ms;
  }
  /* Bitmap figures: a recursive X-Y cut (document layout analysis) finds the white gutters between panels. */
  type Panel = [number, number, number, number];
  const panelCache = new Map<string, Panel[]>();
  function imagePanels(img: HTMLImageElement): Panel[] {
    const src = img.currentSrc || img.src;
    const known = panelCache.get(src);
    if (known) return known;
    let cells: Panel[] = [];
    try {
      const w = Math.min(240, img.naturalWidth);
      const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const g = canvas.getContext("2d", { willReadFrequently: true });
      if (g) {
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        const px = g.getImageData(0, 0, w, h).data;
        const base = [0, 1, 2].map((c) => [0, w - 1, (h - 1) * w, h * w - 1].map((i) => px[i * 4 + c]).sort((a, b) => a - b)[2]);
        const ink = (x: number, y: number) => {
          const i = (y * w + x) * 4;
          return Math.abs(px[i] - base[0]) + Math.abs(px[i + 1] - base[1]) + Math.abs(px[i + 2] - base[2]) > 42;
        };
        /* Widest blank run strictly inside the cell, along one axis. */
        const gutter = (from: number, to: number, blank: (i: number) => boolean) => {
          let best = { size: 0, at: 0 };
          let start = -1;
          let seen = false;
          for (let i = from; i < to; i++) {
            if (blank(i)) {
              if (start < 0) start = i;
              continue;
            }
            if (seen && start >= 0 && i - start > best.size) best = { size: i - start, at: Math.round(start + (i - start) / 2) };
            seen = true;
            start = -1;
          }
          return best;
        };
        const clear = (from: number, to: number, hit: (i: number) => boolean) => {
          for (let i = from; i < to; i++) if (hit(i)) return false;
          return true;
        };
        const cut = (x0: number, y0: number, x1: number, y1: number, depth: number) => {
          const col = gutter(x0, x1, (x) => clear(y0, y1, (y) => ink(x, y)));
          const row = gutter(y0, y1, (y) => clear(x0, x1, (x) => ink(x, y)));
          const cs = col.size >= w * 0.018 ? col.size / w : 0;
          const rs = row.size >= h * 0.03 ? row.size / h : 0;
          if (depth >= 4 || (!cs && !rs) || cells.length > 12) cells.push([x0 / w, y0 / h, x1 / w, y1 / h]);
          else if (cs >= rs) {
            cut(x0, y0, col.at, y1, depth + 1);
            cut(col.at, y0, x1, y1, depth + 1);
          } else {
            cut(x0, y0, x1, row.at, depth + 1);
            cut(x0, row.at, x1, y1, depth + 1);
          }
        };
        cut(0, 0, w, h, 0);
      }
    } catch {
      cells = [];
    }
    if (cells.length > 14) cells = [];
    panelCache.set(src, cells);
    return cells;
  }
  function assembleImage(img: HTMLImageElement, t: number, ctx: Ctx) {
    const parent = img.parentElement;
    if (!parent || !img.naturalWidth || !img.offsetWidth) return 0;
    const cells = imagePanels(img);
    if (cells.length < 2) return 0;
    parent.classList.add("mo-host");
    const step = Math.min(150, 900 / cells.length);
    const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
    const fit = getComputedStyle(img).objectFit;
    const tiles: HTMLElement[] = [];
    const anims = cells.map(([x0, y0, x1, y1], i) => {
      const tile = document.createElement("img");
      tile.src = img.src;
      tile.alt = "";
      tile.className = "mo-tile";
      tile.dataset.fitBound = "1";
      tile.setAttribute("aria-hidden", "true");
      Object.assign(tile.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, objectFit: fit, clipPath: `inset(${pct(y0)} ${pct(1 - x1)} ${pct(1 - y1)} ${pct(x0)})`, transformOrigin: `${pct((x0 + x1) / 2)} ${pct((y0 + y1) / 2)}` });
      parent.appendChild(tile);
      tiles.push(tile);
      return animate(tile, [{ opacity: 0, transform: "translateY(20px) scale(.94)" }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], { duration: ctx.S(760), delay: ctx.S(t + i * step), easing: EASE.spring, fill: "both" });
    });
    const end = t + (cells.length - 1) * step + 760;
    anims.push(animate(img, [{ opacity: 0 }, { opacity: 0 }], { duration: ctx.S(end), easing: "linear" }));
    after(anims, () => {
      tiles.forEach((tile) => tile.remove());
      parent.classList.remove("mo-host");
    });
    return end;
  }
  const MEDIA_FX: Record<string, Fx> = { "fade-up": fxFadeUp, clip: fxClip, mask: fxMask, zoom: fxZoom, draw: fxDraw };
  /* Cards and table rows land on springs. The entrance also says what the group means: comparison sides arrive from
     their own side, pipeline steps hand over to the next one through the arrow, and the best row lights up last. */
  const fxCard: Fx = (el, t, ctx) => {
    if (el.matches(".timeline-arrow")) {
      animate(el, [{ opacity: 0, transform: "translateX(-14px) scaleX(.2)" }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: "none" }], { duration: ctx.S(420), delay: ctx.S(t), easing: EASE.expo });
      return t + 420;
    }
    if (el.matches(".timeline-step-card,.timeline-step")) {
      animate(el, [{ opacity: 0, transform: "translateX(-20px) scale(.9)" }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: "none" }], { duration: ctx.S(680), delay: ctx.S(t), easing: EASE.pop });
      animate(el, [{ boxShadow: `0 0 0 0 ${ctx.accent}` }, { boxShadow: `0 0 0 3px ${ctx.accent}`, offset: 0.3 }, { boxShadow: "0 0 0 3px transparent" }], { duration: ctx.S(760), delay: ctx.S(t + 60), easing: "ease-out", fill: "none" });
      return t + 820;
    }
    if (el.tagName === "TR") {
      animate(el, [{ opacity: 0, transform: "translateX(-22px)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(620), delay: ctx.S(t), easing: EASE.out });
      if (!el.matches(SEL.best)) return t + 620;
      Array.from(el.children).forEach((cell, i) =>
        animate(cell, [{ backgroundColor: "transparent", boxShadow: `inset 0 0 0 0 ${ctx.accent}` }, { boxShadow: `inset 0 -3px 0 0 ${ctx.accent}`, offset: 0.45 }, { backgroundColor: getComputedStyle(cell).backgroundColor, boxShadow: "inset 0 0 0 0 transparent" }], { duration: ctx.S(820), delay: ctx.S(t + 420 + i * 70), easing: EASE.soft }),
      );
      return t + 1240 + el.children.length * 70;
    }
    const from = el.matches(".comparison-grid>div,.comparison-side") ? `translateX(${el.previousElementSibling ? 52 : -52}px)` : "translateY(34px) scale(.94)";
    animate(el, [{ opacity: 0, transform: from }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: "none" }], { duration: ctx.S(860), delay: ctx.S(t), easing: EASE.spring });
    return t + 860;
  };
  /* Odometer digits: each digit column rolls to its value, so the figure shown at rest is the reported one, digit for digit. */
  const fxRoll: Fx = (el, t, ctx) => {
    const text = (el.textContent ?? "").trim();
    if (!/\d/.test(text) || text.length > 18) return fxRise(el, t, ctx);
    const split = splitText(el, { chars: true });
    if (!split) return fxCount(el, t, ctx);
    const digits = split.units.filter((unit) => /^\d$/.test(unit.textContent ?? ""));
    let end = t;
    trackSplit(split, () =>
      split.units.map((unit, i) => {
        const k = digits.indexOf(unit);
        if (k < 0) {
          end = Math.max(end, t + 900);
          return animate(unit, [{ opacity: 0, transform: "translateY(.35em)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(520), delay: ctx.S(t + 180 + i * 40), easing: EASE.out });
        }
        const digit = Number(unit.textContent);
        const turns = 5 + k * 3;
        const height = unit.offsetHeight;
        const reel = document.createElement("span");
        reel.className = "mo-reel";
        for (let n = turns; n >= 0; n--) {
          const cell = document.createElement("span");
          cell.textContent = String((digit - n + 100) % 10);
          cell.style.height = cell.style.lineHeight = `${height}px`;
          reel.appendChild(cell);
        }
        unit.classList.add("mo-roll");
        unit.appendChild(reel);
        const duration = 1000 + k * 160;
        end = Math.max(end, t + duration);
        return animate(reel, [{ transform: "none" }, { transform: `translateY(${-turns * height}px)` }], { duration: ctx.S(duration), delay: ctx.S(t), easing: EASE.expo, fill: "both" });
      }),
    );
    return end;
  };
  /* Counts on the existing text node so React keeps its reference. */
  const fxCount: Fx = (el, t, ctx) => {
    const node = soleText(el);
    const text = node?.data ?? "";
    const match = node && text.trim() === text ? text.match(NUMBER) : null;
    if (!node || !match || !/^(block|flex|grid|flow-root|list-item)$/.test(getComputedStyle(el).display)) return t;
    const [, prefix, sign, whole, fraction = "", suffix] = match;
    const target = Number(whole.replace(/,/g, "") + fraction);
    if (!Number.isFinite(target)) return t;
    const decimals = Math.max(0, fraction.length - 1);
    const format = (value: number) => {
      let s = value.toFixed(decimals);
      if (whole.includes(",")) {
        const [i, f] = s.split(".");
        s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? `.${f}` : "");
      }
      return prefix + sign + s + suffix;
    };
    const start = performance.now() + ctx.S(t + 60);
    const duration = ctx.S(1100);
    let frame = 0;
    node.data = format(0);
    const entry = job(() => {
      cancelAnimationFrame(frame);
      node.data = text;
    });
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / duration));
      node.data = format(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(step);
      else endJob(entry);
    };
    frame = requestAnimationFrame(step);
    return t + 1160;
  };
  const fxSweep: Fx = (el, t, ctx) => {
    const round = el.matches(".limitation-panel") ? "round 0 12px 12px 0" : "round 12px";
    animate(el, [{ clipPath: `inset(0% 100% 0% 0% ${round})` }, { clipPath: `inset(0% 0% 0% 0% ${round})` }], { duration: ctx.S(820), delay: ctx.S(t), easing: EASE.inOut });
    return t + 820;
  };

  /* Scenes and charts play on this engine: same bookkeeping, same SVG entrances, same ending on the static layout. The font is
     named here because this component's stylesheet is not on the page yet when the first scene is measured. */
  const scenes = createScenes<Ctx>({ animate, job, endJob, after, parseSvg, svgBox, drawVector, vectorEnter, graphemes, font: () => '"Avenir Next", "Segoe UI", "SF Pro Text", system-ui, -apple-system, sans-serif', ease: EASE, number: NUMBER, cjk: CJK, skip: SVG_SKIP, shapes: SVG_SHAPES });

  /* ── Choreography: reading-order stagger, compressed so long slides settle quickly ── */
  function channelOf(el: Element): PlayChannel {
    if (el.matches(".scene-frame")) return "scene";
    if (el.matches(SEL.kicker)) return "kicker";
    if (el.matches(SEL.hero)) return "hero";
    if (el.matches(SEL.title)) return "title";
    if (el.matches(SEL.media)) return "media";
    if (el.matches(SEL.group)) return "group";
    if (el.matches(SEL.emphasis)) return "emphasis";
    return "text";
  }
  function collectTargets(scope: Element) {
    return Array.from(scope.querySelectorAll<HTMLElement>(SEL.targets)).filter((el) => {
      if (el.closest('[data-build-state="pending"]')) return false;
      const owner = el.parentElement?.closest(SEL.owners);
      return !(owner && scope.contains(owner));
    });
  }
  function playTarget(el: HTMLElement, channel: PlayChannel, t: number, profile: ResolvedMotion, ctx: Ctx) {
    if (channel === "scene") return profile.media === "none" ? t : scenes.arrive(el, t, ctx);
    const effect = profile[channel];
    if (channel === "media") return MEDIA_FX[effect]?.(el, t, ctx) ?? t;
    if (channel === "group") {
      let end = effect === "stagger" ? fxCard(el, t, ctx) : effect === "fade-up" ? fxFadeUp(el, t, ctx, 12) : t;
      const fx = ({ count: fxCount, roll: fxRoll, scramble: fxScramble } as Record<string, Fx>)[profile.data];
      if (fx) {
        const values = [el, ...Array.from(el.querySelectorAll<HTMLElement>(SEL.data))].filter((node) => node.matches(SEL.data));
        values.forEach((value) => {
          end = Math.max(end, fx(value, t + (profile.data === "count" ? 0 : 80), ctx));
        });
      }
      return end;
    }
    if (channel === "emphasis") {
      let end = effect === "sweep" ? fxSweep(el, t, ctx) : t;
      const fx = el.matches(".callout-box") ? TEXT_FX[profile.text] : undefined;
      if (fx) end = Math.max(end, fx(el, t + (effect === "sweep" ? 160 : 0), ctx));
      return end;
    }
    const fx = TEXT_FX[effect];
    if (!fx) return t;
    if (el.matches(SEL.bullet)) {
      const dot = el.querySelector(".bullet-dot");
      const text = el.lastElementChild as HTMLElement | null;
      if (dot) animate(dot, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "none" }], { duration: ctx.S(620), delay: ctx.S(t), easing: EASE.pop });
      return text && text !== dot ? fx(text, t + 40, ctx) : t;
    }
    if (el.matches(".quote-block")) {
      const [quote, source] = Array.from(el.children) as HTMLElement[];
      if (source) fxFadeUp(source, t + 240, ctx, 10);
      return quote ? fx(quote, t, ctx) : fxFadeUp(el, t, ctx);
    }
    return fx(el, t, ctx);
  }
  function playEntrance(scope: Element, profile: ResolvedMotion, startAt = 0, targets?: HTMLElement[]) {
    const ctx = context(profile, scope);
    const plan: [HTMLElement, PlayChannel, number][] = [];
    let cursor = 0;
    for (const el of targets ?? collectTargets(scope)) {
      if (morphedWithin(el, scope)) continue;
      const channel = channelOf(el);
      plan.push([el, channel, cursor]);
      cursor += GAPS[channel] || 100;
    }
    const squeeze = cursor > 760 ? 760 / cursor : 1;
    for (const [el, channel, at] of plan) {
      try {
        playTarget(el, channel, startAt + at * squeeze, profile, ctx);
      } catch {
        /* a failed effect leaves the element static */
      }
    }
  }

  /* Morph ("magic move"): elements on both slides fly from the old box to the new one while the rest
     crossfades. Pairs, in order: data-morph ids (slide.morph maps build targets to ids), the same image,
     the same metric label, the same label, title, or equation text, then title to title. Styled clones fly
     in the over layer because slide columns clip their children. */
  const MORPH = { text: ".slide-label,.slide-title,.slide-title-hero", title: ".slide-title,.slide-title-hero", frame: "figure", metric: ".metric-card-anim", metricLabel: ".metric-label", eq: ".equation-block" };
  type Box = { x: number; y: number; w: number; h: number };
  type Flight = { a: HTMLElement; b: HTMLElement; boxA: Box; boxB: Box; inkA: Box; inkB: Box; sx: number; sy: number; same: boolean; cloneA: HTMLElement | null; cloneB: HTMLElement };
  const MORPH_STYLE = ["display", "flexDirection", "alignItems", "justifyContent", "gap", "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "color", "textAlign", "textTransform", "whiteSpace", "overflowWrap", "backgroundColor", "borderRadius", "boxShadow", "objectFit"] as const;
  const morphed = new WeakSet<Element>();
  function morphedWithin(el: Element, scope: Element) {
    for (let node: Element | null = el; node && node !== scope; node = node.parentElement) if (morphed.has(node)) return true;
    return false;
  }
  function morphKeys(scope: Element) {
    const keyed = new Map<string, HTMLElement>();
    const take = (key: string | false | undefined | null, el: HTMLElement) => {
      if (key && !keyed.has(key) && !el.closest('[data-build-state="pending"]')) keyed.set(key, el);
    };
    scope.querySelectorAll<HTMLElement>("[data-morph]").forEach((el) => take(`id:${el.dataset.morph}`, el));
    scope.querySelectorAll<HTMLElement>(MORPH.frame).forEach((el) => {
      const src = el.querySelector("img")?.getAttribute("src");
      take(src && `img:${src}`, el);
    });
    scope.querySelectorAll<HTMLElement>(MORPH.metric).forEach((el) => {
      const label = el.querySelector(MORPH.metricLabel)?.textContent?.trim();
      take(label && `metric:${label}`, el);
    });
    scope.querySelectorAll<HTMLElement>(`${MORPH.text},${MORPH.eq}`).forEach((el) => {
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      take(text && `${el.matches(MORPH.eq) ? "eq" : el.matches(MORPH.title) ? "title" : "text"}:${text}`, el);
    });
    return keyed;
  }
  function morphPairs(ghost: HTMLElement, incoming: HTMLElement, titles = true) {
    const from = morphKeys(ghost);
    const pairs: [HTMLElement, HTMLElement][] = [];
    const used = new Set<Element>();
    const free = (a: HTMLElement, b: HTMLElement) =>
      !used.has(a) && !used.has(b) && a.querySelectorAll("*").length <= 80 && !pairs.some(([x, y]) => x.contains(a) || a.contains(x) || y.contains(b) || b.contains(y));
    const pair = (a: HTMLElement | null | undefined, b: HTMLElement) => {
      if (a && free(a, b)) {
        pairs.push([a, b]);
        used.add(a);
        used.add(b);
      }
    };
    for (const [key, b] of morphKeys(incoming)) pair(from.get(key), b);
    const titleB = titles ? incoming.querySelector<HTMLElement>(MORPH.title) : null;
    if (titleB && !titleB.closest('[data-build-state="pending"]')) pair(ghost.querySelector<HTMLElement>(MORPH.title), titleB);
    return pairs;
  }
  function morphClone(el: HTMLElement, box: Box) {
    const clone = el.cloneNode(true) as HTMLElement;
    const copy = (src: Element, dst: Element) => {
      const from = getComputedStyle(src);
      const to = (dst as HTMLElement).style;
      for (const prop of MORPH_STYLE) to[prop] = from[prop];
    };
    copy(el, clone);
    const nodes = clone.querySelectorAll("*");
    el.querySelectorAll("*").forEach((node, i) => copy(node, nodes[i]));
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    clone.classList.add("mo-morph");
    Object.assign(clone.style, { position: "absolute", left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, margin: "0", boxSizing: "border-box", visibility: "visible", opacity: "1", pointerEvents: "none" });
    return clone;
  }
  /* Measures every pair before any clone or hidden element changes layout. */
  function morphFlights(c: TransitionCtx, pairs: [HTMLElement, HTMLElement][]): Flight[] {
    const deckRect = c.deck.getBoundingClientRect();
    const scale = deckRect.width / (c.deck.offsetWidth || 1) || 1;
    const local = (r: DOMRect): Box => ({ x: (r.left - deckRect.left) / scale - c.deck.clientLeft, y: (r.top - deckRect.top) / scale - c.deck.clientTop, w: r.width / scale || 1, h: r.height / scale || 1 });
    const ink = (el: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return r.width && r.height ? r : el.getBoundingClientRect();
    };
    return pairs.map(([a, b]) => {
      const text = a.matches(MORPH.text) && b.matches(MORPH.text);
      const boxA = local(a.getBoundingClientRect());
      const boxB = local(b.getBoundingClientRect());
      const inkA = text ? local(ink(a)) : boxA;
      const inkB = text ? local(ink(b)) : boxB;
      const ratio = text ? parseFloat(getComputedStyle(a).fontSize) / parseFloat(getComputedStyle(b).fontSize) || 1 : 0;
      const same = (a.textContent || "").trim() === (b.textContent || "").trim() && a.querySelector("img")?.getAttribute("src") === b.querySelector("img")?.getAttribute("src");
      return { a, b, boxA, boxB, inkA, inkB, sx: ratio || boxA.w / boxB.w, sy: ratio || boxA.h / boxB.h, same, cloneA: same ? null : morphClone(a, boxA), cloneB: morphClone(b, boxB) };
    });
  }
  /* ── Transitions: (context) -> ms when the incoming slide's entrance should begin ── */
  function piece(layer: HTMLElement, ghost: HTMLElement, clip: string) {
    const holder = document.createElement("div");
    holder.className = "motion-piece";
    holder.appendChild(ghost.cloneNode(true));
    holder.style.clipPath = clip;
    layer.appendChild(holder);
    return holder;
  }
  /* Styled clones carry each pair from the old box to the new one; the real target stays hidden until they land. */
  function flyMorph(c: TransitionCtx, pairs: [HTMLElement, HTMLElement][], ms: number) {
    if (!pairs.length) return;
    const duration = c.S(ms);
    const timing: KeyframeAnimationOptions = { duration, easing: "cubic-bezier(.6,0,.12,1)", fill: "both" };
    for (const f of morphFlights(c, pairs)) {
      f.cloneB.style.transformOrigin = `${f.inkB.x - f.boxB.x}px ${f.inkB.y - f.boxB.y}px`;
      const start = `translate(${f.inkA.x - f.inkB.x}px,${f.inkA.y - f.inkB.y}px) scale(${f.sx},${f.sy})`;
      f.a.style.visibility = "hidden";
      morphed.add(f.b);
      c.add(animate(f.b, [{ opacity: 0 }, { opacity: 0 }], { duration, easing: "linear" }));
      c.over.appendChild(f.cloneB);
      if (f.same || !f.cloneA) {
        c.add(animate(f.cloneB, [{ transform: start }, { transform: "none" }], timing));
        continue;
      }
      f.cloneA.style.transformOrigin = `${f.inkA.x - f.boxA.x}px ${f.inkA.y - f.boxA.y}px`;
      c.over.insertBefore(f.cloneA, f.cloneB);
      c.add(animate(f.cloneA, [{ transform: "none", opacity: 1 }, { transform: `translate(${f.inkB.x - f.inkA.x}px,${f.inkB.y - f.inkA.y}px) scale(${1 / f.sx},${1 / f.sy})`, opacity: 0 }], timing));
      c.add(animate(f.cloneB, [{ transform: start, opacity: 0 }, { transform: "none", opacity: 1 }], timing));
    }
  }
  const TRANSITION_FX: Record<string, (c: TransitionCtx) => number> = {
    fade(c) {
      c.over.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(460), easing: EASE.soft, fill: "forwards" }));
      return 60;
    },
    rise(c) {
      c.over.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-14 * c.dir}px)` }], { duration: c.S(360), easing: EASE.soft, fill: "forwards" }));
      c.add(animate(c.incoming, [{ opacity: 0, transform: `translateY(${20 * c.dir}px)` }, { opacity: 1, transform: "none" }], { duration: c.S(600), delay: c.S(80), easing: EASE.out }));
      return 120;
    },
    push(c) {
      const d = c.dir;
      c.under.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ transform: "none", filter: "brightness(1)" }, { transform: `translateX(${-26 * d}%)`, filter: "brightness(.86)" }], { duration: c.S(720), easing: EASE.inOut, fill: "forwards" }));
      c.add(animate(c.incoming, [{ transform: `translateX(${100 * d}%)`, boxShadow: `${-28 * d}px 0 56px rgba(15,23,42,.24)` }, { transform: "none", boxShadow: `${-28 * d}px 0 56px rgba(15,23,42,0)` }], { duration: c.S(720), easing: EASE.inOut }));
      return 300;
    },
    wipe(c) {
      const d = c.dir;
      const W = c.deck.clientWidth;
      const slant = W * 0.32;
      c.under.appendChild(c.ghost);
      c.add(
        animate(
          c.incoming,
          d > 0
            ? [{ clipPath: "polygon(0% 0%, 0% 0%, -32% 100%, -32% 100%)" }, { clipPath: "polygon(0% 0%, 132% 0%, 100% 100%, 0% 100%)" }]
            : [{ clipPath: "polygon(100% 0%, 100% 0%, 132% 100%, 132% 100%)" }, { clipPath: "polygon(100% 0%, -32% 0%, 0% 100%, 100% 100%)" }],
          { duration: c.S(780), easing: EASE.inOut },
        ),
      );
      const edge = document.createElement("div");
      edge.className = "mo-wipe-edge";
      c.over.appendChild(edge);
      const skew = ((Math.atan2(slant, c.deck.clientHeight) * 180) / Math.PI) * (d > 0 ? -1 : 1);
      const from = d > 0 ? -slant / 2 : W + slant / 2;
      const to = d > 0 ? W * 1.32 - slant / 2 : W - W * 1.32 + slant / 2;
      c.add(animate(edge, [{ transform: `translateX(${from}px) skewX(${skew}deg)` }, { transform: `translateX(${to}px) skewX(${skew}deg)` }], { duration: c.S(780), easing: EASE.inOut, fill: "both" }));
      return 260;
    },
    curtain(c) {
      const d = c.dir;
      const n = 3;
      const duration = 1020;
      const gap = 70;
      const colors = ["var(--accent)", "color-mix(in srgb,var(--accent) 80%,var(--deck-text))", "color-mix(in srgb,var(--accent) 60%,var(--deck-text))"];
      c.over.appendChild(c.ghost);
      for (let i = 0; i < n; i++) {
        const panel = document.createElement("div");
        panel.className = "mo-curtain";
        panel.style.left = `${(i * 100) / n}%`;
        panel.style.width = `calc(${100 / n}% + 1px)`;
        panel.style.background = "var(--accent)";
        panel.style.background = colors[i];
        c.over.appendChild(panel);
        const enter = d > 0 ? -101 : 101;
        const leave = d > 0 ? 101 : -101;
        c.add(
          animate(
            panel,
            [{ transform: `translateY(${enter}%)`, easing: EASE.inOut }, { transform: "none", offset: 0.44 }, { transform: "none", offset: 0.56, easing: EASE.inOut }, { transform: `translateY(${leave}%)` }],
            { duration: c.S(duration), delay: c.S((d > 0 ? i : n - 1 - i) * gap), easing: "linear", fill: "both" },
          ),
        );
      }
      const covered = (n - 1) * gap + duration * 0.45;
      c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(covered), easing: "steps(1,end)", fill: "forwards" }));
      return covered + duration * 0.1;
    },
    circle(c) {
      const forward = c.dir > 0;
      const timing = { duration: c.S(forward ? 820 : 760), easing: EASE.inOut };
      const ring = document.createElement("div");
      ring.className = "mo-ring";
      ring.style.width = ring.style.height = `${((0.75 * Math.hypot(c.deck.clientWidth, c.deck.clientHeight)) / Math.SQRT2) * 2}px`;
      if (forward) {
        c.under.appendChild(c.ghost);
        c.add(animate(c.incoming, [{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)" }], timing));
        c.add(animate(c.ghost, [{ transform: "none", opacity: 1 }, { transform: "scale(.94)", opacity: 0.45 }], { ...timing, fill: "forwards" }));
      } else {
        c.over.appendChild(c.ghost);
        c.add(animate(c.ghost, [{ clipPath: "circle(75% at 50% 50%)" }, { clipPath: "circle(0% at 50% 50%)" }], { ...timing, fill: "forwards" }));
        c.add(animate(c.incoming, [{ transform: "scale(.94)", opacity: 0.45 }, { transform: "none", opacity: 1 }], timing));
      }
      c.over.appendChild(ring);
      c.add(
        animate(
          ring,
          [{ transform: `translate(-50%,-50%) scale(${forward ? 0 : 1})`, opacity: forward ? 1 : 0 }, { opacity: 1, offset: forward ? 0.72 : 0.28 }, { transform: `translate(-50%,-50%) scale(${forward ? 1 : 0})`, opacity: forward ? 0 : 1 }],
          { ...timing, fill: "both" },
        ),
      );
      return 220;
    },
    doors(c) {
      const left = piece(c.over, c.ghost, "inset(0 50% 0 0)");
      const right = piece(c.over, c.ghost, "inset(0 0 0 50%)");
      c.ghost.remove();
      c.add(animate(left, [{ transform: "none" }, { transform: "translateX(-51%)" }], { duration: c.S(860), easing: EASE.inOut, fill: "forwards" }));
      c.add(animate(right, [{ transform: "none" }, { transform: "translateX(51%)" }], { duration: c.S(860), easing: EASE.inOut, fill: "forwards" }));
      c.add(animate(c.incoming, [{ transform: "scale(.9)", filter: "blur(6px)", opacity: 0.6 }, { transform: "none", filter: "blur(0px)", opacity: 1 }], { duration: c.S(900), easing: EASE.out }));
      return 280;
    },
    slices(c) {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const left = ((i * 100) / n).toFixed(3);
        const right = (100 - ((i + 1) * 100) / n).toFixed(3);
        const strip = piece(c.over, c.ghost, `inset(0 calc(${right}% - 1px) 0 calc(${left}% - 1px))`);
        c.add(animate(strip, [{ transform: "none" }, { transform: `translateY(${i % 2 ? 112 : -112}%)` }], { duration: c.S(640), delay: c.S((c.dir > 0 ? i : n - 1 - i) * 55), easing: "cubic-bezier(.55,0,.75,.2)", fill: "both" }));
      }
      c.ghost.remove();
      c.add(animate(c.incoming, [{ transform: "scale(1.08)" }, { transform: "none" }], { duration: c.S(1000), easing: EASE.out }));
      return 180;
    },
    zoom(c) {
      const d = c.dir;
      c.over.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ transform: "none", opacity: 1, filter: "blur(0px)" }, { transform: `scale(${d > 0 ? 1.4 : 0.82})`, opacity: 0, filter: "blur(10px)" }], { duration: c.S(620), easing: EASE.in, fill: "forwards" }));
      c.add(animate(c.incoming, [{ transform: `scale(${d > 0 ? 0.88 : 1.12})`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: c.S(760), delay: c.S(140), easing: EASE.out }));
      return 260;
    },
    glitch(c) {
      const n = 7;
      const steps = 6;
      for (let i = 0; i < n; i++) {
        const top = ((i * 100) / n).toFixed(3);
        const bottom = (100 - ((i + 1) * 100) / n).toFixed(3);
        const strip = piece(c.over, c.ghost, `inset(calc(${top}% - 1px) 0 calc(${bottom}% - 1px) 0)`);
        const frames: Keyframe[] = [];
        for (let f = 0; f <= steps; f++) {
          const x = f === 0 || f === steps ? 0 : (Math.random() * 2 - 1) * 38;
          frames.push({ offset: f / steps, transform: `translateX(${x.toFixed(1)}px)`, filter: f % 2 ? GLITCH : "none", opacity: f === steps ? 0 : 1, easing: "steps(1,end)" });
        }
        c.add(animate(strip, frames, { duration: c.S(400), easing: "linear", fill: "forwards" }));
      }
      c.ghost.remove();
      c.add(
        animate(
          c.incoming,
          [
            { opacity: 0, easing: "steps(1,end)" },
            { opacity: 1, transform: "translateX(-12px)", filter: GLITCH, offset: 0.25, easing: "steps(1,end)" },
            { opacity: 1, transform: "translateX(8px) skewX(-6deg)", filter: "none", offset: 0.5, easing: "steps(1,end)" },
            { opacity: 1, transform: "translateX(-3px)", filter: GLITCH, offset: 0.75, easing: "steps(1,end)" },
            { opacity: 1, transform: "none", filter: "none" },
          ],
          { duration: c.S(300), delay: c.S(340), easing: "linear" },
        ),
      );
      return 380;
    },
    pixel(c) {
      const duration = 900;
      const grid = document.createElement("div");
      grid.className = "mo-pixels";
      c.over.appendChild(c.ghost);
      c.over.appendChild(grid);
      for (let r = 0; r < 9; r++) {
        for (let q = 0; q < 16; q++) {
          const cell = document.createElement("i");
          cell.style.left = `${(q * 100) / 16}%`;
          cell.style.top = `${(r * 100) / 9}%`;
          if (Math.random() < 0.14) cell.className = "hot";
          grid.appendChild(cell);
          const a = Math.random() * 0.38;
          const b = 0.56 + Math.random() * 0.38;
          c.add(animate(cell, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: a + 0.001 }, { opacity: 1, offset: b }, { opacity: 0, offset: b + 0.001 }, { opacity: 0, offset: 1 }], { duration: c.S(duration), easing: "linear", fill: "both" }));
        }
      }
      c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(duration * 0.42), easing: "steps(1,end)", fill: "forwards" }));
      return duration * 0.55;
    },
    /* Elements, not slides, move: shared ones travel, the rest leave in reading order, and the new ones arrive on the same
       current. The page itself stays still, so there is no blank plane between two slides. */
    flow(c) {
      const d = c.dir;
      const backdrop = document.createElement("div");
      c.over.appendChild(c.ghost);
      backdrop.className = "mo-backdrop";
      backdrop.style.background = getComputedStyle(c.ghost).background;
      c.under.appendChild(backdrop);
      c.ghost.style.background = "transparent";
      const pairs = morphPairs(c.ghost, c.incoming, false);
      const leaving = collectTargets(c.ghost).filter((el) => !pairs.some(([a]) => a.contains(el) || el.contains(a)));
      flyMorph(c, pairs, 720);
      const step = Math.min(22, 120 / Math.max(1, leaving.length - 1));
      leaving.forEach((el, i) =>
        c.add(animate(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${(el.matches(SEL.media) ? -26 : -52) * d}px)` }], { duration: c.S(280), delay: c.S((d > 0 ? i : leaving.length - 1 - i) * step), easing: "cubic-bezier(.45,0,.9,.55)", fill: "both" })),
      );
      c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: c.S(480), easing: "linear", fill: "forwards" }));
      c.add(animate(c.incoming, [{ opacity: 0, transform: `translateX(${44 * d}px)` }, { opacity: 1, offset: 0.42 }, { opacity: 1, transform: "none" }], { duration: c.S(760), delay: c.S(120), easing: EASE.spring }));
      return 180;
    },
    /* The camera moves through space: the old slide swings past, the new one comes up from behind it. */
    depth(c) {
      const d = c.dir;
      const at = (x: number, z: number, r: number) => `perspective(1500px) translate3d(${x}%,0,${z}px) rotateY(${r}deg)`;
      const space = document.createElement("div");
      space.className = "mo-space";
      c.under.appendChild(space);
      c.add(animate(space, [{ opacity: 0 }, { opacity: 1, offset: 0.22 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: c.S(980), easing: "linear", fill: "both" }));
      (d > 0 ? c.over : c.under).appendChild(c.ghost);
      c.ghost.classList.add("mo-plane");
      const past = at(-84, 160, 46);
      const behind = at(38, -760, -26);
      const here = at(0, 0, 0);
      c.add(animate(c.ghost, [{ transform: here, opacity: 1 }, { opacity: 1, offset: d > 0 ? 0.6 : 0.45 }, { transform: d > 0 ? past : behind, opacity: 0 }], { duration: c.S(820), easing: EASE.inOut, fill: "both" }));
      c.incoming.classList.add("mo-plane");
      const arrive = animate(c.incoming, [{ transform: d > 0 ? behind : past, opacity: 0 }, { opacity: 1, offset: d > 0 ? 0.35 : 0.4 }, { transform: here, opacity: 1 }], { duration: c.S(980), easing: EASE.inOut });
      c.add(arrive);
      after([arrive], () => c.incoming.classList.remove("mo-plane"));
      return 420;
    },
    /* Two curved bands rise ahead of the new slide, which is the third band. The edge bows with its speed and lands flat. */
    swell(c) {
      const d = c.dir;
      const W = c.deck.clientWidth;
      const H = c.deck.clientHeight;
      const n = 16;
      const frames: Keyframe[] = Array.from({ length: n + 1 }, (_, i) => {
        const p = i / n;
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
        const bow = Math.sin(Math.PI * p) * 120;
        const edge = H + 8 - (H + 16) * e;
        const y = d > 0 ? edge : H - edge;
        const far = d > 0 ? H + 2 : -2;
        return { clipPath: `path("M0 ${y.toFixed(1)} Q${W / 2} ${(y - bow * d).toFixed(1)} ${W} ${y.toFixed(1)} L${W} ${far} L0 ${far} Z")` };
      });
      c.under.appendChild(c.ghost);
      c.add(animate(c.ghost, [{ transform: "none" }, { transform: `translateY(${-90 * d}px)` }], { duration: c.S(980), easing: EASE.inOut, fill: "forwards" }));
      ["color-mix(in srgb,var(--accent) 26%,#ffffff)", "var(--accent)"].forEach((color, i) => {
        const band = document.createElement("div");
        band.className = "mo-band";
        band.style.background = "var(--accent)";
        band.style.background = color;
        c.under.appendChild(band);
        c.add(animate(band, frames, { duration: c.S(860), delay: c.S(i * MOTION_TOKENS.staggerLine), easing: "linear", fill: "both" }));
      });
      c.add(animate(c.incoming, frames, { duration: c.S(860), delay: c.S(190), easing: "linear" }));
      return 560;
    },
    morph(c) {
      c.over.appendChild(c.ghost);
      const pairs = morphPairs(c.ghost, c.incoming);
      if (!pairs.length) return TRANSITION_FX.fade(c);
      flyMorph(c, pairs, 820);
      c.add(animate(c.ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: c.S(420), easing: EASE.soft, fill: "forwards" }));
      return 160;
    },
  };
  function runTransition(id: MotionTransition, ghost: HTMLElement, incoming: HTMLElement, dir: number, profile: ResolvedMotion, layers: Layers) {
    const fx = TRANSITION_FX[id];
    if (!fx) return 0;
    const anims: (Animation | null)[] = [];
    const entry = job(() => {
      layers.under.replaceChildren();
      layers.over.replaceChildren();
      ghost.remove();
    });
    try {
      const reveal = fx({ ...context(profile, incoming), ...layers, ghost, incoming, dir, add: (anim) => void anims.push(anim) });
      waitFor(entry, anims);
      return reveal;
    } catch {
      endJob(entry);
      return 0;
    }
  }
  /** Plays the incoming slide's transition (from a static clone of the outgoing stage) and entrance. */
  function playSlide(o: { ghost: HTMLElement | null; incoming: HTMLElement; dir: number; entrance: boolean; force?: boolean; profile: ResolvedMotion; layers: Layers }) {
    const now = performance.now();
    const rapid = !o.force && now - engine.lastNavAt < 220;
    engine.lastNavAt = now;
    if (rapid) return;
    const reveal = o.ghost && o.profile.transition !== "none" ? runTransition(o.profile.transition, o.ghost, o.incoming, o.dir, o.profile, o.layers) : 0;
    if (o.entrance) playEntrance(o.incoming, o.profile, reveal);
  }
  /** Animates the steps taken since the last commit: a revealed target enters, and a scene plays its next beat. */
  function playBuild(stage: HTMLElement, steps: { target: string; beat?: number }[], profile: ResolvedMotion) {
    const list: HTMLElement[] = [];
    for (const { target, beat } of steps) {
      if (beat !== undefined) {
        const scene = stage.querySelector(`.scene-stage[data-scene="${CSS.escape(target)}"]`);
        if (scene && profile.media !== "none") scenes.play(scene, beat, context(profile, stage));
        continue;
      }
      stage.querySelectorAll<HTMLElement>(`[data-build-target="${CSS.escape(target)}"]`).forEach((el) => {
        if (el.matches(SEL.targets)) list.push(el);
        else list.push(...collectTargets(el));
      });
    }
    if (list.length) playEntrance(stage, profile, 0, list);
  }
  /** Moves the camera and the pulse of a focus step that layoutFocus has just laid out. */
  function playFocusStep(stage: HTMLElement, from: FocusCamera, focus: FocusTarget | null, profile: ResolvedMotion) {
    if (profile.media !== "none") playFocus(stage, from, focus, context(profile, stage), { animate, zoomPath: scenes.zoomPath, zoomFrames: scenes.zoomFrames, zoomTime: scenes.zoomTime });
  }
  return { normalize, resolve, finish, playSlide, playBuild, playFocusStep, reduced, scenes };
})();

type MotionStageProps = {
  slides: Slide[];
  index: number;
  revealed: number;
  motion: DeckMotion;
  navKind: NavKind;
  replayToken: number;
  className: string;
  style: CSSProperties;
  /** Changes when math arrives after the slide was drawn, so the slide is fitted again. */
  layoutToken: unknown;
  children: React.ReactNode;
};
type MotionSnapshot = { kind: "slide"; ghost: HTMLElement; from: number } | { kind: "replay"; ghost: HTMLElement } | { kind: "build"; previous: number; camera: FocusCamera } | { kind: "refit" } | null;

/* The outgoing slide keeps its own mood: copy the deck's CSS variables onto the clone before they switch. */
/* Fit the slide to the 1200x675 stage: normal, compact, then tight density (data-density). Every box must hold
   its content, measured by line boxes; a hidden clone keeps running entrance transforms out of the result. */
function stageOverflow(root: HTMLElement) {
  const scale = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1;
  const lh = (el: Element) => { const v = getComputedStyle(el).lineHeight; return v === "normal" ? 0 : parseFloat(v); };
  const lines = (node: Node, h: number) => { const r = document.createRange(); r.selectNodeContents(node); return Array.from(node.nodeType === 3 ? r.getClientRects() : (node as Element).getClientRects()).map((b) => { const t = h ? Math.max(0, (b.height - h * scale) / 2) : 0; return { left: b.left, right: b.right, top: b.top + t, bottom: b.bottom - t }; }); };
  let worst = 0;
  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const display = getComputedStyle(el).display;
    if ((el.closest("svg") && el.tagName.toLowerCase() !== "svg") || el.closest(".scene-stage > svg, .katex, .katex-display, img") || display === "inline" || display === "contents" || display === "none" || (!el.clientWidth && !el.clientHeight)) continue;
    const box = el.getBoundingClientRect(), left = box.left + el.clientLeft * scale, top = box.top + el.clientTop * scale, right = left + el.clientWidth * scale, bottom = top + el.clientHeight * scale;
    worst = Math.max(worst, el.scrollWidth - el.clientWidth);
    const inside = (parent: Node): Node[] => Array.from(parent.childNodes).flatMap((node) => (node instanceof HTMLElement && getComputedStyle(node).display === "contents" ? inside(node) : [node]));
    for (const node of inside(el)) {
      let rects: { left: number; right: number; top: number; bottom: number }[] = [];
      if (node.nodeType === 3) { if (node.nodeValue?.trim()) rects = lines(node, lh(el)); }
      else if (node instanceof HTMLElement || node instanceof SVGElement) {
        const st = getComputedStyle(node);
        if (st.display === "none" || st.position === "absolute" || st.position === "fixed") continue;
        rects = st.display === "inline" ? lines(node, lh(node)) : [node.getBoundingClientRect()];
      }
      for (const r of rects) worst = Math.max(worst, (left - r.left) / scale, (top - r.top) / scale, (r.right - right) / scale, (r.bottom - bottom) / scale);
    }
  }
  return worst;
}

/* An equation wider than its box shrinks to it, down to 55%. */
function fitEquations(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(".equation-block")).map((el) => {
    el.style.fontSize = "";
    const style = getComputedStyle(el), padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const room = el.clientWidth - padding, need = el.scrollWidth - padding, size = parseFloat(style.fontSize);
    if (need > room + 1) el.style.fontSize = `${Math.max(size * 0.55, ((size * room) / need) * 0.98).toFixed(2)}px`;
    return el.style.fontSize;
  });
}

function fitStage(stage: HTMLElement | null, settled?: () => void) {
  if (!stage?.parentElement) return;
  const probe = stage.cloneNode(true) as HTMLElement;
  probe.style.visibility = "hidden";
  probe.style.position = "absolute";
  probe.style.inset = "0";
  probe.querySelectorAll(".mo-vector,.mo-tile").forEach((node) => node.remove());
  probe.querySelectorAll(".mo-sr").forEach((twin) => twin.parentElement && (twin.parentElement.textContent = twin.textContent)); // a title may be split into letters
  probe.classList.add("motion-managed"); // a copy would restart the CSS entrances and be measured mid-way
  probe.setAttribute("aria-hidden", "true");
  stage.parentElement.appendChild(probe);
  clearFocus(probe); // a zoomed figure is not overflow
  let density = "", wide = false, overflow = true, equations: string[] = [];
  const steps: [string, boolean][] = [["", false], ["compact", false], ["tight", false]];
  if (probe.querySelector(".slide-split")) steps.push(["tight", true]); // last step: a wider text column
  for ([density, wide] of steps) {
    if (density) probe.dataset.density = density; else delete probe.dataset.density;
    if (wide) probe.dataset.fitWide = "true"; else delete probe.dataset.fitWide;
    equations = fitEquations(probe);
    if (stageOverflow(probe) <= 1) { overflow = false; break; }
  }
  probe.remove();
  stage.querySelectorAll<HTMLElement>(".equation-block").forEach((el, i) => { el.style.fontSize = equations[i] ?? ""; });
  if (density) stage.dataset.density = density; else delete stage.dataset.density;
  if (wide) stage.dataset.fitWide = "true"; else delete stage.dataset.fitWide;
  if (overflow) {
    stage.dataset.overflow = "true";
    console.warn(`Slide "${stage.querySelector("h1, h2")?.textContent?.trim() ?? ""}" does not fit even at tight density; shorten it or split it.`);
  } else delete stage.dataset.overflow;
  stage.querySelectorAll("img").forEach((img) => { if (!img.dataset.fitBound) { img.dataset.fitBound = "1"; img.addEventListener("load", () => fitStage(stage, settled), { once: true }); } });
  settled?.();
}

function cloneStage(stage: HTMLElement) {
  const ghost = stage.cloneNode(true) as HTMLElement;
  const deckStyle = stage.parentElement?.style;
  if (deckStyle) for (let i = 0; i < deckStyle.length; i++) if (deckStyle[i].startsWith("--")) ghost.style.setProperty(deckStyle[i], deckStyle.getPropertyValue(deckStyle[i]));
  return ghost;
}

/**
 * Keyed slide stage plus the transition layers around it. A class component because
 * getSnapshotBeforeUpdate runs before React mutates the DOM: the outgoing slide is cloned there and
 * running motion is finished, so split text is restored before React reconciles it.
 */
class MotionStage extends React.Component<MotionStageProps> {
  private stage = React.createRef<HTMLDivElement>();
  private under = React.createRef<HTMLDivElement>();
  private over = React.createRef<HTMLDivElement>();

  private focus() {
    const slide = this.props.slides[this.props.index];
    return slide ? currentFocus(slide, this.props.revealed) : null;
  }

  private refit() {
    const stage = this.stage.current;
    fitStage(stage, () => stage && layoutFocus(stage, this.focus()));
  }

  componentDidMount() {
    this.refit();
    this.play(null, 1, true, true);
  }

  getSnapshotBeforeUpdate(prev: MotionStageProps): MotionSnapshot {
    const stage = this.stage.current;
    const slideChanged = prev.index !== this.props.index;
    const replay = prev.replayToken !== this.props.replayToken;
    const relaid = prev.layoutToken !== this.props.layoutToken;
    if (!stage || !(slideChanged || replay || relaid || prev.revealed !== this.props.revealed)) return null;
    const camera = focusCamera(stage);
    Motion.finish();
    if (slideChanged) return { kind: "slide", ghost: cloneStage(stage), from: prev.index };
    if (replay) return { kind: "replay", ghost: cloneStage(stage) };
    if (relaid) return { kind: "refit" };
    return { kind: "build", previous: prev.revealed, camera };
  }

  componentDidUpdate(_prev: MotionStageProps, _state: unknown, snapshot: MotionSnapshot) {
    if (!snapshot) return;
    if (snapshot.kind !== "build") this.refit();
    if (snapshot.kind === "refit") return;
    if (snapshot.kind === "build") {
      const stage = this.stage.current;
      if (!stage) return;
      const profile = Motion.resolve(this.props.motion, this.props.slides, this.props.index);
      layoutFocus(stage, this.focus(), true);
      Motion.playFocusStep(stage, snapshot.camera, this.focus(), profile);
      if (this.props.revealed <= snapshot.previous) return;
      const steps = getSteps(this.props.slides[this.props.index]).slice(snapshot.previous, this.props.revealed);
      Motion.playBuild(stage, steps.filter((step) => step.kind === "reveal" || step.kind === "beat"), profile);
      return;
    }
    if (snapshot.kind === "replay") {
      this.play(snapshot.ghost, 1, true, true);
      return;
    }
    // Going back shows the previous slide complete; forward moves and jumps replay its entrance.
    this.play(snapshot.ghost, this.props.index > snapshot.from ? 1 : -1, this.props.navKind !== "prev", false);
  }

  componentWillUnmount() {
    Motion.finish();
  }

  private play(ghost: HTMLElement | null, dir: number, entrance: boolean, force: boolean) {
    const stage = this.stage.current;
    const deck = stage?.parentElement;
    const under = this.under.current;
    const over = this.over.current;
    if (!stage || !deck || !under || !over) return;
    const profile = Motion.resolve(this.props.motion, this.props.slides, this.props.index);
    Motion.playSlide({ ghost, incoming: stage, dir, entrance, force, profile, layers: { deck, under, over } });
  }

  render() {
    const { index, className, style, children } = this.props;
    return (
      <>
        <div ref={this.under} className="motion-layer motion-under" aria-hidden="true" />
        <div ref={this.stage} key={index} className={className} style={style}>
          {children}
        </div>
        <div ref={this.over} className="motion-layer motion-over" aria-hidden="true" />
      </>
    );
  }
}

function MotionPanel({ motion, onChange, onReplay, onClose }: { motion: DeckMotion; onChange: (next: DeckMotion) => void; onReplay: () => void; onClose: () => void }) {
  const preset = MOTION_PRESETS[motion.preset];
  const speed = motion.speed ?? 1;
  return (
    <div
      className="motion-panel"
      role="dialog"
      aria-label={ui("Motion graphics")}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="motion-head">
        <p className="motion-title">{ui("Motion graphics")}</p>
        <button type="button" className="help-close" onClick={onClose} aria-label={ui("Close motion panel")}><X style={{ width: 16, height: 16 }} /></button>
      </div>
      <div className="motion-presets" role="group" aria-label={ui("Motion preset")}>
        {MOTION_PRESET_IDS.map((id) => (
          <button key={id} type="button" className="motion-chip" aria-pressed={motion.preset === id} onClick={() => onChange({ preset: id, speed: motion.speed })}>
            {ui(MOTION_PRESETS[id].name)}
            <small>{ui(MOTION_PRESETS[id].note)}</small>
          </button>
        ))}
      </div>
      <label className="motion-row">
        <span>{ui("Transition")}</span>
        <select
          value={motion.transition ?? ""}
          onChange={(event) => {
            const next: DeckMotion = { ...motion };
            if (event.target.value) next.transition = event.target.value as MotionTransition;
            else delete next.transition;
            onChange(next);
          }}
        >
          <option value="">{ui("Preset · {name}", { name: preset.transition })}</option>
          {MOTION_TRANSITIONS.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
      </label>
      <label className="motion-row">
        <span>{ui("Speed")}</span>
        <input type="range" min={0.5} max={2} step={0.1} value={speed} onChange={(event) => onChange({ ...motion, speed: Number(event.target.value) })} />
        <output>{speed.toFixed(1)}×</output>
      </label>
      <button type="button" className="motion-replay" onClick={onReplay}><Play style={{ width: 14, height: 14 }} /> {ui("Replay slide")}</button>
      {Motion.reduced() ? <p className="motion-note">{ui("This system requests reduced motion, so slides change instantly here.")}</p> : null}
    </div>
  );
}

/* ────────────────────────── Sub-components ────────────────────────── */

function FigureFrame({ slide, label, visual, mood, revealed }: { slide: Slide; label?: string; visual?: VisualAsset; mood: MoodStyle; revealed?: number }) {
  if (visual?.src) {
    return (
      <figure {...buildProps(slide, "visual", revealed)} className="figure-frame" style={{ overflow: "hidden", borderRadius: 12, border: `1px solid ${mood.cardBorder}`, background: mood.cardBg, backdropFilter: "blur(16px)" }}>
        <div className="figure-media">
          <img src={visual.src} alt={visual.alt || label || "Paper visual"} style={{ display: "block", width: "100%", height: "auto", maxHeight: 480, minHeight: 0, objectFit: "contain", background: "transparent" }} />
        </div>
        <figcaption className="figure-caption fs-caption">
          {rich(visual.caption || label || "Paper visual")}{visual.confidence ? ` · ${visual.confidence} confidence` : ""}
        </figcaption>
      </figure>
    );
  }
  return (
    <div {...buildProps(slide, "visual", revealed)} className="figure-placeholder" style={{ minHeight: 240, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, borderRadius: 12, border: `2px dashed ${mood.cardBorder}`, background: mood.cardBg, padding: 24, textAlign: "center", backdropFilter: "blur(8px)" }}>
      <ImageIcon style={{ width: 40, height: 40 }} />
      <span className="placeholder-label fs-placeholder">{rich(label || "Insert paper figure")}</span>
    </div>
  );
}

function BulletList({ slide, bullets, mood, staggerBase = 1, revealed }: { slide: Slide; bullets?: Slide["bullets"]; mood: MoodStyle; staggerBase?: number; revealed?: number }) {
  if (!bullets?.length) return null;
  return (
    <ul className="bullet-list" style={{ ["--bullet-dot-color" as any]: mood.bulletDotColor }}>
      {bullets.map((bullet, i) => (
        <li key={i} {...buildProps(slide, `bullets.${i}`, revealed)} className={`bullet-item stagger-${Math.min(staggerBase + i, 4)} fs-bullet`}>
          <span className="bullet-dot" />
          <span data-bind={`bullets.${i}`}>{rich(bulletText(bullet))}</span>
        </li>
      ))}
    </ul>
  );
}

/* The slide's metrics as cards, from the one at `from` on. */
function MetricGrid({ slide, mood, from = 0, revealed }: { slide: Slide; mood: MoodStyle; from?: number; revealed?: number }) {
  if (!slide.metrics?.length) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(150px, 1fr))`, gap: 14, width: "100%", marginTop: 14 }}>
      {slide.metrics.map((m, i) => i < from ? null : (
        <div key={i} {...buildProps(slide, `metrics.${i}`, revealed)} className={`metric-card-anim stagger-${Math.min(i + 1, 4)} fs-metric-label`} style={{ border: `1px solid ${mood.cardBorder}`, borderRadius: 12, padding: 16, background: mood.cardBg, backdropFilter: "blur(12px)", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
          <p className="metric-label" data-bind={`metrics.${i}.label`}>{rich(m.label)}</p>
          <p className={`metric-value fs-metric-value${m.delta === "positive" || m.delta === "negative" ? ` ${m.delta}` : ""}`} data-bind={`metrics.${i}.value`}>{rich(m.value)}</p>
          {m.detail ? <p className="metric-detail fs-metric-detail" data-bind={`metrics.${i}.detail`}>{rich(m.detail)}</p> : null}
        </div>
      ))}
    </div>
  );
}

/* The slide's table. Without one, its metrics are set as a table. */
function ResultTable({ slide, mood, revealed }: { slide: Slide; mood: MoodStyle; revealed?: number }) {
  const own = tableOf(slide);
  const table = own ?? (slide.metrics?.length ? { headers: ["Metric", "Value", "Detail"], rows: slide.metrics.map((m) => ({ cells: [m.label, m.value, m.detail], best: false })), caption: undefined } : null);
  if (!table) return null;
  const { headers, rows } = table;
  return (
    <div style={{ overflowX: "auto", marginTop: 14 }}>
      <table className="fs-table result-table-base">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="result-table-head" style={{ background: mood.tableHeaderBg, padding: "12px 16px", textAlign: i > 0 ? "right" as const : "left" as const, borderBottom: `2px solid ${mood.cardBorder}`, whiteSpace: "nowrap" as const }}>{rich(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} {...buildProps(slide, own ? `table.rows.${ri}` : `metrics.${ri}`, revealed)} style={{ background: row.best ? mood.tableBestBg : "transparent", fontWeight: row.best ? 700 : 400 }}>
              {row.cells.map((cell, ci) => (
                <td
                  key={ci}
                  className={`table-cell${ci > 0 ? " table-cell-num" : ""}${row.best && ci > 0 ? " table-cell-best" : ""}`}
                  style={{ padding: "10px 16px", borderBottom: `1px solid ${mood.cardBorder}`, overflowWrap: "break-word", fontVariantNumeric: ci > 0 ? "tabular-nums" : undefined, textAlign: ci > 0 ? "right" as const : "left" as const }}
                >
                  {rich(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.caption ? <p className="table-caption">{rich(table.caption)}</p> : null}
    </div>
  );
}

/* One scene or chart block. React owns the frame and the caption; the drawing inside .scene-stage belongs to the scene engine.
   The layout effect sets the state after the current beat, and MotionStage, which commits after its children, plays the beat. */
function SceneFrame({ slide, index, revealed }: { slide: Slide; index: number; revealed?: number }) {
  const { scenes } = Motion;
  const block = slide.contentBlocks?.[index];
  const scene = sceneAt(slide, index);
  const stage = useRef<HTMLDivElement>(null);
  const [id] = useState(scenes.nextId);
  const markup = useMemo(() => ({ __html: scene ? scenes.markupFor(scene, id) : "" }), [scene, id]);
  const target = `contentBlocks.${index}`;
  const beat = scene?.beats.length ? getSteps(slide).slice(0, revealed).filter((step) => step.kind === "beat" && step.target === target).length : -1;
  useLayoutEffect(() => {
    if (stage.current && scene) scenes.apply(stage.current, scene, beat);
  }, [beat, scene]);
  if (!block) return null;
  const chart = block.type === "chart";
  if (!scene) return <div className="figure-placeholder">{chart ? "Chart needs a kind and data" : "Scene needs an SVG with a viewBox"}</div>;
  const content = block.content as { alt?: string; caption?: string; source?: string };
  const source = scenes.sourceLine(content);
  return (
    <figure {...buildProps(slide, target, revealed)} className="scene-frame">
      <div ref={stage} className="scene-stage" data-scene={target} role="img" aria-label={content.alt || (chart ? scenes.summary(content) : content.caption) || "Animated figure"} dangerouslySetInnerHTML={markup} />
      {content.caption || source ? <figcaption className="scene-caption">{content.caption}{source}</figcaption> : null}
    </figure>
  );
}

/* ── slide labels: start ── */
/* The small label above a title. A slide's own `label` wins; otherwise its layout names it, in the language of the deck. */
const LAYOUT_LABELS: Record<string, string> = { split: "Key point", diagram: "Key point", "method-overview": "Method", ablation: "Analysis", "qualitative-evidence": "Qualitative", objective: "Objective", metrics: "Result", "hero-stat": "Result", "result-table": "Result", "result-table-focus": "Result", comparison: "Comparison", "table-focus": "Comparison", timeline: "Pipeline", "problem-framing": "Problem", "prior-gap": "Gap", contribution: "Contribution", "experiment-headline": "Experiments", limitations: "Limitations", takeaway: "Takeaway" };
const LABEL_WORDS: Record<string, string[]> = {
  en: ["Key point", "Method", "Analysis", "Qualitative", "Objective", "Result", "Comparison", "Pipeline", "Problem", "Gap", "Contribution", "Experiments", "Limitations", "Takeaway", "Appendix", "Core idea"],
  "zh-Hant": ["重點", "方法", "分析", "質性分析", "目標", "結果", "比較", "流程", "問題", "研究缺口", "貢獻", "實驗", "限制", "結論", "附錄", "核心想法"],
  "zh-Hans": ["要点", "方法", "分析", "定性分析", "目标", "结果", "比较", "流程", "问题", "研究空白", "贡献", "实验", "局限", "结论", "附录", "核心思想"],
  ja: ["ポイント", "手法", "分析", "定性評価", "目的", "結果", "比較", "流れ", "課題", "未解決の点", "貢献", "実験", "限界", "まとめ", "付録", "基本の考え"],
  ko: ["핵심", "방법", "분석", "정성 분석", "목표", "결과", "비교", "흐름", "문제", "연구 공백", "기여", "실험", "한계", "결론", "부록", "핵심 아이디어"],
  de: ["Kernpunkt", "Methode", "Analyse", "Qualitativ", "Ziel", "Ergebnis", "Vergleich", "Ablauf", "Problem", "Lücke", "Beitrag", "Experimente", "Grenzen", "Fazit", "Anhang", "Kernidee"],
  fr: ["Point clé", "Méthode", "Analyse", "Qualitatif", "Objectif", "Résultat", "Comparaison", "Étapes", "Problème", "Lacune", "Contribution", "Expériences", "Limites", "À retenir", "Annexe", "Idée centrale"],
  es: ["Punto clave", "Método", "Análisis", "Cualitativo", "Objetivo", "Resultado", "Comparación", "Proceso", "Problema", "Vacío", "Contribución", "Experimentos", "Limitaciones", "Conclusión", "Apéndice", "Idea central"],
  pt: ["Ponto-chave", "Método", "Análise", "Qualitativo", "Objetivo", "Resultado", "Comparação", "Processo", "Problema", "Lacuna", "Contribuição", "Experimentos", "Limitações", "Conclusão", "Apêndice", "Ideia central"],
  it: ["Punto chiave", "Metodo", "Analisi", "Qualitativo", "Obiettivo", "Risultato", "Confronto", "Processo", "Problema", "Lacuna", "Contributo", "Esperimenti", "Limiti", "Conclusione", "Appendice", "Idea centrale"],
};
const VENUE_NAMES: Record<string, string> = { neurips: "NeurIPS", iclr: "ICLR", acl: "ACL", cvpr: "CVPR" };

export function slideLabel(slide: Slide): string {
  if (slide.label) return slide.label;
  if (slide.layout === "cover") return VENUE_NAMES[venuePreset] ?? venuePreset;
  return labelWord(LAYOUT_LABELS[slide.layout] ?? (slide.appendix ? "Appendix" : "Core idea"));
}

export function labelWord(english: string): string {
  const words = LABEL_WORDS[deckLanguage] ?? LABEL_WORDS[deckLanguage.split("-")[0]] ?? LABEL_WORDS.en;
  return words[LABEL_WORDS.en.indexOf(english)] ?? english;
}
/* ── slide labels: end ── */

/* Layouts that need the full width, so a figure goes below. */
const stackedLayouts = ["comparison", "timeline"];

/* A slide with scene or chart blocks: they take the figure slot, and the full width when nothing stands beside them. */
function SceneSlide({ slide, mood, revealed }: { slide: Slide; mood: MoodStyle; revealed?: number }) {
  const own = (type: string) => slide.contentBlocks?.find((block) => block.type === type && typeof block.content === "string")?.content as string | undefined;
  const beside = besideScene(slide);
  const head = (
    <>
      <p className="stagger-1 fs-label slide-label">{own("label") ?? slideLabel(slide)}</p>
      <h2 className="stagger-2 fs-title slide-title" data-bind="title">{rich(own("heading") ?? slide.title)}</h2>
      {slide.keyMessage ? <p {...buildProps(slide, "keyMessage", revealed)} data-bind="keyMessage" className="stagger-3 fs-body slide-body">{rich(slide.keyMessage)}</p> : null}
    </>
  );
  const scenes = <div className="scene-slot">{sceneIndexes(slide).map((index) => <SceneFrame key={index} slide={slide} index={index} revealed={revealed} />)}</div>;
  if (beside === "copy") {
    return (
      <div className="slide-split scene-split">
        <div className="slide-split-copy">
          {head}
          <BulletList slide={slide} bullets={slide.bullets} mood={mood} revealed={revealed} />
        </div>
        {scenes}
      </div>
    );
  }
  return (
    <div className="scene-layout">
      {head}
      {beside ? (
        <div className="scene-row">
          {beside === "metrics" ? <MetricGrid slide={slide} mood={mood} revealed={revealed} /> : <ResultTable slide={slide} mood={mood} revealed={revealed} />}
          {scenes}
        </div>
      ) : scenes}
    </div>
  );
}

/* ────────────────────────── Slide Renderer ────────────────────────── */

const blockClasses: BlockHost["classes"] = { root: "", label: "slide-label fs-label", text: "slide-body fs-body", bullet: "bullet-item fs-bullet", card: "metric-card-anim", table: "fs-table result-table-base", caption: "figure-caption fs-caption" };

function SlideRenderer({ slide, revealed }: { slide: Slide; revealed?: number }) {
  const m = getMood(slide);
  const host: BlockHost = {
    classes: blockClasses,
    build: (target) => buildProps(slide, target, revealed),
    bind: (path) => ({ "data-bind": path }),
    scene: (index) => <SceneFrame slide={slide} index={index} revealed={revealed} />,
  };
  if (drawsBlocks(slide)) return <ContentBlocks slide={slide} host={host} />;
  if (sceneIndexes(slide).length) return <SceneSlide slide={slide} mood={m} revealed={revealed} />;

  const eyebrow = slideLabel(slide);
  const head = (
    <>
      <p className={`stagger-1 fs-label slide-label${slide.layout === "limitations" ? " slide-label-negative" : ""}`}>{eyebrow}</p>
      <h2 className="stagger-2 fs-title slide-title" data-bind="title">{rich(slide.title)}</h2>
    </>
  );
  const keyMessage = (extra = "", style?: CSSProperties) =>
    slide.keyMessage ? <p {...buildProps(slide, "keyMessage", revealed)} data-bind="keyMessage" className={`fs-body slide-body${extra}`} style={style}>{rich(slide.keyMessage)}</p> : null;
  const bullets = <BulletList slide={slide} bullets={slide.bullets} mood={m} revealed={revealed} />;
  const figure = <FigureFrame slide={slide} label={slide.figureLabel} visual={slide.visual} mood={m} revealed={revealed} />;
  const extras = (...drawn: string[]) => <ExtraBlocks slide={slide} host={host} drawn={drawn} />;

  switch (slide.layout) {
    case "cover":
    case "takeaway":
    case "experiment-headline":
      return (
        <div className="slide-stack slide-stack-center">
          <p className="stagger-1 fs-label slide-label">{eyebrow}</p>
          <h1 className="stagger-2 fs-hero slide-title slide-title-hero" data-bind="title">{rich(slide.title)}</h1>
          {slide.subtitle && <p className="stagger-3 fs-body slide-body slide-body-wide slide-body-center" style={{ marginTop: 16 }}>{rich(slide.subtitle)}</p>}
          {keyMessage(" stagger-4 slide-body-wide slide-body-center", { marginTop: 20 })}
          {bullets}
          {extras("bullets")}
        </div>
      );

    case "hero-stat": {
      const [stat, ...rest] = slide.metrics ?? [];
      return (
        <div className="slide-stack slide-stack-center">
          {head}
          {stat ? <p {...buildProps(slide, "metrics.0", revealed)} data-bind="metrics.0.value" className="stagger-3 fs-hero-number slide-hero-number">{rich(stat.value)}</p> : null}
          {stat ? <p className="stagger-4 fs-body slide-body slide-body-wide slide-body-center slide-body-tight">{rich(stat.label)}{stat.detail ? <> · {rich(stat.detail)}</> : null}</p> : null}
          {keyMessage(" stagger-4 slide-body-wide slide-body-center")}
          {rest.length ? <MetricGrid slide={slide} mood={m} from={1} revealed={revealed} /> : null}
          {bullets}
          {extras("metrics", "bullets")}
        </div>
      );
    }

    case "metrics":
    case "result-table":
    case "result-table-focus": {
      const metrics = <MetricGrid slide={slide} mood={m} revealed={revealed} />;
      const shown = Boolean(slide.visual?.src || (slide.layout !== "metrics" && slide.figureLabel));
      return (
        <div className="slide-stack">
          {head}
          {keyMessage(" stagger-3")}
          {!shown ? metrics : slide.metrics?.length ? <div className="metrics-with-visual">{metrics}{figure}</div> : figure}
          {bullets}
          {extras("metrics", "bullets", shown || slide.layout === "metrics" ? "visual" : "")}
        </div>
      );
    }

    case "table-focus":
      return (
        <div className="slide-stack">
          {head}
          {keyMessage(" stagger-3")}
          <div className="stagger-4"><ResultTable slide={slide} mood={m} revealed={revealed} /></div>
          {bullets}
          {extras("table", "bullets", tableOf(slide) ? "" : "metrics")}
        </div>
      );

    case "limitations":
      return (
        <div className="slide-stack">
          {head}
          <div className="stagger-3 limitation-panel" style={{ marginTop: 14, borderLeft: `4px solid ${m.limitationBorder}`, background: m.limitationBg, backdropFilter: "blur(12px)", borderRadius: "0 12px 12px 0", padding: "20px 24px" }}>
            {keyMessage()}
            <BulletList slide={slide} bullets={slide.bullets} mood={{ ...m, bulletDotColor: m.limitationBorder }} staggerBase={3} revealed={revealed} />
          </div>
          {extras("bullets")}
        </div>
      );

    default:
      /* Every other layout stacks its text, or sets it beside its figure. */
      return isSplitLayout(slide.layout) || (slide.visual?.src && !stackedLayouts.includes(slide.layout)) ? (
        <div className="slide-split">
          <div className="slide-split-copy">
            {head}
            {keyMessage(" stagger-3")}
            {slide.layout === "objective" ? extras("bullets", "visual") : null}
            {bullets}
            {slide.layout === "objective" ? null : extras("bullets", "visual")}
          </div>
          <div className="slide-split-visual">{figure}</div>
        </div>
      ) : (
        <div className="slide-stack">
          {head}
          {keyMessage(" stagger-3")}
          {slide.layout === "objective" ? extras("bullets") : null}
          {bullets}
          {slide.layout === "objective" ? null : extras("bullets")}
        </div>
      );
  }
}

/* ────────────────────────── Notes, print, and input ────────────────────────── */

/* The CSS variables of a slide's mood, on the deck and on every printed page. */
function deckThemeVars(mood: MoodStyle): CSSProperties {
  const toolbar = toolbarPalettes[mood.toolbarTone];
  return {
    ["--accent" as any]: mood.accent,
    ["--deck-accent" as any]: mood.accent,
    /* The color names scenes and charts use, the same as in the other two targets. */
    ["--frame" as any]: mood.frame,
    ["--text" as any]: mood.color,
    ["--muted" as any]: mood.muted,
    ["--card" as any]: mood.cardBg,
    ["--positive" as any]: mood.toolbarTone === "dark" ? "#dcfce7" : "#065f46",
    ["--negative" as any]: mood.toolbarTone === "dark" ? "#fecaca" : "#b91c1c",
    ["--panel" as any]: `color-mix(in srgb, ${mood.color} 6%, ${mood.frame})`,
    ["--border" as any]: `color-mix(in srgb, ${mood.color} 20%, ${mood.frame})`,
    ["--deck-text" as any]: mood.color,
    ["--deck-muted" as any]: mood.muted,
    ["--deck-label" as any]: mood.labelColor,
    ["--deck-title" as any]: mood.titleColor,
    ["--deck-negative" as any]: mood.toolbarTone === "dark" ? "#fecaca" : "#b91c1c",
    ["--deck-card-border" as any]: mood.cardBorder,
    ["--deck-callout-color" as any]: mood.calloutColor,
    ["--deck-metric-value" as any]: mood.metricValueColor,
    ["--deck-hero-number" as any]: mood.heroNumberColor,
    ["--deck-hero-number-shadow" as any]: mood.heroNumberShadow || "none",
    ["--deck-title-shadow" as any]: mood.titleShadow || "none",
    ["--deck-copy-shadow" as any]: mood.titleShadow || "none",
    ["--deck-timeline-step-color" as any]: mood.timelineStepColor,
    ["--deck-timeline-arrow-color" as any]: mood.timelineArrowColor,
    ["--deck-bullet-dot" as any]: mood.bulletDotColor,
    ["--deck-best-value" as any]: mood.bestValueColor,
    ["--toolbar-bg" as any]: toolbar.background,
    ["--toolbar-text" as any]: toolbar.text,
    ["--toolbar-muted" as any]: toolbar.muted,
    ["--toolbar-border" as any]: toolbar.border,
    ["--toolbar-hover" as any]: toolbar.hover,
    ["--toolbar-shadow" as any]: toolbar.shadow,
  };
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

type NotesProps = { index: number; revealed: number; seconds: number };

/* What the speaker needs now: the note of this press, the slide's note, and what the next press brings. */
function notesFor(index: number, revealed: number) {
  const slide = slideData[index], steps = getSteps(slide), next = steps[revealed];
  const upcoming = next ? next.note || ui({ reveal: "Reveals the next part", beat: "Plays the next beat", focus: "Zooms in on one part", clear: "Shows the whole slide" }[next.kind]) : slideData[index + 1] ? ui("Slide {n}: {title}", { n: index + 2, title: slideData[index + 1].title }) : ui("End of the talk");
  return { place: `${index + 1} / ${slideData.length}${steps.length ? ` · ${ui("Step {step}/{steps}", { step: revealed, steps: steps.length })}` : ""}`, title: slide.title, now: currentNote(slide, revealed), note: slide.speakerNote || ui("No speaker notes for this slide."), upcoming };
}

function NotesPanel({ index, revealed, seconds, onPopOut, onResetClock, onClose }: NotesProps & { onPopOut: () => void; onResetClock: () => void; onClose: () => void }) {
  const notes = notesFor(index, revealed);
  return (
    <aside className="notes-panel" aria-label={ui("Speaker notes")}>
      <div className="notes-head">
        <button type="button" className="notes-clock" onClick={onResetClock} title={ui("Restart the clock")}>{clock(seconds)}</button>
        <span>{notes.place}</span>
        <button type="button" className="notes-button" onClick={onPopOut}>{ui("Open in a window")}</button>
        <button type="button" className="notes-button" onClick={onClose} aria-label={ui("Close notes")}><X style={{ width: 16, height: 16 }} /></button>
      </div>
      <div className="notes-body" aria-live="polite">
        {notes.now ? <p className="notes-now">{rich(notes.now)}</p> : null}
        <p className="notes-text">{rich(notes.note)}</p>
      </div>
      <p className="notes-next"><strong>{ui("Next")}</strong> {rich(notes.upcoming)}</p>
    </aside>
  );
}

/* The same notes in a window of their own, for the laptop while the projector shows the slides. */
/* Once the talk starts, the toolbar and the pointer hide 2.6 s after the last move; moving or Tab brings them back (`data-pointer` in the CSS). */
function usePointerRest() {
  useEffect(() => {
    const root = document.documentElement;
    let timer = 0;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { root.dataset.pointer = "rest"; }, 2600);
    };
    const wake = () => {
      delete root.dataset.pointer;
      settle();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") wake();
      else if (!root.dataset.pointer) settle();
    };
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      delete root.dataset.pointer;
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}

/* ── deck location: start ── */
/* The address keeps the place, as in the HTML deck: #/N is slide N with every step shown, #/N/B is step B. A reload returns to it,
   and a link opens there. An address whose hash belongs to something else, such as a router, is left alone. */
type DeckPlace = { index: number; revealed: number };

function readDeckLocation(count: number, stepsOf: (index: number) => number): DeckPlace | null {
  const found = /^#\/?(\d+)(?:\/(\d+))?$/.exec(typeof window === "undefined" ? "" : window.location.hash);
  if (!found || !count) return null;
  const index = Math.max(0, Math.min(Number(found[1]) - 1, count - 1));
  return { index, revealed: Math.min(Number(found[2] ?? Infinity), stepsOf(index)) };
}

function useDeckLocation({ index, revealed, count, stepsOf, onMove, enabled = true }: DeckPlace & { count: number; stepsOf: (index: number) => number; onMove: (place: DeckPlace) => void; enabled?: boolean }) {
  const hash = `#/${index + 1}${revealed < stepsOf(index) ? `/${revealed}` : ""}`;
  useEffect(() => {
    const own = window.location.hash;
    if (!enabled || own === hash || (own && !/^#\/?\d+(?:\/\d+)?$/.test(own)) || (!own && index === 0 && revealed === 0)) return;
    try {
      window.history.replaceState(window.history.state, "", hash);
    } catch {
      // A sandboxed preview can refuse; the deck works without it.
    }
  }, [enabled, hash]);
  useEffect(() => {
    if (!enabled) return;
    const onHash = () => {
      const place = readDeckLocation(count, stepsOf);
      if (place && window.location.hash !== hash) onMove(place);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [enabled, hash]);
}
/* ── deck location: end ── */

const stepsOf = (index: number) => getSteps(slideData[index]).length;

const notesWindowHtml = `<!doctype html><html><head><meta charset="utf-8"><title></title><style>
body{margin:0;padding:28px 32px;background:#111318;color:#f4f4f5;font:22px/1.5 system-ui,sans-serif}
header{display:flex;gap:22px;align-items:baseline;color:#a1a1aa;font-size:18px;font-variant-numeric:tabular-nums}#clock{color:#fff;font-size:34px;font-weight:700}
h1{margin:18px 0 6px;font-size:24px}#now{margin:14px 0;color:#fde68a;font-size:30px;line-height:1.35}#now:empty{display:none}#note{white-space:pre-wrap}
footer{margin-top:26px;padding-top:14px;border-top:1px solid #3f3f46;color:#a1a1aa;font-size:18px}nav{margin-top:20px}
button{margin-right:10px;padding:10px 20px;border:1px solid #52525b;border-radius:8px;background:#27272a;color:#fff;font:600 17px system-ui;cursor:pointer}</style></head>
<body><header><span id="clock"></span><span id="place"></span></header><h1 id="title"></h1><p id="now"></p><p id="note"></p><footer id="next"></footer><nav><button id="back"></button><button id="forward"></button></nav></body></html>`;

/* Every slide complete, one per page. It exists only while the browser prints. */
function PrintDeck() {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    root.current?.querySelectorAll<HTMLElement>(".print-stage").forEach((stage) => fitStage(stage));
  }, []);
  return (
    <div ref={root} className="print-deck" lang={deckLanguage} aria-hidden="true">
      <style>{"@page { size: 1200px 675px; margin: 0; }"}</style>
      {slideData.map((slide, index) => {
        const mood = getMood(slide);
        return (
          <div key={index} className="deck-container print-page" style={{ ...deckThemeVars(mood), background: mood.background }}>
            <div className="print-stage motion-managed fs-slide-padding" style={{ width: "100%", height: "100%", padding: "52px 56px 64px", overflow: "hidden", position: "relative", background: mood.background }}>
              <SlideRenderer slide={slide} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ────────────────────────── Main Shell ────────────────────────── */

export default function PaperSlideshowProMax() {
  const language = useUiLanguage();
  const [linked] = useState(() => readDeckLocation(slideData.length, stepsOf));
  const [currentSlide, setCurrentSlide] = useState(linked?.index ?? 0);
  const [revealed, setRevealed] = useState(linked?.revealed ?? 0);
  const [showHelp, setShowHelp] = useState(false);
  const [showMotion, setShowMotion] = useState(false);
  const [motion, setMotion] = useState<DeckMotion>(() => Motion.normalize(deckMotion));
  const [replayToken, setReplayToken] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [notesWindow, setNotesWindow] = useState<Window | null>(null);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [blank, setBlank] = useState<"" | "black" | "white">("");
  const [printing, setPrinting] = useState(false);
  const [math, setMath] = useState<"loading" | "late" | "ready">(() => (hasMath(slideData) && !typesetter() ? "loading" : "ready"));
  const navKind = useRef<NavKind>("goto");
  const digits = useRef({ text: "", at: 0 });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const printButton = useRef<HTMLButtonElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const progress = useMemo(() => ((currentSlide + 1) / slideData.length) * 100, [currentSlide]);
  const slide = slideData[currentSlide];
  const buildCount = getSteps(slide).length;
  const mood = getMood(slide);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const goTo = (index: number) => {
    navKind.current = "goto";
    setBlank("");
    const clamped = Math.max(0, Math.min(index, slideData.length - 1));
    setCurrentSlide(clamped);
    setRevealed(getSteps(slideData[clamped]).length);
  };
  const advance = () => {
    setBlank("");
    if (revealed < buildCount) { setRevealed(revealed + 1); return; }
    if (currentSlide < slideData.length - 1) { navKind.current = "next"; setCurrentSlide(currentSlide + 1); setRevealed(0); }
  };
  const retreat = () => {
    setBlank("");
    if (revealed > 0) { setRevealed(revealed - 1); return; }
    if (currentSlide > 0) {
      navKind.current = "prev";
      const previous = currentSlide - 1;
      setCurrentSlide(previous);
      setRevealed(getSteps(slideData[previous]).length);
    }
  };

  const toggleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      wrapperRef.current.requestFullscreen?.();
    }
  };

  usePointerRest();
  useDeckLocation({ index: currentSlide, revealed, count: slideData.length, stepsOf, onMove: (place) => { navKind.current = "goto"; setCurrentSlide(place.index); setRevealed(place.revealed); } });

  /* Scale deck to fit viewport */
  useEffect(() => {
    const shell = deckRef.current?.closest<HTMLElement>(".app-shell");
    const notes = shell?.querySelector<HTMLElement>(".notes-panel");
    const scaleDeck = () => {
      if (!deckRef.current || !shell) return;
      const isFS = !!document.fullscreenElement;
      const { clientWidth, clientHeight } = document.documentElement; // on a phone, innerWidth grows with whatever sticks out of the page
      const gutter = isFS || Math.min(clientWidth, clientHeight) < 600 ? 0 : 24; // a phone has no room to spare
      const below = isFS ? 0 : notes?.offsetHeight ?? 0;
      const s = Math.min((shell.clientWidth - 2 * gutter) / 1200, (clientHeight - 2 * gutter - below) / 675);
      shell.style.padding = `${gutter}px ${gutter}px ${gutter + below}px`;
      deckRef.current.style.transform = `scale(${s})`;
      // The margins shrink the layout box to the scaled slide, so a narrow window centers it.
      deckRef.current.style.margin = isFS ? "" : `${(675 * s - 675) / 2}px ${(1200 * s - 1200) / 2}px`;
    };
    scaleDeck();
    const watch = notes ? new ResizeObserver(scaleDeck) : null; // the notes grow and shrink with their text
    if (notes) watch?.observe(notes);
    window.addEventListener('resize', scaleDeck);
    document.addEventListener('fullscreenchange', scaleDeck);
    document.addEventListener('webkitfullscreenchange', scaleDeck);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', scaleDeck);
      document.removeEventListener('fullscreenchange', scaleDeck);
      document.removeEventListener('webkitfullscreenchange', scaleDeck);
    };
  }, [showNotes]);

  /* Math is typeset before the first slide enters; a slow or blocked CDN holds the deck for two seconds at most. */
  useEffect(() => {
    if (math !== "loading") { if (hasMath(slideData)) void loadMathFonts(); return; }
    const late = window.setTimeout(() => setMath((state) => (state === "loading" ? "late" : state)), 2000);
    loadMath().then(loadMathFonts).then(() => setMath("ready"));
    return () => window.clearTimeout(late);
  }, []);

  /* Loaded ahead, a figure is there when its slide enters and when the deck is printed. */
  useEffect(() => {
    const images: HTMLImageElement[] = [];
    const collect = (value: unknown) => {
      if (!value || typeof value !== "object") return;
      const { src } = value as { src?: unknown };
      if (typeof src === "string") images.push(Object.assign(new Image(), { src }));
      Object.values(value).forEach(collect);
    };
    collect(slideData);
    return () => { images.length = 0; };
  }, []);

  useEffect(() => {
    if (!showNotes && !notesWindow) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [showNotes, notesWindow]);

  const popOutNotes = () => {
    const popup = window.open("", "slider-notes", "width=760,height=620");
    if (!popup) return; // popups are blocked here: the panel stays
    popup.document.open();
    popup.document.write(notesWindowHtml);
    popup.document.close();
    setNotesWindow(popup);
    setShowNotes(false);
  };
  useEffect(() => {
    if (!notesWindow) return;
    if (notesWindow.closed) { setNotesWindow(null); return; }
    const notes = notesFor(currentSlide, revealed);
    const put = (id: string, text: string) => { const el = notesWindow.document.getElementById(id); if (el && el.textContent !== text) el.textContent = text; };
    put("clock", clock(seconds)); put("place", notes.place); put("title", notes.title); put("now", notes.now); put("note", notes.note); put("next", ui("Next: {what}", { what: notes.upcoming })); put("back", ui("Back")); put("forward", ui("Next"));
    notesWindow.document.title = ui("Speaker notes"); notesWindow.document.documentElement.lang = uiLanguage;
  });
  useEffect(() => () => notesWindow?.close(), [notesWindow]);

  /* The printed pages must exist when beforeprint returns. A click is the event React commits that fast. */
  useEffect(() => {
    const before = () => printButton.current?.click();
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, select, textarea, [contenteditable]") || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if ((key === " " || key === "enter") && target?.closest?.("button, a[href]")?.matches(":focus-visible")) return; // a control reached with Tab answers itself
      if (/^[0-9]$/.test(key)) {
        // Digits typed within a second form one slide number, so 1 then 2 reaches slide 12.
        const text = event.timeStamp - digits.current.at < 900 ? digits.current.text + key : key;
        const wanted = Number(text) <= slideData.length ? Number(text) : Number(key);
        digits.current = { text: String(wanted), at: event.timeStamp };
        if (wanted >= 1 && wanted <= slideData.length) goTo(wanted - 1);
        return;
      }
      // Presentation clickers send PageDown, PageUp, and often B or a period.
      if (["arrowright", "arrowdown", "pagedown", "enter"].includes(key) || (key === " " && !event.shiftKey)) { event.preventDefault(); advance(); }
      if (["arrowleft", "arrowup", "pageup", "backspace"].includes(key) || (key === " " && event.shiftKey)) { event.preventDefault(); retreat(); }
      if (key === "home") goTo(0);
      if (key === "end") goTo(slideData.length - 1);
      if (key === "b" || key === ".") setBlank((v) => (v ? "" : "black"));
      if (key === "w") setBlank((v) => (v ? "" : "white"));
      if (key === "f") toggleFullscreen();
      if (key === "escape") { setShowHelp(false); setShowMotion(false); setBlank(""); }
      if (key === "m") setShowMotion((v) => !v);
      if (key === "n") { if (notesWindow && !notesWindow.closed) notesWindow.close(); else setShowNotes((v) => !v); }
      if (key === "?") setShowHelp((v) => !v);
    };
    const onNotesClick = (event: MouseEvent) => {
      const id = (event.target as HTMLElement | null)?.id;
      if (id === "forward") advance();
      if (id === "back") retreat();
    };
    window.addEventListener("keydown", onKeyDown);
    const popup = notesWindow && !notesWindow.closed ? notesWindow : null;
    popup?.addEventListener("keydown", onKeyDown);
    popup?.addEventListener("click", onNotesClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      popup?.removeEventListener("keydown", onKeyDown);
      popup?.removeEventListener("click", onNotesClick);
    };
  }, [currentSlide, revealed, blank, notesWindow]);

  return (
    <>
      <style>{animationCSS}</style>
      <div className="app-shell" lang={deckLanguage}>
        <div
          ref={wrapperRef}
          className="deck-wrapper"
          onTouchStart={(event) => { const t = event.touches[0]; touch.current = event.touches.length === 1 && !(event.target as HTMLElement).closest("button, input, select, .motion-panel, .help-overlay") ? { x: t.clientX, y: t.clientY } : null; }}
          onTouchEnd={(event) => {
            const from = touch.current, t = event.changedTouches[0];
            touch.current = null;
            if (!from || !t || Math.abs(t.clientX - from.x) < 50 || Math.abs(t.clientX - from.x) < Math.abs(t.clientY - from.y)) return;
            if (t.clientX < from.x) advance(); else retreat();
          }}
        >
        <div ref={deckRef} className={`deck-container${mood.noiseOverlay ? ' noise-overlay' : ''}`} style={{ ...deckThemeVars(mood), background: mood.background, border: `1px solid rgba(226,232,240,0.4)`, position: "relative", transition: "background 500ms ease, color 300ms ease" }}>
          {/* Progress bar */}
          <div className="progress-shimmer" style={{ position: "absolute", top: 0, left: 0, height: 4, width: `${progress}%`, transition: "width 320ms ease", zIndex: 5, borderRadius: "0 2px 2px 0" }} />

          {/* Slide content */}
          {math === "loading" ? null : <MotionStage
            slides={slideData}
            index={currentSlide}
            revealed={revealed}
            motion={motion}
            navKind={navKind.current}
            replayToken={replayToken}
            layoutToken={math}
            className="motion-managed fs-slide-padding"
            style={{ width: "100%", height: "100%", padding: "52px 56px 64px", overflow: "hidden", position: "relative", zIndex: 1, background: mood.background }}
          >
            <SlideRenderer slide={slide} revealed={revealed} />
          </MotionStage>}
          <p className="deck-live" aria-live="polite">{ui("Slide {n} of {count}: {title}", { n: currentSlide + 1, count: slideData.length, title: slide.title }) + (buildCount ? ui(", step {step} of {count}", { step: revealed, count: buildCount }) : "")}</p>
          {blank ? <button type="button" className="deck-blank" style={{ background: blank }} onClick={() => setBlank("")} aria-label={ui("Show the slide again")} /> : null}

          {/* Help overlay */}
          {showHelp && (
            <div className="help-overlay" lang={language} style={{ border: `1px solid ${mood.cardBorder}`, background: mood.cardBg }}>
              <div className="help-header">
                <p className="help-title">{ui("Keyboard shortcuts")}</p>
                <button className="help-close" onClick={() => setShowHelp(false)} aria-label={ui("Close help")}><X style={{ width: 16, height: 16 }} /></button>
              </div>
              <ul className="help-list">
                <li>{ui("← / →, Space, PageUp / PageDown: back / next")}</li>
                <li>{ui("Type a number: jump to that slide")}</li>
                <li>{ui("Home / End: first or last slide")}</li>
                <li>{ui("N: speaker notes")}</li>
                <li>{ui("B / W: black or white screen")}</li>
                <li>{ui("F: fullscreen")}</li>
                <li>{ui("M: motion graphics")}</li>
                <li>{ui("Ctrl or ⌘ P: print or save as PDF")}</li>
                <li>{ui("Esc: close overlays")}</li>
              </ul>
              <LanguageSwitch />
            </div>
          )}

          {showMotion && <MotionPanel motion={motion} onChange={(next) => setMotion(Motion.normalize(next))} onReplay={() => setReplayToken((value) => value + 1)} onClose={() => setShowMotion(false)} />}

          {/* Controls */}
          <div className="controls-bar" lang={language} role="toolbar" aria-label={ui("Presentation controls")}>
            <button className="control-button" onClick={retreat} title={ui("Previous presenter beat")} aria-label={ui("Previous presenter beat")} disabled={currentSlide === 0 && revealed === 0}><ChevronLeft style={{ width: 16, height: 16 }} /></button>
            <button className="control-button" onClick={advance} title={ui("Next presenter beat")} aria-label={ui("Next presenter beat")} disabled={currentSlide === slideData.length - 1 && revealed >= buildCount}><ChevronRight style={{ width: 16, height: 16 }} /></button>
            <span className="control-counter">{currentSlide + 1} / {slideData.length}{buildCount ? ` · ${revealed}/${buildCount}` : ""}</span>
            <button className="control-button" onClick={() => setShowMotion((v) => !v)} title={ui("Motion graphics")} aria-label={ui("Motion graphics")} aria-pressed={showMotion}><Sparkles style={{ width: 16, height: 16 }} /></button>
            <button className="control-button" onClick={() => { if (notesWindow && !notesWindow.closed) notesWindow.close(); else setShowNotes((v) => !v); }} title={ui("Speaker notes")} aria-label={ui("Speaker notes")} aria-pressed={showNotes || Boolean(notesWindow)}><StickyNote style={{ width: 16, height: 16 }} /></button>
            <button className="control-button" onClick={toggleFullscreen} title={ui("Fullscreen")} aria-label={ui("Fullscreen")}><Maximize style={{ width: 16, height: 16 }} /></button>
            <button className="control-button" onClick={() => setShowHelp(v => !v)} title={ui("Help")} aria-label={ui("Help")}><HelpCircle style={{ width: 16, height: 16 }} /></button>
          </div>
        </div>
        </div>
        {showNotes ? <NotesPanel index={currentSlide} revealed={revealed} seconds={seconds} onPopOut={popOutNotes} onResetClock={() => { setStartedAt(Date.now()); setNow(Date.now()); }} onClose={() => setShowNotes(false)} /> : null}
        <button ref={printButton} type="button" hidden tabIndex={-1} onClick={() => setPrinting(true)} />
      </div>
      {printing ? <PrintDeck /> : null}
    </>
  );
}
