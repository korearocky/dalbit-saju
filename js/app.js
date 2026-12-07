/* ==========================================================================
   app.js — 달빛사주 화면 로직
   주문 링크·브랜드명은 CONFIG만 고치면 전체에 반영된다.
   ========================================================================== */
(function () {
  "use strict";

  /* ================== 설정 (여기만 바꾸면 됩니다) ================== */
  var CONFIG = {
    brand: "달빛사주",
    price: "1인 5,000원 / 2인+궁합 9,000원 / 1인 3년 풀패키지 12,000원",
    // 주문/문의 링크 — 비워 두면 모달에 '주문 내용 복사' 안내만 보입니다.
    links: {
      littly: "",        // 예) "https://litt.ly/..."
      kmong: "",         // 예) "https://kmong.com/..."
      openchat: "",      // 예) "https://open.kakao.com/o/..."
      instagram: ""      // 예) "https://instagram.com/..."
    },
    contactEmail: ""
  };

  var E = window.SajuEngine, A = window.SajuAnalyze, C = window.SAJU_CONTENT;
  var $ = function (id) { return document.getElementById(id); };
  var state = { gender: "f", calendar: "solar", model: null, hourMode: "unknown" };

  /* ================== 초기화 ================== */
  function init() {
    document.title = CONFIG.brand + " · 2027 정미년 신년운세 무료 사주";
    $("brandName") && ($("brandName").textContent = CONFIG.brand);

    // 시진 선택지
    var sel = $("hourSelect");
    var opts = ['<option value="unknown">모름 (시간 없이 보기)</option>'];
    E.HOUR_NAMES.forEach(function (name, i) {
      opts.push('<option value="' + i + '">' + name + " (" + E.HOUR_RANGE[i] + ")</option>");
    });
    opts.push('<option value="exact">직접 입력 (시·분)</option>');
    sel.innerHTML = opts.join("");
    sel.value = "unknown";

    // 년·월·일 셀렉트 (지역/브라우저와 무관하게 같은 모양)
    var today = new Date();
    var thisYear = today.getFullYear();
    var ys = ['<option value="">년</option>'];
    for (var yy = thisYear; yy >= 1940; yy--) ys.push('<option value="' + yy + '">' + yy + "년</option>");
    $("byear").innerHTML = ys.join("");
    var ms = ['<option value="">월</option>'];
    for (var mm = 1; mm <= 12; mm++) ms.push('<option value="' + mm + '">' + mm + "월</option>");
    $("bmonth").innerHTML = ms.join("");
    $("bmonth").addEventListener("change", fillDays);
    $("byear").addEventListener("change", fillDays);
    fillDays();
    $("editForm").addEventListener("click", function () {
      $("formCard").classList.remove("is-collapsed");
      $("formCard").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    bindSegments();
    bindForm();
    bindModal();
    renderStatic();
    seedFromHash();
  }

  // QA·시연용: index.html#demo=1993-03-15&h=10:30&g=f&n=김하늘
  function seedFromHash() {
    var h = (location.hash || "").replace(/^#/, "");
    if (!h) return;
    var q = {};
    h.split("&").forEach(function (kv) {
      var p = kv.split("="); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || "");
    });
    if (!q.demo) return;
    var dp = q.demo.split("-");
    $("byear").value = String(+dp[0]);
    $("bmonth").value = String(+dp[1]);
    fillDays();
    $("bday").value = String(+dp[2]);
    if (q.n) $("name").value = q.n;
    if (q.g) {
      state.gender = q.g === "m" ? "m" : "f";
      document.querySelectorAll("[data-gender]").forEach(function (x) {
        var on = x.getAttribute("data-gender") === state.gender;
        x.classList.toggle("is-on", on); x.setAttribute("aria-checked", on);
      });
    }
    if (q.h) {
      $("hourSelect").value = "exact";
      state.hourMode = "exact";
      $("timeRow").classList.remove("is-hidden");
      $("birthtime").value = q.h;
    }
    setTimeout(function () { $("sajuForm").requestSubmit(); }, 120);
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function fillDays() {
    var lunar = state.calendar === "lunar";
    var y = +$("byear").value || 2000, m = +$("bmonth").value || 1;
    var last = lunar ? 30 : new Date(y, m, 0).getDate();
    var keep = $("bday").value;
    var ds = ['<option value="">일</option>'];
    for (var d = 1; d <= last; d++) ds.push('<option value="' + d + '">' + d + "일</option>");
    $("bday").innerHTML = ds.join("");
    if (keep && +keep <= last) $("bday").value = keep;
  }

  function bindSegments() {
    document.querySelectorAll("[data-gender]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.gender = b.getAttribute("data-gender");
        document.querySelectorAll("[data-gender]").forEach(function (x) {
          var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-checked", on);
        });
      });
    });
    document.querySelectorAll("[data-cal]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.calendar = b.getAttribute("data-cal");
        document.querySelectorAll("[data-cal]").forEach(function (x) {
          var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-checked", on);
        });
        $("leapRow").classList.toggle("is-hidden", state.calendar !== "lunar");
        fillDays();
        $("dateHint").textContent = state.calendar === "lunar"
          ? "음력 생일을 그대로 넣어 주세요. 1940~2027년생까지 지원해요."
          : "1940년 ~ 2027년 출생까지 볼 수 있어요.";
      });
    });
    $("hourSelect").addEventListener("change", function () {
      var v = this.value;
      state.hourMode = v;
      $("timeRow").classList.toggle("is-hidden", v !== "exact");
    });
  }

  function bindForm() {
    $("sajuForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var err = $("formError");
      err.hidden = true;

      var y = +$("byear").value, m = +$("bmonth").value, d = +$("bday").value;
      if (!y || !m || !d) return fail("생년월일을 모두 골라 주세요.");
      if (y < 1940) return fail("1940년 이후 출생부터 볼 수 있어요.");
      var now = new Date();
      if (y > now.getFullYear() || (y === now.getFullYear() && (m > now.getMonth() + 1 ||
        (m === now.getMonth() + 1 && d > now.getDate())))) {
        return fail("아직 태어나지 않은 날짜예요. 생년월일을 확인해 주세요.");
      }

      var hour = null, minute = 0;
      if (state.hourMode === "exact") {
        var tv = $("birthtime").value || "12:00";
        var tp = tv.split(":");
        hour = +tp[0]; minute = +tp[1];
      } else if (state.hourMode !== "unknown") {
        var idx = +state.hourMode;
        hour = idx === 0 ? 23 : idx * 2 - 1;
        minute = 0;
      }

      var input = {
        name: ($("name").value || "").trim(),
        gender: state.gender,
        lunar: state.calendar === "lunar",
        leap: state.calendar === "lunar" && $("leap").checked,
        year: y, month: m, day: d,
        hour: hour, minute: minute
      };

      var model;
      try {
        model = A.build(input, new Date());
      } catch (e) {
        return fail(e && e.message ? e.message : "사주를 계산하지 못했어요. 생년월일을 다시 확인해 주세요.");
      }
      state.model = model;
      render(model, input);
    });
  }

  function fail(msg) {
    var err = $("formError");
    err.textContent = msg;
    err.hidden = false;
    err.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  }

  /* ================== 결과 렌더 ================== */
  function render(model, input) {
    var r = $("result");
    r.hidden = false;

    /* 요약 */
    var s = model.saju;
    var birthText;
    if (input.lunar && s.lunarDate) {
      birthText = "음력 " + s.lunarDate.year + "." + s.lunarDate.month + "." + s.lunarDate.day +
        (s.lunarDate.leap ? "(윤달)" : "") + " → 양력 " + s.solar.year + "." + s.solar.month + "." + s.solar.day;
    } else {
      birthText = "양력 " + s.solar.year + "." + s.solar.month + "." + s.solar.day;
    }
    $("sumName").innerHTML =
      '<span class="tag animal">' + s.animalEmoji + " " + s.animal + "띠</span> " +
      (s.name ? escapeHtml(s.name) + "님" : "당신") + "의 사주 · " + birthText +
      (model.input.unknownTime ? " · 시간 모름" : " · " + s.hourName);
    $("sumPillar").textContent = model.pillar.title + " " + s.kr.dayPillar + "일주";
    $("stemChip").textContent = "일간 " + model.stem.k + " · " + model.stem.key;
    $("sumHook").textContent = model.pillar.hook;
    $("sumTags").innerHTML = model.pillar.tags.map(function (t) { return '<span class="tag">#' + t + "</span>"; }).join("");

    /* 원국 */
    $("chart").innerHTML = model.chart.rows.map(function (row) {
      if (row.empty) {
        return '<div class="pil empty"><span class="pil-label">시주</span><span class="pil-kr">시간 모름</span></div>';
      }
      return '<div class="pil' + (row.isDay ? " is-day" : "") + '">' +
        '<span class="pil-label">' + row.label + "</span>" +
        '<div class="pil-char" style="color:' + row.stemColor + '">' + row.stem + "</div>" +
        '<div class="pil-char branch" style="color:' + row.branchColor + '">' + row.branch + "</div>" +
        '<div class="pil-kr">' + row.stemKr + row.branchKr + "</div>" +
        '<span class="pil-god">' + row.stemGod + "</span>" +
        "</div>";
    }).join("");
    $("chartNote").textContent = model.chart.unknownTime
      ? "시간을 몰라 시주는 비워 두었어요. 연·월·일 세 기둥으로 풀이합니다."
      : "일주(세 번째 기둥)의 천간이 나를 뜻하는 '일간'이에요. 그 글자와 나머지 글자의 관계로 운의 흐름을 읽습니다.";

    /* 일주 성향 */
    $("pillarTitle").textContent = model.pillar.title + " " + s.kr.dayPillar + "일주";
    $("stemNote").textContent = "일간 " + model.stem.h + " " + model.stem.k + " · " + model.stem.key;
    $("pillarBody").textContent = model.pillar.body;
    $("pillarGood").textContent = model.pillar.good;
    $("pillarCare").textContent = model.pillar.care;
    $("stemPara").textContent = model.stem.para;

    /* 오행 */
    $("ohangBars").innerHTML = model.ohaeng.rows.map(function (row) {
      return '<div class="bar-row">' +
        '<span class="bar-elem" style="color:' + row.color + '">' + row.key + "</span>" +
        '<span class="bar-track" style="display:block"><i class="bar-fill" style="display:block;height:100%;width:' + (row.pct > 0 ? Math.max(row.pct, 4) : 0) + "%;background:" + row.color + '"></i></span>' +
        '<span class="bar-pct">' + row.pct + "%</span>" +
        "</div>";
    }).join("");
    $("ohangSummary").textContent = model.ohaeng.summary;
    var lk = model.ohaeng.lack;
    $("ohangLack").innerHTML =
      '<p class="lack-title">부족한 기운 · ' + lk.key + "( " + lk.hanja + " ) — " + lk.short + "</p>" +
      '<p class="lack-text">' + lk.text + "</p>" +
      '<div class="lack-chips"><span>' + lk.colorName + "</span><span>" + lk.direction + "</span>" +
      "<span>숫자 " + lk.numbers + "</span><span>" + lk.habit + "</span></div>";

    /* 연도 흐름 */
    $("yearFlow").innerHTML = model.yearFlow.map(function (y) {
      return '<div class="year-block">' +
        '<div class="year-head"><span class="year-name">' + y.year + " " + y.pillar + "<span>" + y.keyword + "</span></span>" +
        '<span class="year-score">' + y.score + "점</span></div>" +
        '<p class="year-headline">' + y.headline + "</p>" +
        '<ul class="year-lines">' + y.lines.map(function (l) { return "<li>" + l + "</li>"; }).join("") + "</ul>" +
        '<div class="year-meter"><i style="width:' + y.score + '%"></i></div>' +
        "</div>";
    }).join("");

    /* 토정비결 */
    var tj = model.tojeong;
    setGauge($("tjGauge"), tj.score);
    $("tjScore").textContent = tj.score;
    $("tjGua").textContent = tj.gua;
    $("tjGuaLine").textContent = tj.guaLine;
    $("tjHalf").innerHTML =
      halfRow("상반기", tj.first) + halfRow("하반기", tj.second);
    $("tjBody").innerHTML = tj.body.map(function (t) { return "<li>" + t + "</li>"; }).join("");

    /* 띠 */
    $("animalTitle").textContent = "2027 정미년 · " + model.animal.name + "띠 포인트";
    $("animalPoint").textContent = model.animal.point;

    /* 오늘 */
    $("todayDate").textContent = model.today.dateLabel + " · " + CONFIG.brand;
    setGauge($("todayGauge"), model.today.score);
    $("todayScore").textContent = model.today.score;
    $("todayIljin").textContent = "오늘 일진 " + model.today.iljin + " · " + model.today.god;
    $("todayLine").textContent = model.today.line;
    var names = { money: "재물", work: "일", health: "건강", love: "관계" };
    $("todayCats").innerHTML = ["money", "work", "health", "love"].map(function (k) {
      return '<div class="mg-row"><span>' + names[k] + "</span>" +
        '<span class="mg-track"><i style="width:' + model.today.cats[k] + '%"></i></span>' +
        "<span>" + model.today.cats[k] + "</span></div>";
    }).join("");

    /* 행운 */
    var lucky = model.lucky;
    $("luckyWeek").textContent = lucky.weekLabel + " 기준";
    $("lottoBalls").innerHTML = lucky.lotto.map(function (n, i) {
      return '<span class="ball' + (i >= 4 ? " y" : "") + '">' + n + "</span>";
    }).join("");
    $("luckyNums").textContent = lucky.numbers.join(" · ");
    $("luckyColor").textContent = lucky.color;
    $("luckyDir").textContent = lucky.direction;
    $("luckySeedNote").textContent = lucky.seedNote;

    /* 주문 정보 */
    $("orderMemo").value = orderMemo(model, input);

    /* 등장 애니메이션 + 스크롤 */
    Array.prototype.forEach.call(r.querySelectorAll(".card"), function (c) {
      c.classList.remove("reveal"); void c.offsetWidth; c.classList.add("reveal");
    });
    $("formCard").classList.add("is-collapsed");
    setTimeout(function () { $("stickyCta").hidden = false; }, 60);
    r.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function halfRow(label, val) {
    return '<div class="half-row"><span>' + label + "</span>" +
      '<span class="half-track"><i style="width:' + val + '%"></i></span><span>' + val + "</span></div>";
  }
  function setGauge(el, val) { el.style.setProperty("--val", val); }

  function renderStatic() {
    $("reportIncluded").innerHTML = C.notices.reportIncluded.map(function (t) { return "<li>" + t + "</li>"; }).join("");
    $("faqList").innerHTML = C.notices.faq.map(function (f) {
      return "<details><summary>" + f.q + "</summary><p>" + f.a + "</p></details>";
    }).join("");
    $("disclaimer").innerHTML = C.notices.disclaimer + "<br>" + C.notices.privacy;

    // 주문 링크
    var L = CONFIG.links, html = [];
    if (L.littly) html.push('<a href="' + L.littly + '" target="_blank" rel="noopener">리틀리에서 주문하기</a>');
    if (L.kmong) html.push('<a href="' + L.kmong + '" target="_blank" rel="noopener">크몽에서 주문하기</a>');
    if (L.openchat) html.push('<a href="' + L.openchat + '" target="_blank" rel="noopener">오픈채팅으로 문의하기</a>');
    if (L.instagram) html.push('<a href="' + L.instagram + '" target="_blank" rel="noopener">인스타그램 DM</a>');
    if (html.length) { $("orderLinks").innerHTML = html.join(""); $("orderLinks").hidden = false; }
  }

  function orderMemo(model, input) {
    var s = model.saju;
    var lines = [
      "[" + CONFIG.brand + " 심화 리포트 신청]",
      "· 이름: " + (input.name || "(미입력)"),
      "· 성별: " + (input.gender === "m" ? "남성" : "여성"),
      "· 생년월일: " + input.year + "년 " + input.month + "월 " + input.day + "일 (" + (input.lunar ? "음력" : "양력") +
        (input.leap ? " 윤달" : "") + ")",
      "· 태어난 시간: " + (input.hour === null ? "모름" : pad(input.hour) + ":" + pad(input.minute || 0)),
      "· 사주: " + [s.text.yearPillar, s.text.monthPillar, s.text.dayPillar, s.text.hourPillar || "시주모름"].join(" "),
      "· 상품: 맞춤 사주 심화 리포트 (" + CONFIG.price + ")"
    ];
    return lines.join("\n");
  }

  /* ================== 모달 / 복사 ================== */
  function bindModal() {
    $("openOrder").addEventListener("click", function () { openModal(); });
    $("stickyBtn").addEventListener("click", function () {
      if (state.model) { $("order").scrollIntoView({ behavior: "smooth", block: "start" }); }
      else { $("formCard").scrollIntoView({ behavior: "smooth", block: "center" }); }
    });
    document.querySelectorAll("[data-close]").forEach(function (el) {
      el.addEventListener("click", closeModal);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

    $("copyOrder").addEventListener("click", function () {
      copy($("orderMemo").value, "주문 내용을 복사했어요. 링크나 DM에 붙여넣어 주세요.");
    });
    $("copyBirth").addEventListener("click", function () {
      var m = state.model; if (!m) return;
      var s = m.saju;
      copy([s.text.yearPillar, s.text.monthPillar, s.text.dayPillar, s.text.hourPillar || "시주모름"].join(" "),
        "사주 여덟 글자를 복사했어요.");
    });
    $("copyLotto").addEventListener("click", function () {
      if (!state.model) return;
      copy(state.model.lucky.lotto.join(", "), "이번 주 로또 번호를 복사했어요.");
    });
    $("copyShare").addEventListener("click", function () {
      if (!state.model) return;
      copy(state.model.share, "공유 문구를 복사했어요. 카톡·인스타에 붙여넣어 보세요.");
    });

    // 스티키 CTA 노출 (CTA 카드가 화면에 보이면 숨김)
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        $("stickyCta").hidden = !(state.model && !en.isIntersecting);
      });
    }, { threshold: 0.06 });
    io.observe($("order"));
  }

  function openModal() {
    var m = state.model;
    if (m) { $("orderName").value = m.saju.name || ""; }
    $("orderModal").hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(function () { $("orderName").focus(); }, 120);
  }
  function closeModal() {
    $("orderModal").hidden = true;
    document.body.style.overflow = "";
  }

  function copy(text, msg) {
    var done = function () { toast(msg || "복사했어요."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else { fallbackCopy(text, done); }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.top = "-1000px";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta); done();
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
