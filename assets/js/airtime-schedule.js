// Home page schedule: loads the next two weeks from LibreTime (week-info) and
// renders them as a week grid: one block per week, seven day columns, show cards inside.
// Fixed texts (weekday/month names, headings) come from _data/i18n.yml.
// Show names and descriptions come from the studio server and are inserted
// as plain text (never as HTML), so they cannot break or inject into the page.
(function () {
  var API_URL = "https://studio.radioangrezi.de/api/week-info?callback=?";
  var FILTER_OUT = /untitled show|\(test\)/i; // hidden from the website
  var EN_DAYS = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  var EN_MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  // A text from _data/i18n.yml in one language, falling back to English, then to `fallback`.
  function t(key, lang, fallback) {
    var e = window.ANGREZI_I18N && window.ANGREZI_I18N[key];
    if (!e) return fallback;
    var v = e[lang];
    return v !== undefined && v !== null && v !== ""
      ? v
      : e.en !== undefined
        ? e.en
        : fallback;
  }

  // LibreTime sends "YYYY-MM-DD HH:MM:SS" in station time; read it as-is (Bremen time).
  function parseTime(s) {
    var p = String(s).split(/\D+/);
    return new Date(
      +p[0],
      +p[1] - 1,
      +p[2],
      +(p[3] || 0),
      +(p[4] || 0),
      +(p[5] || 0),
    );
  }

  function pad(n) {
    return ("0" + n).slice(-2);
  }
  function hhmm(d) {
    return d.getHours() + ":" + pad(d.getMinutes());
  }
  function dayId(d) {
    return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
  }
  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }

  // Element holding the same text in EN and DE; the language switcher shows one.
  function bilingual(tag, cls, en, de) {
    var $el = $("<" + tag + ">").addClass(cls);
    $("<span class='i18n i18n-en' lang='en'></span>").text(en).appendTo($el);
    $("<span class='i18n i18n-de' lang='de'></span>").text(de).appendTo($el);
    return $el;
  }
  function bilingualKey(tag, cls, key, fallback) {
    return bilingual(tag, cls, t(key, "en", fallback), t(key, "de", fallback));
  }

  // "MON 07" / "MO 07"
  function dayHeader(d, lang) {
    var name = t("weekdays", lang, EN_DAYS)[d.getDay()];
    return (
      name.slice(0, lang === "de" ? 2 : 3).toUpperCase() +
      " " +
      pad(d.getDate())
    );
  }
  // "07–13 DEC", "30 NOV – 06 DEC" / "07.–13. DEZ"
  function weekRange(start, end, lang) {
    var m = t("months", lang, EN_MONTHS);
    var mon = function (d) {
      return m[d.getMonth()].slice(0, 3).toUpperCase();
    };
    var dot = lang === "de" ? "." : "";
    if (start.getMonth() === end.getMonth())
      return (
        pad(start.getDate()) +
        dot +
        "–" +
        pad(end.getDate()) +
        dot +
        " " +
        mon(end)
      );
    return (
      pad(start.getDate()) +
      dot +
      " " +
      mon(start) +
      " – " +
      pad(end.getDate()) +
      dot +
      " " +
      mon(end)
    );
  }

  // All upcoming shows, grouped by calendar day.
  function collectShows(program, nowMs) {
    var byDay = {};
    for (var key in program) {
      var list = program[key];
      if (!list || typeof list !== "object") continue; // skips "AIRTIME_API_VERSION"
      for (var i in list) {
        var show = list[i];
        if (!show || typeof show !== "object") continue;
        var title = show.instance_description || show.name;
        if (!title || !show.starts || FILTER_OUT.test(title)) continue;
        var start = parseTime(show.starts);
        var end = parseTime(show.ends || show.starts);
        if (end.getTime() <= nowMs) continue; // already over
        (byDay[dayId(start)] = byDay[dayId(start)] || []).push({
          start: start,
          title: title,
          description: show.description || "",
        });
      }
    }
    for (var id in byDay)
      byDay[id].sort(function (a, b) {
        return a.start - b.start;
      });
    return byDay;
  }

  function renderShow(show) {
    var $card = $(
      "<article class='schedule-card' itemscope itemtype='https://schema.org/RadioEpisode'></article>",
    );
    $("<time class='schedule-time'></time>")
      .attr("datetime", show.start.toISOString())
      .text(hhmm(show.start))
      .appendTo($card);
    $("<h3 class='schedule-name' itemprop='name'></h3>")
      .text(show.title)
      .appendTo($card);
    if (show.description) {
      $("<p class='schedule-desc' itemprop='description'></p>")
        .text(show.description)
        .appendTo($card);
    }
    return $card;
  }

  function renderWeek(monday, labelKey, labelFallback, byDay, today) {
    var sunday = addDays(monday, 6);
    var $week = $("<section class='schedule-week'></section>");
    var $bar = $("<div class='schedule-weekbar'></div>");
    $bar.append(
      bilingual(
        "span",
        "",
        t(labelKey, "en", labelFallback) +
          " · " +
          weekRange(monday, sunday, "en"),
        t(labelKey, "de", labelFallback) +
          " · " +
          weekRange(monday, sunday, "de"),
      ),
    );
    $week.append($bar);
    var $grid = $("<div class='schedule-grid'></div>");
    for (var i = 0; i < 7; i++) {
      var day = addDays(monday, i);
      var shows = byDay[dayId(day)] || [];
      var $col = $("<div class='schedule-col'></div>");
      if (!shows.length) $col.addClass("is-empty");
      if (day < today) $col.addClass("is-past");
      if (dayId(day) === dayId(today)) $col.addClass("is-today");
      $col.append(
        bilingual(
          "div",
          "schedule-dayhead",
          dayHeader(day, "en"),
          dayHeader(day, "de"),
        ),
      );
      var $cards = $("<div class='schedule-cards'></div>");
      if (shows.length)
        shows.forEach(function (s) {
          $cards.append(renderShow(s));
        });
      else
        $cards.append(
          "<span class='schedule-none' aria-hidden='true'>—</span>",
        );
      $col.append($cards);
      $grid.append($col);
    }
    return $week.append($grid);
  }

  function showTemplate($section, id) {
    var tpl = document.querySelector("template#" + id);
    if (tpl) $section.append(document.importNode(tpl.content, true));
  }

  $(document).ready(function () {
    var $section = $(".show-section");
    if (!$section.length) return;
    $.ajaxSetup({ timeout: 5000 });
    $.getJSON(API_URL, function (program) {
      var now = new Date();
      var byDay = collectShows(program || {}, now.getTime());
      if (!Object.keys(byDay).length) {
        showTemplate($section, "schedule-no-show-regular");
        return;
      }
      var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var monday = addDays(today, -((today.getDay() + 6) % 7));
      var $head = $("<div class='schedule-head'></div>");
      $head.append(
        bilingualKey("h2", "schedule-title", "schedule_heading", "PROGRAMME"),
      );
      $section.append($head);
      $section.append(
        renderWeek(monday, "schedule_this_week", "THIS WEEK", byDay, today),
      );
      $section.append(
        renderWeek(
          addDays(monday, 7),
          "schedule_next_week",
          "NEXT WEEK",
          byDay,
          today,
        ),
      );
    }).fail(function () {
      showTemplate($section, "schedule-fail");
    });
  });
})();
