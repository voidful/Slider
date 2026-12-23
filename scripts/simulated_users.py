"""Two hundred people who might present, read, edit, or embed a deck: who they are, the plan their agent writes, and what they need.

simulate_users.py renders each plan and does what the person does in a real browser. Everything here follows from the person's number,
so a finding can be repeated with `simulate_users.py --only 57`.
"""
from __future__ import annotations

import base64
import random
from typing import Any

# archetype: (title, targets to use, viewport, input, needs beyond opening and reading every slide)
ARCHETYPES: dict[str, dict[str, Any]] = {
    "first-talk": {"who": "gives a first conference talk and leans on the notes", "input": "arrows", "needs": ["notes", "reload", "walk"], "features": ["notes", "reveals"]},
    "clicker": {"who": "speaks with a presentation clicker on a 4:3 projector", "view": (1024, 768), "input": "clicker", "needs": ["walk", "blank"], "features": ["notes", "reveals"]},
    "short-of-time": {"who": "skips slides and presses faster than the animation", "input": "space", "needs": ["jump", "fast", "walk"], "features": ["reveals", "many"]},
    "keynote": {"who": "wants the figures to move and explain", "input": "arrows", "needs": ["motion", "walk"], "features": ["scene", "chart", "focus", "equation", "reveals"], "motion": "cinematic"},
    "theorist": {"who": "shows one equation after another", "input": "arrows", "needs": ["motion", "print"], "features": ["equation", "math-text", "long-equation"]},
    "experimentalist": {"who": "shows result tables and numbers", "input": "arrows", "needs": ["walk", "print"], "features": ["table", "metrics", "chart", "wide-table"]},
    "vision": {"who": "has image files next to the plan and zooms into them", "input": "arrows", "needs": ["motion", "print"], "features": ["figure", "focus", "local-image", "atmosphere"]},
    "multilingual": {"who": "mixes languages and scripts on one slide", "input": "arrows", "needs": ["walk", "print"], "features": ["mixed-script", "table", "comparison"]},
    "economist": {"who": "writes dollar amounts and percentages", "input": "space", "needs": ["walk"], "features": ["currency", "metrics", "table", "comparison"]},
    "clinician": {"who": "reports intervals and limitations and hands out a PDF", "input": "arrows", "needs": ["print", "walk"], "features": ["plus-minus", "limitations", "table"]},
    "teacher": {"who": "teaches from a long deck and moves around in it", "input": "arrows", "needs": ["jump", "overview", "speed", "link"], "features": ["long", "timeline", "equation"]},
    "online-meeting": {"who": "shares the browser window in a call", "view": (1440, 900), "input": "arrows", "needs": ["pointer", "presenter", "walk"], "features": ["notes", "reveals"]},
    "tablet": {"who": "presents from a tablet with swipes", "view": (1180, 820), "touch": True, "input": "swipe", "needs": ["walk", "fits"], "features": ["figure", "reveals"]},
    "phone": {"who": "opens the shared link on a phone", "view": (390, 844), "touch": True, "input": "swipe", "needs": ["fits", "walk", "link"], "features": ["figure", "metrics"]},
    "screen-reader": {"who": "listens to the deck", "input": "arrows", "needs": ["names", "announce", "handout"], "features": ["figure", "table", "chart"]},
    "keyboard-only": {"who": "uses no pointer at all", "input": "arrows", "needs": ["tab", "walk"], "features": ["reveals"]},
    "motion-sensitive": {"who": "asks the system for less motion", "input": "arrows", "reduced": True, "needs": ["still", "walk"], "features": ["scene", "chart", "focus", "reveals"]},
    "low-vision": {"who": "zooms the browser to 200% and enlarges its font", "view": (720, 450), "scale": 2, "input": "arrows", "needs": ["font", "fits", "walk"], "features": ["metrics", "limitations", "atmosphere"]},
    "no-network": {"who": "speaks in a room without internet", "input": "arrows", "offline": True, "needs": ["disk", "walk", "print"], "features": ["equation", "math-text", "figure"]},
    "co-author": {"who": "fixes wording in the browser and sends the deck on", "targets": ("html",), "input": "arrows", "needs": ["edit", "audience-copy"], "features": ["notes", "table"]},
    "advisor": {"who": "reviews the deck and asks for changes", "targets": ("html", "project"), "input": "arrows", "needs": ["comment", "link"], "features": ["metrics", "figure"]},
    "archivist": {"who": "uploads the slides as a PDF", "input": "arrows", "needs": ["print"], "features": ["scene", "chart", "equation", "table", "figure", "atmosphere"]},
    "embedder": {"who": "puts the component on a site with its own router", "targets": ("single",), "input": "arrows", "needs": ["router", "walk", "notes"], "features": ["notes", "reveals", "comparison"]},
    "agent": {"who": "lets an agent write the plan in its own words", "input": "arrows", "needs": ["walk"], "features": ["odd-plan", "table", "metrics", "equation"]},
    "big-screen": {"who": "fills a 4K wall or an ultrawide display", "view": (3440, 1440), "input": "wheel", "needs": ["fits", "walk", "motion"], "features": ["figure", "metrics", "chart"]},
}

