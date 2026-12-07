/* ==========================================================================
   saju.js — 만세력 · 사주 계산 엔진 (브라우저/서버 공용, DOM 의존 없음)
   · 1940~2027년 절입일시(한국표준시) + 음양력 표는 tables.js (window.SAJU_TABLES)
   · 연주는 입춘, 월주는 12절(節) 기준 / 일주는 23시(야자시) 경계 / 시주는 2시간 단위
   ========================================================================== */
(function (global) {
  "use strict";

  var STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  var STEMS_KR = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  var BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  var BRANCHES_KR = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  var ANIMALS = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"];
  var ANIMAL_EMOJI = ["🐭", "🐮", "🐯", "🐰", "🐲", "🐍", "🐴", "🐑", "🐵", "🐔", "🐶", "🐷"];
  var STEM_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];          // 목화토금수
  var BRANCH_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  var ELEMS = ["목", "화", "토", "금", "수"];
  var ELEMS_HANJA = ["木", "火", "土", "金", "水"];
  var ELEM_COLORS = ["#7FA86F", "#E4776B", "#C9A227", "#9AA5B1", "#6E8FC7"];
  var GODS = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];
  var GOD_GROUP = { 비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성",
                    편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성" };
  var HOUR_NAMES = ["자시", "축시", "인시", "묘시", "진시", "사시", "오시", "미시", "신시", "유시", "술시", "해시"];
  var HOUR_RANGE = ["23:00~00:59", "01:00~02:59", "03:00~04:59", "05:00~06:59", "07:00~08:59",
                    "09:00~10:59", "11:00~12:59", "13:00~14:59", "15:00~16:59", "17:00~18:59",
                    "19:00~20:59", "21:00~22:59"];

  var T = global.SAJU_TABLES;

  /* ---------- 음양력 ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dayDiff(a, b) { return Math.round((b - a) / 86400000); }

  function lunarYearInfo(y) {
    var row = T.lunar[String(y)];
    if (!row) return null;
    return { ny: parseISO(row[0]), leap: row[1], bits: row[2], n: row[2].length };
  }

  // 음력 → 양력. leap=true 이면 그 달의 윤달
  function lunarSlot(info, month, leap) {
    if (leap) {
      if (info.leap !== month) return -1;
      return month;                       // 윤달은 그 달 바로 뒤 칸 (0-based: index === month)
    }
    var idx = month - 1;
    if (info.leap && info.leap < month) idx += 1;
    return idx;
  }

  function solarFromLunar(y, m, d, leap) {
    var info = lunarYearInfo(y);
    if (!info) throw new Error("지원 범위를 벗어난 음력 연도입니다 (" + y + ")");
    var idx = lunarSlot(info, m, !!leap);
    if (idx < 0) throw new Error(y + "년 음력 " + m + "월에는 윤달이 없습니다");
    if (d < 1 || d > (info.bits[idx] ? 30 : 29)) throw new Error("음력 " + m + "월은 " + (info.bits[idx] ? 30 : 29) + "일까지입니다");
    var offset = 0;
    for (var i = 0; i < idx; i++) offset += info.bits[i] ? 30 : 29;
    var start = new Date(info.ny.getTime());
    start.setDate(start.getDate() + offset + (d - 1));
    return start;
  }

  function lunarFromSolar(date) {
    var y = date.getFullYear();
    for (var ly = y; ly >= y - 1 && ly >= T.range[0] - 1; ly--) {
      var info = lunarYearInfo(ly);
      if (!info) continue;
      var diff = dayDiff(info.ny, date);
      if (diff < 0) continue;
      var acc = 0;
      for (var i = 0; i < info.n; i++) {
        var len = info.bits[i] ? 30 : 29;
        if (diff < acc + len) {
          var month, isLeap = false;
          if (info.leap && i === info.leap) { month = info.leap; isLeap = true; }
          else { month = info.leap && i > info.leap ? i : i + 1; }
          return { year: ly, month: month, day: diff - acc + 1, leap: isLeap };
        }
        acc += len;
      }
    }
    return null;
  }

  /* ---------- 절입일시 ---------- */
  function jieList(y) {
    var rows = T.jieqi[String(y)] || [];
    return rows.map(function (r) {
      return { t: new Date(r[0], r[1] - 1, r[2], r[3], r[4]), branch: r[5] };
    });
  }

  function lastJie(dt) {
    var y = dt.getFullYear(), best = null;
    [y - 1, y].forEach(function (yy) {
      jieList(yy).forEach(function (j) {
        if (j.t <= dt && (!best || j.t > best.t)) best = j;
      });
    });
    return best;   // { t, branch }
  }
  function lichun(y) {
    var list = jieList(y).filter(function (j) { return j.branch === 2; });
    return list.length ? list[0].t : new Date(y, 1, 4, 5, 0);
  }

  /* ---------- 사주 계산 ---------- */
  function jdn(date) {  // 그레고리력 civil date → JDN (자정 기준)
    var y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4)
      - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }

  function ganziIndexOfDay(date) { return ((jdn(date) + 49) % 60 + 60) % 60; }

  function sipsin(dayStem, otherStem) {
    var de = STEM_ELEM[dayStem], oe = STEM_ELEM[otherStem];
    var sameYinYang = (dayStem % 2) === (otherStem % 2);
    var rel = (oe - de + 5) % 5;   // 0 같은 오행, 1 내가 생함, 2 내가 극함, 3 나를 극함, 4 나를 생함
    if (rel === 0) return sameYinYang ? "비견" : "겁재";
    if (rel === 1) return sameYinYang ? "식신" : "상관";
    if (rel === 2) return sameYinYang ? "편재" : "정재";
    if (rel === 3) return sameYinYang ? "편관" : "정관";
    return sameYinYang ? "편인" : "정인";
  }

  function branchTenGod(branch, dayStem) {   // 지지 본기(本氣) 기준
    var MAIN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];
    return sipsin(dayStem, MAIN[branch]);
  }

  // opts: {year, month, day, hour|null, minute, lunar, leap, name, gender}
  function calculate(opts) {
    var solar;
    if (opts.lunar) {
      solar = solarFromLunar(opts.year, opts.month, opts.day, !!opts.leap);
    } else {
      solar = new Date(opts.year, opts.month - 1, opts.day);
    }
    var hasTime = opts.hour !== null && opts.hour !== undefined;
    var hh = hasTime ? opts.hour : 12;            // 시간 모름 → 정오 기준(시주 없음 표기)
    var mi = hasTime ? (opts.minute || 0) : 0;
    var birth = new Date(solar.getFullYear(), solar.getMonth(), solar.getDate(), hh, mi, 0);

    // 연주 (입춘 기준)
    var sajuYear = birth < lichun(birth.getFullYear()) ? birth.getFullYear() - 1 : birth.getFullYear();
    if (!T.jieqi[String(birth.getFullYear())]) throw new Error("지원 범위(1940~2027년)를 벗어났습니다");
    var yearIdx = ((sajuYear - 4) % 60 + 60) % 60;

    // 월주 (12절 기준)
    var jie = lastJie(birth);
    var monthBranch = jie.branch;
    var fromIn = ((monthBranch - 2) % 12 + 12) % 12 + 1;      // 인월=1 … 축월=12
    var monthStem = ((yearIdx % 10) * 2 + 2 + (fromIn - 1)) % 10;

    // 일주 (23시 이후는 다음 날)
    var dayDate = new Date(solar.getFullYear(), solar.getMonth(), solar.getDate());
    if (hasTime && hh >= 23) dayDate.setDate(dayDate.getDate() + 1);
    var dayIdx = ganziIndexOfDay(dayDate);
    var dayStem = dayIdx % 10, dayBranch = dayIdx % 12;

    // 시주
    var hourBranch = hasTime ? Math.floor(((hh + 1) % 24) / 2) : null;
    var hourStem = hasTime ? (dayStem * 2 + hourBranch) % 10 : null;

    var pillars = {
      year: { stem: yearIdx % 10, branch: yearIdx % 12 },
      month: { stem: monthStem, branch: monthBranch },
      day: { stem: dayStem, branch: dayBranch },
      hour: hasTime ? { stem: hourStem, branch: hourBranch } : null
    };

    // 오행 분포 (8자 = 천간 4 + 지지 4, 시간 모르면 6자)
    var counts = [0, 0, 0, 0, 0];
    ["year", "month", "day", "hour"].forEach(function (k) {
      var p = pillars[k];
      if (!p) return;
      counts[STEM_ELEM[p.stem]] += 1;
      counts[BRANCH_ELEM[p.branch]] += 1;
    });
    var total = counts.reduce(function (a, b) { return a + b; }, 0);
    var pct = counts.map(function (c) { return Math.round(c / total * 100); });

    var stemGods = {
      year: sipsin(dayStem, pillars.year.stem),
      month: sipsin(dayStem, pillars.month.stem),
      hour: hasTime ? sipsin(dayStem, pillars.hour.stem) : null
    };
    var branchGods = {
      year: branchTenGod(pillars.year.branch, dayStem),
      month: branchTenGod(pillars.month.branch, dayStem),
      day: "일지",
      hour: hasTime ? branchTenGod(pillars.hour.branch, dayStem) : null
    };
    var groups = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };
    ["year", "month", "day", "hour"].forEach(function (k) {
      var p = pillars[k]; if (!p) return;
      groups[GOD_GROUP[sipsin(dayStem, p.stem)]] += 1;
      groups[GOD_GROUP[branchTenGod(p.branch, dayStem)]] += 1;
    });

    var lunarDate = lunarFromSolar(solar);
    var unknown = !hasTime;

    return {
      name: opts.name || "",
      gender: opts.gender || "f",
      solar: { year: solar.getFullYear(), month: solar.getMonth() + 1, day: solar.getDate() },
      lunarDate: lunarDate,
      inputLunar: !!opts.lunar,
      hour: hasTime ? hh : null,
      minute: hasTime ? mi : null,
      hourName: hasTime ? HOUR_NAMES[hourBranch] : null,
      unknownTime: unknown,
      sajuYear: sajuYear,
      pillars: pillars,
      dayStem: dayStem, dayBranch: dayBranch,
      dayGanzi: dayIdx,
      animal: ANIMALS[yearIdx % 12],
      animalEmoji: ANIMAL_EMOJI[yearIdx % 12],
      counts: counts, pct: pct, total: total,
      stemGods: stemGods, branchGods: branchGods, groups: groups,
      text: {
        yearPillar: STEMS[pillars.year.stem] + BRANCHES[pillars.year.branch],
        monthPillar: STEMS[pillars.month.stem] + BRANCHES[pillars.month.branch],
        dayPillar: STEMS[dayStem] + BRANCHES[dayBranch],
        hourPillar: hasTime ? STEMS[hourStem] + BRANCHES[hourBranch] : null
      },
      kr: {
        yearPillar: STEMS_KR[pillars.year.stem] + BRANCHES_KR[pillars.year.branch],
        monthPillar: STEMS_KR[pillars.month.stem] + BRANCHES_KR[pillars.month.branch],
        dayPillar: STEMS_KR[dayStem] + BRANCHES_KR[dayBranch],
        hourPillar: hasTime ? STEMS_KR[hourStem] + BRANCHES_KR[hourBranch] : null
      }
    };
  }

  /* ---------- 지지 관계 ---------- */
  var YUKHAP = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];         // 육합
  var SAMHAP = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];             // 삼합 (수/목/화/금)
  var CHUNG = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];          // 충
  var HYEONG = [[2, 5, 8], [1, 10, 7], [0, 3], [4, 4], [9, 9], [11, 11]];  // 형
  var WONJIN = [[0, 7], [1, 6], [2, 10], [3, 9], [4, 11], [5, 8]];         // 원진
  var HAE = [[0, 8], [1, 7], [2, 6], [3, 5], [4, 4], [9, 11], [10, 0]];    // 해(害)

  function hasPair(list, a, b) {
    return list.some(function (p) { return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a); });
  }
  function relation(a, b) {
    if (a === b) return "복";
    if (hasPair(CHUNG, a, b)) return "충";
    if (hasPair(YUKHAP, a, b)) return "육합";
    if (SAMHAP.some(function (t) { return t.indexOf(a) >= 0 && t.indexOf(b) >= 0; })) return "삼합";
    if (HYEONG.some(function (t) { return t.indexOf(a) >= 0 && t.indexOf(b) >= 0; })) return "형";
    if (hasPair(WONJIN, a, b)) return "원진";
    if (hasPair(HAE, a, b)) return "해";
    return "무관";
  }

  var REL_SCORE = { "충": -11, "원진": -6, "형": -5, "해": -3, "복": 2, "육합": 8, "삼합": 5, "무관": 0 };

  /* ---------- 결정론적 난수 (같은 사주 → 같은 결과) ---------- */
  function hash32(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedOf(saju, salt) {
    return hash32([saju.text.yearPillar, saju.text.monthPillar, saju.text.dayPillar,
      saju.text.hourPillar || "X", saju.gender, salt || ""].join("|"));
  }

  function lottoSet(saju, salt) {
    var rnd = mulberry32(seedOf(saju, salt || "lotto"));
    var pool = []; for (var i = 1; i <= 45; i++) pool.push(i);
    var out = [];
    for (var k = 0; k < 6; k++) {
      var idx = Math.floor(rnd() * pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  function isoWeek(date) {
    var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return d.getUTCFullYear() + "-W" + pad(Math.ceil((((d - y0) / 86400000) + 1) / 7));
  }

  function luckyNumbers(saju, today) {
    today = today || new Date();
    var seed = seedOf(saju, isoWeek(today));
    var rnd = mulberry32(seed);
    var pool = []; for (var i = 1; i <= 45; i++) pool.push(i);
    var set = [];
    for (var k = 0; k < 6; k++) set.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    set.sort(function (a, b) { return a - b; });
    var base = [3, 7, 9, 11, 17, 23, 29, 33, 39, 41, 44];
    var extras = [];
    while (extras.length < 3) {
      var v = base[Math.floor(rnd() * base.length)];
      if (set.indexOf(v) < 0 && extras.indexOf(v) < 0) extras.push(v);
    }
    return { lotto: set, numbers: extras.sort(function (a, b) { return a - b; }) };
  }

  /* ---------- 연도 총운 ---------- */
  var TEN_GOD_LUCK = {
    "비견": { money: 4, work: 3, health: 1, love: 3 },
    "겁재": { money: -3, work: 2, health: 0, love: -1 },
    "식신": { money: 6, work: 5, health: 4, love: 4 },
    "상관": { money: 3, work: -2, health: -1, love: 2 },
    "편재": { money: 7, work: 4, health: 0, love: 3 },
    "정재": { money: 8, work: 5, health: 2, love: 5 },
    "편관": { money: 2, work: 7, health: -2, love: 1 },
    "정관": { money: 4, work: 8, health: 2, love: 5 },
    "편인": { money: 1, work: 2, health: 3, love: 1 },
    "정인": { money: 2, work: 4, health: 5, love: 3 }
  };

  function yearFortune(saju, year) {
    var yIdx = ((year - 4) % 60 + 60) % 60;
    var yStem = yIdx % 10, yBranch = yIdx % 12;
    var god = sipsin(saju.dayStem, yStem);
    var lk = TEN_GOD_LUCK[god];
    var rel = relation(saju.dayBranch, yBranch);
    var base = 62;
    var score = base + Math.round((lk.money * 0.35 + lk.work * 0.3 + lk.health * 0.15 + lk.love * 0.2) * 4)
      + REL_SCORE[rel];
    // 부족 오행이 세운에 오면 힘을 받는다
    var minElem = saju.counts.indexOf(Math.min.apply(null, saju.counts));
    if (STEM_ELEM[yStem] === minElem) score += 4;
    score = Math.max(38, Math.min(94, score));
    return {
      year: year, stem: yStem, branch: yBranch, god: god, relation: rel,
      score: score,
      cats: {
        money: clamp(base + lk.money * 3 + REL_SCORE[rel] / 2, 35, 96),
        work: clamp(base + lk.work * 3 + REL_SCORE[rel] / 2, 35, 96),
        health: clamp(base + lk.health * 3 + REL_SCORE[rel] / 2, 35, 96),
        love: clamp(base + lk.love * 3 + REL_SCORE[rel] / 2, 35, 96)
      }
    };
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- 2027년 월별 운세 ---------- */
  function monthlyFortune(saju, year) {
    var rows = [];
    var yearIdx = ((year - 4) % 60 + 60) % 60;
    var yStem = yearIdx % 10;
    for (var m = 1; m <= 12; m++) {
      // 절기월 기준: 1월=丑(소한~입춘), 2월=寅(입춘~경칩), … 12월=子(대설~소한)
      var branch = m % 12;
      var fromIn = ((branch - 2) % 12 + 12) % 12 + 1;
      // 1월(丑月)은 입춘 전이므로 전년 세운(年干)으로 월간을 세운다
      var baseStem = m === 1 ? ((((yearIdx - 1) % 60) + 60) % 60) % 10 : yStem;
      var stem = (baseStem * 2 + 2 + (fromIn - 1)) % 10;
      var god = sipsin(saju.dayStem, stem);
      var lk = TEN_GOD_LUCK[god];
      var rel = relation(saju.dayBranch, branch);
      var cats = {
        money: clamp(60 + lk.money * 3.2 + REL_SCORE[rel] * 0.9, 30, 96),
        work: clamp(60 + lk.work * 3.2 + REL_SCORE[rel] * 0.9, 30, 96),
        health: clamp(62 + lk.health * 3.2 + REL_SCORE[rel] * 0.9, 30, 96),
        love: clamp(60 + lk.love * 3.2 + REL_SCORE[rel] * 0.9, 30, 96)
      };
      var overall = Math.round((cats.money * 0.3 + cats.work * 0.3 + cats.health * 0.15 + cats.love * 0.25));
      rows.push({
        month: m, branch: branch, stem: stem, god: god, relation: rel,
        cats: { money: Math.round(cats.money), work: Math.round(cats.work), health: Math.round(cats.health), love: Math.round(cats.love) },
        overall: overall
      });
    }
    return rows;
  }

  /* ---------- 오늘의 운세 ---------- */
  function todayFortune(saju, date) {
    date = date || new Date();
    var idx = ganziIndexOfDay(date);
    var stem = idx % 10, branch = idx % 12;
    var god = sipsin(saju.dayStem, stem);
    var lk = TEN_GOD_LUCK[god];
    var rel = relation(saju.dayBranch, branch);
    var score = clamp(64 + (lk.money + lk.work + lk.health + lk.love) * 1.6 + REL_SCORE[rel] * 0.8, 32, 97);
    return {
      date: date, stem: stem, branch: branch, god: god, relation: rel,
      score: Math.round(score),
      cats: {
        money: Math.round(clamp(62 + lk.money * 3 + REL_SCORE[rel] * 0.6, 30, 98)),
        work: Math.round(clamp(62 + lk.work * 3 + REL_SCORE[rel] * 0.6, 30, 98)),
        health: Math.round(clamp(64 + lk.health * 3 + REL_SCORE[rel] * 0.6, 30, 98)),
        love: Math.round(clamp(62 + lk.love * 3 + REL_SCORE[rel] * 0.6, 30, 98))
      }
    };
  }

  /* ---------- 2027 토정비결 스타일 총운 (괘 12종) ---------- */
  var TOJEONG = [
    { name: "봄비가 마른 땅을 적시는 괘", line: "작게 시작한 일이 예상보다 크게 자라는 해" },
    { name: "돛을 올리고 강을 건너는 괘", line: "미뤄 둔 결정을 실행하면 길이 열리는 해" },
    { name: "씨앗이 흙을 뚫고 나오는 괘", line: "보이지 않던 노력의 결과가 서서히 드러나는 해" },
    { name: "등불을 밝혀 어둠을 밝히는 괘", line: "사람을 통해 길이 열리고 인복이 따르는 해" },
    { name: "산길을 돌아 정상에 오르는 괘", line: "우회하는 듯 보여도 결국 목적지에 닿는 해" },
    { name: "새가 둥지를 새로 짓는 괘", line: "환경과 관계를 정리하고 새 판을 짜는 해" },
    { name: "가을 들판에 열매가 익는 괘", line: "수확의 해. 벌여 둔 일을 거두는 데 집중하면 좋은 해" },
    { name: "고요한 연못에 물결이 이는 괘", line: "작은 변화가 마음을 크게 흔드는 해, 중심을 지키면 무탈" },
    { name: "바람에 실린 종소리가 퍼지는 괘", line: "이름과 소문이 퍼지는 해. 말과 행동을 아끼면 복이 되는 해" },
    { name: "두 물길이 만나 하나 되는 괘", line: "협업·인연의 결실이 맺어지는 해" },
    { name: "묵은 가지를 쳐내고 새순을 보는 괘", line: "비우고 덜어낼수록 더 채워지는 해" },
    { name: "겨울 산에 불을 밝힌 괘", line: "어려운 여건 속에서도 자기 자리를 지키면 빛나는 해" }
  ];
  function tojeong(saju, year) {
    year = year || 2027;
    var yIdx = ((year - 4) % 60 + 60) % 60;
    var rel = relation(saju.dayBranch, yIdx % 12);
    var score = clamp(60 + REL_SCORE[rel] + (saju.counts[STEM_ELEM[yIdx % 10]] === 0 ? 4 : 0)
      + (saju.total - Math.max.apply(null, saju.counts)) * 1.5, 40, 95);
    var g = TOJEONG[(saju.dayGanzi * 7 + yIdx * 3) % 12];
    var overall = Math.round(clamp(score, 42, 93));
    var months = monthlyFortune(saju, year);
    function avg(list) { return Math.round(list.reduce(function (a, b) { return a + b.overall; }, 0) / list.length); }
    var first = avg(months.slice(0, 6)), second = avg(months.slice(6));
    return { year: year, gua: g, score: overall, first: first, second: second, relation: rel, months: months };
  }

  global.SajuEngine = {
    STEMS: STEMS, STEMS_KR: STEMS_KR, BRANCHES: BRANCHES, BRANCHES_KR: BRANCHES_KR,
    ANIMALS: ANIMALS, ANIMAL_EMOJI: ANIMAL_EMOJI, STEM_ELEM: STEM_ELEM, BRANCH_ELEM: BRANCH_ELEM,
    ELEMS: ELEMS, ELEMS_HANJA: ELEMS_HANJA, ELEM_COLORS: ELEM_COLORS, GODS: GODS, GOD_GROUP: GOD_GROUP,
    HOUR_NAMES: HOUR_NAMES, HOUR_RANGE: HOUR_RANGE,
    calculate: calculate, sipsin: sipsin, branchTenGod: branchTenGod, relation: relation,
    solarFromLunar: solarFromLunar, lunarFromSolar: lunarFromSolar,
    luckyNumbers: luckyNumbers, lottoSet: lottoSet, isoWeek: isoWeek,
    yearFortune: yearFortune, monthlyFortune: monthlyFortune, todayFortune: todayFortune,
    tojeong: tojeong, ganziIndexOfDay: ganziIndexOfDay, jdn: jdn, clamp: clamp
  };
})(typeof window !== "undefined" ? window : globalThis);
