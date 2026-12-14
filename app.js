(function () {
  "use strict";
  var D = window.CHEST_DATA || {players: [], sources: [], points: []};
  var MONTHS = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function mondayOf(d) { var r = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(r, -((r.getDay() + 6) % 7)); }
  function fmtRu(d) { return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear(); }
  function fmtShort(d) { return pad(d.getDate()) + "." + pad(d.getMonth() + 1); }
  function fmtNum(x) {
    x = Math.round(x * 1e6) / 1e6;
    var s = (x % 1 === 0) ? String(x) : x.toFixed(1);
    var neg = s.charAt(0) === "-"; if (neg) s = s.slice(1);
    var parts = s.split("."); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
    return (neg ? "-" : "") + parts.join(",");
  }

  // ---------- периоды ----------
  function today() { return D.today ? parseISO(D.today) : new Date(); }
  function quick(t) {
    var mon = mondayOf(t);
    var first = new Date(t.getFullYear(), t.getMonth(), 1);
    var nextFirst = new Date(t.getFullYear(), t.getMonth() + 1, 1);
    var prevFirst = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    function range(a, b) { return {from: iso(a), to: iso(b)}; }
    function title(name, a, b) { return name + " (" + fmtRu(a) + " – " + fmtRu(addDays(b, -1)) + ")"; }
    var tw = range(mon, addDays(mon, 7)), lw = range(addDays(mon, -7), mon), tm = range(first, nextFirst), lm = range(prevFirst, first);
    return {
      all: {title: "Всё время", from: null, to: null},
      this_week: {title: title("Эта неделя", mon, addDays(mon, 7)), from: tw.from, to: tw.to},
      last_week: {title: title("Прошлая неделя", addDays(mon, -7), mon), from: lw.from, to: lw.to},
      this_month: {title: title("Этот месяц", first, nextFirst), from: tm.from, to: tm.to},
      last_month: {title: title("Прошлый месяц", prevFirst, first), from: lm.from, to: lm.to}
    };
  }
  function allDays() {
    var s = {};
    D.players.forEach(function (p) { Object.keys(p.d).forEach(function (k) { s[k] = 1; }); });
    return Object.keys(s).sort();
  }
  function weekList(days) {
    var s = {};
    days.forEach(function (k) { s[iso(mondayOf(parseISO(k)))] = 1; });
    return Object.keys(s).sort().reverse();
  }
  function monthList(days) {
    var s = {};
    days.forEach(function (k) { s[k.slice(0, 7)] = 1; });
    return Object.keys(s).sort().reverse();
  }

  // ---------- рейтинг ----------
  function pointsOf(si) { var v = D.points[si]; return (v === null || v === undefined) ? 0 : v; }
  function rate(from, to, allowed, withZero) {
    var res = [];
    D.players.forEach(function (p) {
      var chests = 0, pts = 0, bySrc = {};
      Object.keys(p.d).forEach(function (day) {
        if ((from && day < from) || (to && day >= to)) return;
        var m = p.d[day];
        Object.keys(m).forEach(function (si) {
          if (allowed && !allowed[si]) return;
          chests += m[si]; pts += m[si] * pointsOf(si); bySrc[si] = (bySrc[si] || 0) + m[si];
        });
      });
      if (chests || (withZero && p.norm)) res.push({name: p.n, chests: chests, points: Math.round(pts * 1e6) / 1e6, bySrc: bySrc, ref: p});
    });
    res.sort(function (a, b) { return (b.points - a.points) || (b.chests - a.chests) || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : (a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0)); });
    var place = 0, prev = null;
    res.forEach(function (r, i) {
      var key = r.points + "|" + r.chests;
      if (key !== prev) { place = i + 1; prev = key; }
      r.place = place;
    });
    return res;
  }
  function weeklyPoints(player, t, n) {
    var mon = mondayOf(t), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var a = addDays(mon, -7 * i), b = addDays(a, 7), pts = 0;
      Object.keys(player.d).forEach(function (day) {
        if (day >= iso(a) && day < iso(b)) Object.keys(player.d[day]).forEach(function (si) { pts += player.d[day][si] * pointsOf(si); });
      });
      out.push({from: a, points: pts});
    }
    return out;
  }

  function sourceType(name) {            // «Склеп 25 уровня» -> «Склеп»; «Событие "…"» остаётся как есть
    return String(name).replace(/\s+\d+\s*уровня\s*$/i, "");
  }
  function sourceStats(from, to) {
    var bySrc = {}, total = 0;
    D.players.forEach(function (p) {
      Object.keys(p.d).forEach(function (day) {
        if ((from && day < from) || (to && day >= to)) return;
        Object.keys(p.d[day]).forEach(function (si) { bySrc[si] = (bySrc[si] || 0) + p.d[day][si]; total += p.d[day][si]; });
      });
    });
    var types = {};
    Object.keys(bySrc).forEach(function (si) {
      var name = D.sources[si], t = sourceType(name), c = bySrc[si], pts = c * pointsOf(si);
      var g = types[t] || (types[t] = {type: t, chests: 0, points: 0, levels: []});
      g.chests += c; g.points += pts; g.levels.push({name: name, chests: c, points: pts});
    });
    var list = Object.keys(types).map(function (k) { return types[k]; });
    list.forEach(function (g) {
      g.points = Math.round(g.points * 1e6) / 1e6;
      g.levels.sort(function (a, b) { return b.chests - a.chests || (a.name < b.name ? -1 : 1); });
    });
    list.sort(function (a, b) { return b.chests - a.chests || (a.type < b.type ? -1 : 1); });
    return {total: total, types: list};
  }

  function allowedSet(src) {              // "all" | "t:Тип" | "s:индекс источника" -> множество индексов источников или null
    if (!src || src === "all") return null;
    var set = {};
    if (src.indexOf("t:") === 0) { D.sources.forEach(function (s, i) { if (sourceType(s) === src.slice(2)) set[i] = 1; }); }
    else { set[src.slice(2)] = 1; }
    return set;
  }
  function daysIn(from, to) {
    if (!from || !to) return null;
    return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86400000);
  }
  function normOf(player, days) { return (player.norm > 0 && days) ? player.norm * days / 7 : null; }

  window.ChestCore = {allowedSet: allowedSet, daysIn: daysIn, normOf: normOf, sourceStats: sourceStats, sourceType: sourceType, rate: rate, quick: quick, weeklyPoints: weeklyPoints, allDays: allDays, weekList: weekList,
                      monthList: monthList, fmtNum: fmtNum, iso: iso, parseISO: parseISO, mondayOf: mondayOf};

  // ---------- интерфейс ----------
  if (typeof document === "undefined" || !document.getElementById("tbody")) return;
  var $ = function (id) { return document.getElementById(id); };
  function h(tag, props, kids) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else e.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }

  var state = {period: "all", sort: "points", dir: -1, query: "", from: null, to: null, title: "Всё время", src: "all"};
  function parseHash() {
    var raw = (location.hash || "").slice(1), out = {};
    if (raw.indexOf("=") < 0) { if (raw) out.p = decodeURIComponent(raw); return out; }
    raw.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) out[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    return out;
  }
  function srcTitle() {
    if (state.src === "all") return "";
    return state.src.indexOf("t:") === 0 ? state.src.slice(2) : D.sources[state.src.slice(2)];
  }
  var T = today(), Q = quick(T), DAYS = allDays();

  function fillPeriods() {
    var sel = $("period"); clear(sel);
    function group(label, items) {
      var g = h("optgroup", {label: label});
      items.forEach(function (o) { g.appendChild(h("option", {value: o[0], text: o[1]})); });
      sel.appendChild(g);
    }
    group("Быстрый выбор", Object.keys(Q).map(function (k) { return [k, Q[k].title]; }));
    group("По неделям", weekList(DAYS).slice(0, 26).map(function (w) {
      var a = parseISO(w); return ["w:" + w, "Неделя " + fmtShort(a) + " – " + fmtShort(addDays(a, 6)) + "." + a.getFullYear()]; }));
    group("По месяцам", monthList(DAYS).slice(0, 12).map(function (m) {
      return ["m:" + m, MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4)]; }));
    group("Другое", [["custom", "Свои даты…"]]);
  }
  function fillSources() {
    var sel = $("srcfilter"); clear(sel);
    sel.appendChild(h("option", {value: "all", text: "Все источники"}));
    var st = sourceStats(null, null), g1 = h("optgroup", {label: "По типу источника"});
    st.types.forEach(function (g) { g1.appendChild(h("option", {value: "t:" + g.type, text: g.type + " (" + g.chests + ")"})); });
    sel.appendChild(g1);
    var cnt = {}; D.players.forEach(function (p) { Object.keys(p.d).forEach(function (d) { Object.keys(p.d[d]).forEach(function (si) { cnt[si] = (cnt[si] || 0) + p.d[d][si]; }); }); });
    var g2 = h("optgroup", {label: "По конкретному источнику"});
    Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).forEach(function (si) {
      g2.appendChild(h("option", {value: "s:" + si, text: D.sources[si] + " (" + cnt[si] + ")"}));
    });
    sel.appendChild(g2);
  }
  function validSrc(v) {
    if (v === "all") return true;
    if (v.indexOf("t:") === 0) return D.sources.some(function (s) { return sourceType(s) === v.slice(2); });
    return v.indexOf("s:") === 0 && D.sources[v.slice(2)] !== undefined;
  }
  function validPeriod(p) { return !!(Q[p] || p === "custom" || p.indexOf("w:") === 0 || p.indexOf("m:") === 0); }

  function applyPeriod() {
    var v = state.period;
    $("custom").hidden = v !== "custom";
    if (Q[v]) { state.from = Q[v].from; state.to = Q[v].to; state.title = Q[v].title; }
    else if (v.indexOf("w:") === 0) { var a = parseISO(v.slice(2)); state.from = iso(a); state.to = iso(addDays(a, 7));
      state.title = "Неделя " + fmtRu(a) + " – " + fmtRu(addDays(a, 6)); }
    else if (v.indexOf("m:") === 0) { var f = parseISO(v.slice(2) + "-01"); var n = new Date(f.getFullYear(), f.getMonth() + 1, 1);
      state.from = iso(f); state.to = iso(n); state.title = MONTHS[f.getMonth()] + " " + f.getFullYear(); }
    else { state.from = $("dfrom").value || null; state.to = $("dto").value ? iso(addDays(parseISO($("dto").value), 1)) : null;
      state.title = (state.from ? fmtRu(parseISO(state.from)) : "…") + " – " + ($("dto").value ? fmtRu(parseISO($("dto").value)) : "…"); }
  }

  function render() {
    applyPeriod();
    var days = daysIn(state.from, state.to);
    var hasNorms = !!(D.norms && D.norms.any);
    var normsOn = hasNorms && state.src === "all" && days !== null;
    $("zerowrap").hidden = !normsOn;
    $("pcthead").hidden = !normsOn;
    var rows = rate(state.from, state.to, allowedSet(state.src), normsOn && $("zero").checked);
    rows.forEach(function (r) {
      r.norm = normOf(r.ref, days); r.pct = r.norm ? 100 * r.points / r.norm : null;
    });
    var total = rows.length, top = rows.length ? rows[0].points : 0;
    var q = state.query.trim().toLowerCase();
    var shown = rows.filter(function (r) { return !q || r.name.toLowerCase().indexOf(q) >= 0; });
    var key = state.sort, dir = state.dir;
    if (key === "pct" && !normsOn) key = "points";
    shown.sort(function (a, b) {
      var x = key === "name" ? a.name.toLowerCase() : (key === "place" ? a.place : (key === "pct" ? (a.pct === null ? -1 : a.pct) : a[key]));
      var y = key === "name" ? b.name.toLowerCase() : (key === "place" ? b.place : (key === "pct" ? (b.pct === null ? -1 : b.pct) : b[key]));
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
    var sumC = 0, sumP = 0; rows.forEach(function (r) { sumC += r.chests; sumP += r.points; });
    var st = srcTitle();
    $("summary").textContent = state.title + (st ? " · " + st : "") + ": игроков " + total + ", сундуков " + fmtNum(sumC) + ", баллов " + fmtNum(sumP);
    var tb = $("tbody"); clear(tb);
    shown.forEach(function (r) {
      var tr = h("tr", {cls: (q ? "found" : "") + (r.chests ? "" : " zero")});
      tr.appendChild(h("td", {cls: "num place" + (r.place <= 3 && r.chests ? " p" + r.place : ""), text: String(r.place)}));
      var nm = h("td", {cls: "name barcell"}, [r.name]);
      if (top > 0) { var bar = h("span", {cls: "bar"}); bar.style.width = Math.max(2, Math.round(100 * r.points / top)) + "%"; nm.appendChild(bar); }
      tr.appendChild(nm);
      tr.appendChild(h("td", {cls: "num", text: fmtNum(r.chests)}));
      tr.appendChild(h("td", {cls: "num", text: fmtNum(r.points)}));
      if (normsOn) {
        if (r.pct === null) tr.appendChild(h("td", {cls: "num pct none", text: "—"}));
        else {
          var fill = h("i"); fill.style.width = Math.min(100, Math.round(r.pct)) + "%";
          var cls = r.pct >= 100 ? "ok" : (r.pct >= 50 ? "mid" : "low");
          tr.appendChild(h("td", {cls: "num pct " + cls, title: "Норма за период: " + fmtNum(Math.round(r.norm * 10) / 10) + " баллов"},
            [h("b", {text: Math.round(r.pct) + "%"}), h("span", {cls: "pctbar"}, [fill])]));
        }
      }
      tr.addEventListener("click", function () { openCard(r); });
      tb.appendChild(tr);
    });
    $("empty").hidden = shown.length > 0;
    renderSources();
    try { history.replaceState(null, "", "#p=" + encodeURIComponent(state.period) + (state.src !== "all" ? "&s=" + encodeURIComponent(state.src) : "")); } catch (e) {}
  }

  function renderSources() {
    var st = sourceStats(state.from, state.to), body = $("srcbody"); clear(body);
    var levels = $("levels").checked;
    $("srcsec").hidden = st.total === 0;
    $("srcnote").textContent = state.title + ": всего сундуков " + fmtNum(st.total) + ", типов источника " + st.types.length;
    function share(c) {
      var pc = st.total ? 100 * c / st.total : 0, bar = h("span", {cls: "share"});
      bar.style.width = Math.max(2, Math.round(pc * 0.8)) + "px";
      return h("td", {cls: "num"}, [bar, (pc >= 10 ? pc.toFixed(0) : pc.toFixed(1).replace(".", ",")) + "%"]);
    }
    st.types.forEach(function (g) {
      body.appendChild(h("tr", {cls: "type" + (state.src === "t:" + g.type ? " hl" : "")}, [h("td", {text: g.type}), h("td", {cls: "num", text: fmtNum(g.chests)}), share(g.chests),
        h("td", {cls: "num", text: fmtNum(g.points)})]));
      if (levels && (g.levels.length > 1 || g.levels[0].name !== g.type)) g.levels.forEach(function (l) {
        body.appendChild(h("tr", {cls: "sub"}, [h("td", {text: l.name}), h("td", {cls: "num", text: fmtNum(l.chests)}), share(l.chests),
          h("td", {cls: "num", text: fmtNum(l.points)})]));
      });
    });
  }

  function openCard(r) {
    var body = $("cardbody"); clear(body);
    body.appendChild(h("h2", {text: r.name}));
    body.appendChild(h("p", {cls: "muted", text: state.title}));
    var stats = h("div", {cls: "stats"});
    [["Место", String(r.place)], ["Сундуков", fmtNum(r.chests)], ["Баллы", fmtNum(r.points)]].forEach(function (s) {
      stats.appendChild(h("div", {cls: "stat"}, [h("b", {text: s[1]}), h("span", {cls: "muted small", text: s[0]})]));
    });
    body.appendChild(stats);
    body.appendChild(h("h3", {text: "По источникам"}));
    var tb = h("tbody");
    Object.keys(r.bySrc).sort(function (a, b) { return r.bySrc[b] * pointsOf(b) - r.bySrc[a] * pointsOf(a) || r.bySrc[b] - r.bySrc[a]; }).forEach(function (si) {
      tb.appendChild(h("tr", {}, [h("td", {text: D.sources[si]}), h("td", {cls: "num", text: String(r.bySrc[si])}),
        h("td", {cls: "num", text: fmtNum(pointsOf(si))}), h("td", {cls: "num", text: fmtNum(r.bySrc[si] * pointsOf(si))})]));
    });
    body.appendChild(h("table", {}, [h("thead", {}, [h("tr", {}, [h("th", {text: "Источник"}), h("th", {cls: "num", text: "Шт."}),
      h("th", {cls: "num", text: "За шт."}), h("th", {cls: "num", text: "Баллы"})])]), tb]));
    var wk = weeklyPoints(r.ref, T, 12), mx = 0; wk.forEach(function (w) { mx = Math.max(mx, w.points); });
    body.appendChild(h("h3", {text: "Баллы по неделям (последние 12)"}));
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 360 90"); svg.setAttribute("class", "chart");
    wk.forEach(function (w, i) {
      var hgt = mx ? Math.round(60 * w.points / mx) : 0, x = 6 + i * 29;
      var rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", x); rect.setAttribute("y", 66 - hgt); rect.setAttribute("width", 22); rect.setAttribute("height", Math.max(hgt, w.points ? 1 : 0));
      rect.setAttribute("rx", 2); if (i === wk.length - 1) rect.setAttribute("class", "cur");
      var tt = document.createElementNS(NS, "title"); tt.textContent = fmtShort(w.from) + ": " + fmtNum(w.points); rect.appendChild(tt);
      svg.appendChild(rect);
      var lab = document.createElementNS(NS, "text"); lab.setAttribute("x", x + 11); lab.setAttribute("y", 80); lab.setAttribute("text-anchor", "middle");
      lab.textContent = i % 2 === 0 ? fmtShort(w.from) : ""; svg.appendChild(lab);
    });
    body.appendChild(svg);
    $("modal").hidden = false;
  }

  function init() {
    $("title").textContent = D.title || "Рейтинг клана"; document.title = D.title || "Рейтинг клана";
    $("subtitle").textContent = D.subtitle || "";
    $("updated").textContent = "Обновлено: " + (D.generated || "") + ". " + (D.basis === "got" ? "Период считается по дате получения сундука." : "Период считается по дате чтения.");
    $("note").textContent = D.note || "Ники и время читаются программой автоматически и могут содержать ошибки; время получения сундука приблизительное.";
    fillPeriods(); fillSources();
    var rb = $("rulesbody"); clear(rb);
    D.sources.map(function (s, i) { return [s, D.points[i]]; }).sort(function (a, b) { return (b[1] || 0) - (a[1] || 0); }).forEach(function (p) {
      rb.appendChild(h("tr", {}, [h("td", {text: p[0]}), h("td", {cls: "num", text: (p[1] === null || p[1] === undefined) ? "—" : fmtNum(p[1])})]));
    });
    var hv = parseHash();
    if (hv.p && validPeriod(hv.p)) state.period = hv.p;
    if (hv.s && validSrc(hv.s)) state.src = hv.s;
    $("period").value = state.period; $("srcfilter").value = state.src;
    $("period").addEventListener("change", function () { state.period = this.value; render(); });
    $("srcfilter").addEventListener("change", function () { state.src = this.value; render(); });
    $("zero").addEventListener("change", render);
    $("dfrom").addEventListener("change", render); $("dto").addEventListener("change", render);
    $("search").addEventListener("input", function () { state.query = this.value; render(); });
    Array.prototype.forEach.call(document.querySelectorAll("th[data-sort]"), function (th) {
      th.addEventListener("click", function () {
        var k = th.getAttribute("data-sort");
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = (k === "name" || k === "place") ? 1 : -1; }
        render();
      });
    });
    $("levels").addEventListener("change", render);
    $("close").addEventListener("click", function () { $("modal").hidden = true; });
    $("modal").addEventListener("click", function (e) { if (e.target === this) this.hidden = true; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") $("modal").hidden = true; });
    render();
  }
  init();
})();