FIELDS = {
    "en": ["speech recognition", "protein folding", "traffic forecasting", "graph learning", "robot grasping", "weather models", "code generation", "medical imaging", "reading comprehension", "labor economics", "materials discovery", "music transcription"],
    "zh-Hant": ["語音辨識", "蛋白質摺疊", "交通預測", "圖神經網路", "機器人抓取", "天氣模型", "程式碼生成", "醫學影像", "閱讀理解", "勞動經濟"],
    "zh-Hans": ["语音识别", "蛋白质折叠", "交通预测", "图神经网络", "机器人抓取", "天气模型", "代码生成", "医学影像"],
    "ja": ["音声認識", "タンパク質の折りたたみ", "交通予測", "グラフ学習", "ロボットの把持", "気象モデル"],
    "ko": ["음성 인식", "단백질 접힘", "교통 예측", "그래프 학습", "로봇 파지", "기상 모델"],
    "de": ["Spracherkennung", "Proteinfaltung", "Verkehrsprognosen", "Lernen auf Graphen", "Robotergreifen"],
    "fr": ["reconnaissance vocale", "repliement des protéines", "prévision du trafic", "apprentissage sur graphes"],
    "es": ["reconocimiento de voz", "plegamiento de proteínas", "predicción del tráfico", "aprendizaje en grafos"],
}
# {f} is the field, {n} and {m} are numbers.
WORDS: dict[str, dict[str, Any]] = {
    "en": {"cover": "Masked prediction improves {f}", "sub": "A. Lin, B. Chen, and C. Rossi", "problem": ["Labels for {f} are scarce and expensive", "Current {f} systems fail outside the lab", "Most data for {f} has no labels"], "key": ["One idea changes what the model can learn from raw data.", "The gain grows as the labels run out.", "Every step is trained with the same objective."], "bullets": ["Annotation takes {n} minutes per sample", "Models trained on one domain fail on the next", "Raw data grows by {m}% a year", "A small team can label only a fraction", "Errors cluster in rare cases"], "method": "Hide part of the input and predict it", "result": "We beat the best baseline by {n} points", "limits": "What we have not shown yet", "take": "Hide, predict, transfer", "note": "Pause here and ask who has labeled data by hand.", "ours": "Ours", "base": "Baseline", "steps": ["Collect", "Mask", "Predict", "Transfer"], "model": "Model", "acc": "Accuracy", "cost": "Cost"},
    "zh-Hant": {"cover": "以遮罩預測改進{f}", "sub": "林安、陳博、羅西", "problem": ["{f}的標註資料稀少又昂貴", "現有的{f}系統離開實驗室就失效", "{f}的大多數資料沒有標註"], "key": ["一個想法改變了模型能從原始資料學到的東西。", "標註越少，優勢越明顯。", "每一步都用同一個目標函數訓練。"], "bullets": ["每筆樣本需要 {n} 分鐘標註", "在一個領域訓練的模型，換了領域就失效", "原始資料每年成長 {m}%", "小團隊只能標註其中一小部分", "錯誤集中在罕見情況"], "method": "遮住一部分輸入，再把它預測回來", "result": "我們比最好的基準高出 {n} 個百分點", "limits": "我們還沒有證明的事", "take": "遮住、預測、遷移", "note": "在這裡停一下，問聽眾誰親手標註過資料。", "ours": "本方法", "base": "基準", "steps": ["蒐集", "遮罩", "預測", "遷移"], "model": "模型", "acc": "準確率", "cost": "成本"},
    "zh-Hans": {"cover": "用掩码预测改进{f}", "sub": "林安、陈博、罗西", "problem": ["{f}的标注数据稀缺而昂贵", "现有的{f}系统离开实验室就失效", "{f}的大多数数据没有标注"], "key": ["一个想法改变了模型能从原始数据学到的东西。", "标注越少，优势越明显。", "每一步都用同一个目标函数训练。"], "bullets": ["每个样本需要 {n} 分钟标注", "在一个领域训练的模型，换了领域就失效", "原始数据每年增长 {m}%", "小团队只能标注其中一小部分", "错误集中在罕见情况"], "method": "遮住一部分输入，再把它预测回来", "result": "我们比最好的基线高出 {n} 个百分点", "limits": "我们还没有证明的事", "take": "遮住、预测、迁移", "note": "在这里停一下，问听众谁亲手标注过数据。", "ours": "本方法", "base": "基线", "steps": ["收集", "掩码", "预测", "迁移"], "model": "模型", "acc": "准确率", "cost": "成本"},
    "ja": {"cover": "マスク予測で{f}を改善する", "sub": "林、陳、ロッシ", "problem": ["{f}のラベルは少なく、高価である", "現在の{f}は実験室の外で失敗する", "{f}のデータの多くにはラベルがない"], "key": ["一つの考えが、生データから学べることを変える。", "ラベルが少ないほど、差は広がる。", "すべての段階を同じ目的関数で学習する。"], "bullets": ["1 件のラベル付けに {n} 分かかる", "ある分野で学習したモデルは次の分野で失敗する", "生データは毎年 {m}% 増える", "小さなチームでは一部しか付けられない", "誤りはまれな場合に集中する"], "method": "入力の一部を隠し、それを予測する", "result": "最良の基準を {n} ポイント上回った", "limits": "まだ示せていないこと", "take": "隠す、予測する、転移する", "note": "ここで一度止まり、自分でラベルを付けた人を尋ねる。", "ours": "提案手法", "base": "基準", "steps": ["集める", "隠す", "予測する", "転移する"], "model": "モデル", "acc": "精度", "cost": "費用"},
    "ko": {"cover": "마스크 예측으로 {f} 개선하기", "sub": "임안, 진보, 로시", "problem": ["{f}의 라벨은 부족하고 비싸다", "현재의 {f} 시스템은 실험실 밖에서 실패한다", "{f} 데이터의 대부분은 라벨이 없다"], "key": ["하나의 생각이 원시 데이터에서 배울 수 있는 것을 바꾼다.", "라벨이 적을수록 차이가 커진다.", "모든 단계를 같은 목적 함수로 학습한다."], "bullets": ["표본 하나에 {n}분이 걸린다", "한 분야에서 학습한 모델은 다음 분야에서 실패한다", "원시 데이터는 해마다 {m}% 늘어난다", "작은 팀은 일부만 라벨링할 수 있다", "오류는 드문 경우에 몰린다"], "method": "입력의 일부를 가리고 다시 예측한다", "result": "가장 좋은 기준보다 {n}포인트 높다", "limits": "아직 보이지 못한 것", "take": "가리고, 예측하고, 옮긴다", "note": "여기서 잠시 멈추고 직접 라벨링한 사람이 있는지 묻는다.", "ours": "제안 방법", "base": "기준", "steps": ["수집", "가리기", "예측", "전이"], "model": "모델", "acc": "정확도", "cost": "비용"},
    "de": {"cover": "Maskierte Vorhersage verbessert {f}", "sub": "A. Lin, B. Chen und C. Rossi", "problem": ["Annotierte Daten für {f} sind knapp und teuer", "Heutige Systeme für {f} versagen außerhalb des Labors", "Die meisten Daten für {f} sind nicht annotiert"], "key": ["Eine Idee verändert, was das Modell aus Rohdaten lernen kann.", "Der Vorsprung wächst, je weniger Annotationen es gibt.", "Jeder Schritt wird mit derselben Zielfunktion trainiert."], "bullets": ["Eine Annotation dauert {n} Minuten", "Modelle scheitern beim Wechsel der Domäne", "Rohdaten wachsen um {m} % pro Jahr", "Ein kleines Team schafft nur einen Bruchteil", "Fehler häufen sich in seltenen Fällen"], "method": "Einen Teil der Eingabe verdecken und vorhersagen", "result": "Wir übertreffen die beste Vergleichsmethode um {n} Punkte", "limits": "Was wir noch nicht gezeigt haben", "take": "Verdecken, vorhersagen, übertragen", "note": "Hier kurz innehalten und fragen, wer schon annotiert hat.", "ours": "Unser Ansatz", "base": "Vergleichsmethode", "steps": ["Sammeln", "Maskieren", "Vorhersagen", "Übertragen"], "model": "Modell", "acc": "Genauigkeit", "cost": "Kosten"},
    "fr": {"cover": "La prédiction masquée améliore la {f}", "sub": "A. Lin, B. Chen et C. Rossi", "problem": ["Les annotations pour la {f} sont rares et chères", "Les systèmes actuels échouent hors du laboratoire", "La plupart des données ne sont pas annotées"], "key": ["Une idée change ce que le modèle apprend des données brutes.", "Le gain augmente quand les annotations manquent.", "Chaque étape suit le même objectif."], "bullets": ["Annoter un exemple prend {n} minutes", "Un modèle entraîné sur un domaine échoue sur le suivant", "Les données brutes augmentent de {m} % par an", "Une petite équipe n'en annote qu'une partie", "Les erreurs se concentrent sur les cas rares"], "method": "Cacher une partie de l'entrée et la prédire", "result": "Nous dépassons la meilleure référence de {n} points", "limits": "Ce que nous n'avons pas encore montré", "take": "Cacher, prédire, transférer", "note": "Faire une pause et demander qui a déjà annoté des données.", "ours": "Notre méthode", "base": "Référence", "steps": ["Collecter", "Masquer", "Prédire", "Transférer"], "model": "Modèle", "acc": "Exactitude", "cost": "Coût"},
    "es": {"cover": "La predicción enmascarada mejora el {f}", "sub": "A. Lin, B. Chen y C. Rossi", "problem": ["Las etiquetas para el {f} son escasas y caras", "Los sistemas actuales fallan fuera del laboratorio", "La mayoría de los datos no tiene etiquetas"], "key": ["Una idea cambia lo que el modelo aprende de los datos.", "La ventaja crece cuando faltan etiquetas.", "Cada paso se entrena con el mismo objetivo."], "bullets": ["Etiquetar una muestra lleva {n} minutos", "Un modelo entrenado en un dominio falla en el siguiente", "Los datos crecen un {m} % al año", "Un equipo pequeño etiqueta solo una parte", "Los errores se concentran en casos raros"], "method": "Ocultar parte de la entrada y predecirla", "result": "Superamos la mejor referencia por {n} puntos", "limits": "Lo que aún no hemos demostrado", "take": "Ocultar, predecir, transferir", "note": "Hacer una pausa y preguntar quién ha etiquetado datos.", "ours": "Nuestro método", "base": "Referencia", "steps": ["Reunir", "Ocultar", "Predecir", "Transferir"], "model": "Modelo", "acc": "Exactitud", "cost": "Coste"},
}
LANGUAGES = ["en", "zh-Hant", "en", "ja", "en", "zh-Hans", "zh-Hant", "de", "en", "ko", "en", "fr", "zh-Hant", "en", "es", "en"]
VENUES = ["iclr", "neurips", "ACL", "cvpr", "ICASSP 2026", "Nature Methods seminar", "PhD defense", "ACM CHI '26", "R&D <all hands>", "臺大電機所演講"]
THEMES = ["zinc-editorial", "deep-navy-academic", "monochrome-impeccable"]
MOODS = ["cinematic", "editorial", "gradient-mesh", "glass", "warm", "navy", "minimal", "celebration"]
MOTIONS = ["editorial", "subtle", "kinetic", "cinematic", "digital"]
EQUATIONS = ["\\mathcal{L} = -\\sum_{t \\in M} \\log p_\\theta(x_t \\mid \\tilde{x})", "\\mathrm{Attention}(Q, K, V) = \\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V", "$$\\hat{\\theta} = \\arg\\min_\\theta \\mathbb{E}\\left[\\lVert y - f_\\theta(x) \\rVert^2\\right]$$", "E = mc^2"]
LONG_EQUATION = "\\mathcal{L}(\\theta) = \\underbrace{-\\sum_{i=1}^{N} \\log p_\\theta(y_i \\mid x_i)}_{\\text{fit}} + \\lambda \\underbrace{\\mathrm{KL}\\left(q_\\phi(z \\mid x) \\,\\Vert\\, p(z)\\right)}_{\\text{prior}} + \\beta \\sum_{j} \\lVert \\nabla_\\theta f_j \\rVert_2^2"


