/* Générateur d'affiche du dentiste de garde (canvas → PNG). */
(function () {
  window.ASSETS = window.ASSETS || { logo: "assets/logo-blanc.png", symbol: "assets/symbole-blanc.png" };
  const C = { brand: "#38249a", brandDark: "#1f1460", yellow: "#ffd23f", ink: "#14123a", muted: "#5b5880", white: "#ffffff" };
  const FONT = "Cairo, 'Noto Sans Arabic', Arial, sans-serif";
  const imgCache = {};

  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    return imgCache[src];
  }

  async function fontsReady() {
    try {
      await Promise.all([
        document.fonts.load(`800 40px Cairo`, "Dentiste طبيب"),
        document.fonts.load(`600 40px Cairo`, "Dentiste طبيب"),
        document.fonts.load(`400 40px Cairo`, "Dentiste طبيب"),
      ]);
    } catch (e) {}
  }

  const fmtPhone = (p) => (p || "").replace(/\D/g, "").replace(/(\d{2})(?=\d)/g, "$1 ").trim();

  function fit(ctx, text, weight, size, maxW, min = 20) {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${FONT}`; if (ctx.measureText(text).width <= maxW) break; s -= 2; } while (s > min);
    return s;
  }
  function text(ctx, str, x, y, { weight = 600, size = 40, color = C.ink, align = "center", maxW = 9999, rtl = false } = {}) {
    if (!str) return size;
    const s = fit(ctx, str, weight, size, maxW);
    ctx.font = `${weight} ${s}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.fillText(str, x, y); ctx.direction = "ltr";
    return s;
  }
  function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function phoneIcon(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24); ctx.fillStyle = color;
    ctx.fill(new Path2D("M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"));
    ctx.restore();
  }

  /* data = { period:[dates], dentists:[...], settings, sponsors:[...], format:"post"|"story" } */
  async function render(canvas, data) {
    await fontsReady();
    const story = data.format === "story";
    const W = 1080, H = story ? 1920 : 1350;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const s = data.settings;

    // Fond
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, C.brand); g.addColorStop(1, C.brandDark);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.07; ctx.fillStyle = C.white;
    [[980, 120, 260], [80, H - 160, 220], [W - 60, H * 0.55, 140]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalAlpha = 1;

    let y = story ? 96 : 56;
    const logo = await loadImg(window.ASSETS.logo);
    if (logo) { const lw = story ? 760 : 620, lh = lw * logo.height / logo.width; ctx.drawImage(logo, (W - lw) / 2, y, lw, lh); y += lh + (story ? 54 : 46); }

    text(ctx, "DENTISTE DE GARDE", W / 2, y + 60, { weight: 800, size: 84, color: C.white, maxW: W - 120 }); y += 60;
    text(ctx, "طبيب الأسنان المداوم", W / 2, y + 82, { weight: 800, size: 70, color: C.yellow, maxW: W - 120, rtl: true }); y += 82;
    text(ctx, s.hoursFr, W / 2, y + 50, { weight: 600, size: 30, color: "rgba(255,255,255,.9)", maxW: W - 140 }); y += 50;
    text(ctx, s.hoursAr, W / 2, y + 44, { weight: 600, size: 28, color: "rgba(255,255,255,.9)", maxW: W - 140, rtl: true }); y += 44;
    text(ctx, `${s.zoneFr}  ·  ${s.zoneAr}`, W / 2, y + 42, { weight: 700, size: 26, color: C.yellow, maxW: W - 140 }); y += story ? 64 : 66;

    // Carte du dentiste
    const ds = data.dentists.length ? data.dentists : [null];
    const perH = ds.length > 1 ? 200 : (ds[0] && ds[0].nameAr ? 250 : 210);
    const cardH = 160 + perH * ds.length;
    const cx = 60, cw = W - 120;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
    round(ctx, cx, y, cw, cardH, 36); ctx.fillStyle = C.white; ctx.fill(); ctx.restore();
    round(ctx, cx + 40, y + 32, cw - 80, 100, 50); ctx.fillStyle = "#efecff"; ctx.fill();
    text(ctx, Dates.formatPeriod(data.period, "fr"), W / 2, y + 80, { weight: 800, size: 44, color: C.brand, maxW: cw - 140 });
    text(ctx, Dates.formatPeriod(data.period, "ar"), W / 2, y + 120, { weight: 700, size: 30, color: C.muted, maxW: cw - 140, rtl: true });
    let cy = y + 160;
    for (const d of ds) {
      if (!d) { text(ctx, "À confirmer · قيد التأكيد", W / 2, cy + 100, { weight: 800, size: 56, color: C.ink, maxW: cw - 80 }); cy += perH; continue; }
      const big = ds.length > 1 ? 54 : 70;
      text(ctx, d.name, W / 2, cy + big, { weight: 800, size: big, color: C.ink, maxW: cw - 80 });
      let ly = cy + big;
      if (d.nameAr) { text(ctx, d.nameAr, W / 2, ly + 46, { weight: 700, size: 36, color: C.brand, maxW: cw - 80, rtl: true }); ly += 46; }
      text(ctx, d.address + (d.city ? `, ${d.city}` : ""), W / 2, ly + 44, { weight: 600, size: 30, color: C.muted, maxW: cw - 80 }); ly += 44;
      if (d.phone) {
        ctx.font = `800 38px ${FONT}`; const label = `Cabinet : ${fmtPhone(d.phone)}`; const tw = ctx.measureText(label).width;
        phoneIcon(ctx, W / 2 - tw / 2 - 26, ly + 22, 34, C.brand);
        text(ctx, label, W / 2 + 20, ly + 56, { weight: 800, size: 38, color: C.brand });
      }
      cy += perH;
    }
    y += cardH + (story ? 44 : 34);

    // Numéro d'urgence
    const ph = 132;
    round(ctx, cx, y, cw, ph, 66); ctx.fillStyle = C.yellow; ctx.fill();
    text(ctx, "URGENCES  ·  مستعجلات", W / 2, y + 42, { weight: 700, size: 28, color: C.ink });
    ctx.font = `800 70px ${FONT}`; const num = fmtPhone(s.emergencyPhone); const nw = ctx.measureText(num).width;
    phoneIcon(ctx, W / 2 - nw / 2 - 50, y + 60, 54, C.ink);
    text(ctx, num, W / 2 + 32, y + 112, { weight: 800, size: 70, color: C.ink });
    y += ph;

    // Format statut WhatsApp : un conseil de la semaine + l'adresse du site
    if (story) {
      const tip = TIPS[Math.floor(Dates.parse(data.period[0]).getTime() / 6048e5) % TIPS.length];
      y += 40;
      ctx.font = `600 32px ${FONT}`; const fr = wrap(ctx, tip[0], cw - 100).slice(0, 2);
      ctx.font = `600 30px ${FONT}`; ctx.direction = "rtl"; const ar = wrap(ctx, tip[1], cw - 100).slice(0, 2); ctx.direction = "ltr";
      const th = 74 + fr.length * 44 + 14 + ar.length * 44 + 22;
      round(ctx, cx, y, cw, th, 32); ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,210,63,.55)"; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, "CONSEIL DE LA SEMAINE  ·  نصيحة الأسبوع", W / 2, y + 52, { weight: 800, size: 28, color: C.yellow });
      let ty = y + 74;
      fr.forEach((l) => { ty += 44; text(ctx, l, W / 2, ty, { weight: 600, size: 32, color: C.white }); });
      ty += 14;
      ar.forEach((l) => { ty += 44; text(ctx, l, W / 2, ty, { weight: 600, size: 30, color: "rgba(255,255,255,.9)", rtl: true }); });
      y += th + 30;

      const site = (s.siteUrl || location.host).replace(/^https?:\/\//, "").replace(/\/$/, "");
      text(ctx, "Toutes les gardes, conseils et vérification d'un dentiste :", W / 2, y + 30, { weight: 600, size: 26, color: "rgba(255,255,255,.85)", maxW: cw });
      text(ctx, "جميع الحراسات، نصائح والتحقق من طبيب الأسنان:", W / 2, y + 68, { weight: 600, size: 26, color: "rgba(255,255,255,.85)", maxW: cw, rtl: true });
      ctx.font = `800 46px ${FONT}`; const lw = Math.min(cw, ctx.measureText(site).width + 120);
      round(ctx, (W - lw) / 2, y + 92, lw, 84, 42); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, site, W / 2, y + 150, { weight: 800, size: 46, color: C.brand, maxW: lw - 60 });
    }

    // Pied : sponsors + réseaux
    const foot = H - (story ? 76 : 34);
    const sp = (data.sponsors || []).slice(0, 4);
    if (sp.length) {
      const top = foot - 126;
      text(ctx, "Avec le soutien de", W / 2, top, { weight: 600, size: 24, color: "rgba(255,255,255,.75)" });
      const bw = Math.min(230, (W - 120 - (sp.length - 1) * 20) / sp.length), bh = 66;
      let bx = (W - (bw * sp.length + 20 * (sp.length - 1))) / 2;
      for (const p of sp) {
        round(ctx, bx, top + 18, bw, bh, 16); ctx.fillStyle = C.white; ctx.fill();
        const im = await loadImg(p.image);
        if (im) { const r = Math.min((bw - 24) / im.width, (bh - 16) / im.height); ctx.drawImage(im, bx + (bw - im.width * r) / 2, top + 18 + (bh - im.height * r) / 2, im.width * r, im.height * r); }
        else text(ctx, p.name, bx + bw / 2, top + 60, { weight: 800, size: 26, color: p.color || C.brand, maxW: bw - 20 });
        bx += bw + 20;
      }
    }
    text(ctx, `${s.facebook}   ·   ${s.instagram}`, W / 2, foot, { weight: 600, size: 26, color: "rgba(255,255,255,.85)", maxW: W - 120 });
    return canvas;
  }

  function wrap(ctx, str, maxW) {
    const words = str.split(" "), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }

  /* Conseils courts, un par semaine (rotation automatique). */
  const TIPS = [
    ["Dent arrachée après un choc ? Gardez-la dans du lait et consultez dans l'heure.", "سن مقلوعة بعد صدمة؟ احتفظ بها في الحليب واستشر خلال ساعة."],
    ["Joue gonflée ? Mettez du froid à l'extérieur, jamais de chaleur.", "خد منتفخ؟ ضع البرد من الخارج، ولا تستعمل الحرارة أبدا."],
    ["Méfiez-vous des faux dentistes : vérifiez le nom sur notre site.", "احذر من أطباء الأسنان المزيفين: تحقق من الاسم على موقعنا."],
    ["Mal de dents ? Ne posez jamais de comprimé sur la gencive.", "ألم في الأسنان؟ لا تضع أبدا قرصا على اللثة."],
    ["Brossez-vous les dents 2 fois par jour, pendant 2 minutes.", "نظف أسنانك مرتين في اليوم لمدة دقيقتين."],
    ["Une visite de contrôle par an, même sans douleur.", "زيارة مراقبة مرة في السنة، حتى بدون ألم."],
  ];

  /* Affichette QR à coller en clinique / pharmacie (A6 à 300 dpi : 1240 × 1748). */
  const G = { green: "#14241f", cream: "#f6f2ea", paper: "#fbf8f2", gold: "#b8955a", goldInk: "#7a5f33", ink: "#14241f", muted: "#5e5a50", red: "#9b2335" };
  const SERIF = "Newsreader, Georgia, serif", SANS = "Inter, Cairo, Arial, sans-serif", AR = "Cairo, 'Noto Sans Arabic', Arial, sans-serif";
  function ftext(ctx, str, x, y, font, color, maxW, rtl) {
    let size = parseInt(font.match(/(\d+)px/)[1], 10);
    const f = (sz) => font.replace(/\d+px/, sz + "px");
    ctx.font = f(size);
    while (ctx.measureText(str).width > maxW && size > 16) { size -= 2; ctx.font = f(size); }
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.direction = rtl ? "rtl" : "ltr"; ctx.fillText(str, x, y); ctx.direction = "ltr";
  }
  async function renderSticker(canvas, { settings: s, url }) {
    try { await Promise.all([document.fonts.load("400 80px Newsreader"), document.fonts.load("italic 400 80px Newsreader"), document.fonts.load("600 40px Inter"), document.fonts.load("700 40px Cairo", "طبيب")]); } catch (e) {}
    const W = 1240, H = 1748; canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = G.cream; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = G.gold; ctx.lineWidth = 4; ctx.strokeRect(36, 36, W - 72, H - 72);

    const logo = await loadImg(window.ASSETS.logoColor || "assets/logo-couleur.png");
    if (logo) { const lw = 760, lh = lw * logo.height / logo.width; ctx.drawImage(logo, (W - lw) / 2, 96, lw, lh); }

    ftext(ctx, "URGENCE DENTAIRE  ·  مستعجلات الأسنان", W / 2, 330, `700 34px ${SANS}`, G.goldInk, W - 200);
    { // "Dentiste" + "de garde" (italique doré), centrés ensemble
      ctx.font = `400 118px ${SERIF}`; const w1 = ctx.measureText("Dentiste ").width;
      ctx.font = `italic 400 118px ${SERIF}`; const w2 = ctx.measureText("de garde").width;
      const x0 = (W - w1 - w2) / 2; ctx.textAlign = "left";
      ctx.font = `400 118px ${SERIF}`; ctx.fillStyle = G.ink; ctx.fillText("Dentiste ", x0, 450);
      ctx.font = `italic 400 118px ${SERIF}`; ctx.fillStyle = G.gold; ctx.fillText("de garde", x0 + w1, 450);
    }
    ftext(ctx, "طبيب الأسنان المداوم", W / 2, 548, `700 74px ${AR}`, G.ink, W - 200, true);
    ftext(ctx, `${s.daysFr || "Samedi, dimanche et jours fériés"} · ${s.startHour} h – ${s.endHour} h`, W / 2, 618, `500 34px ${SANS}`, G.muted, W - 200);

    // Bloc QR
    const box = 640, bx = (W - box) / 2, by = 668;
    round(ctx, bx - 30, by - 30, box + 60, box + 60, 28); ctx.fillStyle = G.green; ctx.fill();
    round(ctx, bx, by, box, box, 14); ctx.fillStyle = G.paper; ctx.fill();
    if (window.qrcode) {
      const qr = window.qrcode(0, "M"); qr.addData(url); qr.make();
      const n = qr.getModuleCount(), quiet = 3, cell = Math.floor(box / (n + quiet * 2)), off = (box - cell * n) / 2;
      ctx.fillStyle = G.ink;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(bx + off + c * cell, by + off + r * cell, cell, cell);
    }

    ftext(ctx, "Scannez pour savoir quel dentiste est de garde", W / 2, 1440, `600 40px ${SANS}`, G.ink, W - 180);
    ftext(ctx, "امسح الرمز لمعرفة طبيب الأسنان المداوم", W / 2, 1500, `700 40px ${AR}`, G.ink, W - 180, true);
    const site = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    ftext(ctx, site, W / 2, 1572, `600 38px ${SANS}`, G.goldInk, W - 200);

    round(ctx, 170, 1606, W - 340, 84, 42); ctx.fillStyle = G.green; ctx.fill();
    ftext(ctx, `Allô dentiste  ${fmtPhone(s.emergencyPhone)}`, W / 2, 1662, `700 40px ${SANS}`, G.cream, W - 420);
    return canvas;
  }

  window.Poster = { render, renderSticker, fmtPhone };
})();
