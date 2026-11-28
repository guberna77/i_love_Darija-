/* Couche de données : Supabase en production, navigateur en mode démo.
 * Toutes les tables ont la forme { id, data } côté Supabase. */
(function () {
  const TABLES = ["settings", "dentists", "gardes", "holidays", "sponsors", "registry", "requests", "reports"];
  const cfg = window.APP_CONFIG || {};
  const useSupabase = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- Mode démo (localStorage) ---------- */
  const KEY = "garde-souss-v1";
  let mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)); } catch (e) { mem = null; }
    if (!mem) mem = JSON.parse(JSON.stringify(window.SEED));
    for (const t of TABLES) if (!mem[t]) mem[t] = t === "settings" ? window.SEED.settings : [];
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* stockage indisponible : on garde en mémoire */ } }

  const local = {
    mode: "demo",
    async list(t) { return JSON.parse(JSON.stringify(load()[t])); },
    async settings() { return { ...window.SEED.settings, ...load().settings }; },
    async saveSettings(s) { load().settings = { ...load().settings, ...s }; save(); },
    async upsert(t, obj) {
      const db = load(); if (!obj.id) obj.id = uid();
      const i = db[t].findIndex((x) => x.id === obj.id);
      if (i >= 0) db[t][i] = obj; else db[t].push(obj);
      save(); return obj;
    },
    async upsertMany(t, objs) { for (const o of objs) await this.upsert(t, o); },
    async remove(t, id) { const db = load(); db[t] = db[t].filter((x) => x.id !== id); save(); },
    async replaceAll(t, objs) { load()[t] = objs; save(); },
    async track(sid, kind) { const s = load().sponsors.find((x) => x.id === sid); if (s) { s[kind] = (s[kind] || 0) + 1; save(); } },
    async login(pin) { return pin === (await this.settings()).adminPin; },
    async logout() { window.__gardeAdmin = false; try { sessionStorage.removeItem("garde-admin"); } catch (e) {} },
    async isAdmin() { if (window.__gardeAdmin) return true; try { return sessionStorage.getItem("garde-admin") === "1"; } catch (e) { return false; } },
    async exportAll() { return JSON.parse(JSON.stringify(load())); },
    async importAll(data) { mem = data; save(); },
    async resetDemo() { mem = JSON.parse(JSON.stringify(window.SEED)); save(); },
  };

  /* ---------- Mode production (Supabase) ---------- */
  let sb = null;
  if (useSupabase) sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const unwrap = (rows) => (rows || []).map((r) => ({ ...r.data, id: r.id }));
  const remote = {
    mode: "supabase",
    async list(t) {
      const { data, error } = await sb.from(t).select("id,data").limit(10000);
      if (error) throw error;
      const rows = unwrap(data);
      if (t === "dentists" && (await this.isAdmin())) {
        /* Mobiles internes : table "contacts", lisible seulement par le bureau */
        const { data: c } = await sb.from("contacts").select("id,data");
        const m = Object.fromEntries((c || []).map((r) => [r.id, r.data.mobile || ""]));
        rows.forEach((r) => (r.mobile = m[r.id] || ""));
      }
      return rows;
    },
    async settings() {
      const { data } = await sb.from("settings").select("id,data").eq("id", "main").maybeSingle();
      return { ...window.SEED.settings, ...(data ? data.data : {}) };
    },
    async saveSettings(s) {
      const cur = await this.settings(); const next = { ...cur, ...s }; delete next.adminPin;
      const { error } = await sb.from("settings").upsert({ id: "main", data: next }); if (error) throw error;
    },
    async upsert(t, obj) {
      if (!obj.id) obj.id = uid();
      const { id, ...data } = obj;
      if (t === "dentists") {
        const mobile = data.mobile || ""; delete data.mobile;
        const r = await sb.from("contacts").upsert({ id, data: { mobile } }); if (r.error) throw r.error;
      }
      const { error } = await sb.from(t).upsert({ id, data }); if (error) throw error; return obj;
    },
    async upsertMany(t, objs) {
      if (t === "dentists") { for (const o of objs) await this.upsert(t, o); return; }
      const rows = objs.map((o) => { if (!o.id) o.id = uid(); const { id, ...data } = o; return { id, data }; });
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await sb.from(t).upsert(rows.slice(i, i + 500)); if (error) throw error;
      }
    },
    async remove(t, id) {
      const { error } = await sb.from(t).delete().eq("id", id); if (error) throw error;
      if (t === "dentists") await sb.from("contacts").delete().eq("id", id);
    },
    async replaceAll(t, objs) {
      const { error } = await sb.from(t).delete().neq("id", "__none__"); if (error) throw error;
      if (objs.length) await this.upsertMany(t, objs);
    },
    async track(sid, kind) { try { await sb.rpc("track_sponsor", { sid, kind }); } catch (e) {} },
    /* Les comptes du bureau sont créés dans Supabase > Authentication. */
    async login(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password }); return !error;
    },
    async logout() { await sb.auth.signOut(); },
    async isAdmin() { const { data } = await sb.auth.getSession(); return !!(data && data.session); },
    async exportAll() {
      const out = {}; for (const t of TABLES) out[t] = t === "settings" ? await this.settings() : await this.list(t); return out;
    },
    async importAll(d) {
      for (const t of TABLES) { if (t === "settings") await this.saveSettings(d.settings || {}); else if (d[t]) await this.replaceAll(t, d[t]); }
    },
    async resetDemo() { throw new Error("Indisponible en production"); },
  };

  /* Insertion publique (formulaires patients / dentistes) : autorisée par RLS. */
  local.submit = (t, obj) => local.upsert(t, obj);
  remote.submit = async (t, obj) => {
    const id = uid(); const { error } = await sb.from(t).insert({ id, data: obj }); if (error) throw error;
  };

  window.Store = useSupabase ? remote : local;
  window.Store.uid = uid;
})();