def _svg(kind: int) -> bytes:
    """A figure with panels, axes, and labels, wide or tall."""
    width, height = [(960, 540), (640, 720), (1400, 420)][kind % 3]
    cells = "".join(f'<rect x="{40 + i * (width - 80) / 3:.0f}" y="60" width="{(width - 140) / 3:.0f}" height="{height - 140}" rx="10" fill="{color}" stroke="#1e3a8a" stroke-width="3"/><text x="{40 + (i + .45) * (width - 80) / 3:.0f}" y="{height / 2:.0f}" font-size="30" text-anchor="middle" fill="#111">({chr(97 + i)})</text>' for i, color in enumerate(("#dbeafe", "#dcfce7", "#fee2e2")))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}"><rect width="{width}" height="{height}" fill="#fff"/>{cells}<path d="M40 {height - 40}H{width - 40}" stroke="#111" stroke-width="3"/></svg>'.encode()


def figure(kind: int) -> str:
    return "data:image/svg+xml;base64," + base64.b64encode(_svg(kind)).decode()


def scene_block(w: dict[str, Any]) -> dict[str, Any]:
    """Four steps in a row, linked one press at a time, then a closer look at the last."""
    boxes = "".join(f"<g id='step{i}'><rect x='{40 + i * 270}' y='150' width='210' height='110' rx='14' fill='var(--panel)' stroke='var(--accent)' stroke-width='3'/><text x='{145 + i * 270}' y='214' font-size='26' font-weight='700' text-anchor='middle' fill='var(--text)'>{step}</text></g>" for i, step in enumerate(w["steps"]))
    links = "".join(f"<path id='link{i}' d='M{252 + i * 270} 205H{306 + i * 270}' stroke='var(--muted)' stroke-width='4' fill='none'/>" for i in range(3))
    beats = [{"note": w["note"], "cues": ["#step0"]}, {"note": w["key"][0], "cues": ["#link0", "#step1"]}, {"cues": ["#link1", "#step2", "#link2", "#step3", {"target": "#link2", "effect": "flow"}]}, {"cues": [{"target": "#step3", "effect": "camera", "pad": 40}]}]
    return {"type": "scene", "content": {"svg": f"<svg viewBox='0 0 1100 420'>{links}{boxes}</svg>", "alt": " → ".join(w["steps"]), "beats": beats}}


