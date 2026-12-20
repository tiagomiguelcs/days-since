/*
 * Counter application.
 *
 * Written in plain ES5 (no fetch, Promises, Object.assign, padStart, CSS variables,
 * etc.) so that it also runs on older embedded browsers, such as the built-in
 * browser of LG (webOS) and other smart TVs.
 */
(function () {
  "use strict";

  var CONFIG_URL = "/config/config.json";
  var CONFIG_POLL_MS = 5000;
  var RENDER_MS = 250;

  var DEFAULTS = {
    counters: [],
    timezone: "",
    language: "pt"
  };

  var I18N = {
    pt: {
      days: ["Dia", "Dias"],
      hours: ["Hora", "Horas"],
      minutes: ["Minuto", "Minutos"],
      seconds: ["Segundo", "Segundos"],
      missing: "Não foi definida nenhuma data de início (campo \"datetime\" em config.json).",
      noConfig: "Não foi possível carregar config.json ({v}).",
      badConfig: "O ficheiro config.json é inválido ({v}).",
      invalid: "Data de início inválida: \"{v}\". Formato esperado: DD/MM/AAAA HH:MM (24h).",
      badTz: "Fuso horário inválido ou não suportado por este browser: \"{v}\". Foi utilizado o fuso horário do dispositivo.",
      unexpected: "Erro inesperado: {v}",
      noCounters: "Sem contadores definidos."
      
    },
    en: {
      days: ["Day", "Days"],
      hours: ["Hour", "Hours"],
      minutes: ["Minute", "Minutes"],
      seconds: ["Second", "Seconds"],
      missing: "No start date has been set (\"datetime\" field in config.json).",
      noConfig: "Could not load config.json ({v}).",
      badConfig: "The config.json file is invalid ({v}).",
      invalid: "Invalid start date: \"{v}\". Expected format: DD/MM/YYYY HH:MM (24h).",
      badTz: "Invalid time zone, or not supported by this browser: \"{v}\". The device's time zone was used instead.",
      unexpected: "Unexpected error: {v}",
      noCounters: "No counters defined."
    }
  };

  var cfg = extend({}, DEFAULTS);
  var t = I18N.pt;

  /* ---------------------------------------------------------------- helpers */

  function extend(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var key in src) {
        if (Object.prototype.hasOwnProperty.call(src, key)) target[key] = src[key];
      }
    }
    return target;
  }

  function el(id) { return document.getElementById(id); }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function trim(value) { return String(value == null ? "" : value).replace(/^\s+|\s+$/g, ""); }

  function setText(node, text, future=false) {
    if (node && node.textContent !== text){
      if (future) node.style.color = "#F5C451";
      node.textContent = text;
    }
  }

  function showError(text) {
    var counters = el("counters");
    if (!counters) return;
    var e = document.createElement("p");
    e.className = "error";
    e.textContent = text;
    counters.appendChild(e);
  }

  /* Shows unexpected errors on the page instead of leaving it blank. */
  window.onerror = function (msg) {
    showError(t.unexpected.replace("{v}", msg));
  };

  /* Loads config.json with XMLHttpRequest (bypassing the cache) and calls
     done(error, text). */
  function loadConfigText(done) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", CONFIG_URL + "?t=" + new Date().getTime(), true);
    try { xhr.setRequestHeader("Cache-Control", "no-cache"); } catch (e) { /* ignore */ }
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) done(null, xhr.responseText);
      else done(new Error("HTTP " + xhr.status));
    };
    xhr.send(null);
  }

  /* ------------------------------------------------------------ time zones */

  /* Returns the wall-clock date/time parts of instant ts in time zone tz, or
     null if the browser cannot do it. Works with or without formatToParts. */
  function zonedParts(ts, tz) {
    var fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
    var y, mo, d, h, mi, s;
    if (typeof fmt.formatToParts === "function") {
      var parts = fmt.formatToParts(new Date(ts)), m = {};
      for (var i = 0; i < parts.length; i++) m[parts[i].type] = parts[i].value;
      y = +m.year; mo = +m.month; d = +m.day; h = +m.hour; mi = +m.minute; s = +m.second;
    } else {
      // e.g. "11/28/2026, 10:30:34" (older browsers may omit the comma)
      var r = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)/.exec(fmt.format(new Date(ts)));
      if (!r) return null;
      mo = +r[1]; d = +r[2]; y = +r[3]; h = +r[4]; mi = +r[5]; s = +r[6];
    }
    if (isNaN(y + mo + d + h + mi + s)) return null;
    return { y: y, mo: mo, d: d, h: h % 24, mi: mi, s: s };
  }

  /* Offset (ms) between the wall-clock time in a time zone and UTC at a given instant. */
  function tzOffset(ts, tz) {
    var p = zonedParts(ts, tz);
    if (!p) throw new Error("unsupported");
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ts / 1000) * 1000;
  }

  /* Converts a wall-clock time in an IANA time zone to an epoch timestamp (ms). */
  function zonedToEpoch(y, mo, d, h, mi, s, tz) {
    var wall = Date.UTC(y, mo - 1, d, h, mi, s);
    var guess = wall;
    for (var i = 0; i < 2; i++) guess = wall - tzOffset(guess, tz);
    return guess;
  }

  /* True if this browser can convert times to/from the given time zone. */
  function tzSupported(tz) {
    try {
      if (typeof Intl === "undefined" || !Intl.DateTimeFormat) return false;
      return zonedParts(new Date().getTime(), tz) !== null;
    } catch (e) {
      return false;
    }
  }

  /* Accepts "DD/MM/YYYY HH:MM" or "DD/MM/YYYY HH:MM:SS" (separators / - .). */
  function parseStart(value, tz) {
    var re = /^\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/;
    var m = re.exec(value);
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3], h = +m[4], mi = +m[5], s = m[6] ? +m[6] : 0;
    if (mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59) return null;
    var daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (d < 1 || d > daysInMonth) return null;
    return tz ? zonedToEpoch(y, mo, d, h, mi, s, tz)
      : new Date(y, mo - 1, d, h, mi, s).getTime();
  }

  /* Formats an integer with thousands separators (e.g. 1 234). */
  function formatInt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  /* ---------------------------------------------------------- configuration */

  /* Normalises the parsed configuration. */
  function applyConfig(data) {
    if (!data || typeof data !== "object" || data instanceof Array) {
      throw new Error("the file must contain a JSON object");
    }
    cfg = extend({}, DEFAULTS, data);
    t = I18N[String(cfg.language).toLowerCase()] || I18N.pt;
  }

  /* Reloads the page when config.json changes, so that edits are applied automatically. */
  function watchConfig(currentText) {
    setInterval(function () {
      loadConfigText(function (err, text) {
        if (!err && text !== currentText) window.location.reload();
      });
    }, CONFIG_POLL_MS);
  }

  function start() {
    loadConfigText(function (err, text) {
      if (err) {
        showError(t.noConfig.replace("{v}", err.message));
        // Try again later (e.g. while the file is being created or fixed).
        setTimeout(function () { window.location.reload(); }, CONFIG_POLL_MS);
        return;
      }
      try {
        applyConfig(JSON.parse(text));
      } catch (e) {
        showError(t.badConfig.replace("{v}", e.message));
        setTimeout(function () { window.location.reload(); }, CONFIG_POLL_MS);
        return;
      }
      watchConfig(text);
      init();
    });
  }

  /* ---------------------------------------------------------------- counters */

  function label(pair, n) { 
    return n === 1 ? pair[0] : pair[1]; 
  }

  function render(node, start) {
    // Check if the datetime is in the future.
    // Count down to future datetimes; count up from past ones.
    var diff = new Date().getTime() - start;
    node.future = diff < 0;
    if (node.future) diff = start - Date.now();
    var total = Math.floor(Math.abs(diff) / 1000);
    var days = Math.floor(total / 86400);
    var hours = Math.floor((total % 86400) / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    //
    setText(node.days, formatInt(days), node.future);
    setText(node.hours, pad(hours), node.future);
    setText(node.minutes, pad(minutes), node.future);
    setText(node.seconds, pad(seconds), node.future);
    setText(node.ldays, label(t.days, days), node.future);
    setText(node.lhours, label(t.hours, hours), node.future);
    setText(node.lminutes, label(t.minutes, minutes), node.future);
    setText(node.lseconds, label(t.seconds, seconds), node.future);
  }

  function renderAll(nodes){
     for (var i = 0; i < nodes.length; i++) render(nodes[i], nodes[i].t_start);
  }

  function init() {
    var nodes = [];
    const counters = document.getElementById("counters");
    const ccs = cfg["counters"];

    var tz = trim(cfg.timezone);
    if (tz && !tzSupported(tz)) {
      showError(t.badTz.replace("{v}", tz));
      tz = "";
    }

    if (!(ccs instanceof Array) || ccs.length === 0){
      showError(t.noCounters);
      return;
    }

    // console.log(ccs);
    for (let i = 0; i < ccs.length; i++) {
      let cc = ccs[i];
      // console.log(cc);
      const section = document.createElement("section");
      section.id = "counter_"+i;
      section.className = "counter";
      // Labels
      const messagePanel = document.createElement("div");
      messagePanel.className = "top";

      const message = document.createElement("h1");
      message.id = "message_"+i;
      message.className = "message";
      message.textContent = cc.message == null ? "" : String(cc.message);

      const info = document.createElement("div");
      const icon = document.createElement("span");
      const label = document.createElement("span");
      //  
      var start = parseStart(cc.datetime, tz);
      cc.future = (new Date().getTime() - start) < 0;
      //
      if (!cc.future){
        label.textContent = "Elapsed since ";
        info.className = "elapsed";
        icon.className = "nf nf-fa-history";
      }else{ 
        label.textContent = "Countdown to ";
        info.className = "countdown";
        icon.className = "nf nf-fa-hourglass_half";
      }
      const date = zonedParts(start, tz);
      if (date.h == 0 && date.mi == 0 && date.s == 0)
        label.textContent += cc.datetime.substring(0, cc.datetime.indexOf("00:00"));
      else
        label.textContent += cc.datetime;

      info.append(icon);
      info.append(label);
      messagePanel.append(message);
      messagePanel.append(info);
      counters.appendChild(messagePanel);

      const units = [
        { id: "days_" + i, value: "0" },
        { id: "hours_" + i, value: "00" },
        { id: "minutes_" + i, value: "00" },
        { id: "seconds_" + i, value: "00" },
      ];
      
      for (const { id, value } of units) {
        const unit = document.createElement("div");
        unit.className = "unit";
        const valueSpan = document.createElement("span");
        valueSpan.id = id;
        valueSpan.className = "value";
        valueSpan.textContent = value;
        const labelSpan = document.createElement("span");
        labelSpan.id = `label-${id}`;
        labelSpan.className = "label";
        unit.append(valueSpan, labelSpan);
        section.appendChild(unit);
      }
      // 
      counters.appendChild(section);
      
      var raw = trim(cc.datetime);
      if (!raw) { showError(t.missing); continue; }

      var start = parseStart(raw, tz);
      if (start === null || isNaN(start)) {
        showError(t.invalid.replace("{v}", raw));
        continue;
      }
      var node = {
        t_start: start,
        days: el("days_" + i),
        hours: el("hours_" + i),
        minutes: el("minutes_" + i),
        seconds: el("seconds_" + i),
        ldays: el("label-days_" + i),
        lhours: el("label-hours_" + i),
        lminutes: el("label-minutes_" + i),
        lseconds: el("label-seconds_" + i)
      };
      nodes.push(node);
    }
    
    // Frequent refresh so that each change of second is shown immediately for each counter
    renderAll(nodes);
    setInterval(() => renderAll(nodes), RENDER_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, false);
  } else {
    start();
  }
})();
