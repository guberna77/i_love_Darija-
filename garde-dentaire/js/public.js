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
    $("#heroWhen").textContent = period ? Dates.formatPeriod(period, lang) : "";
    const ds = period ? dentistsFor(period) : [];
    $("#heroDentists").innerHTML = ds.length ? ds.map((d) => {
      const addr = `${d.address}${d.city ? ", " + d.city : ""}`;
      const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addr + ", Maroc");
      const name = lang === "ar" && d.nameAr ? d.nameAr : d.name;
      const sub = lang === "ar" && d.nameAr ? d.name : d.nameAr;
      return `<article class="dentist">
        <h3>${esc(name)}</h3>${sub ? `<div class="ar-name">${esc(sub)}</div>` : ""}
        <p>${esc(addr)}</p>
        <div class="actions">
          ${d.phone ? `<a class="btn btn-light" href="${tel(d.phone)}"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>${t("callCabinet")}</a>` : ""}
          <a class="btn btn-ghost" href="${maps}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>${t("route")}</a>
          <button class="btn btn-ghost" type="button" data-share><svg viewBox="0 0 24 24"><path d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z"/></svg>${t("share")}</button>
        </div></article>`;
    }).join("") : `<div class="empty-garde">${esc(t("noGarde"))}</div>`;
    $("#heroDentists").querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => share(period, ds)));

    $("#upcoming").innerHTML = rest.slice(0, 8).map((p) => {
      const names = dentistsFor(p).map((d) => (lang === "ar" && d.nameAr ? d.nameAr : d.name) + (d.city ? ` (${d.city})` : "")).join(", ");
      return `<li><span class="d">${esc(Dates.formatPeriod(p, lang))}</span><span class="n">${esc(names || "—")}</span></li>`;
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
    $("#langBtn").textContent = lang === "ar" ? "Français" : "العربية";
    const s = data.settings;
    $("#emergencyNum").textContent = Poster.fmtPhone(s.emergencyPhone);
    $("#callEmergency").href = tel(s.emergencyPhone);
    $("#hoursTxt").textContent = lang === "ar" ? s.hoursAr : s.hoursFr;
    $("#zoneTxt").textContent = lang === "ar" ? s.zoneAr : s.zoneFr;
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
      $("#langBtn").addEventListener("click", () => { lang = lang === "fr" ? "ar" : "fr"; try { localStorage.setItem("garde-lang", lang); } catch (e) {} applyLang(); });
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
