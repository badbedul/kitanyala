(function () {
  "use strict";
  const API = String(window.KITA_NYALA_API_BASE_URL || "").replace(/\/+$/, "");
  if (!API) return;

  const root = document.documentElement;
  const setVar = (key, value) => {
    if (typeof value === "string" && value.trim()) root.style.setProperty(key, value.trim());
  };
  const safeLink = (value) => {
    try {
      const parsed = new URL(value, document.baseURI);
      return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : "";
    } catch { return ""; }
  };
  const updateText = (selector, value) => {
    const node = document.querySelector(selector);
    if (node && typeof value === "string" && value.trim()) node.textContent = value;
  };
  async function applyThemeAndPages() {
    try {
      const response = await fetch(API + "/api/site-config", { cache: "no-store", headers: { "Accept": "application/json" } });
      if (!response.ok) return;
      const result = await response.json();
      if (!result.success) return;
      const theme = result.data.theme || {};
      const settings = theme.settings || {};
      const colors = settings.colors || {};
      const brand = settings.brand || {};
      const typography = settings.typography || {};
      const footer = settings.footer || {};
      setVar("--green", colors.primary);
      setVar("--green-dark", colors.dark);
      setVar("--green-pale", colors.pale);
      setVar("--ink", colors.text);
      setVar("--muted", colors.muted);
      setVar("--paper-light", colors.surface);
      setVar("--paper", colors.paper);
      if (brand.site_name) document.title = String(brand.site_name) + " — Bergerak dari Sekitar";
      if (brand.logo_url) {
        const logo = safeLink(brand.logo_url);
        if (logo) document.querySelectorAll(".brand-logo").forEach((img) => { img.src = logo; });
      }
      if (typography.heading) setVar("--serif", '"' + String(typography.heading).replace(/["<>;]/g, "") + '", Georgia, serif');
      if (typography.body) setVar("--sans", '"' + String(typography.body).replace(/["<>;]/g, "") + '", Arial, sans-serif');
      const socialTargets = [
        ["instagram", '#socialLinks a[aria-label="Instagram Kita Nyala"]'],
        ["tiktok", '#socialLinks a[aria-label="TikTok Kita Nyala"]'],
        ["whatsapp", '#socialLinks a[aria-label="WhatsApp Kita Nyala"]']
      ];
      socialTargets.forEach(([key, selector]) => {
        const link = document.querySelector(selector);
        const href = safeLink(footer[key] || "");
        if (link && href) link.href = href;
      });
      const email = document.querySelector(".footer-contact a");
      if (email && typeof footer.email === "string" && footer.email.includes("@")) {
        email.href = "mailto:" + footer.email.trim();
        email.textContent = footer.email.trim();
      }
      if (footer.email_label) updateText(".footer-contact-label", footer.email_label);
      pageSettings = result.data.pages || {};
      applyCurrentPage();
      const navigation = settings.navigation || {};
      const navKeys = ["program", "activities", "donation", "about"];
      const navLinks = document.querySelectorAll(".main-nav a");
      navKeys.forEach((key, index) => {
        const item = navigation[key];
        const link = navLinks[index];
        if (!item || !link) return;
        if (typeof item.label === "string") link.textContent = item.label;
        const allowedRoutes = new Set(["#/program", "#/aktivitas", "#/donasi", "#/tentang"]);
        if (typeof item.href === "string" && allowedRoutes.has(item.href)) link.href = item.href;
      });
      const layout = settings.layout || {};
      if (Number.isFinite(Number(layout.content_width))) setVar("--content", Math.max(760, Math.min(1500, Number(layout.content_width))) + "px");
      if (Number.isFinite(Number(layout.header_height))) setVar("--header-height", Math.max(64, Math.min(132, Number(layout.header_height))) + "px");
      if (Number.isFinite(Number(layout.mobile_header_height))) setVar("--mobile-header-height", Math.max(64, Math.min(110, Number(layout.mobile_header_height))) + "px");
    } catch (error) {
      console.warn("Konfigurasi Kita Nyala belum dapat dimuat dari backend.", error);
    }
  }

  let pageSettings = {};
  function applyCurrentPage() {
    const raw = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const route = raw[0] || "homepage";
    const keyMap = { "": "homepage", "tentang": "about", "program": "program", "donasi": "donation", "relawan": "volunteer", "aktivitas": "activities", "cerita": "stories", "dashboard": "dashboard" };
    const key = keyMap[route] || route;
    if (key === "homepage") {
      const home = pageSettings.homepage || {};
      const hero = home.hero || {};
      const intro = home.intro || {};
      const closing = home.closing || {};
      updateText(".hero .eyebrow", hero.eyebrow);
      updateText(".hero h1", hero.title);
      updateText(".hero .hero-lead", hero.lead);
      updateText(".intro-index", intro.eyebrow);
      updateText(".intro-statement", intro.statement);
      updateText(".closing-cta h2", closing.title);
      updateText(".closing-cta p", closing.lead);
      return;
    }
    const page = pageSettings[key] || {};
    const rootPage = document.querySelector("#app .page-view");
    if (!rootPage) return;
    updateText("#app .page-view .eyebrow", page.kicker || page.eyebrow);
    updateText("#app .page-view h1", page.title);
    updateText("#app .page-view > .page-lead", page.lead);
    if (page.hero && typeof page.hero === "object") {
      updateText("#app .page-view h1", page.hero.title);
      updateText("#app .page-view > .page-lead", page.hero.lead);
    }
  }
  window.addEventListener("hashchange", () => window.setTimeout(applyCurrentPage, 0));

  async function loadPrograms() {
    try {
      const response = await fetch(API + "/api/programs?limit=24", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      const rows = result && result.success && result.data && result.data.data;
      if (!Array.isArray(rows) || !rows.length || !window.KITA_NYALA_SET_PROGRAMS) return;
      const money = (amount) => "Rp " + Number(amount || 0).toLocaleString("id-ID");
      const mapped = rows.map((row) => {
        const impact = row.impact || {};
        const campaigns = Array.isArray(row.campaigns) ? row.campaigns : [];
        const target = campaigns.reduce((sum, campaign) => sum + Number(campaign.target_amount || 0), 0);
        const raised = Number(impact.verified_amount_collected || 0);
        return {
          id: row.slug,
          category: row.category || "Program",
          title: row.title,
          place: row.location || "Lokasi diumumkan",
          date: row.start_date ? new Date(row.start_date + "T00:00:00").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "Jadwal diumumkan",
          desc: row.description || "",
          progress: target > 0 ? Math.min(100, Math.round(raised / target * 100)) : 0,
          raised: money(raised),
          goal: target > 0 ? money(target) : "Target diumumkan",
          image: row.cover_image_url || "",
          backend: true
        };
      });
      window.KITA_NYALA_SET_PROGRAMS(mapped);
    } catch (error) {
      console.warn("Daftar program masih menggunakan tampilan awal.", error);
    }
  }
  applyThemeAndPages();
  loadPrograms();
})();
