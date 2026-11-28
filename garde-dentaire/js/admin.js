/* Espace bureau : planning, affiche, dentistes, sponsors, messages, liste, réglages. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = () => $("#view");
  let D = null, current = "dash", posterPeriod = null;

  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 2600); }
  const waNum = (p) => { let n = String(p || "").replace(/\D/g, ""); if (n.startsWith("0")) n = "212" + n.slice(1); return n; };
  const dname = (id) => (D.dentists.find((d) => d.id === id) || {}).name || "?";

  async function load() {
    const [settings, dentists, gardes, holidays, sponsors, registry, requests, reports] = await Promise.all([
      Store.settings(), Store.list("dentists"), Store.list("gardes"), Store.list("holidays"), Store.list("sponsors"),
      Store.list("registry"), Store.list("requests"), Store.list("reports"),
    ]);
    const byDate = {}; gardes.forEach((g) => (byDate[g.id] = g.dentistIds || []));
    dentists.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    holidays.sort((a, b) => a.date.localeCompare(b.date));
    D = { settings, dentists, byDate, holidays, sponsors, registry, requests, reports };
    const fresh = requests.concat(reports).filter((x) => x.status !== "traité").length;
    $("#inboxBadge").hidden = !fresh; $("#inboxBadge").textContent = fresh;
  }

  const idsFor = (period) => [...new Set(period.flatMap((d) => D.byDate[d] || []))];
  const upcoming = (n) => Dates.periodsAround(Dates.today(), D.holidays).slice(0, n);

  /* Confirmation dans la page (les boîtes natives du navigateur sont bloquées dans certains cadres). */
  function ask(message, okLabel = "Confirmer") {
    return new Promise((resolve) => {
      const dlg = document.createElement("dialog");
      dlg.innerHTML = `<form method="dialog"><p style="margin:0 0 12px;font-weight:600">${esc(message)}</p><div class="dialog-actions"><button value="no" class="btn btn-outline">Annuler</button><button value="yes" class="btn btn-danger">${esc(okLabel)}</button></div></form>`;
      document.body.appendChild(dlg);
      dlg.addEventListener("close", () => { resolve(dlg.returnValue === "yes"); dlg.remove(); });
      dlg.showModal();
    });
  }

  /* ---------- Formulaire générique en boîte de dialogue ---------- */
  function openForm(title, fields, values = {}) {
    return new Promise((resolve) => {
      const dlg = document.createElement("dialog");
      dlg.innerHTML = `<form method="dialog" class="form"><h2>${esc(title)}</h2>${fields.map((f) => {
        const v = values[f.name] ?? f.default ?? "";
        if (f.type === "checkbox") return `<label class="row"><input type="checkbox" name="${f.name}" style="width:auto;min-height:0" ${v ? "checked" : ""}> <span>${esc(f.label)}</span></label>`;
        if (f.type === "textarea") return `<label><span>${esc(f.label)}</span><textarea name="${f.name}" rows="${f.rows || 3}">${esc(v)}</textarea></label>`;
        if (f.type === "file") return `<label><span>${esc(f.label)}</span><input type="file" name="${f.name}" accept="image/*"></label>${v ? `<img src="${esc(v)}" style="max-height:60px;max-width:200px">` : ""}`;
        return `<label><span>${esc(f.label)}${f.required ? " *" : ""}</span><input name="${f.name}" type="${f.type || "text"}" value="${esc(v)}" ${f.required ? "required" : ""} ${f.dir ? `dir="${f.dir}"` : ""}></label>`;
      }).join("")}<div class="dialog-actions"><button value="cancel" formnovalidate class="btn btn-outline">Annuler</button><button value="ok" class="btn btn-primary">Enregistrer</button></div></form>`;
      document.body.appendChild(dlg);
      dlg.addEventListener("close", async () => {
        if (dlg.returnValue !== "ok") { dlg.remove(); return resolve(null); }
        const fd = new FormData(dlg.querySelector("form")); const out = { ...values };
        for (const f of fields) {
          if (f.type === "checkbox") out[f.name] = fd.get(f.name) === "on";
          else if (f.type === "file") { const file = fd.get(f.name); if (file && file.size) out[f.name] = await resizeImage(file); }
          else if (f.type === "number") out[f.name] = Number(fd.get(f.name));
          else out[f.name] = String(fd.get(f.name) || "").trim();
        }
        dlg.remove(); resolve(out);
      });
      dlg.showModal();
    });
  }
  function resizeImage(file, max = 600) {
    return new Promise((res) => {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", .85));
      }; img.src = r.result; };
      r.readAsDataURL(file);
    });
  }

  /* ---------- Tableau de bord ---------- */
  function vDash() {
    const ups = upcoming(12);
    const cur = ups[0]; const curIds = cur ? idsFor(cur) : [];
    const missing = ups.filter((p) => !idsFor(p).length);
    const fresh = D.requests.concat(D.reports).filter((x) => x.status !== "traité").length;
    const today = Dates.today();
    const activeSp = D.sponsors.filter((s) => s.active !== false && (!s.end || s.end >= today));
    const views = activeSp.reduce((a, s) => a + (s.views || 0), 0), clicks = activeSp.reduce((a, s) => a + (s.clicks || 0), 0);
    view().innerHTML = `<div class="grid2">
      <section class="card"><h2>Garde actuelle / prochaine</h2>
        <p><b>${cur ? esc(Dates.formatPeriod(cur, "fr")) : "—"}</b></p>
        <p class="stat" style="font-size:1.4rem">${curIds.length ? curIds.map((id) => esc(dname(id))).join("<br>") : "À pourvoir"}</p>
        <div class="row"><button class="btn btn-primary" data-go-poster>Créer l'affiche</button>
        ${curIds.map((id) => { const d = D.dentists.find((x) => x.id === id); return d ? `<a class="btn btn-outline" target="_blank" rel="noopener" href="${remind(d, cur)}">Rappel WhatsApp</a>` : ""; }).join("")}</div>
      </section>
      <section class="card"><h2>À surveiller (12 prochaines gardes)</h2>
        ${missing.length ? `<div class="alert">${missing.length} période(s) sans dentiste :<br>${missing.map((p) => esc(Dates.formatPeriod(p, "fr"))).join("<br>")}</div>` : `<div class="alert ok">Toutes les prochaines gardes sont pourvues.</div>`}
        <p style="margin-top:10px">${fresh ? `<b>${fresh}</b> message(s) non traité(s) — <a href="#" data-goto="inbox">voir</a>` : "Aucun nouveau message."}</p>
      </section>
      <section class="card"><h2>Sponsors</h2><p><span class="stat">${activeSp.length}</span> actif(s)</p><p class="muted">${views} affichages · ${clicks} clics</p></section>
      <section class="card"><h2>Liste de vérification</h2><p><span class="stat">${D.registry.length}</span> dentistes inscrits</p><p class="muted">${D.dentists.filter((d) => d.active !== false).length} volontaires pour la garde</p></section>
    </div>`;
    view().querySelector("[data-go-poster]").onclick = () => { posterPeriod = cur; go("poster"); };
    view().querySelectorAll("[data-goto]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); go(a.dataset.goto); }));
  }
  function remind(d, period) {
    const msg = `Bonjour ${d.name}, petit rappel du bureau du syndicat : vous êtes de garde le ${Dates.formatPeriod(period, "fr")} (${D.settings.hoursFr.toLowerCase()}). Le numéro d'urgence ${Poster.fmtPhone(D.settings.emergencyPhone)} vous sera transféré. Merci pour votre engagement !`;
    return `https://wa.me/${waNum(d.mobile || d.phone)}?text=${encodeURIComponent(msg)}`;
  }

  /* ---------- Planning ---------- */
  let planYear = new Date().getFullYear(), planFuture = true, perDay = new Set();
  function vPlanning() {
    const today = Dates.today();
    const ps = Dates.periods(Dates.gardeDays(planYear, D.holidays)).filter((p) => !planFuture || p[p.length - 1] >= today);
    const active = D.dentists.filter((d) => d.active !== false);
    const opts = (sel) => `<option value="">— Aucun —</option>` + active.map((d) => `<option value="${d.id}" ${d.id === sel ? "selected" : ""}>${esc(d.name)}${d.city ? " · " + esc(d.city) : ""}</option>`).join("");
    const holMap = Object.fromEntries(D.holidays.map((h) => [h.date, h.label]));
    const filled = ps.filter((p) => idsFor(p).length).length;
    let lastMonth = -1, html = "";
    for (const p of ps) {
      const m = Dates.parse(p[0]).getMonth();
      if (m !== lastMonth) { html += `<h3 class="month-h">${Dates.MONTHS_FR[m]} ${planYear}</h3>`; lastMonth = m; }
      const ids = idsFor(p); const key = p[0];
      const uniform = p.every((d) => JSON.stringify(D.byDate[d] || []) === JSON.stringify(D.byDate[p[0]] || []));
      const slots = Math.max(D.settings.perGarde || 1, ids.length);
      const isCur = p.includes(today); const past = p[p.length - 1] < today;
      const showDays = perDay.has(key) || !uniform;
      const labels = p.map((d) => Dates.formatDay(d, "fr") + (holMap[d] ? ` (${holMap[d]})` : "")).join(" · ");
      html += `<div class="period ${!ids.length ? "missing" : ""} ${isCur ? "current" : ""} ${past ? "past" : ""}" data-key="${key}">
        <div class="pdate"><b>${esc(Dates.formatPeriod(p, "fr"))}</b><small>${esc(labels)}</small></div>
        <div class="psel">${showDays
          ? `<div class="days">${p.map((d) => `<label>${esc(Dates.formatDay(d, "fr"))}<select data-day="${d}" multiple size="1">${opts("")}</select></label>`).join("")}</div>`
          : Array.from({ length: slots }, (_, i) => `<select data-slot="${i}">${opts(ids[i] || "")}</select>`).join("")}
        </div>
        <div class="row">
          ${!showDays ? `<button class="btn btn-sm btn-outline" data-add title="Ajouter un dentiste à cette garde">+1</button>` : ""}
          <button class="btn btn-sm btn-outline" data-perday>${showDays ? "Même dentiste" : "Par jour"}</button>
          <button class="btn btn-sm btn-outline" data-wa ${ids.length ? "" : "disabled"}>WhatsApp</button>
          <button class="btn btn-sm btn-primary" data-poster>Affiche</button>
        </div></div>`;
    }
    view().innerHTML = `<section class="card">
      <div class="row"><h2 class="grow" style="margin:0">Planning des gardes</h2>
        <select id="planYear" style="width:auto">${[planYear - 1, planYear, planYear + 1].map((y) => `<option ${y === planYear ? "selected" : ""}>${y}</option>`).join("")}</select>
        <label class="row" style="font-weight:600"><input type="checkbox" id="planFuture" style="width:auto;min-height:0" ${planFuture ? "checked" : ""}> À venir seulement</label>
        <button class="btn btn-outline btn-sm" id="planCsv">Exporter (Excel)</button>
        <button class="btn btn-outline btn-sm" id="planPrint">Imprimer</button>
      </div>
      <p class="muted">${filled}/${ps.length} périodes pourvues. Un changement est enregistré immédiatement. Pour une permutation, choisissez simplement l'autre dentiste.</p>
      ${active.length ? "" : `<div class="alert">Ajoutez d'abord les dentistes volontaires dans l'onglet « Dentistes ».</div>`}
      <div id="plist">${html || "<p>Aucune période.</p>"}</div></section>`;

    // Sélecteurs par jour : on les remplit (choix multiple possible)
    view().querySelectorAll("select[data-day]").forEach((s) => {
      s.removeAttribute("multiple"); s.removeAttribute("size");
      s.value = (D.byDate[s.dataset.day] || [])[0] || "";
      s.onchange = async () => { await saveDays([s.dataset.day], s.value ? [s.value] : []); };
    });
    view().querySelectorAll(".period").forEach((row) => {
      const p = ps.find((x) => x[0] === row.dataset.key);
      row.querySelectorAll("select[data-slot]").forEach((s) => (s.onchange = async () => {
        const ids = [...row.querySelectorAll("select[data-slot]")].map((x) => x.value).filter(Boolean);
        await saveDays(p, [...new Set(ids)]);
      }));
      const add = row.querySelector("[data-add]");
      if (add) add.onclick = () => { const s = row.querySelector("select[data-slot]").cloneNode(true); s.value = ""; s.dataset.slot = "x"; row.querySelector(".psel").appendChild(s); s.onchange = row.querySelector("select[data-slot]").onchange; s.focus(); };
      row.querySelector("[data-perday]").onclick = async () => {
        if (perDay.has(row.dataset.key) || !p.every((d) => JSON.stringify(D.byDate[d] || []) === JSON.stringify(D.byDate[p[0]] || []))) {
          perDay.delete(row.dataset.key); await saveDays(p, D.byDate[p[0]] || []);
        } else perDay.add(row.dataset.key);
        vPlanning();
      };
      row.querySelector("[data-wa]").onclick = () => idsFor(p).forEach((id) => { const d = D.dentists.find((x) => x.id === id); if (d) window.open(remind(d, p), "_blank"); });
      row.querySelector("[data-poster]").onclick = () => { posterPeriod = p; go("poster"); };
    });
    $("#planYear").onchange = (e) => { planYear = Number(e.target.value); vPlanning(); };
    $("#planFuture").onchange = (e) => { planFuture = e.target.checked; vPlanning(); };
    $("#planPrint").onclick = () => window.print();
    $("#planCsv").onclick = () => {
      const all = Dates.periods(Dates.gardeDays(planYear, D.holidays));
      const rows = [["Période", "Jours", "Dentiste(s)", "Adresse", "Téléphone"]].concat(all.map((p) => {
        const ds = idsFor(p).map((id) => D.dentists.find((x) => x.id === id)).filter(Boolean);
        return [Dates.formatPeriod(p, "fr"), p.join(" "), ds.map((d) => d.name).join(" / "), ds.map((d) => `${d.address} ${d.city}`).join(" / "), ds.map((d) => d.phone).join(" / ")];
      }));
      download(`planning-garde-${planYear}.csv`, "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n"), "text/csv");
    };
  }
  async function saveDays(days, ids) {
    try {
      await Store.upsertMany("gardes", days.map((d) => ({ id: d, dentistIds: ids })));
      days.forEach((d) => (D.byDate[d] = ids)); toast("Enregistré");
      if (current === "planning") { const y = window.scrollY; vPlanning(); window.scrollTo(0, y); }
    } catch (e) { toast("Erreur d'enregistrement"); }
  }

  /* ---------- Affiche ---------- */
  let posterFormat = "post", posterSponsors = true;
  async function vPoster() {
    const ups = upcoming(30);
    if (!posterPeriod) posterPeriod = ups[0];
    const key = posterPeriod.join(",");
    if (!ups.some((p) => p.join(",") === key)) ups.unshift(posterPeriod);
    view().innerHTML = `<div class="poster-wrap">
      <section class="card form">
        <h2>Affiche de la garde</h2>
        <label><span>Période</span><select id="pPeriod">${ups.map((p) => `<option value="${p.join(",")}" ${p.join(",") === key ? "selected" : ""}>${esc(Dates.formatPeriod(p, "fr"))} — ${esc(idsFor(p).map(dname).join(", ") || "à pourvoir")}</option>`).join("")}</select></label>
        <label><span>Format</span><select id="pFormat"><option value="post">Publication Facebook / Instagram (4:5)</option><option value="story">Statut WhatsApp / Story (9:16)</option></select></label>
        <label class="row"><input type="checkbox" id="pSp" style="width:auto;min-height:0" ${posterSponsors ? "checked" : ""}> <span>Afficher les sponsors</span></label>
        <div class="row"><button class="btn btn-primary" id="pShare">Partager</button><button class="btn btn-outline" id="pDl">Télécharger PNG</button></div>
        <label><span>Texte de publication</span><textarea id="pCaption" rows="7"></textarea></label>
        <button class="btn btn-outline" id="pCopy">Copier le texte</button>
        <p class="tiny muted">Sur téléphone, « Partager » envoie directement l'image vers WhatsApp, Facebook ou Instagram.</p>
      </section>
      <section class="card"><canvas id="posterCanvas"></canvas></section></div>`;
    $("#pFormat").value = posterFormat;
    const draw = async () => {
      const ds = idsFor(posterPeriod).map((id) => D.dentists.find((x) => x.id === id)).filter(Boolean);
      const today = Dates.today();
      const sp = posterSponsors ? D.sponsors.filter((s) => s.active !== false && s.onPoster !== false && (!s.start || s.start <= today) && (!s.end || s.end >= today)) : [];
      await Poster.render($("#posterCanvas"), { period: posterPeriod, dentists: ds, settings: D.settings, sponsors: sp, format: posterFormat });
      const s = D.settings, url = location.href.split("#")[0];
      $("#pCaption").value = `🦷 Dentiste de garde — ${Dates.formatPeriod(posterPeriod, "fr")}\n${ds.map((d) => `${d.name}\n📍 ${d.address}, ${d.city}\n📞 ${Poster.fmtPhone(d.phone)}`).join("\n\n") || "À confirmer"}\n\n🚨 Urgences : ${Poster.fmtPhone(s.emergencyPhone)}\n🕙 ${s.hoursFr}\n\n🦷 طبيب الأسنان المداوم — ${Dates.formatPeriod(posterPeriod, "ar")}\n🚨 رقم المستعجلات: ${Poster.fmtPhone(s.emergencyPhone)}\n\n👉 ${url}`;
    };
    $("#pPeriod").onchange = (e) => { posterPeriod = e.target.value.split(","); draw(); };
    $("#pFormat").onchange = (e) => { posterFormat = e.target.value; draw(); };
    $("#pSp").onchange = (e) => { posterSponsors = e.target.checked; draw(); };
    const fname = () => `garde-${posterPeriod[0]}-${posterFormat}.png`;
    $("#pDl").onclick = () => { const a = document.createElement("a"); a.download = fname(); a.href = $("#posterCanvas").toDataURL("image/png"); a.click(); };
    $("#pShare").onclick = () => $("#posterCanvas").toBlob(async (blob) => {
      const file = new File([blob], fname(), { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: $("#pCaption").value }); } catch (e) {}
      } else { $("#pDl").click(); toast("Image téléchargée — partagez-la depuis votre galerie"); }
    });
    $("#pCopy").onclick = async () => { try { await navigator.clipboard.writeText($("#pCaption").value); toast("Texte copié"); } catch (e) { $("#pCaption").select(); } };
    await draw();
  }

  /* ---------- Dentistes ---------- */
  const dentistFields = [
    { name: "name", label: "Nom affiché (ex. Dr Cafile Bouchra)", required: true },
    { name: "nameAr", label: "Nom en arabe", dir: "rtl" },
    { name: "address", label: "Adresse du cabinet", required: true },
    { name: "city", label: "Ville (Agadir, Inezgane, Ben Sergao…)" },
    { name: "phone", label: "Téléphone du cabinet (public)", type: "tel" },
    { name: "mobile", label: "Mobile WhatsApp (interne, non publié)", type: "tel" },
    { name: "active", label: "Volontaire actif pour la garde", type: "checkbox", default: true },
  ];
  function vDentists() {
    const y = new Date().getFullYear();
    const count = (id) => Object.entries(D.byDate).filter(([d, ids]) => d.startsWith(String(y)) && ids.includes(id)).length;
    view().innerHTML = `<section class="card"><div class="row"><h2 class="grow" style="margin:0">Dentistes volontaires</h2><button class="btn btn-primary" id="addD">+ Ajouter</button></div>
      <div class="scroll"><table class="table stack"><thead><tr><th>Nom</th><th>Ville</th><th>Cabinet</th><th>Jours ${y}</th><th>Statut</th><th></th></tr></thead><tbody>
      ${D.dentists.map((d) => `<tr><td><b>${esc(d.name)}</b><br><small class="muted">${esc(d.address)}</small></td><td data-label="Ville">${esc(d.city)}</td><td data-label="Cabinet">${esc(Poster.fmtPhone(d.phone))}</td><td data-label="Jours de garde ${y}">${count(d.id)}</td><td data-label="Statut">${d.active !== false ? "Actif" : "<span class='muted'>Inactif</span>"}</td>
      <td class="row"><button class="btn btn-sm btn-outline" data-edit="${d.id}">Modifier</button><button class="btn btn-sm btn-danger" data-del="${d.id}">Supprimer</button></td></tr>`).join("")}
      </tbody></table></div></section>`;
    $("#addD").onclick = async () => { const o = await openForm("Nouveau dentiste", dentistFields); if (o) { await Store.upsert("dentists", o); await refresh(); } };
    view().querySelectorAll("[data-edit]").forEach((b) => (b.onclick = async () => {
      const o = await openForm("Modifier le dentiste", dentistFields, D.dentists.find((d) => d.id === b.dataset.edit)); if (o) { await Store.upsert("dentists", o); await refresh(); }
    }));
    view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!(await ask("Supprimer ce dentiste ? Ses gardes passées resteront sans nom. Préférez « Inactif » si possible."))) return;
      await Store.remove("dentists", b.dataset.del); await refresh();
    }));
  }

  /* ---------- Sponsors ---------- */
  const sponsorFields = [
    { name: "name", label: "Nom du sponsor", required: true },
    { name: "textFr", label: "Message en français (bannière)" },
    { name: "textAr", label: "Message en arabe (bannière)", dir: "rtl" },
    { name: "image", label: "Logo (image)", type: "file" },
    { name: "color", label: "Couleur (si pas de logo)", type: "color", default: "#38249a" },
    { name: "link", label: "Lien (site, Facebook, WhatsApp…)", type: "url" },
    { name: "start", label: "Début du contrat", type: "date", required: true },
    { name: "end", label: "Fin du contrat", type: "date", required: true },
    { name: "active", label: "Actif", type: "checkbox", default: true },
    { name: "onPoster", label: "Apparaît aussi sur l'affiche", type: "checkbox", default: true },
    { name: "notes", label: "Notes internes (tarif, contact…)", type: "textarea", rows: 2 },
  ];
  function vSponsors() {
    const today = Dates.today();
    view().innerHTML = `<section class="card"><div class="row"><h2 class="grow" style="margin:0">Sponsors</h2><button class="btn btn-primary" id="addS">+ Ajouter</button></div>
      <p class="muted">Les sponsors actifs défilent dans la bannière en bas de la page publique et peuvent figurer sur l'affiche. Les statistiques servent de justificatif auprès des sponsors.</p>
      <div class="list">${D.sponsors.map((s) => {
        const live = s.active !== false && (!s.start || s.start <= today) && (!s.end || s.end >= today);
        const ctr = s.views ? ((s.clicks || 0) / s.views * 100).toFixed(1) : "0.0";
        return `<div class="item"><div class="row">${s.image ? `<img src="${esc(s.image)}" style="max-height:40px;max-width:120px">` : `<span class="swatch" style="background:${esc(s.color)}"></span>`}<h3 class="grow">${esc(s.name)}</h3>
        <span class="pill" style="${live ? "" : "background:var(--line);color:var(--muted)"}">${live ? "En ligne" : "Hors ligne"}</span></div>
        <div class="muted tiny">${esc(s.start)} → ${esc(s.end)} · ${s.views || 0} affichages · ${s.clicks || 0} clics (${ctr} %)</div>
        ${s.notes ? `<div class="tiny">${esc(s.notes)}</div>` : ""}
        <div class="row"><button class="btn btn-sm btn-outline" data-edit="${s.id}">Modifier</button><button class="btn btn-sm btn-danger" data-del="${s.id}">Supprimer</button></div></div>`;
      }).join("") || "<p>Aucun sponsor.</p>"}</div></section>`;
    $("#addS").onclick = async () => { const o = await openForm("Nouveau sponsor", sponsorFields, { views: 0, clicks: 0, start: today, end: Dates.addDays(today, 365) }); if (o) { await Store.upsert("sponsors", o); await refresh(); } };
    view().querySelectorAll("[data-edit]").forEach((b) => (b.onclick = async () => {
      const o = await openForm("Modifier le sponsor", sponsorFields, D.sponsors.find((s) => s.id === b.dataset.edit)); if (o) { await Store.upsert("sponsors", o); await refresh(); }
    }));
    view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if ((await ask("Supprimer ce sponsor ?"))) { await Store.remove("sponsors", b.dataset.del); await refresh(); } }));
  }

  /* ---------- Messages ---------- */
  function vInbox() {
    const card = (x, table) => {
      const done = x.status === "traité"; const date = x.createdAt ? new Date(x.createdAt).toLocaleString("fr-FR") : "";
      const body = table === "requests"
        ? `<h3>${esc(x.name)} — ${esc(x.phone)}</h3><div>Week-ends : <b>${esc(x.dates)}</b></div>${x.message ? `<div>${esc(x.message)}</div>` : ""}
           <div class="row"><a class="btn btn-sm btn-outline" href="tel:${esc(x.phone)}">Appeler</a><a class="btn btn-sm btn-outline" target="_blank" rel="noopener" href="https://wa.me/${waNum(x.phone)}">WhatsApp</a></div>`
        : `<h3>${esc(x.who)}</h3><div>Lieu : <b>${esc(x.where)}</b></div><div>${esc(x.what)}</div>${x.contact ? `<div>Contact : <a href="tel:${esc(x.contact)}">${esc(x.contact)}</a></div>` : ""}`;
      return `<div class="item" style="${done ? "opacity:.6" : ""}">${body}<div class="tiny muted">${esc(date)} · ${done ? "Traité" : "Nouveau"}</div>
        <div class="row"><button class="btn btn-sm btn-outline" data-toggle="${table}:${x.id}">${done ? "Marquer nouveau" : "Marquer traité"}</button><button class="btn btn-sm btn-danger" data-del="${table}:${x.id}">Supprimer</button></div></div>`;
    };
    const sort = (a) => [...a].sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
    view().innerHTML = `<div class="grid2">
      <section class="card"><h2>Dentistes volontaires (${D.requests.length})</h2><div class="list">${sort(D.requests).map((x) => card(x, "requests")).join("") || "<p class='muted'>Aucune demande.</p>"}</div></section>
      <section class="card"><h2>Signalements de faux dentistes (${D.reports.length})</h2><div class="list">${sort(D.reports).map((x) => card(x, "reports")).join("") || "<p class='muted'>Aucun signalement.</p>"}</div></section></div>`;
    view().querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = async () => {
      const [t, id] = b.dataset.toggle.split(":"); const x = D[t].find((y) => y.id === id);
      x.status = x.status === "traité" ? "nouveau" : "traité"; await Store.upsert(t, x); await refresh();
    }));
    view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if (!(await ask("Supprimer ce message ?"))) return; const [t, id] = b.dataset.del.split(":"); await Store.remove(t, id); await refresh(); }));
  }

  /* ---------- Liste de l'Ordre ---------- */
  function vRegistry() {
    view().innerHTML = `<div class="grid2">
      <section class="card form"><h2>Liste des dentistes inscrits</h2>
        <p class="muted">Cette liste alimente la recherche « Vérifier un dentiste » de la page publique. <b>${D.registry.length}</b> noms enregistrés.</p>
        <label><span>Importer : collez une ligne par dentiste au format <code>Nom ; Ville ; N° d'inscription</code> (copier-coller depuis Excel accepté)</span><textarea id="regPaste" rows="8" placeholder="Cafile Bouchra;Agadir;1234"></textarea></label>
        <label><span>…ou choisissez un fichier CSV</span><input type="file" id="regFile" accept=".csv,.txt"></label>
        <label class="row"><input type="checkbox" id="regReplace" style="width:auto;min-height:0"> <span>Remplacer toute la liste (sinon : ajout)</span></label>
        <button class="btn btn-primary" id="regImport">Importer</button>
      </section>
      <section class="card"><h2>Rechercher / modifier</h2><input id="regQ" type="search" placeholder="Nom…"><ul class="results" id="regList"></ul></section></div>`;
    const list = () => {
      const q = $("#regQ").value.toLowerCase();
      const hits = D.registry.filter((r) => r.name.toLowerCase().includes(q)).slice(0, 50);
      $("#regList").innerHTML = hits.map((r) => `<li><span>${esc(r.name)} <small class="muted">${esc(r.city)} ${esc(r.number)}</small></span><button class="btn btn-sm btn-danger" data-del="${r.id}">Retirer</button></li>`).join("");
      $("#regList").querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { await Store.remove("registry", b.dataset.del); await refresh(); }));
    };
    $("#regQ").oninput = list; list();
    $("#regFile").onchange = async (e) => { const f = e.target.files[0]; if (f) $("#regPaste").value = await f.text(); };
    $("#regImport").onclick = async () => {
      const rows = $("#regPaste").value.split(/\r?\n/).map((l) => l.split(/[;\t,]/).map((c) => c.trim().replace(/^"|"$/g, ""))).filter((c) => c[0] && !/^nom$/i.test(c[0]));
      if (!rows.length) return toast("Rien à importer");
      const objs = rows.map((c) => ({ id: Store.uid(), name: c[0].replace(/^dr\.?\s+/i, ""), city: c[1] || "", number: c[2] || "" }));
      try {
        if ($("#regReplace").checked) await Store.replaceAll("registry", objs); else await Store.upsertMany("registry", objs);
        toast(`${objs.length} nom(s) importé(s)`); await refresh();
      } catch (e) { toast("Erreur d'import"); }
    };
  }

  /* ---------- Jours fériés ---------- */
  function vHolidays() {
    const f = [{ name: "date", label: "Date", type: "date", required: true }, { name: "label", label: "Nom", required: true }, { name: "confirmed", label: "Date confirmée", type: "checkbox", default: true }];
    view().innerHTML = `<section class="card"><div class="row"><h2 class="grow" style="margin:0">Jours fériés</h2><button class="btn btn-primary" id="addH">+ Ajouter</button></div>
      <p class="muted">Les fêtes religieuses dépendent de l'observation du croissant lunaire : les dates « estimées » sont à confirmer dès l'annonce officielle. Un jour férié devient automatiquement un jour de garde.</p>
      <div class="scroll"><table class="table stack"><tbody>${D.holidays.map((h) => `<tr><td>${esc(Dates.formatDay(h.date, "fr"))} ${h.date.slice(0, 4)}</td><td>${esc(h.label)}</td><td>${h.confirmed ? "" : "<span class='pill'>À confirmer</span>"}</td>
      <td class="row"><button class="btn btn-sm btn-outline" data-edit="${h.id}">Modifier</button><button class="btn btn-sm btn-danger" data-del="${h.id}">Supprimer</button></td></tr>`).join("")}</tbody></table></div></section>`;
    const save = async (o, old) => { if (old && old.id !== o.date) await Store.remove("holidays", old.id); o.id = o.date; await Store.upsert("holidays", o); await refresh(); };
    $("#addH").onclick = async () => { const o = await openForm("Nouveau jour férié", f); if (o) await save(o); };
    view().querySelectorAll("[data-edit]").forEach((b) => (b.onclick = async () => { const old = D.holidays.find((h) => h.id === b.dataset.edit); const o = await openForm("Modifier", f, { ...old }); if (o) await save(o, old); }));
    view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if ((await ask("Supprimer ?"))) { await Store.remove("holidays", b.dataset.del); await refresh(); } }));
  }

  /* ---------- Paramètres ---------- */
  function vSettings() {
    const s = D.settings, demo = Store.mode === "demo";
    view().innerHTML = `<div class="grid2"><section class="card"><form class="form" id="setForm"><h2>Paramètres</h2>
      <label><span>Numéro d'urgence du syndicat</span><input name="emergencyPhone" value="${esc(s.emergencyPhone)}"></label>
      <label><span>Nombre de dentistes par garde (par défaut)</span><input name="perGarde" type="number" min="1" max="6" value="${esc(s.perGarde)}"></label>
      <div class="row"><label class="grow"><span>Début (heure)</span><input name="startHour" type="number" min="0" max="23" value="${esc(s.startHour)}"></label><label class="grow"><span>Fin (heure)</span><input name="endHour" type="number" min="1" max="24" value="${esc(s.endHour)}"></label></div>
      <label><span>Jours de garde (français, page publique)</span><input name="daysFr" value="${esc(s.daysFr || "")}"></label>
      <label><span>Jours de garde (arabe, page publique)</span><input name="daysAr" dir="rtl" value="${esc(s.daysAr || "")}"></label>
      <label><span>Horaires (français)</span><input name="hoursFr" value="${esc(s.hoursFr)}"></label>
      <label><span>Horaires (arabe)</span><input name="hoursAr" dir="rtl" value="${esc(s.hoursAr)}"></label>
      <label><span>Zone couverte (français)</span><input name="zoneFr" value="${esc(s.zoneFr)}"></label>
      <label><span>Zone couverte (arabe)</span><input name="zoneAr" dir="rtl" value="${esc(s.zoneAr)}"></label>
      <label><span>Facebook</span><input name="facebook" value="${esc(s.facebook)}"></label>
      <label><span>Instagram</span><input name="instagram" value="${esc(s.instagram)}"></label>
      <label><span>Adresse du site (affichée sur l'affiche WhatsApp)</span><input name="siteUrl" value="${esc(s.siteUrl || "")}" placeholder="garde-dentaire-souss.ma"></label>
      ${demo ? `<label><span>Code d'accès (démo)</span><input name="adminPin" value="${esc(s.adminPin)}"></label>` : ""}
      <button class="btn btn-primary">Enregistrer</button></form></section>
      <section class="card form"><h2>Sauvegarde</h2>
        <p class="muted">Téléchargez régulièrement une copie complète des données (planning, dentistes, sponsors, liste…).</p>
        <button class="btn btn-outline" id="exp">Télécharger une sauvegarde</button>
        <label><span>Restaurer une sauvegarde</span><input type="file" id="imp" accept=".json"></label>
        ${demo ? `<hr style="border:0;border-top:1px solid var(--line)"><p class="tiny muted">Mode démonstration : les données restent dans ce navigateur.</p><button class="btn btn-danger" id="reset">Réinitialiser la démo</button>` : ""}
      </section></div>`;
    $("#setForm").onsubmit = async (e) => {
      e.preventDefault(); const o = Object.fromEntries(new FormData(e.target));
      ["perGarde", "startHour", "endHour"].forEach((k) => (o[k] = Number(o[k])));
      await Store.saveSettings(o); toast("Paramètres enregistrés"); await refresh();
    };
    $("#exp").onclick = async () => download(`sauvegarde-garde-${Dates.today()}.json`, JSON.stringify(await Store.exportAll(), null, 1), "application/json");
    $("#imp").onchange = async (e) => {
      const f = e.target.files[0]; if (!f || !(await ask("Remplacer toutes les données par cette sauvegarde ?"))) return;
      try { await Store.importAll(JSON.parse(await f.text())); toast("Sauvegarde restaurée"); await refresh(); } catch (err) { toast("Fichier invalide"); }
    };
    const r = $("#reset"); if (r) r.onclick = async () => { if ((await ask("Revenir aux données de démonstration ?"))) { await Store.resetDemo(); await refresh(); } };
  }

  function download(name, content, type) {
    const a = document.createElement("a"); a.download = name; a.href = URL.createObjectURL(new Blob([content], { type })); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- Affichette QR (cliniques et pharmacies) ---------- */
  function siteFullUrl() {
    const raw = (D.settings.siteUrl || "").trim();
    if (!raw) return location.href.split("#")[0];
    return /^https?:\/\//.test(raw) ? raw : "https://" + raw;
  }
  async function vQr() {
    const url = siteFullUrl();
    view().innerHTML = `<div class="poster-wrap">
      <section class="card form">
        <h2>Affichette QR</h2>
        <p class="muted">À imprimer et à remettre aux cliniques et aux pharmacies, qui la collent bien en vue. En scannant le code, le patient arrive directement sur le dentiste de garde du jour.</p>
        <div class="alert">Le code mène à : <b>${esc(url)}</b><br>Imprimez seulement quand ce nom de domaine est acheté et le site en ligne. Ne changez plus jamais d'adresse ensuite : les affichettes déjà collées ne fonctionneraient plus.</div>
        <p class="muted tiny">L'adresse se règle dans Paramètres → Adresse du site.</p>
        <div class="row"><button class="btn btn-primary" id="qShare">Partager</button><button class="btn btn-outline" id="qDl">Télécharger PNG</button></div>
        <p class="tiny muted">Format A6 (10,5 × 14,8 cm) à 300 dpi. Il s'imprime aussi très bien en A5. Testez le code avec un téléphone avant d'imprimer en série.</p>
      </section>
      <section class="card"><canvas id="posterCanvas"></canvas></section></div>`;
    await Poster.renderSticker($("#posterCanvas"), { settings: D.settings, url });
    $("#qDl").onclick = () => { const a = document.createElement("a"); a.download = "affichette-qr-dentiste-de-garde.png"; a.href = $("#posterCanvas").toDataURL("image/png"); a.click(); };
    $("#qShare").onclick = () => $("#posterCanvas").toBlob(async (blob) => {
      const file = new File([blob], "affichette-qr-dentiste-de-garde.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) {} }
      else { $("#qDl").click(); toast("Image téléchargée"); }
    });
  }

  const VIEWS = { dash: vDash, planning: vPlanning, poster: vPoster, dentists: vDentists, sponsors: vSponsors, inbox: vInbox, registry: vRegistry, holidays: vHolidays, qr: vQr, settings: vSettings };
  function go(v) {
    current = v; document.querySelectorAll("#adminNav button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
    VIEWS[v](); window.scrollTo(0, 0);
  }
  async function refresh() { await load(); const y = window.scrollY; VIEWS[current](); window.scrollTo(0, y); }

  /* ---------- Connexion ---------- */
  let bound = false;
  async function init() {
    const demo = Store.mode === "demo";
    $("#modePill").textContent = demo ? "Démo" : "En ligne";
    if (!bound) {
      bound = true;
      document.querySelectorAll("#adminNav button[data-view]").forEach((b) => (b.onclick = () => go(b.dataset.view)));
      $("#logoutBtn").onclick = async () => { await Store.logout(); init(); };
      $("#emailRow").hidden = demo; $("#pwLabel").textContent = demo ? "Code d'accès" : "Mot de passe";
      $("#loginHint").textContent = demo ? "Démo : le code est 1234 (modifiable dans Paramètres)." : "Les comptes du bureau sont créés par l'administrateur dans Supabase.";
      $("#loginForm").onsubmit = async (e) => {
        e.preventDefault(); const fd = new FormData(e.target); const msg = e.target.querySelector(".form-msg");
        const ok = demo ? await Store.login(fd.get("password")) : await Store.login(fd.get("email"), fd.get("password"));
        if (!ok) { msg.className = "form-msg err"; msg.textContent = "Identifiants incorrects."; return; }
        if (demo) { window.__gardeAdmin = true; try { sessionStorage.setItem("garde-admin", "1"); } catch (e) {} }
        e.target.reset(); msg.textContent = ""; init();
      };
    }
    const ok = await Store.isAdmin();
    $("#loginBox").hidden = ok; $("#adminApp").hidden = !ok;
    if (ok) { await load(); go(current); }
  }

  window.AdminPage = { init };
})();
