/* Routage simple : la page publique par défaut, l'espace bureau sur #admin. */
(function () {
  async function route() {
    const admin = location.hash.startsWith("#admin");
    document.getElementById("public").hidden = admin;
    document.getElementById("admin").hidden = !admin;
    document.body.classList.toggle("has-sponsor", !admin && !document.getElementById("sponsorBar").hidden);
    try {
      if (admin) { document.documentElement.dir = "ltr"; document.documentElement.lang = "fr"; await AdminPage.init(); }
      else await PublicPage.init();
    } catch (e) { console.error(e); }
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
})();
