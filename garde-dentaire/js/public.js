/* Page publique : dentiste de garde, calendrier, conseils, vérification, formulaires. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[ً-ْ]/g, "").toLowerCase()
    .replace(/\b(dr|docteur|doctor)\b\.?/g, "").replace(/^د\.?\s*/, "").replace(/\s+/g, " ").trim();
  const tel = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");

  let lang = "fr", data = null, adviceTab = "advice", sponsorTimer = null;
  let savedLang = null;
  try { savedLang = localStorage.getItem("garde-lang"); } catch (e) {}
  lang = savedLang || ((navigator.language || "").startsWith("ar") ? "ar" : "fr");
  const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.fr[k] || k;

  async function loadData() {
    const [settings, dentists, gardes, holidays, sponsors, registry] = await Promise.all([
      Store.settings(), Store.list("dentists"), Store.list("gardes"), Store.list("holidays"), Store.list("sponsors"), Store.list("registry"),
    ]);
    const byDate = {}; gardes.forEach((g) => { byDate[g.id] = g.dentistIds || []; });
    return { settings, dentists, byDate, holidays, sponsors, registry };
  }

  /* Calcule la période affichée en premier et son statut. */
  function heroPeriod() {
    const now = new Date(), today = Dates.today(), h = now.getHours() + now.getMinutes() / 60;
    const s = data.settings;
    const from = h >= s.endHour ? Dates.addDays(today, 1) : today;
    const list = Dates.periodsAround(from, data.holidays).map((p) => p.filter((d) => d >= from)).filter((p) => p.length);
    const p = list[0];
    let status = "next";
    if (p && p[0] === today) status = h >= s.startHour && h < s.endHour ? "now" : "today";
    return { period: p, status, rest: list.slice(1) };
  }
  const dentistsFor = (period) => {
    const ids = [...new Set(period.flatMap((d) => data.byDate[d] || []))];
    return ids.map((id) => data.dentists.find((x) => x.id === id)).filter(Boolean);
  };

  function renderHero() {
    const { period, status, rest } = heroPeriod();
    const lbl = $("#heroLabel");
    lbl.textContent = t(status); lbl.classList.toggle("live", status === "now");
    $("#heroWhen").textContent = period ? Dates.formatPeriodLong(period, lang) : "";
    const ds = period ? dentistsFor(period) : [];
    const PHONE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3.5l1.5 4-2.2 1.4a11 11 0 0 0 6.8 6.8L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4z"/></svg>`;
    const PIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>`;
    $("#heroDentists").innerHTML = ds.length ? ds.map((d) => {
      const addr = `${d.address}${d.city ? ", " + d.city : ""}`;
      const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addr + ", Maroc");
      const name = lang === "ar" && d.nameAr ? d.nameAr : d.name;
      const sub = lang === "ar" && d.nameAr ? d.name : d.nameAr;
      return `<section class="ph-block">
        <p class="ph-label">${esc(t("cabinet"))}</p>
        <h2 class="ph-name" dir="auto">${esc(name)}</h2>${sub ? `<p class="ph-sub">${esc(sub)}</p>` : ""}
        <div class="ph-addr">${PIN}<div><p dir="auto">${esc(addr)}</p>
          <p class="ph-links"><a href="${maps}" target="_blank" rel="noopener">${esc(t("routeLong"))}</a><button type="button" class="ph-linkbtn" data-share>${esc(t("share"))}</button></p></div></div>
        ${d.phone ? `<a class="ph-btn ph-btn-dark" href="${tel(d.phone)}">${PHONE}<span class="num">${esc(Poster.fmtPhone(d.phone))}</span></a>` : ""}
      </section>`;
    }).join("") : `<section class="ph-block"><p class="ph-label">${esc(t("cabinet"))}</p><p class="ph-empty">${esc(t("noGarde"))}</p></section>`;
    $("#heroDentists").querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => share(period, ds)));

    $("#upcoming").innerHTML = rest.slice(0, 8).map((p) => {
      const names = dentistsFor(p).map((d) => (lang === "ar" && d.nameAr ? d.nameAr : d.name) + (d.city ? ` (${d.city})` : "")).join(", ");
      return `<li><span class="d">${esc(Dates.formatPeriodLong(p, lang))}</span><span class="n" dir="auto">${esc(names || "—")}</span></li>`;
    }).join("");
  }

  function share(period, ds) {
    const s = data.settings;
    const txt = `${t("title")} — ${Dates.formatPeriod(period, lang)}\n${ds.map((d) => `${d.name}, ${d.address}${d.city ? ", " + d.city : ""} — ${Poster.fmtPhone(d.phone)}`).join("\n")}\n${t("emergencyLine")} : ${Poster.fmtPhone(s.emergencyPhone)}\n${location.href.split("#")[0]}`;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {});
    else window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  }

  function renderAdvice() {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === adviceTab));
    $("#adviceList").innerHTML = ADVICE[lang][adviceTab].map(([h, p]) => `<div><b>${esc(h)}</b>${esc(p)}</div>`).join("");
  }

  function renderVerify() {
    const q = norm($("#verifyInput").value);
    const box = $("#verifyResults");
    if (q.length < 3) { box.innerHTML = ""; return; }
    const words = q.split(" ");
    const hits = data.registry.filter((r) => { const n = norm(r.name); return words.every((w) => n.includes(w)); }).slice(0, 8);
    box.innerHTML = hits.length
      ? hits.map((r) => `<li><span>Dr ${esc(r.name)}${r.city ? ` — ${esc(r.city)}` : ""}</span><span class="okb">✓ ${esc(t("verifyFound"))}</span></li>`).join("")
      : `<li class="none">${esc(t("verifyNone"))}</li>`;
  }

  function startSponsors() {
    const today = Dates.today();
    const list = data.sponsors.filter((s) => s.active !== false && (!s.start || s.start <= today) && (!s.end || s.end >= today));
    const bar = $("#sponsorBar"); clearInterval(sponsorTimer);
    if (!list.length) { bar.hidden = true; document.body.classList.remove("has-sponsor"); return; }
    bar.hidden = false; document.body.classList.add("has-sponsor");
    const seen = new Set(); let i = Math.floor(Math.random() * list.length);
    const link = $("#sponsorLink");
    const show = () => {
      const s = list[i % list.length]; i++;
      link.style.opacity = 0;
      setTimeout(() => {
        const txt = (lang === "ar" ? s.textAr : s.textFr) || s.name;
        link.innerHTML = s.image ? `<img src="${esc(s.image)}" alt="${esc(s.name)}"><span class="stxt">${esc(txt)}</span>` : `<span class="dot" style="background:${esc(s.color || "#38249a")}"></span><span class="stxt">${esc(txt)}</span>`;
        if (s.link) link.href = s.link; else link.removeAttribute("href");
        link.onclick = () => { if (s.link) Store.track(s.id, "clicks"); };
        link.style.opacity = 1;
        if (!seen.has(s.id)) { seen.add(s.id); Store.track(s.id, "views"); }
      }, 250);
    };
    show(); if (list.length > 1) sponsorTimer = setInterval(show, 7000);
  }

  function applyLang() {
    document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("#public [data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll("#public [data-tp]").forEach((el) => { el.placeholder = t(el.dataset.tp); });
    document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
    const s = data.settings;
    $("#emergencyNum").textContent = Poster.fmtPhone(s.emergencyPhone);
    $("#callEmergency").href = tel(s.emergencyPhone);
    const fromTo = t("fromTo").replace("{a}", s.startHour).replace("{b}", s.endHour);
    $("#heroHours").textContent = lang === "ar" ? `${s.startHour}h – ${s.endHour}h` : `${s.startHour} h – ${s.endHour} h`;
    $("#hoursBig").textContent = fromTo;
    $("#hoursDays").textContent = (lang === "ar" ? s.daysAr : s.daysFr) || t("daysDefault");
    $("#fbLink").href = "https://" + s.facebook.replace(/^https?:\/\//, "");
    $("#igLink").href = "https://instagram.com/" + s.instagram.replace("@", "");
    renderHero(); renderAdvice(); renderVerify(); startSponsors();
  }

  function bindForm(form, table, map) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".form-msg"); const btn = form.querySelector("button");
      btn.disabled = true;
      try {
        const obj = map(Object.fromEntries(new FormData(form)));
        obj.createdAt = new Date().toISOString(); obj.status = "nouveau";
        await Store.submit(table, obj);
        form.reset(); msg.className = "form-msg ok"; msg.textContent = t("thanks");
      } catch (err) { msg.className = "form-msg err"; msg.textContent = t("error"); }
      btn.disabled = false;
    });
  }

  let bound = false;
  async function init() {
    data = await loadData();
    if (!bound) {
      bound = true;
      document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => { lang = b.dataset.lang; try { localStorage.setItem("garde-lang", lang); } catch (e) {} applyLang(); }));
      document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { adviceTab = b.dataset.tab; renderAdvice(); }));
      $("#verifyInput").addEventListener("input", renderVerify);
      bindForm($("#reportForm"), "reports", (o) => o);
      bindForm($("#volunteerForm"), "requests", (o) => o);
      setInterval(() => renderHero(), 60000);
    }
    applyLang();
  }

  window.PublicPage = { init };
})();