def chart_block(w: dict[str, Any], rng: random.Random, turn: int) -> dict[str, Any]:
    names = [f"{w['base']} A", f"{w['base']} B", w["ours"]]
    values = lambda: sorted(round(rng.uniform(60, 92), 1) for _ in names)
    bars = lambda: [{"label": name, "value": value, **({"highlight": True} if name == names[-1] else {})} for name, value in zip(names, values())]
    if turn % 4 == 3:
        return {"type": "chart", "content": {"kind": "line", "source": "Figure 3", "x": {"label": w["cost"]}, "y": {"label": w["acc"]}, "series": [{"name": name, "points": [[x, round(50 + 9 * x + 5 * i + rng.uniform(-1, 1), 1)] for x in range(1, 5)], **({"highlight": True} if i == 2 else {})} for i, name in enumerate(names)]}}
    content: dict[str, Any] = {"kind": ["hbar", "bar", "dot"][turn % 4], "unit": "%", "source": "Table 2", "data": bars()}
    if turn % 2:
        content["frames"] = [{"name": "Set A", "data": content.pop("data")}, {"name": "Set B", "data": bars()}]
    return {"type": "chart", "content": content}


def person(number: int) -> dict[str, Any]:
    """The person with this number, 1 to 200: 25 kinds of people, 8 of each."""
    names = list(ARCHETYPES)
    kind = names[(number - 1) % len(names)]
    turn = (number - 1) // len(names)
    rng = random.Random(number * 7919)
    traits = ARCHETYPES[kind]
    targets = traits.get("targets", ("html", "single", "project"))
    # Three of eight use the HTML deck when all targets fit; numbers and turns spread the rest.
    target = targets[(turn + names.index(kind)) % len(targets)]
    language = LANGUAGES[(number * 5 + turn * 3) % len(LANGUAGES)]
    field = FIELDS[language][(number + turn) % len(FIELDS[language])]
    width, height = traits.get("view", [(1280, 720), (1920, 1080), (1366, 768), (1536, 864)][turn % 4])
    if kind == "phone" and turn % 2:
        width, height = height, width
    if kind == "big-screen" and turn % 2:
        width, height = 3840, 2160
    return {
        "id": number, "kind": kind, "who": traits["who"], "target": target, "language": language, "field": field,
        "viewport": [width, height], "scale": traits.get("scale", 1), "touch": bool(traits.get("touch")), "input": traits["input"],
        "reduced": bool(traits.get("reduced")), "offline": bool(traits.get("offline")), "darkSystem": turn % 4 == 3,
        "theme": THEMES[(number + turn) % 3], "mood": MOODS[(number + turn) % 8], "venue": VENUES[(number * 3 + turn) % len(VENUES)],
        "motion": traits.get("motion", MOTIONS[(number + turn) % 5]), "needs": ["open", "read", *traits["needs"]], "features": traits["features"], "turn": turn,
    }


