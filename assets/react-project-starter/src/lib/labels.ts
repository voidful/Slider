import type { Slide } from "../types";
import { deckLanguage, venuePreset } from "./presentationConfig";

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
