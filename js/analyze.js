/* ==========================================================================
   analyze.js — 계산 결과(saju.js) + 콘텐츠(content.js) → 화면·리포트용 해석 모델
   웹 미리보기와 PDF 리포트가 같은 모델을 쓰도록 모든 문장 조합을 여기서 한다.
   ========================================================================== */
(function (global) {
  "use strict";
  var E = global.SajuEngine, C = global.SAJU_CONTENT;

  function pickPillar(saju) { return C.dayPillars[saju.dayGanzi]; }
  function pickStem(saju) { return C.dayStems[saju.dayStem]; }
  function band(score) {
    for (var i = 0; i < C.scoreBands.length; i++) if (score >= C.scoreBands[i].min) return C.scoreBands[i];
    return C.scoreBands[C.scoreBands.length - 1];
  }
  function godOf(name) { return C.gods[name]; }
  function relOf(name) { return C.relations[name] || C.relations["무관"]; }

  /* ---------- 원국 ---------- */
  function buildChart(saju) {
    var keys = ["year", "month", "day", "hour"];
    var labels = { year: "연주", month: "월주", day: "일주", hour: "시주" };
    var godsMap = { year: saju.stemGods.year, month: saju.stemGods.month, day: "일간", hour: saju.stemGods.hour };
    var rows = keys.map(function (k) {
      var p = saju.pillars[k];
      if (!p) return { key: k, label: labels[k], empty: true, note: "시간 모름" };
      return {
        key: k, label: labels[k],
        stem: E.STEMS[p.stem], stemKr: E.STEMS_KR[p.stem], branch: E.BRANCHES[p.branch], branchKr: E.BRANCHES_KR[p.branch],
        stemElem: E.ELEMS[E.STEM_ELEM[p.stem]], branchElem: E.ELEMS[E.BRANCH_ELEM[p.branch]],
        stemColor: E.ELEM_COLORS[E.STEM_ELEM[p.stem]], branchColor: E.ELEM_COLORS[E.BRANCH_ELEM[p.branch]],
        stemGod: godsMap[k], branchGod: saju.branchGods[k] === "일지" ? "본인 자리" : saju.branchGods[k],
        isDay: k === "day"
      };
    });
    return {
      rows: rows,
      dayPillar: saju.text.dayPillar, dayPillarKr: saju.kr.dayPillar,
      unknownTime: saju.unknownTime
    };
  }

  /* ---------- 오행 ---------- */
  function buildOhaeng(saju) {
    var total = saju.total;
    var rows = E.ELEMS.map(function (el, i) {
      var c = saju.counts[i], pct = Math.round(c / total * 100);
      var state = "적정";
      if (c === 0) state = "없음";
      else if (pct >= 40) state = "과다";
      else if (pct <= 10) state = "부족";
      return { key: el, hanja: E.ELEMS_HANJA[i], count: c, pct: pct, color: E.ELEM_COLORS[i], state: state };
    });
    var min = Math.min.apply(null, saju.counts);
    var max = Math.max.apply(null, saju.counts);
    var lackIdx = saju.counts.indexOf(min);
    var overIdx = saju.counts.indexOf(max);
    var lack = C.elements[lackIdx], over = C.elements[overIdx];
    var balanced = (max - min) <= 1;
    var summary;
    if (balanced) {
      summary = "다섯 기운이 고르게 자리한 사주예요. 어느 하나에 치우치지 않아 상황이 바뀌어도 중심을 잡기 쉽습니다. 큰 기복 없이 꾸준히 쌓는 방식이 잘 맞아요.";
    } else {
      summary = "이 사주는 " + lack.key + "(" + lack.h + ")의 기운이 " + (min === 0 ? "거의 비어 있고" : "적은 편이고") +
        ", " + over.key + "(" + over.h + ")의 기운이 " + (max / total >= 0.375 ? "유난히 강합니다" : "상대적으로 강합니다") +
        ". 강한 기운은 이미 무기이니, 비어 있는 " + lack.key + "의 기운을 생활 속에서 채워 주는 것이 균형의 핵심이에요.";
    }
    return {
      rows: rows, summary: summary, balanced: balanced,
      lack: { key: lack.key, hanja: lack.h, short: lack.lacks_short, color: lack.color, text: lack.lack,
        colorName: lack.color_name, direction: lack.direction, numbers: lack.numbers,
        place: lack.place, habit: lack.habit, food: lack.food },
      over: { key: over.key, hanja: over.h, text: over.over },
      strength: { strong: over.key, weak: lack.key }
    };
  }

  /* ---------- 연간 흐름 ---------- */
  var YEAR_HEAD = {
    "비견": "내 힘이 세지는 해, 내 이름으로 시작하는 일이 힘을 받아요",
    "겁재": "경쟁이 붙는 해, 내 몫을 지키는 계산이 필요해요",
    "식신": "잘하는 일이 돈이 되는 해, 편안하게 벌이가 트여요",
    "상관": "재능이 터지는 해, 아이디어를 바로 꺼내야 남는 해예요",
    "편재": "사람을 통해 돈이 도는 해, 움직일수록 재물이 붙어요",
    "정재": "차곡차곡 쌓이는 해, 모으는 힘이 가장 강한 때예요",
    "편관": "압박과 성장이 함께 오는 해, 어려운 자리가 나를 키워요",
    "정관": "평판이 오르는 해, 이름을 걸고 하는 일이 빛나요",
    "편인": "새로 배우는 해, 낯선 기술이 다음 수입의 씨앗이 돼요",
    "정인": "채워지는 해, 배움과 도움이 나를 살려요"
  };
  var YEAR_ACT = {
    "겁재": "들어오는 돈보다 나가는 돈을 먼저 확인하세요. 큰 지출은 하루만 미뤄도 절반은 피할 수 있어요.",
    "비견": "혼자 결정하지 말고, 확실한 동업자는 조건을 문서로 남기세요.",
    "식신": "지금 잘하는 것을 하나 골라 꾸준히 반복하면 통장이 달라집니다.",
    "상관": "계약서와 조건을 꼼꼼히 확인하세요. 성과가 새는 구멍은 대부분 서류에 있어요.",
    "편재": "사람을 만나는 자리를 아끼지 마세요. 돈의 실마리는 대화에서 나옵니다.",
    "정재": "수입을 늘리기보다 새는 곳을 막는 쪽이 훨씬 큰 성과를 만듭니다.",
    "편관": "무리한 일정은 건강으로 청구서가 옵니다. 일정의 20%는 비워 두세요.",
    "정관": "제안·면접·심사가 있다면 상반기에 밀어붙이세요. 평판이 곧 돈이 됩니다.",
    "편인": "생각만 하다 지나가면 기회가 사라져요. 하나를 골라 이번 달에 팔아 보세요.",
    "정인": "도움을 청할수록 일이 풀립니다. 자격증·교육에 쓴 돈은 다시 돌아옵니다."
  };

  function buildYearFlow(saju, years) {
    years = years || [2026, 2027];
    return years.map(function (y) {
      var f = E.yearFortune(saju, y);
      var g = godOf(f.god), r = relOf(f.relation);
      var lines = [
        "재물·일: " + g.money_line,
        "관계·변화: " + r.line,
        "올해의 처방: " + (YEAR_ACT[f.god] || "")
      ];
      return {
        year: y, god: f.god, group: g.group, relation: f.relation, relLabel: r.label,
        score: f.score, cats: f.cats,
        headline: YEAR_HEAD[f.god],
        keyword: g.key,
        lines: lines,
        pillar: E.STEMS[f.stem] + E.BRANCHES[f.branch]
      };
    });
  }

  /* ---------- 2027 월별 ---------- */
  var MONTH_LABEL = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"];

  function buildMonthly(saju, year) {
    year = year || 2027;
    var rows = E.monthlyFortune(saju, year).map(function (r) {
      var b = band(r.overall), g = godOf(r.god), rel = relOf(r.relation);
      var caution = r.overall < 62 || r.relation === "충" || r.relation === "원진" || r.relation === "형";
      var comment = b.line;
      if (r.relation !== "무관") comment = rel.line + " " + comment;
      if (r.overall < 58) comment = "속도를 줄이는 게 이기는 달이에요. " + (r.cats.money < 55 ? rel.money : rel.work);
      return {
        month: r.month, label: MONTH_LABEL[r.month - 1],
        pillar: E.STEMS[r.stem] + E.BRANCHES[r.branch],
        god: r.god, group: godOf(r.god).group, relation: r.relation, relLabel: rel.label,
        overall: r.overall, cats: r.cats, band: b.label, tone: b.tone,
        comment: comment, caution: caution
      };
    });
    var sorted = rows.slice().sort(function (a, b) { return b.overall - a.overall; });
    var best = sorted.slice(0, 3).sort(function (a, b) { return a.month - b.month; });
    var worst = sorted.slice(-3).sort(function (a, b) { return a.month - b.month; });
    var avg = Math.round(rows.reduce(function (a, b) { return a + b.overall; }, 0) / rows.length);
    return { year: year, rows: rows, best: best, worst: worst, avg: avg };
  }

  /* ---------- 토정비결 스타일 ---------- */
  function buildTojeong(saju, year) {
    year = year || 2027;
    var t = E.tojeong(saju, year);
    var moneyBand = t.score >= 72 ? "up" : (t.score >= 60 ? "mid" : "down");
    var key = t.gua;
    return {
      year: year, gua: key.name, guaLine: key.line,
      score: t.score, first: t.first, second: t.second,
      headline: "2027 정미년은 " + t.relation + "의 기운이 드는 해예요",
      body: [
        C.tojeongBody.money[moneyBand],
        C.tojeongBody.work[t.score >= 70 ? "up" : (t.score >= 58 ? "mid" : "down")],
        C.tojeongBody.love[t.score >= 68 ? "up" : (t.score >= 55 ? "mid" : "down")]
      ],
      relation: t.relation
    };
  }

  /* ---------- 오늘의 운세 ---------- */
  var WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
  function buildToday(saju, date) {
    date = date || new Date();
    var t = E.todayFortune(saju, date);
    var line = C.todayLines[t.god] || "";
    var rel = relOf(t.relation);
    return {
      dateLabel: (date.getMonth() + 1) + "월 " + date.getDate() + "일 (" + WEEKDAYS[date.getDay()] + ")",
      iljin: E.STEMS[t.stem] + E.BRANCHES[t.branch],
      god: t.god, score: t.score, cats: t.cats,
      line: line, relation: t.relation, relLabel: rel.label,
      relationLine: rel.line
    };
  }

  /* ---------- 행운 ---------- */
  function buildLucky(saju, today) {
    today = today || new Date();
    var l = E.luckyNumbers(saju, today);
    var oh = buildOhaeng(saju);
    var lack = oh.lack;
    return {
      weekLabel: E.isoWeek(today),
      lotto: l.lotto, numbers: l.numbers,
      color: lack.colorName, colorHex: lack.color,
      direction: lack.direction, numbersText: lack.numbers,
      place: lack.place, habit: lack.habit, food: lack.food,
      lackKey: lack.key,
      seedNote: "생년월일시로 만든 고유 시드 + 이번 주(" + E.isoWeek(today) + ")로 계산되어, 같은 주에는 늘 같은 번호가 나옵니다."
    };
  }

  /* ---------- 직장 / 연애 ---------- */
  function buildWork(saju) {
    var g = saju.groups;
    var w = C.workAdvice;
    var out = [];
    out.push(g.관성 >= 3 ? w.strongGwan : w.weakGwan);
    out.push(g.식상 >= 3 ? w.strongSik : w.weakSik);
    out.push(g.재성 >= 3 ? w.strongJae : w.weakJae);
    out.push(g.인성 >= 3 ? w.strongIn : w.weakIn);
    var timing = E.monthlyFortune(saju, 2027).filter(function (r) { return r.overall >= 74; }).map(function (r) { return MONTH_LABEL[r.month - 1]; });
    if (!timing.length) timing = [E.monthlyFortune(saju, 2027).slice().sort(function (a, b) { return b.overall - a.overall; })[0]].map(function (r) { return MONTH_LABEL[r.month - 1]; });
    return {
      paras: out,
      timingMonths: timing,
      timingLine: "2027년에는 " + timing.join(", ") + "에 움직임이 잘 맞아요. 이직·제안·협상은 이 달에 맞춰 준비하면 훨씬 수월합니다."
    };
  }

  function buildLove(saju) {
    var yf = E.yearFortune(saju, 2027);
    var dayGod = E.branchTenGod(saju.dayBranch, saju.dayStem);
    var palace = C.lovePalace[godOf(dayGod).group] || C.lovePalace["관성"];
    var change = (yf.relation === "충" || yf.relation === "원진" || yf.relation === "형");
    var tone = change ? C.yearTone.change : (saju.groups.비겁 >= 4 ? C.yearTone.slow : C.yearTone.stable);
    var ownStar = (saju.gender === "f") ? saju.groups.관성 : saju.groups.재성;
    var star = ownStar >= 3 ? C.spouseStar.strong : C.spouseStar.weak;
    return {
      paras: [palace, tone + " " + (C.relations[yf.relation] || C.relations["무관"]).line, star],
      dayGod: dayGod, relation: yf.relation, change: change
    };
  }

  /* ---------- 공유 문구 ---------- */
  function shareText(saju, today) {
    var p = pickPillar(saju), lucky = buildLucky(saju, today), tj = buildTojeong(saju, 2027);
    return [
      "🔮 " + (saju.name ? saju.name + "님의 " : "") + "사주 한 조각",
      p.title + " " + saju.kr.dayPillar + "일주 — " + p.hook,
      "2027 정미년 총운 " + tj.score + "점 · " + tj.gua,
      "이번 주 행운 번호 " + lucky.lotto.join(" ") + " · 행운의 색 " + lucky.color,
      "",
      "생년월일시만 넣으면 3초, 무료 사주 맛보기"
    ].join("\n");
  }

  /* ---------- 행운 번호 3세트 (PDF) ---------- */
  function luckySets(saju) {
    return ["A", "B", "C"].map(function (k, i) {
      return { no: i + 1, numbers: E.lottoSet(saju, "report-" + k) };
    });
  }

  /* ---------- PDF 리포트 전체 모델 ---------- */
  function buildReport(input, todayISO) {
    var today = todayISO ? new Date(todayISO) : new Date();
    var m = build(input, today);
    var saju = m.saju;
    var m2026 = E.monthlyFortune(saju, 2026);
    var last2026 = m2026[m2026.length - 1];
    var groups = saju.groups;
    var groupRows = ["비겁", "식상", "재성", "관성", "인성"].map(function (g) {
      var c = groups[g];
      return { key: g, count: c, pct: Math.round(c / saju.total * 100) };
    });
    var groupMax = Math.max(1, Math.max.apply(null, groupRows.map(function (r) { return r.count; })));
    groupRows.forEach(function (r) { r.ratio = Math.round(r.count / 8 * 100); r.lead = r.count === groupMax; });

    var caution = m.monthly.worst.map(function (r) {
      var g = godOf(r.god), rel = relOf(r.relation);
      return {
        label: r.label, pillar: r.pillar, god: r.god, relation: r.relation, relLabel: rel.label,
        overall: r.overall, cats: r.cats, band: r.band,
        why: r.relation === "무관" ? g.para : rel.line,
        todo: r.cats.money <= r.cats.work ? rel.money : (r.cats.health < 60 ? rel.health : rel.work)
      };
    });

    var glossary = [
      ["사주팔자", "태어난 연·월·일·시를 각각 두 글자(천간·지지)로 세운 여덟 글자. 사람의 타고난 기질과 환경을 읽는 기본 틀입니다."],
      ["일간", "일주(日柱)의 위 글자. 사주에서 '나'를 뜻하며, 나머지 글자와의 관계로 모든 해석이 시작됩니다."],
      ["십신", "일간과 다른 글자의 관계를 열 가지 이름(비견·겁재·식신·상관·편재·정재·편관·정관·편인·정인)으로 나눈 것. 재물·일·관계의 그릇을 봅니다."],
      ["오행", "목·화·토·금·수 다섯 기운. 많고 적음의 균형이 삶의 리듬에 영향을 준다고 봅니다."],
      ["대운·세운", "10년 단위로 바뀌는 큰 흐름이 대운, 해마다 바뀌는 흐름이 세운입니다. 이 리포트는 2026~2027 세운을 다룹니다."],
      ["절입", "월주가 바뀌는 기준이 되는 24절기의 12절(節). 입춘·경칩·청명처럼 달의 경계가 되는 시각입니다."]
    ];

    return {
      base: m,
      groups: groupRows,
      caution: caution,
      last2026: { label: MONTH_LABEL[last2026.month - 1], pillar: E.STEMS[last2026.stem] + E.BRANCHES[last2026.branch],
        overall: last2026.overall, god: last2026.god, relation: last2026.relation,
        cats: last2026.cats, band: band(last2026.overall).label },
      sets: luckySets(saju),
      glossary: glossary,
      meta: { generated: today, edition: "2027 정미년 에디션", brand: "달빛사주" }
    };
  }

  /* ---------- 전체 모델 ---------- */
  function build(input, today) {
    var saju = E.calculate(input);
    today = today || new Date();
    var pillar = pickPillar(saju), stem = pickStem(saju);
    var oh = buildOhaeng(saju);
    var years = buildYearFlow(saju, [2026, 2027]);
    var monthly = buildMonthly(saju, 2027);
    var tj = buildTojeong(saju, 2027);
    var todayF = buildToday(saju, today);
    var lucky = buildLucky(saju, today);
    var animalIdx = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"].indexOf(saju.animal);
    var animalPoint = C.animals[animalIdx >= 0 ? animalIdx : 0];

    var headline;
    if (oh.balanced) headline = pillar.hook;
    else headline = pillar.hook;

    return {
      saju: saju,
      chart: buildChart(saju),
      pillar: pillar,
      stem: stem,
      ohaeng: oh,
      yearFlow: years,
      monthly: monthly,
      tojeong: { gua: tj.gua, guaLine: tj.guaLine, score: tj.score, first: tj.first, second: tj.second, body: tj.body, relation: tj.relation },
      today: todayF,
      lucky: lucky,
      work: buildWork(saju),
      love: buildLove(saju),
      animal: { name: animalPoint.k, emoji: saju.animalEmoji, point: animalPoint.point, yearAnimal: saju.animal },
      headline: headline,
      share: shareText(saju, today),
      groups: saju.groups,
      input: {
        name: saju.name || "고객",
        gender: saju.gender === "m" ? "남성" : "여성",
        solar: saju.solar,
        lunar: saju.lunarDate,
        hourName: saju.hourName,
        unknownTime: saju.unknownTime,
        calendar: saju.inputLunar ? "음력" : "양력"
      }
    };
  }

  global.SajuAnalyze = {
    build: build, buildChart: buildChart, buildOhaeng: buildOhaeng, buildYearFlow: buildYearFlow,
    buildMonthly: buildMonthly, buildTojeong: buildTojeong, buildToday: buildToday,
    buildLucky: buildLucky, buildWork: buildWork, buildLove: buildLove, shareText: shareText,
    buildReport: buildReport, luckySets: luckySets, band: band
  };
})(typeof window !== "undefined" ? window : globalThis);