def plan(who: dict[str, Any]) -> list[dict[str, Any]]:
    """The slides this person brings, before any normalization."""
    rng = random.Random(who["id"] * 104729)
    w, has = WORDS[who["language"]], set(who["features"])
    fill = lambda text: text.replace("{f}", who["field"]).replace("{n}", f"{rng.randint(2, 9)}").replace("{m}", str(rng.randint(12, 60)))
    some = lambda count: [fill(text) for text in rng.sample(w["bullets"], count)]
    number = lambda: f"{rng.uniform(55, 95):.1f}"
    note = {"speakerNote": fill(w["note"])}
    methods = [f"{w['base']} A", f"{w['base']} B", w["ours"]]
    image = lambda: {"src": figure(rng.randrange(3)), "alt": fill(w["method"]), "caption": f"Figure {rng.randint(1, 6)}"}
    table = {"headers": [w["model"], w["acc"], w["cost"]], "rows": [[name, number(), f"{rng.randint(2, 40)}"] for name in methods[:2]] + [{"cells": [methods[2], number(), "1"], "best": True}], "caption": "Table 2"}
    slides: list[dict[str, Any]] = [{"layout": "cover", "title": fill(w["cover"]), "subtitle": w["sub"], **note}]
    add = lambda layout, title, **fields: slides.append({"layout": layout, "title": fill(title), **note, **fields})
    problem = rng.choice(w["problem"])
    bullets = some(3)
    add("problem-framing", problem, keyMessage=w["key"][0], bullets=bullets, **({"revealOrder": ["bullets.0", {"reveal": "bullets.1", "note": w["key"][1]}, "bullets.2"]} if "reveals" in has else {}))
    if "currency" in has:
        add("bullets", w["problem"][1], bullets=[f"$5M to $10M ({w['cost']})", f"${rng.randint(20, 90)} → ${rng.randint(5, 19)} (−{rng.randint(20, 60)}%)", "US$1.2B, €900M, £80k"], keyMessage="$30 / $50 / $70")
    if "mixed-script" in has:
        add("comparison", w["method"], comparisonLeft={"label": "English", "items": ["Speech is everywhere", "naïve café, Δ=0.5"]}, comparisonRight={"label": "中文／日本語／한국어", "items": ["語音無所不在", "音声はどこにでもある", "음성은 어디에나 있다"]})
    elif "comparison" in has:
        add("comparison", w["method"], comparisonLeft={"label": w["base"], "items": some(2)}, comparisonRight={"label": w["ours"], "items": some(2)})
    if "figure" in has or "local-image" in has:
        visual = image()
        if "local-image" in has:
            visual["src"] = f"figures/panel {who['turn'] % 3}.svg"
        add(["method-overview", "split", "diagram", "qualitative-evidence"][who["turn"] % 4], w["method"], keyMessage=w["key"][1], bullets=some(2), visual=visual, **({"revealOrder": [{"focus": "visual", "region": [0.02, 0.05, 0.32, 0.8]}, {"focus": "visual", "region": [0.62, 0.05, 0.34, 0.8]}]} if "focus" in has else {}))
    if "timeline" in has:
        add("timeline", w["method"], timelineSteps=w["steps"], keyMessage=w["key"][2])
    if "equation" in has:
        add("objective", w["method"], equation=rng.choice(EQUATIONS), equationExplain=f"$x$: {w['steps'][0]}, $\\theta$: {w['model']}", keyMessage=w["key"][2])
    if "long-equation" in has:
        add("objective", w["key"][2].rstrip(".。"), equation=LONG_EQUATION, bullets=some(2))
        slides.append({"title": "derivation", **note, "contentBlocks": [{"type": "heading", "content": fill(w["method"])}, {"type": "equation", "content": EQUATIONS[0]}, {"type": "text", "content": f"{w['steps'][1]} $\\rightarrow$ {w['steps'][2]}"}, {"type": "equation", "content": EQUATIONS[1], "explanation": "$d_k$"}]})
    if "math-text" in has:
        add("bullets", f"{w['method']}: $O(n \\log n)$", bullets=[f"$\\alpha = 0.{rng.randint(1, 9)}$, $\\beta_{{t}} \\to 0$", f"{w['steps'][1]} $x_t$", "\\(p < 0.05\\)"])
    if "scene" in has:
        slides.append({"title": fill(w["method"]), "layout": "diagram", **note, "contentBlocks": [{"type": "heading", "content": fill(w["method"])}, scene_block(w)]})
    if "metrics" in has:
        add("metrics" if who["turn"] % 2 else "hero-stat", w["result"], keyMessage=w["key"][1], metrics=[{"label": w["acc"], "value": f"{number()}%", "detail": w["ours"], "delta": "positive"}, {"label": w["cost"], "value": f"−{rng.randint(10, 60)}%", "detail": w["base"], "delta": "positive"}, {"label": w["steps"][0], "value": rng.randint(0, 9)}])
    if "chart" in has:
        slides.append({"title": fill(w["result"]), "layout": "metrics", **note, "keyMessage": w["key"][1], "contentBlocks": [{"type": "heading", "content": fill(w["result"])}, chart_block(w, rng, who["turn"])]})
    if "table" in has:
        add(["result-table", "table-focus", "result-table-focus"][who["turn"] % 3], w["result"], keyMessage=w["key"][1], table=table)
    if "wide-table" in has:
        add("result-table", w["result"], table={"headers": [w["model"], *[f"Set {i}" for i in range(1, 8)]], "rows": [[name, *[number() for _ in range(7)]] for name in [*methods, "GNMT", "ByteNet", "ConvS2S"]]})
    if "plus-minus" in has:
        add("result-table", w["result"], table={"headers": [w["model"], "HR (95% CI)", "p"], "rows": [[methods[0], "0.81 (0.70–0.94)", "0.006"], [methods[2], "0.62 ± 0.05", "<0.001"]]}, bullets=["81.2 ± 0.3", "n = 1,204"])
    if "atmosphere" in has:
        add("bullets", w["problem"][2], bullets=some(2), atmosphere=["dramatic", "warm", "cool", "vibrant"][who["turn"] % 4], callout=w["key"][1])
        slides.append({"title": fill(w["result"]), **note, "atmosphere": ["dramatic", "warm", "cool", "vibrant"][who["turn"] % 4], "contentBlocks": [{"type": "label", "content": w["ours"]}, {"type": "heading", "content": fill(w["result"])}, {"type": "metric-grid", "content": [{"label": w["acc"], "value": number(), "delta": "positive"}, {"label": w["cost"], "value": "0"}]}, {"type": "quote", "content": w["key"][0], "attribution": w["sub"]}]})
    if "odd-plan" in has:
        slides += [
            {"title": fill(w["method"]), "key_message": w["key"][0], "bullets": [{"label": w["steps"][0], "detail": w["steps"][1]}, w["key"][1]], "speaker_note": fill(w["note"])},
            {"title": fill(w["result"]), "layout": "result-table", "table": {"columns": [w["model"], w["acc"]], "rows": [{w["model"]: name, w["acc"]: number()} for name in methods]}, "metrics": {w["acc"]: number(), w["cost"]: 0}},
            {"title": fill(w["method"]), "content_blocks": [{"type": "text", "text": w["key"][2]}, {"type": "timeline", "steps": [{"label": step} for step in w["steps"]]}, {"type": "quote", "content": {"text": w["key"][0], "author": w["sub"]}}, {"type": "table", "headers": ["A", "B"], "rows": [[1, 2]]}]},
            {"title": fill(w["method"]), "layout": "timeline", "timeline_steps": w["steps"], "equation": {"latex": EQUATIONS[1]}},
            {"title": f"**{fill(w['result'])}**", "bullets": [f"- **{w['acc']}**: {w['key'][1]}", f"- `{w['steps'][0]}` → *{w['steps'][1]}*", "- 2 * 3 = 6"]},
        ]
    if "limitations" in has or who["id"] % 3 == 0:
        add("limitations", w["limits"], keyMessage=w["key"][2], bullets=some(2))
    while "long" in has and len(slides) < 42 or "many" in has and len(slides) < 14:
        add(rng.choice(["bullets", "problem-framing", "contribution", "prior-gap"]), rng.choice(w["problem"]), keyMessage=rng.choice(w["key"]), bullets=some(rng.randint(2, 4)), **({"revealOrder": ["bullets.0", "bullets.1"]} if "reveals" in has else {}))
    add("takeaway", w["take"], keyMessage=w["key"][0])
    return slides
