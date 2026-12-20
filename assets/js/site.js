/* =================================================================
   site.js  ·  builds the page from content.js
   You shouldn't need to edit this file. Change content.js instead.
   ================================================================= */
(function () {
  "use strict";

  const S = (typeof SITE !== "undefined" && SITE) || null;
  const $ = (sel, root = document) => root.querySelector(sel);
  const has = (a) => Array.isArray(a) && a.length > 0;
  const txt = (v) => (typeof v === "string" ? v.trim() : "");
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  const root = document.documentElement;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: ignore */ } }
  };

  // tiny element builder: el("p", { class: "x", text: "hi" }, child, child)
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false || v === "") continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false || kid === "") continue;
      n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return n;
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ---------------- the 3D shape for each section ---------------- */
  const SHAPE_FOR = {
    hero: "rock", about: "knot", projects: "drone", work: "lattice", leadership: "helix",
    awards: "medal", sports: "ball", interests: "wheel", contact: "beacon"
  };
  const SHAPE_NAME = {
    rock: "Ice cluster", knot: "Torus knot", drone: "Quadcopter", lattice: "Lattice", helix: "Double helix",
    medal: "Medal", ball: "Match ball", wheel: "Wheel", beacon: "Beacon"
  };
  window.SITE_SCENE = window.SITE_SCENE || { shapes: ["rock"], sides: [0], i: 0, m: 0, sideA: 0, sideB: 0, progress: 0 };

  /* ---------------- hero ---------------- */
  function renderHero() {
    const name = txt(S.name) || "Your Name";
    document.title = name;
    $("#brand-name").textContent = name;
    const loaderName = $("#loader-name");
    if (loaderName) loaderName.textContent = name;
    $("#brand-mark").textContent = txt(S.initials) || name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    $("#hero-roles").textContent = (S.roles || []).join("  /  ");
    const h1 = $("#hero-name");
    h1.textContent = "";
    h1.setAttribute("aria-label", name);
    let k = 0;
    name.split(/\s+/).forEach((w) => {
      const word = el("span", { class: "word", "aria-hidden": "true" });
      [...w].forEach((ch) => { const s = el("span", { class: "ch", text: ch }); s.style.setProperty("--d", (k++ * 45) + "ms"); word.append(s); });
      h1.append(word, " ");
    });
    $("#hero-tagline").textContent = txt(S.tagline);
    $("#hero-intro").textContent = txt(S.intro);

    const fig = $("#hero-photo");
    if (txt(S.photo)) {
      const img = el("img", { src: S.photo, alt: "Photo of " + name, width: "400", height: "500" });
      img.addEventListener("error", () => { fig.hidden = true; }, { once: true });
      fig.append(img, el("figcaption", { class: "mono", text: "CAM.01" }));
      fig.hidden = false;
    }
  }

  /* ---------------- sections ---------------- */
  function sectionText(key) {
    const s = (S.sections && S.sections[key]) || {};
    return { menu: txt(s.menu) || key, title: txt(s.title) || txt(s.menu) || key, lede: txt(s.lede) };
  }

  function contactItems() {
    const c = S.contact || {};
    const out = [];
    if (txt(c.email)) out.push({ label: "Email", value: c.email.trim(), href: "mailto:" + c.email.trim(), copy: true });
    if (txt(c.github)) out.push({ label: "GitHub", value: c.github.trim().replace(/^https?:\/\/(www\.)?/, ""), href: c.github.trim() });
    if (txt(c.linkedin)) out.push({ label: "LinkedIn", value: c.linkedin.trim().replace(/^https?:\/\/(www\.)?/, ""), href: c.linkedin.trim() });
    if (txt(c.instagram)) out.push({ label: "Instagram", value: c.instagram.trim().replace(/^https?:\/\/(www\.)?/, ""), href: c.instagram.trim() });
    if (txt(c.spotify)) out.push({ label: "Spotify", value: c.spotify.trim().replace(/^https?:\/\/(open\.)?/, "").replace(/\?.*$/, ""), href: c.spotify.trim() });
    return out;
  }

  const SECTIONS = [
    { key: "about", show: () => has(S.about) || has(S.specs) || has(S.skills), render: renderAbout },
    { key: "projects", show: () => has(S.projects), render: renderProjects, wide: true },
    { key: "work", show: () => has(S.experience), render: () => renderRows(S.experience) },
    { key: "leadership", show: () => has(S.leadership), render: () => renderRows(S.leadership) },
    { key: "awards", show: () => has(S.awards), render: () => renderList(S.awards) },
    { key: "sports", show: () => has(S.sports), render: () => renderList(S.sports) },
    { key: "interests", show: () => has(S.interests) || !!spotifyLink(), render: renderInterests },
    { key: "contact", show: () => contactItems().length > 0, render: renderContact }
  ];

  let visible = [];
  function renderSections() {
    const wrap = $("#sections");
    const pill = $("#pill-in");
    wrap.textContent = "";
    pill.textContent = "";
    visible = SECTIONS.filter((s) => { try { return s.show(); } catch (e) { return false; } });
    const shapes = ["rock"], sides = [0];
    visible.forEach((sec, i) => {
      const t = sectionText(sec.key);
      const side = i % 2 === 0 ? "left" : "right";
      const shapeName = SHAPE_FOR[sec.key] || "rock";
      shapes.push(shapeName);
      sides.push(side === "left" ? 1 : -1); // the object sits opposite the panel
      const region = el("section", { class: "sec" + (sec.wide ? " wide" : ""), id: sec.key, "data-side": side, "aria-labelledby": sec.key + "-title" },
        el("div", { class: "panel" },
          el("div", { class: "sec-head mono", "aria-hidden": "true" },
            el("span", { class: "sec-idx", text: pad(i + 1) }),
            el("span", { class: "sec-line" }),
            el("span", { text: "Obj · " + SHAPE_NAME[shapeName] })),
          el("h2", { class: "sec-title", id: sec.key + "-title", "data-text": t.title, text: t.title }),
          t.lede ? el("p", { class: "lede", text: t.lede }) : null,
          sec.render()
        )
      );
      wrap.append(region);
      pill.append(el("a", { href: "#" + sec.key, "data-i": i + 1 },
        el("span", { class: "pill-n mono", "aria-hidden": "true", text: pad(i + 1) }),
        el("span", { text: t.menu })));
    });
    Object.assign(window.SITE_SCENE, { shapes, sides });
  }

  function renderAbout() {
    const frag = document.createDocumentFragment();
    if (has(S.about)) frag.append(el("div", { class: "about-text" }, S.about.map((p) => el("p", { text: p }))));
    if (has(S.specs)) {
      const rows = S.specs.filter((r) => Array.isArray(r) && txt(r[0])).map((r) =>
        el("div", { class: "spec" }, el("dt", { class: "mono", text: r[0] }), el("dd", { text: r[1] || "" })));
      frag.append(el("dl", { class: "specs" }, rows));
    }
    if (has(S.skills)) {
      frag.append(el("div", { class: "skills" }, S.skills.map((g) =>
        el("div", { class: "skill-group" },
          el("h3", { class: "mono", text: g.group }),
          el("ul", { class: "chips" }, (g.items || []).map((s) => el("li", { text: s })))))));
    }
    return frag;
  }

  const STATUS = { progress: "In progress", done: "Complete", ongoing: "Ongoing" };

  function renderProjects() {
    return el("ol", { class: "projects" }, S.projects.map((p, i) => {
      const status = STATUS[p.status] ? p.status : "done";
      return el("li", { class: "proj" },
        el("button", { class: "proj-btn", type: "button", onclick: () => openSheet(p, i), "aria-label": "Open details: " + p.title },
          el("span", { class: "proj-n mono", text: "P." + pad(i + 1, 3) }),
          el("span", { class: "proj-main" },
            el("span", { class: "proj-meta mono" },
              el("span", { class: "dot", "data-status": status, "aria-hidden": "true" }),
              el("span", { text: STATUS[status] }),
              txt(p.when) ? el("span", { class: "when", text: p.when }) : null,
              txt(p.award) ? el("span", { class: "badge", text: p.award }) : null),
            el("span", { class: "proj-title", text: p.title }),
            el("span", { class: "proj-sum", text: p.summary }),
            has(p.tags) ? el("span", { class: "chips" }, p.tags.map((t) => el("span", { class: "chip", text: t }))) : null),
          el("span", { class: "proj-go mono", "aria-hidden": "true", text: "Open ↗" })));
    }));
  }

  function renderRows(list) {
    return el("ul", { class: "rows" }, list.map((r) =>
      el("li", {},
        el("span", { class: "row-when mono", text: txt(r.when) || "—" }),
        el("div", {},
          el("h3", { text: r.role }),
          txt(r.org) ? el("p", { class: "org mono", text: r.org }) : null,
          txt(r.text) ? el("p", { class: "desc", text: r.text }) : null))));
  }

  function renderList(list) {
    return el("ul", { class: "list" }, list.map((a, i) =>
      el("li", {},
        el("span", { class: "list-n mono", "aria-hidden": "true", text: "+" + pad(i + 1) }),
        el("div", {}, el("h3", { text: a.title }), txt(a.text) ? el("p", { text: a.text }) : null))));
  }

  /* Spotify: playlists, songs, albums, artists and podcasts can play on the page */
  function spotifyLink() { return txt((S.contact || {}).spotify); }
  function spotifyEmbed() {
    const m = spotifyLink().match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
    return m ? "https://open.spotify.com/embed/" + m[1] + "/" + m[2] + "?theme=0" : "";
  }

  function renderInterests() {
    const frag = document.createDocumentFragment();
    if (has(S.interests)) frag.append(renderList(S.interests));
    const src = spotifyEmbed();
    if (src) {
      frag.append(el("div", { class: "player" },
        el("p", { class: "player-label mono", text: txt(S.spotifyLabel) || "On repeat" }),
        el("iframe", { src, title: "Spotify player", loading: "lazy", height: "152",
          allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" })));
    } else if (spotifyLink()) { // a profile link can't play on the page, so it's a button
      frag.append(el("div", { class: "player" },
        el("p", { class: "player-label mono", text: txt(S.spotifyLabel) || "On repeat" }),
        el("a", { class: "btn", href: spotifyLink(), target: "_blank", rel: "noopener" }, "Open my Spotify ↗")));
    }
    return frag;
  }

  function renderContact() {
    return el("ul", { class: "contact" }, contactItems().map((c) => {
      const actions = el("div", { class: "contact-actions" });
      if (c.copy) {
        actions.append(el("button", { class: "btn", type: "button", onclick: () => copyText(c.value) }, "Copy"));
        actions.append(el("a", { class: "btn", href: c.href }, "Email ↗"));
      } else {
        actions.append(el("a", { class: "btn", href: c.href, target: "_blank", rel: "noopener" }, "Open ↗"));
      }
      return el("li", {},
        el("span", { class: "contact-label mono", text: c.label }),
        el("span", { class: "contact-value", text: c.value }),
        actions);
    }));
  }

  function copyText(value) {
    const done = () => toast("Copied " + value);
    try {
      navigator.clipboard.writeText(value).then(done, () => toast("Select the address to copy it"));
    } catch (e) { toast("Select the address to copy it"); }
  }

  /* ---------------- project pop-up ---------------- */
  let lastOpener = null;
  function openSheet(p, i) {
    const dlg = $("#sheet");
    const status = STATUS[p.status] ? p.status : "done";
    $("#sheet-pn").textContent = "P." + pad(i + 1, 3) + "  ·  " + (txt(S.initials) || "FA") + " / Projects";
    $("#sheet-title").textContent = p.title;
    const body = $("#sheet-body");
    body.textContent = "";
    const parts = [
      el("div", { class: "sheet-meta mono" },
        el("span", {}, el("span", { class: "dot", "data-status": status, "aria-hidden": "true" }), STATUS[status]),
        txt(p.when) ? el("span", { text: p.when }) : null),
      el("h3", { class: "mono", text: "Overview" }),
      el("p", { text: p.summary }),
      has(p.details) ? el("h3", { class: "mono", text: "Details" }) : null,
      has(p.details) ? el("ul", {}, p.details.map((d) => el("li", { text: d }))) : null,
      txt(p.award) ? el("h3", { class: "mono", text: "Recognition" }) : null,
      txt(p.award) ? el("span", { class: "badge", text: p.award }) : null,
      has(p.tags) ? el("h3", { class: "mono", text: "Built with" }) : null,
      has(p.tags) ? el("ul", { class: "chips" }, p.tags.map((t) => el("li", { text: t }))) : null,
      txt(p.link) ? el("h3", { class: "mono", text: "Link" }) : null,
      txt(p.link) ? el("a", { class: "btn", href: p.link, target: "_blank", rel: "noopener" }, (txt(p.linkLabel) || "Visit") + " ↗") : null
    ];
    body.append(...parts.filter(Boolean));
    lastOpener = document.activeElement;
    if (lenis) lenis.stop();
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    body.scrollTop = 0;
    scramble($("#sheet-title"));
  }
  function closeSheet() {
    const dlg = $("#sheet");
    if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  }
  function initSheet() {
    const dlg = $("#sheet");
    $("#sheet-close").addEventListener("click", closeSheet);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closeSheet(); });
    dlg.addEventListener("close", () => {
      if (lenis) lenis.start();
      if (lastOpener && lastOpener.focus) lastOpener.focus({ preventScroll: true });
    });
  }

  /* ---------------- footer ---------------- */
  function renderFooter() {
    const year = new Date().getFullYear();
    $("#footer-copy").textContent = "© " + year + " " + (txt(S.name) || "");
    $("#footer-rev").textContent = (txt(S.updated) ? "Updated " + S.updated : "") ;
  }

  /* ---------------- text decode effect ---------------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/<>_-+=*";
  function scramble(node) {
    if (!node) return;
    const final = node.getAttribute("data-text") || node.textContent;
    if (root.classList.contains("still")) { node.textContent = final; return; }
    const dur = 650, t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur);
      const fixed = Math.floor(k * final.length);
      let out = final.slice(0, fixed);
      for (let i = fixed; i < final.length; i++) out += final[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      node.textContent = out;
      if (k < 1) requestAnimationFrame(step); else node.textContent = final;
    })(t0);
  }

  function initReveal() {
    const panels = document.querySelectorAll(".sec .panel");
    if (!("IntersectionObserver" in window)) { panels.forEach((p) => p.classList.add("in")); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        scramble(e.target.querySelector(".sec-title"));
        io.unobserve(e.target);
      });
    }, { threshold: 0.12 });
    panels.forEach((p) => io.observe(p));
  }

  /* ---------------- scroll state (drives the 3D object and the HUD) ---------------- */
  let tops = [], docH = 1;
  function measure() {
    const nodes = [$("#hero"), ...visible.map((s) => document.getElementById(s.key))].filter(Boolean);
    tops = nodes.map((n) => n.getBoundingClientRect().top + window.scrollY);
    docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }
  let lastActive = -1;
  function onScroll() {
    const st = window.SITE_SCENE;
    const vh = window.innerHeight, y = window.scrollY, mid = y + vh * 0.5;
    let i = 0;
    for (let k = 0; k < tops.length; k++) if (tops[k] <= mid) i = k;
    const next = tops[i + 1];
    // the blast-and-reform happens while the next section scrolls in
    let m = 0;
    if (next !== undefined) {
      const zone = Math.max(1, Math.min(vh * 0.75, next - tops[i] - vh * 0.5));
      m = Math.min(1, Math.max(0, (mid - (next - zone)) / zone));
    }
    const sides = st.sides || [0];
    Object.assign(st, { i, m, sideA: sides[i] || 0, sideB: sides[Math.min(i + 1, sides.length - 1)] || 0, progress: y / docH });

    root.classList.toggle("scrolled", y > vh * 0.55);
    const pct = Math.round((y / docH) * 100);
    $("#hud-pct").textContent = pad(pct, 3);
    $("#hud-fill").style.transform = "scaleX(" + (y / docH) + ")";
    $(".hero").style.setProperty("--out", Math.min(1, y / (vh * 0.8)).toFixed(3));

    const active = m > 0.5 ? i + 1 : i;
    if (active !== lastActive) {
      lastActive = active;
      const shape = (st.shapes || [])[active] || "rock";
      $("#hud-obj").textContent = pad(active + 1) + " · " + (SHAPE_NAME[shape] || "");
      $("#hud-sec").textContent = pad(active) + " / " + pad(visible.length);
      document.querySelectorAll("#pill-in a").forEach((a) => {
        const on = Number(a.dataset.i) === active;
        a.classList.toggle("on", on);
        if (on) {
          a.setAttribute("aria-current", "true");
          const pill = $("#pill");
          if (pill.scrollWidth > pill.clientWidth) pill.scrollTo({ left: a.offsetLeft - pill.clientWidth / 2 + a.offsetWidth / 2, behavior: root.classList.contains("still") ? "auto" : "smooth" });
        } else a.removeAttribute("aria-current");
      });
      root.classList.toggle("at-top", active === 0);
    }
  }
  function initScroll() {
    measure(); onScroll();
    let raf = 0;
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
    window.addEventListener("resize", () => { measure(); onScroll(); });
    if ("ResizeObserver" in window) new ResizeObserver(() => { measure(); onScroll(); }).observe(document.body);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); onScroll(); });
  }

  /* ---------------- smooth scrolling (Lenis) ---------------- */
  let lenis = null;
  function smoothScroll(on) {
    if (on && !lenis && window.Lenis) {
      lenis = new window.Lenis({
        lerp: 0.085, wheelMultiplier: 0.9, anchors: true, autoRaf: true,
        prevent: (node) => !!(node.closest && (node.closest("dialog") || node.closest(".pill")))
      });
    } else if (!on && lenis) { lenis.destroy(); lenis = null; }
  }

  /* ---------------- motion switch ---------------- */
  function initMotion() {
    const btn = $("#motion-btn");
    const saved = store.get("motion");
    const set = (still, announce) => {
      smoothScroll(!still);
      root.classList.toggle("still", still);
      btn.setAttribute("aria-pressed", String(still));
      btn.querySelector("b").textContent = still ? "Off" : "On";
      if (announce) { store.set("motion", still ? "off" : "on"); toast(still ? "Motion off" : "Motion on"); }
    };
    set(saved ? saved === "off" : reduce, false);
    btn.addEventListener("click", () => set(!root.classList.contains("still"), true));
  }

  /* ---------------- loader ---------------- */
  function runLoader() {
    const box = $("#loader");
    if (!box) return;
    if (root.classList.contains("still")) { box.remove(); root.classList.add("loaded"); return; }
    const t0 = performance.now(), dur = 1100;
    (function step(now) {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      $("#loader-pct").textContent = pad(Math.round(e * 100), 3);
      $("#loader-bar").style.transform = "scaleX(" + e + ")";
      if (k < 1) requestAnimationFrame(step);
      else { root.classList.add("loaded"); setTimeout(() => box.remove(), 900); }
    })(t0);
  }

  /* ---------------- Konami code easter egg ---------------- */
  function initKonami() {
    const code = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
    let pos = 0;
    window.addEventListener("keydown", (e) => {
      const k = (e.key || "").toLowerCase();
      pos = k === code[pos] ? pos + 1 : (k === code[0] ? 1 : 0);
      if (pos === code.length) {
        pos = 0;
        const on = root.classList.toggle("overdrive");
        toast(on ? "Overdrive engaged" : "Back to normal");
      }
    });
  }

  /* ---------------- start ---------------- */
  function showError() {
    const box = el("div", { class: "oops", role: "alert" },
      el("strong", { text: "content.js has a mistake, so the page can't load your text. " }),
      "Open assets/js/content.js and check your last edit for a missing quote (\"), comma (,) or bracket. ",
      "Pressing F12 and opening the Console tab shows the line number.");
    $("#sections").append(box);
  }

  function start() {
    initMotion();
    if (!S) { runLoader(); showError(); window.dispatchEvent(new Event("site:ready")); return; }
    try {
      renderHero();
      renderSections();
      renderFooter();
      initSheet();
      initKonami();
      initReveal();
      initScroll();
    } catch (err) {
      console.error(err);
      showError();
    }
    runLoader();
    window.dispatchEvent(new Event("site:ready"));
    // jump to a section if the link had one (#projects etc.)
    if (location.hash && location.hash.length > 1) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) setTimeout(() => target.scrollIntoView(), 50);
    }
  }

  start();
})();
