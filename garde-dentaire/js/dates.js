/* Outils de dates : jours de garde (samedi, dimanche, jours fériés),
 * regroupement en périodes, formats français / arabe (Maroc). */
(function () {
  const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "ماي", "يونيو", "يوليوز", "غشت", "شتنبر", "أكتوبر", "نونبر", "دجنبر"];
  const DAYS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());

  /* Liste triée des jours de garde d'une année. */
  function gardeDays(year, holidays) {
    const hol = new Set(holidays.map((h) => h.date));
    const out = [];
    const d = new Date(year, 0, 1);
    while (d.getFullYear() === year) {
      const s = iso(d);
      if (d.getDay() === 0 || d.getDay() === 6 || hol.has(s)) out.push(s);
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  /* Regroupe des jours consécutifs en périodes : [["2026-11-28","2026-11-29"], ...] */
  function periods(days) {
    const out = [];
    for (const s of days) {
      const last = out[out.length - 1];
      if (last && addDays(last[last.length - 1], 1) === s) last.push(s);
      else out.push([s]);
    }
    return out;
  }

  /* Période contenant une date, ou la prochaine. */
  function periodsAround(fromIso, holidays) {
    const y = parse(fromIso).getFullYear();
    const days = [...gardeDays(y - 1, holidays), ...gardeDays(y, holidays), ...gardeDays(y + 1, holidays)];
    return periods(days).filter((p) => p[p.length - 1] >= fromIso);
  }

  /* "28 et 29 novembre 2026" / "28 و 29 نونبر 2026" */
  function formatPeriod(p, lang) {
    const M = lang === "ar" ? MONTHS_AR : MONTHS_FR;
    const and = lang === "ar" ? " و " : " et ";
    const ds = p.map(parse);
    const first = ds[0], last = ds[ds.length - 1];
    if (ds.length === 1) return `${first.getDate()} ${M[first.getMonth()]} ${first.getFullYear()}`;
    const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
    if (sameMonth) {
      const nums = ds.map((d) => d.getDate());
      const list = nums.length === 2 ? nums.join(and) : `${nums[0]} ${lang === "ar" ? "إلى" : "au"} ${nums[nums.length - 1]}`;
      return `${list} ${M[first.getMonth()]} ${first.getFullYear()}`;
    }
    const sameYear = first.getFullYear() === last.getFullYear();
    const a = `${first.getDate()} ${M[first.getMonth()]}${sameYear ? "" : " " + first.getFullYear()}`;
    const b = `${last.getDate()} ${M[last.getMonth()]} ${last.getFullYear()}`;
    return ds.length === 2 ? `${a}${and}${b}` : `${a} ${lang === "ar" ? "إلى" : "au"} ${b}`;
  }

  /* "Samedi 28 et dimanche 29 novembre 2026" / "السبت 28 والأحد 29 نونبر 2026" */
  function formatPeriodLong(p, lang) {
    const ar = lang === "ar";
    const M = ar ? MONTHS_AR : MONTHS_FR, D = ar ? DAYS_AR : DAYS_FR;
    const ds = p.map(parse);
    const sameMonth = ds.every((d) => d.getMonth() === ds[0].getMonth() && d.getFullYear() === ds[0].getFullYear());
    const parts = ds.map((d, i) => {
      let x = `${D[d.getDay()]} ${d.getDate() === 1 && !ar ? "1er" : d.getDate()}`;
      if (!sameMonth) x += ` ${M[d.getMonth()]}`;
      return x;
    });
    let txt = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(", ") + (ar ? " و" : " et ") + parts[parts.length - 1];
    const last = ds[ds.length - 1];
    txt += sameMonth ? ` ${M[last.getMonth()]} ${last.getFullYear()}` : ` ${last.getFullYear()}`;
    return ar ? txt : txt.charAt(0).toUpperCase() + txt.slice(1);
  }

  function formatDay(s, lang) {
    const d = parse(s);
    const D = lang === "ar" ? DAYS_AR : DAYS_FR, M = lang === "ar" ? MONTHS_AR : MONTHS_FR;
    return `${D[d.getDay()]} ${d.getDate()} ${M[d.getMonth()]}`;
  }

  window.Dates = { iso, parse, addDays, today, gardeDays, periods, periodsAround, formatPeriod, formatPeriodLong, formatDay, MONTHS_FR, MONTHS_AR, DAYS_FR };
})();
