/* =========================================================
   Alvôco a Recordar, v8
   Every page is a real HTML file. A link fetches the next page
   while a panel covers the screen, swaps <main> underneath it,
   prepares that page and only then lifts the panel. Nothing is
   revealed before the panel starts to leave (see `gate`).
   Sections that hold the screen use CSS sticky, never a GSAP
   pin, so scroll positions never depend on measured spacers.
   ========================================================= */
(() => {
  const first = (n) => n.split(" ")[0];
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const store = (k) => ({
    get(n) {
      try {
        return window[k].getItem(n);
      } catch (e) {
        return null;
      }
    },
    set(n, v) {
      try {
        window[k].setItem(n, v);
      } catch (e) {}
    },
    del(n) {
      try {
        window[k].removeItem(n);
      } catch (e) {}
    },
  });
  const ss = store("sessionStorage"),
    ls = store("localStorage");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const html = document.documentElement;
  /* the script may arrive alone or inside a jsDelivr /combine/ bundle: find this repo's site/ folder either way */
  const SRC = (document.currentScript && document.currentScript.src) || "";
  const GH = SRC.match(/gh\/[^,]+?\/site\//);
  const BASE = GH ? "https://cdn.jsdelivr.net/" + GH[0] : SRC.replace(/[^/]*$/, "");
  const RMQ = matchMedia("(prefers-reduced-motion: reduce)");
  const RM = RMQ.matches;
  /* every animation is built for one motion preference: if it changes, start again with the other */
  RMQ.addEventListener?.("change", () => location.reload());
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  html.classList.add("prop");
  if (!window.gsap) {
    html.classList.remove("js", "ld-on");
    return;
  }

  gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase, DrawSVGPlugin, MotionPathPlugin, Flip);
  CustomEase.create("osmo", "0.625, 0.05, 0, 1");
  CustomEase.create("out", "0.16, 1, 0.3, 1");
  CustomEase.create("io", "0.76, 0, 0.24, 1");
  gsap.defaults({ ease: "osmo", duration: 0.9 });
  ScrollTrigger.config({ ignoreMobileResize: true });
  let lenis = null;
  if (window.Lenis && !RM) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  /* native markup lives in Webflow; build it only if a page lacks it */
  const ensure = (sel, build) => $(sel) || build();
  const el = (tag, cls, attrs = {}, inner = "") => {
    const n = document.createElement(tag);
    n.className = cls;
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (inner) n.innerHTML = inner;
    return n;
  };
  const stop = () => lenis && lenis.stop();
  const start = () => lenis && lenis.start();
  const dots = (scope = document) =>
    $$(".button", scope).forEach((b) => {
      if (!b.querySelector(".button_dot"))
        b.insertAdjacentHTML("beforeend", '<span class="button_dot" aria-hidden="true"></span>');
      if (b.querySelector(".btn-tx")) return;
      const tn = [...b.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      if (!tn) return;
      const w = document.createElement("span"),
        s = document.createElement("span");
      w.className = "btn-tx";
      s.textContent = tn.textContent.trim();
      w.appendChild(s);
      tn.replaceWith(w);
    });
  const smooth = (pts) => {
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i],
        p1 = pts[i],
        p2 = pts[i + 1],
        p3 = pts[i + 2] || p2;
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  };

  /* everything a page sets up registers its teardown here; its tweens and triggers live in ctx */
  let cleanups = [],
    ctx = null;
  /* a callback that runs later (gate, scroll) still belongs to the page that queued it */
  const inCtx = (fn) => {
    const c = ctx;
    return (...a) => (c ? c.add(() => fn(...a)) : fn(...a));
  };
  const on = (t, e, f, o) => {
    t.addEventListener(e, f, o);
    cleanups.push(() => t.removeEventListener(e, f, o));
  };
  const every = (f, ms) => {
    const id = setInterval(f, ms);
    cleanups.push(() => clearInterval(id));
  };
  const unmount = () => {
    cleanups.forEach((f) => {
      try {
        f();
      } catch (e) {}
    });
    cleanups = [];
    if (ctx) ctx.kill();
    ctx = null;
    ScrollTrigger.getAll().forEach((t) => t.kill(true));
  };

  /* the gate: reveals wait here until the cover starts to leave */
  let gate = Promise.resolve(),
    openGate = () => {};
  const newGate = () => {
    gate = new Promise((r) => {
      openGate = r;
    });
  };
  /* what is already on screen when the page arrives is revealed with the cover; the rest waits for the scroll */
  const when = (el, fn, at = "top 90%") => {
    const r = el.getBoundingClientRect();
    const run = inCtx(fn);
    if (scrollY < 4 && r.top < innerHeight - 2 && r.bottom > 0) {
      gate.then(run);
      return;
    }
    ScrollTrigger.create({
      trigger: el,
      start: at,
      once: true,
      onEnter: () => gate.then(run),
    });
  };

  /* ---------- nav ---------- */
  const nav = $(".nav_component");
  function navInit(base) {
    const zones = $$("main [data-tema], .footer_component");
    const logo = $(".site-logo", nav);
    /* sem data-tema por baixo do logo, decide pela cor de fundo real (secções que mudam de cor com o scroll) */
    const byColor = (x, y) => {
      for (const el of document.elementsFromPoint(x, y)) {
        if (nav.contains(el)) continue;
        const v = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
        if (v.length < 3 || (v.length > 3 && v[3] < 0.5)) continue;
        return (v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114) / 255 < 0.5 ? "claro" : "";
      }
      return null;
    };
    const upd = () => {
      const m = nav.getBoundingClientRect().top + 30;
      let t = null;
      for (const z of zones) {
        const r = z.getBoundingClientRect();
        if (r.top <= m && r.bottom >= m && z.dataset.tema !== undefined) t = z.dataset.tema;
      }
      if (t === null) {
        const r = logo ? logo.getBoundingClientRect() : { left: 40, width: 0 };
        t = byColor(r.left + r.width / 2, m) ?? base;
      }
      if (nav.dataset.tema !== t) nav.dataset.tema = t;
    };
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: upd,
      onRefresh: upd,
    });
    upd();
  }
  const fileOf = (u) => u.pathname.replace(/^\/+|\/+$/g, "").split("/")[0];
  function setCurrent(file) {
    const cur = "/" + ({ rosto: "rostos" }[file] ?? file);
    $$(".nav_link, .menu_link").forEach((a) =>
      a.getAttribute("href") === cur
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
  }

  /* ---------- menu ---------- */
  function menuInit() {
    const m = $(".menu_component");
    if (!m) return;
    const its = $$("li :where(.line-mask)>*", m);
    let open = false;
    const show = () => {
      open = true;
      document.body.classList.add("lock");
      stop();
      gsap
        .timeline()
        .set(m, { visibility: "visible" })
        .fromTo(
          m,
          { clipPath: "inset(0% 0% 100% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", duration: 0.8, ease: "io" },
        )
        .fromTo(its, { yPercent: 112 }, { yPercent: 0, stagger: 0.05, duration: 0.9, ease: "out" }, 0.25);
      setTimeout(() => $(".button-close", m).focus(), 60);
    };
    const hide = (fast) => {
      if (!open) return;
      open = false;
      document.body.classList.remove("lock");
      if (!fast) start();
      gsap
        .timeline()
        .to(m, {
          clipPath: "inset(0% 0% 100% 0%)",
          duration: fast ? 0.01 : 0.7,
          ease: "io",
        })
        .set(m, { visibility: "hidden" });
    };
    $(".nav_burger").addEventListener("click", show);
    $(".button-close", m).addEventListener("click", () => hide());
    m.addEventListener("click", (e) => {
      if (e.target.closest("a,[data-socio]")) hide(true);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Escape") hide();
    });
  }

  /* ---------- page transitions ---------- */
  const pt = $(".transition_component"),
    pa = $(".transition_wipe"),
    pb = $(".transition_cover"),
    pc = $(".transition_content"),
    pn = $(".transition_name");
  function cover(name) {
    if (fx) return fxCover();
    if (!RM) return propCover(name);
    return new Promise((res) => {
      pn.textContent = name;
      pt.classList.add("on");
      stop();
      if (RM) {
        gsap.set([pa, pb], { yPercent: 0 });
        gsap.set(pc, { autoAlpha: 1, y: 0 });
        return res();
      }
      gsap
        .timeline({ onComplete: res })
        .fromTo(pa, { yPercent: 101 }, { yPercent: 0, duration: 0.62, ease: "io" }, 0)
        .fromTo(pb, { yPercent: 101 }, { yPercent: 0, duration: 0.62, ease: "io" }, 0.1)
        .fromTo(pc, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "out" }, 0.34);
    });
  }
  function uncover() {
    if (fx && fx.el) return fxUncover();
    if (!RM) return propUncover();
    return new Promise((res) => {
      const end = () => {
        pt.classList.remove("on");
        gsap.set([pa, pb], { yPercent: 101 });
        start();
        res();
      };
      if (RM) {
        openGate();
        return end();
      }
      gsap.set(pa, { yPercent: -101 });
      gsap
        .timeline({ onComplete: end })
        .to(pc, { autoAlpha: 0, y: -30, duration: 0.32, ease: "power2.in" }, 0)
        .to(pb, { yPercent: -101, duration: 0.78, ease: "io" }, 0.14)
        .add(openGate, 0.42);
    });
  }
  const NAMES = {
    "": "Início",
    sobre: "Sobre nós",
    rostos: "Rostos",
    rosto: "Rostos",
    caminhada: "Caminhada",
    agenda: "Agenda",
    contactos: "Contactos",
    "em-memoria": "Em memória",
    documentos: "Documentos",
    arquivo: "Arquivo",
    privacidade: "Privacidade",
    cookies: "Cookies",
  };
  const cache = new Map();
  const fetchPage = (href) => {
    const k = href.split("#")[0];
    if (!cache.has(k))
      cache.set(
        k,
        fetch(k, { credentials: "same-origin" })
          .then((r) => {
            if (!r.ok) throw new Error(r.status);
            return r.text();
          })
          .then((t) => {
            const d = new DOMParser().parseFromString(t, "text/html");
            if (!d.querySelector("main")) throw new Error("no main");
            return d;
          })
          .catch((e) => {
            cache.delete(k);
            throw e;
          }),
      );
    return cache.get(k);
  };
  let busy = false;
  async function go(href, push = true, label) {
    if (busy) return;
    busy = true;
    const url = new URL(href, location.href);
    const doc = fetchPage(url.href).catch(() => null);
    await cover(label || NAMES[fileOf(url)] || "");
    const d = await doc;
    if (!d) {
      location.href = url.href;
      return;
    }
    if (push) history.pushState({}, "", url.href);
    unmount();
    html.classList.remove("first");
    $("main").replaceWith(document.importNode(d.querySelector("main"), true));
    document.title = d.title || document.title;
    const wfp = d.documentElement.getAttribute("data-wf-page");
    if (wfp) html.setAttribute("data-wf-page", wfp);
    scrollTo(0, 0);
    lenis && lenis.scrollTo(0, { immediate: true, force: true });
    newGate();
    const ready = mount(false);
    await Promise.race([ready || Promise.resolve(), wait(900)]);
    await uncover();
    busy = false;
    if (location.hash === "#socio") openDrawer();
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (
      !a ||
      e.defaultPrevented ||
      e.button ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      a.target === "_blank"
    )
      return;
    const url = new URL(a.getAttribute("href"), location.href);
    if (url.origin !== location.origin) return;
    const file = fileOf(url);
    if (!(file in NAMES)) return;
    const same = url.pathname === location.pathname;
    if (same) {
      e.preventDefault();
      const t = url.hash && document.getElementById(url.hash.slice(1));
      if (t)
        lenis
          ? lenis.scrollTo(t, { offset: -96, duration: 1.3 })
          : t.scrollIntoView({ behavior: RM ? "auto" : "smooth" });
      else if (!url.hash)
        lenis ? lenis.scrollTo(0, { duration: 1.3 }) : scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" });
      else {
        history.replaceState({}, "", url.href);
        dispatchEvent(new HashChangeEvent("hashchange"));
      }
      return;
    }
    e.preventDefault();
    go(url.href, true, a.dataset.pt);
  });
  document.addEventListener("pointerover", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.target === "_blank") return;
    const u = new URL(a.getAttribute("href"), location.href);
    if (u.origin === location.origin && fileOf(u) in NAMES && u.pathname !== location.pathname)
      fetchPage(u.href).catch(() => {});
  });
  addEventListener("popstate", () => go(location.href, false));
  addEventListener("pageshow", (e) => {
    if (e.persisted) {
      pt.classList.remove("on");
      gsap.set([pa, pb], { yPercent: 101 });
      start();
      busy = false;
    }
  });

  /* ---------- reveals ---------- */
  function reveal(scope) {
    const first = html.classList.contains("first");
    $$("[data-r]", scope).forEach((el) => {
      const k = el.dataset.r;
      /* first load: the section with the page title already entered by CSS, before this script arrived */
      const hero = first && el.closest("main > *");
      if (RM || (hero && hero.querySelector("h1"))) {
        el.style.visibility = "visible";
        return;
      }
      if (k === "lines") {
        el.style.visibility = "visible";
        const sp = SplitText.create(el, {
          type: "lines",
          mask: "lines",
          linesClass: "sl",
          autoSplit: true,
          onSplit(self) {
            const tw = gsap.from(self.lines, {
              yPercent: 114,
              duration: 0.95,
              stagger: 0.06,
              ease: "out",
              paused: !el._in,
            });
            el._tw = tw;
            return tw;
          },
        });
        cleanups.push(() => sp.revert());
        when(
          el,
          () => {
            el._in = 1;
            el._tw && el._tw.play();
          },
          "top 96%",
        );
      } else if (k === "words") {
        const sp = SplitText.create(el, { type: "words", wordsClass: "wd" });
        cleanups.push(() => sp.revert());
        el.style.visibility = "visible";
        gsap.to(sp.words, {
          autoAlpha: 1,
          stagger: 0.1,
          ease: "none",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            end: "bottom 72%",
            scrub: 0.4,
          },
        });
      } else if (k === "img") {
        const im = $("img", el);
        gsap.set(el, {
          visibility: "visible",
          clipPath: "inset(100% 0% 0% 0%)",
        });
        when(
          el,
          () => {
            gsap.to(el, {
              clipPath: "inset(0% 0% 0% 0%)",
              duration: 1.2,
              ease: "out",
              clearProps: "clipPath",
            });
            im && gsap.from(im, { scale: 1.14, duration: 1.8, ease: "out" });
          },
          "top bottom",
        );
      } else if (k === "list") {
        const its = [...el.children];
        gsap.set(el, { visibility: "visible" });
        gsap.set(its, { autoAlpha: 0, y: 26 });
        when(el, () =>
          gsap.to(its, {
            autoAlpha: 1,
            y: 0,
            duration: 0.95,
            stagger: 0.07,
            ease: "out",
            clearProps: "transform",
          }),
        );
      } else {
        gsap.set(el, { autoAlpha: 0, y: 22 });
        when(el, () =>
          gsap.to(el, {
            autoAlpha: 1,
            y: 0,
            duration: 1.05,
            ease: "out",
            clearProps: "transform",
          }),
        );
      }
    });
    if (!RM)
      $$("[data-px]", scope).forEach((el) =>
        gsap.fromTo(
          el,
          { yPercent: -5 },
          {
            yPercent: 5,
            ease: "none",
            scrollTrigger: {
              trigger: el.parentElement,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        ),
      );
  }

  /* ---------- footer: a ridge, and a lantern that climbs it as the page ends ---------- */
  const RIDGE = [
    [0, 0.74],
    [0.07, 0.62],
    [0.15, 0.78],
    [0.24, 0.86],
    [0.33, 0.7],
    [0.42, 0.52],
    [0.5, 0.44],
    [0.58, 0.27],
    [0.66, 0.1],
    [0.715, 0.05],
    [0.78, 0.2],
    [0.86, 0.4],
    [0.93, 0.36],
    [1, 0.5],
  ];
  function footer() {
    const box = $(".footer_ridge");
    if (!box) return;
    const svg = $("svg", box),
      r0 = $(".footer_ridge-base", box),
      r1 = $(".footer_ridge-light", box),
      lamp = $(".footer_lamp", box);
    let f = 0.72;
    const build = () => {
      const w = box.clientWidth,
        h = box.clientHeight;
      if (!w) return;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const d = smooth(RIDGE.map(([x, y]) => [x * w, y * h]));
      r0.setAttribute("d", d);
      r1.setAttribute("d", d);
      const L = r1.getTotalLength();
      for (let i = 0; i <= 240; i++)
        if (r1.getPointAtLength((L * i) / 240).x >= 0.715 * w) {
          f = i / 240;
          break;
        }
    };
    build();
    if (RM) {
      lamp.style.display = "none";
      r1.style.display = "none";
      return;
    }
    gsap.set(lamp, { clearProps: "all" });
    const tl = gsap
      .timeline({ defaults: { ease: "none", duration: 1 } })
      .fromTo(r1, { drawSVG: "0% 0%" }, { drawSVG: () => `0% ${f * 100}%` }, 0)
      .to(
        lamp,
        {
          motionPath: {
            path: r1,
            align: r1,
            alignOrigin: [0.5, 0.5],
            start: 0,
            end: f,
          },
        },
        0,
      );
    ScrollTrigger.create({
      trigger: ".footer_component",
      start: "top 85%",
      end: "bottom bottom",
      scrub: 0.6,
      animation: tl,
      invalidateOnRefresh: true,
      onRefreshInit: build,
    });
  }
  (() => {
    const ck = $(".footer_clock");
    if (!ck) return;
    const f = () => {
      try {
        ck.textContent = new Intl.DateTimeFormat("pt-PT", {
          timeZone: "Europe/Lisbon",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date());
      } catch (e) {}
    };
    f();
    setInterval(f, 15000);
  })();

  /* ---------- small helpers ---------- */
  const fol = FINE
    ? ensure(".rostos-library_follower", () =>
        document.body.appendChild(el("div", "rostos-library_follower", { "aria-hidden": "true" })),
      )
    : null;
  /* o cursor ganha um círculo "Ver rosto" por cima do rato; a fotografia segue-o um pouco atrás */
  const dot = FINE
    ? ensure(".rostos-cursor", () =>
        document.body.appendChild(
          el(
            "div",
            "rostos-cursor",
            { "aria-hidden": "true" },
            '<span class="rostos-cursor_text">Ver rosto</span>',
          ),
        ),
      )
    : null;
  if (dot) gsap.set(dot, { xPercent: -50, yPercent: -50, scale: 0, autoAlpha: 0 });
  function follower(list, active = () => true) {
    if (!list || !fol) return;
    /* posição contínua: cada movimento cria um tween novo com overwrite "auto", que só mata x/y antigos.
       O quickTo morria quando o scale/autoAlpha entrava com overwrite: true e a imagem ficava presa. */
    const mv = (t, x, y, d) => gsap.to(t, { x, y, duration: d, ease: "power3", overwrite: "auto" });
    let cur = null,
      shown = false,
      px = -1,
      py = -1;
    const place = (now) => {
      const x = Math.min(px + 32, innerWidth - fol.offsetWidth - 16),
        y = py - fol.offsetHeight / 2;
      if (now) {
        gsap.set(fol, { x, y });
        gsap.set(dot, { x: px, y: py });
      } else {
        mv(fol, x, y, 0.6);
        mv(dot, px, py, 0.3);
      }
    };
    const hide = () => {
      if (!shown) return;
      shown = false;
      cur = null;
      document.documentElement.classList.remove("is-cursor");
      gsap.to(fol, { scale: 0, autoAlpha: 0, duration: 0.4, overwrite: "auto" });
      gsap.to(dot, { scale: 0, autoAlpha: 0, duration: 0.3, overwrite: "auto" });
    };
    const show = (it) => {
      if (!active()) return hide();
      const src = it.dataset.img;
      let im = [...fol.children].find((i) => i.dataset.src === src);
      if (!im) {
        im = new Image();
        im.src = src;
        im.alt = "";
        im.dataset.src = src;
      }
      if (!shown) {
        shown = true;
        place(true);
        gsap.to(fol, { scale: 1, autoAlpha: 1, duration: 0.5, ease: "out", overwrite: "auto" });
        gsap.to(dot, { scale: 1, autoAlpha: 1, duration: 0.45, ease: "out", overwrite: "auto" });
        document.documentElement.classList.add("is-cursor");
      }
      if (cur === im) return;
      cur = im;
      fol.appendChild(im);
      gsap.fromTo(
        im,
        { clipPath: "inset(100% 0% 0% 0%)" },
        { clipPath: "inset(0% 0% 0% 0%)", duration: 0.7, ease: "out" },
      );
    };
    /* o que está debaixo do rato decide tudo: serve para o movimento e para o scroll (a lista passa por baixo de um rato parado) */
    const sync = () => {
      if (px < 0) return;
      const hit = document.elementFromPoint(px, py),
        it = hit && list.contains(hit) ? hit.closest("[data-img]") : null;
      if (!it) return hide();
      show(it);
      place(false);
    };
    on(window, "pointermove", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      px = e.clientX;
      py = e.clientY;
      if (shown || list.contains(e.target)) sync();
    }, { passive: true });
    on(window, "scroll", () => shown || px >= 0 ? sync() : 0, { passive: true });
    on(document.documentElement, "pointerleave", hide);
    cleanups.push(() => {
      document.documentElement.classList.remove("is-cursor");
      gsap.killTweensOf([fol, dot]);
      gsap.set([fol, dot], { scale: 0, autoAlpha: 0 });
    });
  }
  function stars(cv, count, full) {
    if (!cv) return;
    const ctx = cv.getContext("2d");
    let w,
      h,
      pts = [],
      vis = false,
      raf;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth;
      h = cv.clientHeight;
      if (!w) return;
      cv.width = w * d;
      cv.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const n = Math.round(count * Math.max(0.5, Math.min(1.4, (w * h) / 1e6)));
      pts = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * (full ? 1 : 0.7),
        r: Math.random() * 1.1 + 0.25,
        p: Math.random() * 6.3,
        s: 0.35 + Math.random() * 1.3,
      }));
    };
    const draw = (t) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#f4f1e4";
      for (const s of pts) {
        ctx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin((t / 1000) * s.s + s.p));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, 6.283);
        ctx.fill();
      }
      if (vis && !RM) raf = requestAnimationFrame(draw);
    };
    size();
    let lw = w;
    on(window, "resize", () => {
      if (cv.clientWidth !== lw) {
        lw = cv.clientWidth;
        size();
        draw(0);
      }
    });
    const io = new IntersectionObserver(([en]) => {
      vis = en.isIntersecting;
      cancelAnimationFrame(raf);
      if (vis) raf = requestAnimationFrame(draw);
    });
    io.observe(cv);
    cleanups.push(() => {
      io.disconnect();
      cancelAnimationFrame(raf);
      vis = false;
    });
    draw(0);
  }

  /* ---------- member card ---------- */
  function cardInit(wrap, persistent) {
    if (!wrap || wrap.dataset.d) return;
    wrap.dataset.d = 1;
    const c = $(".member-card_card", wrap),
      f = $(".member-card_front", wrap);
    let fl = false,
      idle = null;
    const rx = gsap.quickTo(c, "rotationX", { duration: 0.8, ease: "power3" }),
      ry = gsap.quickTo(c, "rotationY", { duration: 0.8, ease: "power3" });
    if (FINE && !RM) {
      wrap.addEventListener("pointermove", (e) => {
        const r = wrap.getBoundingClientRect(),
          x = (e.clientX - r.left) / r.width - 0.5,
          y = (e.clientY - r.top) / r.height - 0.5;
        rx(-y * 14);
        ry(x * 20 + (fl ? 180 : 0));
        f.style.setProperty("--sh", x * 120 + "%");
      });
      wrap.addEventListener("pointerleave", () => {
        rx(0);
        ry(fl ? 180 : 0);
      });
    } else if (!RM) {
      const o = { v: 0 };
      idle = gsap.to(o, {
        v: 1,
        duration: 3.4,
        ease: "sine.inOut",
        yoyo: true,
        repeat: -1,
        onUpdate: () => {
          if (fl) return;
          gsap.set(c, { rotationY: -7 + o.v * 14, rotationX: 3 - o.v * 6 });
          f.style.setProperty("--sh", -70 + o.v * 140 + "%");
        },
      });
      /* fora do ecrã o cartão pára de oscilar */
      const io = new IntersectionObserver(([en]) => (en.isIntersecting ? idle.play() : idle.pause()));
      io.observe(wrap);
      if (!persistent)
        cleanups.push(() => {
          io.disconnect();
          idle.kill();
        });
    }
    const flip = () => {
      fl = !fl;
      gsap.to(c, { rotationY: fl ? 180 : 0, rotationX: 0, duration: 1.1 });
    };
    c.setAttribute("role", "button");
    c.setAttribute("tabindex", "0");
    c.setAttribute("aria-label", "Virar o cartão");
    c.addEventListener("click", flip);
    c.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        flip();
      }
    });
  }

  /* ---------- forms ---------- */
  const RULES = {
    req: (v) => (v.trim() ? "" : "Falta preencher este campo."),
    nome: (v) =>
      !v.trim()
        ? "Falta preencher este campo."
        : v.trim().split(/\s+/).length < 2
          ? "Escreve o nome completo, com os apelidos."
          : "",
    email: (v) =>
      !v.trim()
        ? "Falta o email."
        : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
          ? ""
          : "Este email não parece completo.",
    tel: (v, f) => {
      if (!v.trim()) return "Falta o telemóvel.";
      const ind = (f.querySelector("[name=indicativo]") || {}).value ?? "+351",
        d = v.replace(/\D/g, "");
      if (ind === "+351")
        return d.length !== 9
          ? "Em Portugal o número tem 9 algarismos."
          : /^[29]/.test(d)
            ? ""
            : "Confirma o número: em Portugal começa por 9 ou por 2.";
      return d.length < 6 || d.length > 15 ? "Confirma o número, sem o indicativo do país." : "";
    },
    cp: (v, f) => {
      if (!v.trim()) return "Falta o código postal.";
      const c = CPF[(f.querySelector("[name=pais]") || {}).value || "Portugal"];
      if (!c) return "";
      return c.re.test(v.trim()) ? "" : c.em + " o código postal é assim: " + c.ex + ".";
    },
    nif: (v) => (!v.trim() || /^\d{9}$/.test(v.replace(/\s/g, "")) ? "" : "O NIF tem 9 dígitos."),
  };
  function dobCheck(fs) {
    const g = (n) => fs.querySelector(`[name=${n}]`).value.trim(),
      d = +g("dia"),
      mo = +g("mes"),
      y = +g("ano");
    let msg = "";
    if (!g("dia") && !g("mes") && !g("ano")) msg = "Falta a data de nascimento.";
    else {
      const dt = new Date(y, mo - 1, d);
      if (
        !(
          g("ano").length === 4 &&
          y > 1900 &&
          dt.getFullYear() === y &&
          dt.getMonth() === mo - 1 &&
          dt.getDate() === d &&
          dt < new Date()
        )
      )
        msg = "Confirma a data: dia, mês e ano.";
    }
    $(".form_field-error", fs).textContent = msg;
    fs.classList.toggle("bad", !!msg);
    fs.classList.toggle("ok", !msg);
    return !msg;
  }
  function validate(fl, form) {
    if (fl.matches("[data-dob]")) return dobCheck(fl);
    const i = $("[data-v]", fl) || $("input,textarea,select", fl),
      e = $(".form_field-error", fl);
    if (!i || !e || !i.dataset.v) return true;
    const msg = (RULES[i.dataset.v] || RULES.req)(i.value, form);
    e.textContent = msg;
    fl.classList.toggle("bad", !!msg);
    fl.classList.toggle("ok", !msg && !!i.value.trim());
    i.setAttribute("aria-invalid", !!msg);
    return !msg;
  }
  /* código postal de cada país: forma, exemplo e como se escreve enquanto se digita */
  const up = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const CPF = {
    Portugal: {
      re: /^\d{4}-\d{3}$/,
      ex: "3400-500",
      em: "Em Portugal",
      num: 1,
      fmt: (v) => {
        const d = v.replace(/\D/g, "").slice(0, 7);
        return d.length > 4 ? d.slice(0, 4) + "-" + d.slice(4) : d;
      },
    },
    França: {
      re: /^\d{5}$/,
      ex: "75001",
      em: "Em França",
      num: 1,
      fmt: (v) => v.replace(/\D/g, "").slice(0, 5),
    },
    Suíça: {
      re: /^\d{4}$/,
      ex: "1200",
      em: "Na Suíça",
      num: 1,
      fmt: (v) => v.replace(/\D/g, "").slice(0, 4),
    },
    Luxemburgo: {
      re: /^\d{4}$/,
      ex: "1450",
      em: "No Luxemburgo",
      num: 1,
      fmt: (v) =>
        v
          .replace(/^\s*L\s*-?/i, "")
          .replace(/\D/g, "")
          .slice(0, 4),
    },
    Alemanha: {
      re: /^\d{5}$/,
      ex: "10115",
      em: "Na Alemanha",
      num: 1,
      fmt: (v) => v.replace(/\D/g, "").slice(0, 5),
    },
    Bélgica: {
      re: /^\d{4}$/,
      ex: "1000",
      em: "Na Bélgica",
      num: 1,
      fmt: (v) => v.replace(/\D/g, "").slice(0, 4),
    },
    "Reino Unido": {
      re: /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/,
      ex: "SW1A 1AA",
      em: "No Reino Unido",
      fmt: (v) => {
        const d = up(v).slice(0, 7);
        return d.length > 4 ? d.slice(0, -3) + " " + d.slice(-3) : d;
      },
    },
    Espanha: {
      re: /^\d{5}$/,
      ex: "28001",
      em: "Em Espanha",
      num: 1,
      fmt: (v) => v.replace(/\D/g, "").slice(0, 5),
    },
    Brasil: {
      re: /^\d{5}-\d{3}$/,
      ex: "01310-100",
      em: "No Brasil",
      num: 1,
      fmt: (v) => {
        const d = v.replace(/\D/g, "").slice(0, 8);
        return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
      },
    },
    Canadá: {
      re: /^[A-Z]\d[A-Z] \d[A-Z]\d$/,
      ex: "K1A 0B1",
      em: "No Canadá",
      fmt: (v) => {
        const d = up(v).slice(0, 6);
        return d.length > 3 ? d.slice(0, 3) + " " + d.slice(3) : d;
      },
    },
    "Estados Unidos": {
      re: /^\d{5}(-\d{4})?$/,
      ex: "10001",
      em: "Nos Estados Unidos",
      num: 1,
      fmt: (v) => {
        const d = v.replace(/\D/g, "").slice(0, 9);
        return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
      },
    },
  };
  const IND = [
    ["+351", "Portugal"],
    ["+33", "França"],
    ["+41", "Suíça"],
    ["+352", "Luxemburgo"],
    ["+49", "Alemanha"],
    ["+32", "Bélgica"],
    ["+44", "Reino Unido"],
    ["+34", "Espanha"],
    ["+55", "Brasil"],
    ["+1", "Canadá"],
    ["+1", "Estados Unidos"],
    ["", "Outro"],
  ];
  const fold = (t) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  function telPrefix(form) {
    const i = form.querySelector("[name=telemovel]");
    if (!i || form.querySelector("[name=indicativo]")) return;
    const box = document.createElement("div");
    box.className = "form_tel";
    const pf = document.createElement("div");
    pf.className = "form_prefix";
    pf.innerHTML =
      '<span class="form_prefix-value" aria-hidden="true">+351</span><select name="indicativo" aria-label="Indicativo do país">' +
      IND.map(
        ([c, n], k) =>
          '<option value="' +
          c +
          '" data-pais="' +
          n +
          '"' +
          (k ? "" : " selected") +
          ">" +
          n +
          (c ? " " + c : "") +
          "</option>",
      ).join("") +
      "</select>";
    i.before(box);
    box.append(pf, i);
    const sel = $("select", pf),
      out = $("span", pf),
      show = () => {
        out.textContent = sel.value || "Outro";
      };
    sel.addEventListener("change", () => {
      sel.dataset.mexido = 1;
      show();
      const fl = i.closest(".form_field");
      if (i.value.trim()) validate(fl, form);
    });
    /* quem escreve +33 ou 0033 no número: o indicativo muda sozinho */
    i.addEventListener("input", () => {
      const v = i.value.replace(/^\s*00/, "+").replace(/[\s-]/g, "");
      if (v[0] !== "+" || v.length < 5) return;
      const c = IND.map((x) => x[0])
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .find((x) => v.startsWith(x));
      if (!c) return;
      if (sel.value !== c) sel.value = c;
      sel.dataset.mexido = 1;
      show();
      i.value = v.slice(c.length);
    });
    form._syncTel = (pais) => {
      if (sel.dataset.mexido) return;
      const o = [...sel.options].find((x) => x.dataset.pais === pais);
      if (o) {
        sel.value = o.value;
        o.selected = true;
        show();
      }
    };
    form._showTel = show;
  }
  /* sugestões de localidades, com ou sem acentos: "varzeas" encontra "Alvoco das Várzeas" */
  let LOCS = null;
  function suggest(i, only) {
    const fl = i.closest(".form_field");
    if (!fl || i.dataset.sug) return;
    i.dataset.sug = 1;
    const id = "sug-" + i.name,
      ul = document.createElement("ul");
    ul.className = "form_suggest";
    ul.id = id;
    ul.setAttribute("role", "listbox");
    ul.hidden = true;
    i.setAttribute("role", "combobox");
    i.setAttribute("aria-autocomplete", "list");
    i.setAttribute("aria-expanded", "false");
    i.setAttribute("aria-controls", id);
    (i.closest(".form_tel") || i).after(ul);
    let at = -1,
      list = [];
    const close = () => {
      ul.hidden = true;
      i.setAttribute("aria-expanded", "false");
      i.removeAttribute("aria-activedescendant");
      at = -1;
    };
    const mark = (k) => {
      at = k;
      [...ul.children].forEach((li, n) => li.setAttribute("aria-selected", n === k));
      if (k > -1) i.setAttribute("aria-activedescendant", id + "-" + k);
    };
    const pick = (k) => {
      i.value = list[k];
      close();
      i.dispatchEvent(new Event("input", { bubbles: true }));
      validate(fl, i.form);
    };
    const run = () => {
      if (only && !only()) return close();
      const q = fold(i.value.trim());
      if (q.length < 2 || !LOCS) return close();
      const a = [],
        b = [];
      for (const n of LOCS) {
        const f = fold(n);
        if (f.startsWith(q)) a.push(n);
        else if (f.includes(" " + q)) b.push(n);
      }
      list = a.concat(b);
      const k0 = list.indexOf("Alvoco das Várzeas");
      if (k0 > 0) list.unshift(list.splice(k0, 1)[0]);
      list = list.slice(0, 6);
      if (!list.length || (list.length === 1 && fold(list[0]) === q)) return close();
      ul.innerHTML = list
        .map((n, k) => {
          const f = fold(n),
            s = f.startsWith(q) ? 0 : f.indexOf(" " + q) + 1;
          return (
            '<li role="option" id="' +
            id +
            "-" +
            k +
            '" aria-selected="false">' +
            esc_(n.slice(0, s)) +
            "<b>" +
            esc_(n.slice(s, s + q.length)) +
            "</b>" +
            esc_(n.slice(s + q.length)) +
            "</li>"
          );
        })
        .join("");
      ul.hidden = false;
      i.setAttribute("aria-expanded", "true");
      mark(-1);
    };
    i.addEventListener(
      "focus",
      () =>
        cpLoad().then(() => {
          if (CP && !LOCS) LOCS = [...new Set(CP.n)].sort((x, y) => x.localeCompare(y, "pt"));
          if (document.activeElement === i) run();
        }),
      { once: true },
    );
    i.addEventListener("input", (e) => {
      if (e.isTrusted !== false) run();
    });
    i.addEventListener("keydown", (e) => {
      if (ul.hidden) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        mark((at + 1) % list.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        mark(at <= 0 ? list.length - 1 : at - 1);
      } else if (e.key === "Enter" && at > -1) {
        e.preventDefault();
        pick(at);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
    ul.addEventListener("pointerdown", (e) => {
      const li = e.target.closest("li");
      if (!li) return;
      e.preventDefault();
      pick([...ul.children].indexOf(li));
    });
    i.addEventListener("blur", () => setTimeout(close, 120));
  }
  const esc_ = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  /* postal code → locality, from the public CTT table shipped with the site */
  let CP = null,
    cpP = null;
  const cpLoad = () =>
    cpP ||
    (cpP = fetch(BASE + "cp.json")
      .then((r) => r.json())
      .then((d) => (CP = d))
      .catch(() => null));
  const cpFind = (v) => {
    const m = /^(\d{4})-(\d{3})$/.exec(v);
    if (!m || !CP) return "";
    const e = CP.c[m[1]];
    if (e == null) return "";
    if (typeof e === "number") return CP.n[e];
    let r = "";
    for (let i = 0; i < e.length; i += 2) if (e[i] <= +m[2]) r = CP.n[e[i + 1]];
    return r || CP.n[e[1]];
  };
  function liveForm(form) {
    telPrefix(form);
    const ps = form.querySelector("[name=pais]"),
      nat = form.querySelector("[name=natural]"),
      loc = form.querySelector("[name=localidade]");
    if (nat) suggest(nat);
    if (loc) suggest(loc, () => !ps || ps.value === "Portugal");
    $$(".form_field", form).forEach((fl) => {
      if (fl.matches("[data-dob]")) {
        const ins = $$("input", fl);
        ins.forEach((i, k) => {
          i.addEventListener("input", () => {
            i.value = i.value.replace(/\D/g, "");
            if (i.value.length >= i.maxLength && ins[k + 1]) ins[k + 1].focus();
            if (fl.classList.contains("bad") || (k === 2 && i.value.length === 4)) dobCheck(fl);
          });
          i.addEventListener("keydown", (e) => {
            if (e.key === "Backspace" && !i.value && ins[k - 1]) ins[k - 1].focus();
          });
        });
        ins[2].addEventListener("blur", () => {
          if (ins.some((i) => i.value)) dobCheck(fl);
        });
        return;
      }
      const i = $("[data-v]", fl) || $("input,textarea,select", fl);
      if (!i || !i.dataset.v) return;
      i.addEventListener("blur", () => validate(fl, form));
      i.addEventListener("input", () => {
        if (fl.classList.contains("bad") || fl.classList.contains("ok")) validate(fl, form);
      });
      if (i.dataset.v === "cp") {
        const loc = form.querySelector("[name=localidade]"),
          hn = loc && $(".form_field-hint", loc.closest(".form_field")),
          ps = form.querySelector("[name=pais]");
        const shape = () => {
          const c = CPF[(ps || {}).value || "Portugal"];
          i.placeholder = c ? c.ex : "";
          i.inputMode = c && c.num ? "numeric" : "text";
          i.maxLength = c ? c.ex.length + (c === CPF["Estados Unidos"] ? 5 : 0) : 20;
          if (i.value.trim()) validate(fl, form);
          if (form._syncTel) form._syncTel((ps || {}).value);
        };
        if (ps) {
          ps.addEventListener("change", shape);
          shape();
        }
        i.addEventListener("focus", cpLoad, { once: true });
        i.addEventListener("input", () => {
          const p = (ps || {}).value || "Portugal",
            c = CPF[p];
          if (c) {
            const at = i.value.length === i.selectionStart;
            i.value = c.fmt(i.value);
            if (!at) return;
          }
          if (p !== "Portugal") return;
          const d = i.value.replace(/\D/g, "");
          if (d.length === 7 && loc)
            cpLoad().then(() => {
              const l = cpFind(i.value);
              if (!l) return;
              loc.value = l;
              validate(loc.closest(".form_field"), form);
              validate(fl, form);
              if (hn)
                hn.textContent = "Preenchemos a localidade pelo código postal. Se não for esta, corrige.";
              loc.dispatchEvent(new Event("input", { bubbles: true }));
            });
        });
      }
    });
  }
  function dropzone(scope) {
    const dz = $(".form_dropzone", scope);
    if (!dz) return;
    const inp = $("input", dz),
      th = $(".form_thumbs", scope);
    const show = (fs) =>
      [...fs]
        .filter((f) => f.type.startsWith("image/"))
        .slice(0, 12)
        .forEach((f, i) => {
          const fg = document.createElement("figure");
          fg.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
          th.appendChild(fg);
          gsap.fromTo(
            fg,
            { y: -30, rotation: gsap.utils.random(-18, 18), autoAlpha: 0 },
            {
              y: 0,
              rotation: gsap.utils.random(-4, 4),
              autoAlpha: 1,
              duration: 0.8,
              ease: "out",
              delay: i * 0.05,
            },
          );
        });
    ["dragenter", "dragover"].forEach((v) =>
      dz.addEventListener(v, (e) => {
        e.preventDefault();
        dz.classList.add("over");
      }),
    );
    ["dragleave", "drop"].forEach((v) =>
      dz.addEventListener(v, (e) => {
        e.preventDefault();
        dz.classList.remove("over");
      }),
    );
    dz.addEventListener("drop", (e) => show(e.dataTransfer.files));
    inp.addEventListener("change", () => show(inp.files));
  }

  /* ---------- cookies: Recusar e Aceitar, com o mesmo peso. A escolha fica em window.ALV_CONSENT; só 'aceitar' deixa entrar conteúdos de fora.
   Recusar mantém só o essencial (que não precisa de consentimento). Escolhas antigas ('essenciais') valem como recusar. ---------- */
  const CK = "alv-cookies";
  /* consentimento: "aceitar" deixa carregar conteúdos de fora (vídeo da Bunny); "recusar" não. O site em si não usa cookies de estatística nem de publicidade */
  let setConsent = (v) => {
    window.ALV_CONSENT = v;
  };
  const externos = () => window.ALV_CONSENT === "aceitar";
  function cookieBar() {
    const saved = (() => {
      try {
        return JSON.parse(ls.get(CK) || "null");
      } catch (e) {
        return null;
      }
    })();
    window.ALV_CONSENT = saved ? saved.v : null;
    const bar = ensure(".cookie_component", () =>
      document.body.appendChild(
        el(
          "div",
          "cookie_component",
          {
            role: "dialog",
            "aria-modal": "false",
            "aria-labelledby": "cookie-title",
          },
          '<p class="cookie_title" id="cookie-title">Cookies neste site</p>' +
            '<p class="cookie_text">Guardamos só o que o site precisa para funcionar, como um pedido de sócio a meio. Vídeos de fora só carregam se aceitares. Não há publicidade nem estatística. <a class="cookie_link" href="/cookies">Saber mais</a></p>' +
            '<div class="cookie_actions"><button class="cookie_button" type="button" data-ck="recusar"><span>Recusar</span></button><button class="cookie_button" type="button" data-ck="aceitar"><span>Aceitar</span></button></div>',
        ),
      ),
    );
    const show = () => {
      gsap.set(bar, { display: "block" });
      if (!RM) gsap.fromTo(bar, { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: "out" });
    };
    const hide = () => {
      if (RM) {
        gsap.set(bar, { display: "none" });
        return;
      }
      gsap.to(bar, {
        y: 16,
        autoAlpha: 0,
        duration: 0.4,
        ease: "power2.in",
        onComplete: () => {
          gsap.set(bar, { display: "none" });
        },
      });
    };
    setConsent = (v) => {
      window.ALV_CONSENT = v;
      ls.set(CK, JSON.stringify({ v, d: new Date().toISOString().slice(0, 10) }));
      document.dispatchEvent(new CustomEvent("alv:consent", { detail: v }));
    };
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ck]");
      if (!b) return;
      setConsent(b.dataset.ck);
      hide();
    });
    /* "Mudar a escolha de cookies": qualquer ligação para #cookies-escolha volta a abrir o aviso */
    document.addEventListener(
      "click",
      (e) => {
        const a = e.target.closest('a[href$="#cookies-escolha"], [data-cookies-open]');
        if (!a) return;
        e.preventDefault();
        e.stopPropagation();
        show();
        /* focus once the bar is visible, or the browser ignores it */
        gsap.delayedCall(0.05, () => $("[data-ck]", bar).focus({ preventScroll: true }));
      },
      true,
    );
    if (!saved) setTimeout(show, 10000);
  }

  /* ---------- sócio drawer (outside <main>, survives navigation) ---------- */
  const KEY = "alv-socio";
  const draft = (add) => {
    let d = {};
    try {
      d = JSON.parse(ss.get(KEY) || "{}");
    } catch (e) {}
    if (add) {
      Object.assign(d, add);
      ss.set(KEY, JSON.stringify(d));
    }
    return d;
  };
  let openDrawer = () => {};
  function drawer() {
    const dw = $(".drawer_component");
    if (!dw) return;
    const p = $(".drawer_panel", dw),
      bg = $(".drawer_backdrop", dw),
      f = $("#socio", dw),
      body = $(".drawer_body", dw);
    const steps = $$(".drawer_step", f),
      side = $$(".drawer_steps li", dw),
      bar = $(".drawer_progress i", dw),
      lab = $(".drawer_header .drawer_step-count", dw),
      back = $(".drawer_back", dw),
      next = $(".drawer_next", dw),
      done = $(".drawer_done", dw),
      foot = $(".drawer_footer", dw);
    let cur = 0,
      last = null,
      isOpen = false;
    liveForm(f);
    $$(".member-card_wrap", dw).forEach((c) => cardInit(c, true));
    const names = $$(".member-card_name", dw);
    const full = () => f.nome.value.trim().replace(/\s+/g, " ");
    const load = () => {
      const d = draft();
      Object.entries(d).forEach(([k, v]) =>
        $$(`[name="${k}"]`, f).forEach((el) => {
          if (el.type === "checkbox" || el.type === "radio") el.checked = [].concat(v).includes(el.value);
          else el.value = v;
        }),
      );
      if (f._showTel) f._showTel();
    };
    const save = () => {
      const d = {};
      new FormData(f).forEach((v, k) => {
        d[k] = v;
      });
      ss.set(KEY, JSON.stringify(d));
      return d;
    };
    const setCard = () => {
      const n = full() || "O teu nome";
      names.forEach((el) => {
        el.textContent = n;
      });
    };
    f.addEventListener("input", () => {
      save();
      setCard();
    });
    f.addEventListener("change", save);
    const esc = (s) => String(s).replace(/</g, "&lt;");
    const review = () => {
      const d = save(),
        rows = [
          ["Nome", full(), 0],
          [
            "Nascimento",
            d.dia && d.mes && d.ano ? `${d.dia.padStart(2, "0")}/${d.mes.padStart(2, "0")}/${d.ano}` : "",
            0,
          ],
          ["Natural de", d.natural, 0],
          ["Email", d.email, 1],
          ["Telemóvel", d.telemovel ? [d.indicativo, d.telemovel].filter(Boolean).join(" ") : "", 1],
          [
            "Morada",
            [d.morada, [d.cp, d.localidade].filter(Boolean).join(" "), d.pais !== "Portugal" ? d.pais : ""]
              .filter(Boolean)
              .join(", "),
            1,
          ],
        ];
      $(".drawer_review", f).innerHTML = rows
        .filter((r) => r[1] && String(r[1]).trim())
        .map(
          ([a, b, s]) =>
            `<div><dt>${a}</dt><dd>${esc(b)}</dd><button type="button" data-go="${s}">Editar</button></div>`,
        )
        .join("");
    };
    const ui = () => {
      bar.style.transform = `scaleX(${(cur + 1) / steps.length})`;
      lab.textContent = `Passo ${cur + 1} de ${steps.length}`;
      back.hidden = cur === 0;
      side.forEach((li, i) => {
        li.classList.toggle("on", i === cur);
        li.classList.toggle("ok", i < cur);
      });
      (next.querySelector(".btn-tx span") || next.firstChild).textContent =
        cur === steps.length - 1 ? "Enviar pedido" : "Continuar";
      if (cur === steps.length - 1) review();
    };
    const check = (st) => {
      let ok = true;
      $$(".form_field", st).forEach((fl) => {
        if (!validate(fl, f)) ok = false;
      });
      $$("[data-must]", st).forEach((c) => {
        const e = $(".form_group-error", c.closest(".form_required"));
        e.textContent = c.checked ? "" : "É preciso aceitar para continuar.";
        if (!c.checked) ok = false;
      });
      if (!ok) {
        const b = $(".bad input", st) || $$("[data-must]", st).find((c) => !c.checked);
        if (b) {
          b.focus({ preventScroll: true });
          (b.closest(".form_field, .form_required") || b).scrollIntoView({
            block: "center",
            behavior: RM ? "auto" : "smooth",
          });
        }
      }
      return ok;
    };
    const step = (i) => {
      if (i === cur) return;
      const a = steps[cur],
        b = steps[i],
        dir = i > cur ? 1 : -1;
      const sw = () => {
        a.classList.remove("on");
        b.classList.add("on");
        cur = i;
        ui();
        body.scrollTop = 0;
        if (!RM)
          gsap.fromTo(
            b,
            { autoAlpha: 0, x: 36 * dir },
            {
              autoAlpha: 1,
              x: 0,
              duration: 0.6,
              ease: "out",
              clearProps: "transform",
            },
          );
        $("h2", b).focus({ preventScroll: true });
      };
      RM
        ? sw()
        : gsap.to(a, {
            autoAlpha: 0,
            x: -36 * dir,
            duration: 0.28,
            ease: "power2.in",
            onComplete: sw,
          });
    };
    f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-go]");
      if (b) step(+b.dataset.go);
    });
    // n is the member number the endpoint assigned. Without an endpoint (prototype) the number follows by email.
    const finish = (d, n, rep) => {
      f.hidden = true;
      foot.hidden = true;
      done.hidden = false;
      $(".drawer_progress", dw).hidden = true;
      lab.textContent = "Pedido enviado";
      side.forEach((li) => {
        li.classList.remove("on");
        li.classList.add("ok");
      });
      $(".drawer_done-name", done).textContent = d.nome.trim().split(/\s+/)[0];
      $(".drawer_done-mail", done).textContent = d.email || "";
      body.scrollTop = 0;
      if (n) {
        const c = $(".drawer_done-card .member-card_number-value", done);
        if (c) {
          c.textContent = String(n).padStart(4, "0");
          $$(".drawer_done-card .is-pending", done).forEach((x) => x.classList.remove("is-pending"));
          c.classList.remove("is-pending");
        }
        $(".drawer_done-text", done).textContent = "És o sócio n.º " + n + ". O número é teu e não muda.";
      }
      // the same email twice keeps its number: no new record, no new email
      if (rep) {
        $(".drawer_done-text", done).textContent =
          "Este email já tinha um pedido. O teu número continua a ser o " +
          n +
          " e não enviámos nada de novo.";
        $$("ol", done).forEach((x) => {
          x.hidden = true;
        });
      }
      ss.del(KEY);
      if (!RM)
        gsap.from($$(".drawer_done>*", dw), {
          y: 24,
          autoAlpha: 0,
          stagger: 0.08,
          duration: 0.9,
          ease: "out",
        });
      $("h2", done).focus({ preventScroll: true });
    };
    next.addEventListener("click", () => {
      if (!check(steps[cur])) return;
      if (cur < steps.length - 1) return step(cur + 1);
      const d = save(),
        url = window.ALV_ENDPOINT;
      if (!url) return finish(d);
      const keep = next.innerHTML;
      next.disabled = true;
      next.textContent = "A registar";
      // text/plain keeps this a simple request: the Apps Script web app cannot answer a CORS preflight
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(
          ((o) => {
            if (o.telemovel) o.telemovel = [o.indicativo, o.telemovel].filter(Boolean).join(" ");
            delete o.indicativo;
            return o;
          })(Object.assign({ tipo: "socio" }, Object.fromEntries(new FormData(f)))),
        ),
      })
        .then((r) => r.json())
        .then((r) => {
          if (!r.ok) throw new Error(r.erro || "");
          finish(d, r.numero, r.repetido);
        })
        .catch((er) => {
          lab.textContent = er.message || "Não foi possível registar. Tenta de novo.";
        })
        .finally(() => {
          next.disabled = false;
          next.innerHTML = keep;
        });
    });
    back.addEventListener("click", () => cur > 0 && step(cur - 1));
    f.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && !/checkbox|radio/.test(e.target.type)) {
        e.preventDefault();
        next.click();
      }
    });
    f.addEventListener("submit", (e) => e.preventDefault());
    openDrawer = () => {
      if (isOpen) return;
      isOpen = true;
      last = document.activeElement;
      load();
      setCard();
      ui();
      dw.classList.add("open");
      dw.setAttribute("aria-hidden", "false");
      document.body.classList.add("lock");
      stop();
      if (!RM) {
        gsap.to(bg, { autoAlpha: 1, duration: 0.6, ease: "out" });
        gsap.fromTo(p, { x: 0, xPercent: 102 }, { xPercent: 0, duration: 0.85, ease: "io" });
        gsap.from($$(".drawer_step.on > *, .drawer_side > *", dw), {
          x: 40,
          autoAlpha: 0,
          stagger: 0.045,
          duration: 0.8,
          ease: "out",
          delay: 0.35,
          clearProps: "transform,opacity,visibility",
        });
      } else bg.style.opacity = 1;
      if (FINE)
        setTimeout(
          () =>
            (f.hidden ? $(".button-close", dw) : $("input", steps[cur]) || $(".button-close", dw)).focus({
              preventScroll: true,
            }),
          500,
        );
    };
    const close = () => {
      if (!isOpen) return;
      isOpen = false;
      const end = () => {
        dw.classList.remove("open");
        dw.setAttribute("aria-hidden", "true");
        document.body.classList.remove("lock");
        start();
        gsap.set(p, { clearProps: "transform" });
        last && last.focus && last.focus({ preventScroll: true });
      };
      if (!RM) {
        gsap.to(bg, { autoAlpha: 0, duration: 0.5 });
        gsap.to(p, {
          xPercent: 102,
          duration: 0.65,
          ease: "io",
          onComplete: end,
        });
      } else {
        bg.style.opacity = 0;
        end();
      }
    };
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-socio]");
      if (t) {
        e.preventDefault();
        openDrawer();
      }
    });
    $(".button-close", dw).addEventListener("click", close);
    bg.addEventListener("click", close);
    dw.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const fs = $$(
          'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])',
          p,
        ).filter((x) => x.offsetParent !== null);
        const a = fs[0],
          z = fs[fs.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    });
  }
  function join(m) {
    $$(".section_join", m).forEach((j) => {
      const f = $(".join_form", j),
        inp = $("input", f),
        nm = $(".member-card_name", j);
      cardInit($(".member-card_wrap", j));
      const d = draft();
      if (d.nome) {
        inp.value = [d.nome, d.apelido].filter(Boolean).join(" ");
        nm.textContent = inp.value;
      }
      on(inp, "input", () => {
        nm.textContent = inp.value.trim() || "O teu nome";
      });
      on(f, "submit", (e) => {
        e.preventDefault();
        const v = inp.value.trim().split(/\s+/).filter(Boolean);
        if (v.length) draft({ nome: v.join(" "), apelido: "" });
        openDrawer();
      });
    });
  }

  /* ================= DIREÇÃO ATUAL =================
   Régua de meses (home e agenda) e a subida real ao Colcurinho.
   Ativa-se com ?proposta e desliga-se com ?atual. Sem a flag,
   nada disto corre. */
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const evDay = (m, txt, dia) => {
    if (+dia) return +dia;
    const dm = /(\d{1,2}) de/.exec(txt);
    return dm ? +dm[1] : / ou /.test(txt) ? DIM[m - 1] : 15;
  };
  function yearRuler(m) {
    /* o ano como lista: mês, encontro, data. O próximo fica aceso, com os dias que faltam.
       As linhas são a lista do CMS; aqui só se ordenam e se escrevem o mês e a data */
    const list = $(".home-year_rows", m);
    if (!list) return;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const evs = $$(".home-year_row", list)
      .map((r) => {
        const mEl = $(".home-year_row-month", r),
          date = mEl.textContent.trim(),
          mo = +r.dataset.mes;
        return {
          r,
          mEl,
          dEl: $(".home-year_row-date", r),
          mo,
          d: evDay(mo, date),
          date,
        };
      })
      .sort((a, b) => a.mo - b.mo || a.d - b.d);
    if (!evs.length) return;
    const dateOf = (e) => {
      const t = new Date(now.getFullYear(), e.mo - 1, e.d);
      if (t < now) t.setFullYear(t.getFullYear() + 1);
      return t;
    };
    let nx = 0;
    evs.forEach((e, k) => {
      if (dateOf(e) < dateOf(evs[nx])) nx = k;
    });
    const left = Math.round((dateOf(evs[nx]) - now) / 864e5);
    evs.forEach((e, k) => {
      const dia = /\d/.test(e.date);
      list.appendChild(e.r);
      e.r.classList.toggle("is-next", k === nx);
      e.mEl.textContent = dia ? MESF[e.mo - 1] : e.date.toLowerCase();
      e.dEl.textContent =
        k === nx
          ? left === 0
            ? "Hoje"
            : left === 1
              ? "Amanhã"
              : "Daqui a " + left + " dias"
          : dia
            ? e.date
            : "";
    });
    if (!RM) {
      const rows = evs.map((e) => e.r);
      gsap.set(rows, { autoAlpha: 0, y: 24 });
      when(
        list,
        () =>
          gsap.to(rows, {
            autoAlpha: 1,
            y: 0,
            duration: 0.9,
            ease: "out",
            stagger: 0.05,
            clearProps: "all",
          }),
        "top 85%",
      );
    }
  }

  /* ---------- proposta: passagem entre páginas, a lanterna abre a página nova ---------- */
  let ptX = 0.5,
    ptY = 0.5;
  addEventListener(
    "pointerdown",
    (e) => {
      ptX = e.clientX / innerWidth;
      ptY = e.clientY / innerHeight;
    },
    { passive: true, capture: true },
  );
  function propCover(name) {
    return new Promise((res) => {
      pn.textContent = name;
      pt.classList.add("on");
      stop();
      const at = (ptX * 100).toFixed(1) + "% " + (ptY * 100).toFixed(1) + "%";
      gsap.set(pa, { yPercent: 101 });
      gsap.set(pb, {
        yPercent: 0,
        "--r": "-200px",
        "--at": at,
        clipPath: "circle(0% at " + at + ")",
      });
      pb.classList.add("is-lamp");
      gsap
        .timeline({ onComplete: res })
        .to(
          pb,
          {
            clipPath: "circle(150% at " + at + ")",
            duration: 0.75,
            ease: "io",
          },
          0,
        )
        .fromTo(pc, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "out" }, 0.3);
    });
  }
  function propUncover() {
    return new Promise((res) => {
      const end = () => {
        pt.classList.remove("on");
        pb.classList.remove("is-lamp");
        gsap.set(pb, { yPercent: 101, clearProps: "clipPath,--r" });
        start();
        res();
      };
      gsap.set(pa, { yPercent: 101 });
      gsap.set(pb, {
        yPercent: 0,
        clipPath: "none",
        "--r": "-200px",
        "--at": "50% 58%",
      });
      pb.classList.add("is-lamp");
      gsap
        .timeline({ onComplete: end })
        .to(pc, { autoAlpha: 0, y: -20, duration: 0.3, ease: "power2.in" }, 0)
        .to(
          pb,
          {
            "--r": Math.hypot(innerWidth, innerHeight) + "px",
            duration: 1.05,
            ease: "power3.in",
          },
          0.12,
        )
        .add(openGate, 0.45);
    });
  }

  /* ---------- proposta: o menu é o mapa da serra ---------- */
  function propMenu() {
    const m = $(".menu_component");
    if (!m) return;
    m.classList.add("is-map");
    const box =
      $(".menu-map_component", m) ||
      m.insertBefore(
        el(
          "div",
          "menu-map_component",
          { "aria-hidden": "true" },
          '<canvas class="menu-map_canvas"></canvas><p class="menu-map_caption"></p>',
        ),
        m.firstChild,
      );
    const cv = $("canvas", box),
      cap = $(".menu-map_caption", box);
    const links = $$(".menu_link", m).filter((a) => a.getAttribute("href"));
    const SPOT = {
      "/": 0,
      "/sobre": 0.2,
      "/rostos": 0.4,
      "/arquivo": 0.49,
      "/agenda": 0.58,
      "/contactos": 0.76,
      "/caminhada": 1,
    };
    let D = null,
      Z,
      N,
      trk,
      L,
      cont = null,
      W = 0,
      H = 0,
      dpr = 1,
      fit,
      act = -1,
      lit = 0,
      rev = 0,
      raf = 0,
      open = false,
      t0 = 0;
    const spots = links.map((a) => SPOT[a.getAttribute("href")] ?? 0.5);
    const ptAt = (f) => {
      const d = f * L;
      let i = 1;
      while (i < trk.length - 1 && trk[i][3] < d) i++;
      const a = trk[i - 1],
        b = trk[i],
        k = b[3] > a[3] ? (d - a[3]) / (b[3] - a[3]) : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    };
    const label = (i) => {
      const f = spots[i],
        p = ptAt(f);
      return f === 0
        ? "Ponte de Alvoco, " + Math.round(p[2]) + " m"
        : f === 1
          ? "Colcurinho, " + Math.round(p[2]) + " m"
          : Math.round(p[2]) +
            " m, ao km " +
            ((f * L) / 1000).toLocaleString("pt-PT", {
              maximumFractionDigits: 1,
            });
    };
    const xy = (u, v) => [fit.x + u * fit.w, fit.y + v * fit.h];
    /* curvas de nível (marching squares), de 20 em 20 m, mais fortes de 100 em 100 */
    function build() {
      const r = box.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.round(r.width * dpr);
      H = Math.round(r.height * dpr);
      if (!W || !H) return false;
      cv.width = W;
      cv.height = H;
      let bx = 1,
        by = 1,
        ex = 0,
        ey = 0;
      trk.forEach((p) => {
        bx = Math.min(bx, p[0]);
        by = Math.min(by, p[1]);
        ex = Math.max(ex, p[0]);
        ey = Math.max(ey, p[1]);
      });
      const k = Math.min((W * 0.72) / ((ex - bx) * D.w), (H * 0.74) / ((ey - by) * D.h)),
        fw = D.w * k,
        fh = D.h * k;
      fit = {
        x: W / 2 - ((bx + ex) / 2) * fw,
        y: H / 2 - ((by + ey) / 2) * fh,
        w: fw,
        h: fh,
      };
      cont = document.createElement("canvas");
      cont.width = W;
      cont.height = H;
      const c = cont.getContext("2d");
      const minor = new Path2D(),
        major = new Path2D(),
        s = 1 / (N - 1);
      for (let lv = 240; lv < 1240; lv += 20) {
        const P = lv % 100 === 0 ? major : minor;
        for (let j = 0; j < N - 1; j++)
          for (let i = 0; i < N - 1; i++) {
            const a = Z[j * N + i],
              b = Z[j * N + i + 1],
              cc = Z[(j + 1) * N + i + 1],
              d = Z[(j + 1) * N + i];
            const k = (a > lv) | ((b > lv) << 1) | ((cc > lv) << 2) | ((d > lv) << 3);
            if (k === 0 || k === 15) continue;
            const e = [
              [i + (lv - a) / (b - a), j],
              [i + 1, j + (lv - b) / (cc - b)],
              [i + (lv - d) / (cc - d), j + 1],
              [i, j + (lv - a) / (d - a)],
            ];
            const seg = {
              1: [3, 0],
              2: [0, 1],
              3: [3, 1],
              4: [1, 2],
              5: [3, 2, 1, 0],
              6: [0, 2],
              7: [3, 2],
              8: [2, 3],
              9: [2, 0],
              10: [0, 3, 2, 1],
              11: [2, 1],
              12: [1, 3],
              13: [1, 0],
              14: [0, 3],
            }[k];
            for (let q = 0; q < seg.length; q += 2) {
              const p1 = xy(e[seg[q]][0] * s, e[seg[q]][1] * s),
                p2 = xy(e[seg[q + 1]][0] * s, e[seg[q + 1]][1] * s);
              P.moveTo(p1[0], p1[1]);
              P.lineTo(p2[0], p2[1]);
            }
          }
      }
      c.lineCap = "round";
      c.strokeStyle = "rgba(207,217,203,.16)";
      c.lineWidth = dpr * 0.8;
      c.stroke(minor);
      c.strokeStyle = "rgba(207,217,203,.34)";
      c.lineWidth = dpr * 1.2;
      c.stroke(major);
      /* a luz não chega às margens: o mapa apaga-se para fora do caminho */
      const cx = xy((bx + ex) / 2, (by + ey) / 2),
        rad = Math.max((ex - bx) * fit.w, (ey - by) * fit.h) * 0.7 + 60 * dpr;
      const vg = c.createRadialGradient(cx[0], cx[1], rad * 0.35, cx[0], cx[1], rad * 1.25);
      vg.addColorStop(0, "#000");
      vg.addColorStop(1, "rgba(0,0,0,0)");
      c.globalCompositeOperation = "destination-in";
      c.fillStyle = vg;
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "source-over";
      return true;
    }
    function draw() {
      const now = performance.now(),
        c = cv.getContext("2d"),
        tgt = act < 0 ? 0 : spots[act];
      lit += (tgt - lit) * (RM ? 1 : 0.09);
      rev = RM ? 1 : Math.max(0, Math.min(1, (now - t0) / 1500));
      c.clearRect(0, 0, W, H);
      const o = xy(trk[0][0], trk[0][1]),
        R = Math.hypot(W, H) * (1 - Math.pow(1 - rev, 3));
      if (R < 2) {
        raf = open ? requestAnimationFrame(draw) : 0;
        return;
      }
      c.save();
      c.drawImage(cont, 0, 0);
      c.globalCompositeOperation = "destination-in";
      const g = c.createRadialGradient(o[0], o[1], 0, o[0], o[1], R + 1);
      g.addColorStop(0, "#000");
      g.addColorStop(Math.max(0, 1 - (160 * dpr) / (R + 1)), "#000");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
      /* o caminho: apagado, e aceso até à lanterna escolhida */
      const path = (to) => {
        c.beginPath();
        const d = to * L;
        for (let i = 0; i < trk.length; i++) {
          const p = trk[i];
          if (p[3] > d) {
            const q = ptAt(to),
              z = xy(q[0], q[1]);
            c.lineTo(z[0], z[1]);
            break;
          }
          const z = xy(p[0], p[1]);
          i ? c.lineTo(z[0], z[1]) : c.moveTo(z[0], z[1]);
        }
      };
      c.lineJoin = c.lineCap = "round";
      c.globalAlpha = rev;
      path(1);
      c.strokeStyle = "rgba(246,248,243,.28)";
      c.lineWidth = 1.4 * dpr;
      c.setLineDash([2 * dpr, 5 * dpr]);
      c.stroke();
      c.setLineDash([]);
      if (lit > 0.002) {
        path(lit);
        c.strokeStyle = "#ffe2a6";
        c.lineWidth = 2.4 * dpr;
        c.shadowColor = "rgba(255,226,166,.8)";
        c.shadowBlur = 14 * dpr;
        c.stroke();
        c.shadowBlur = 0;
      }
      spots.forEach((f, i) => {
        const p = ptAt(f),
          z = xy(p[0], p[1]),
          on = i === act,
          near = f <= lit + 0.001;
        const pulse = on && !RM ? 1 + Math.sin(now / 380) * 0.12 : 1,
          rr = (on ? 9 : 4.5) * dpr * pulse;
        const gl = c.createRadialGradient(z[0], z[1], 0, z[0], z[1], rr * 6);
        gl.addColorStop(
          0,
          on ? "rgba(255,226,166,.55)" : near ? "rgba(255,226,166,.22)" : "rgba(207,217,203,.12)",
        );
        gl.addColorStop(1, "rgba(255,226,166,0)");
        c.fillStyle = gl;
        c.beginPath();
        c.arc(z[0], z[1], rr * 6, 0, 7);
        c.fill();
        c.fillStyle = on || near ? "#ffe2a6" : "rgba(246,248,243,.55)";
        c.beginPath();
        c.arc(z[0], z[1], rr, 0, 7);
        c.fill();
      });
      c.globalAlpha = 1;
      if (act >= 0) {
        const p = ptAt(spots[act]),
          z = xy(p[0], p[1]);
        cap.style.transform = "translate(" + (z[0] / dpr + 18) + "px," + (z[1] / dpr - 10) + "px)";
      }
      if (open && (Math.abs(tgt - lit) > 0.0005 || rev < 1 || (act >= 0 && !RM)))
        raf = requestAnimationFrame(draw);
      else raf = 0;
    }
    const kick = () => {
      if (!raf && open && cont) raf = requestAnimationFrame(draw);
    };
    const pick = (i) => {
      act = i;
      links.forEach((a, j) => a.classList.toggle("is-lit", j === i));
      cap.textContent = i >= 0 ? label(i) : "";
      cap.classList.toggle("is-on", i >= 0);
      kick();
    };
    const current = () => {
      const f = fileOf(location);
      const cur = "/" + ({ rosto: "rostos" }[f] ?? f);
      return links.findIndex((a) => a.getAttribute("href") === cur);
    };
    links.forEach((a, i) => {
      a.addEventListener("pointerenter", () => pick(i));
      a.addEventListener("focus", () => pick(i));
    });
    $(".menu_list", m).addEventListener("pointerleave", () => pick(current()));
    const load = () =>
      D
        ? Promise.resolve()
        : fetch(BASE + "alvoco-terreno.json")
            .then((r) => r.json())
            .then((j) => {
              D = j;
              N = j.n;
              trk = j.trk;
              L = trk[trk.length - 1][3];
              const bin = atob(j.z);
              Z = new Uint16Array(N * N);
              for (let i = 0; i < N * N; i++) Z[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
            });
    $(".nav_burger").addEventListener("pointerenter", () => load().catch(() => {}), { once: true });
    $(".nav_burger").addEventListener("click", () => {
      open = true;
      lit = 0;
      t0 = performance.now() + 250;
      load()
        .then(() => {
          if (!open) return;
          if (
            !cont ||
            cv.width !== Math.round(box.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2))
          )
            if (!build()) return;
          pick(current());
          kick();
        })
        .catch(() => box.remove());
    });
    const close = () => {
      open = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    $(".button-close", m).addEventListener("click", close);
    m.addEventListener("click", (e) => {
      if (e.target.closest("a,[data-socio]")) close();
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    addEventListener("resize", () => {
      if (D) {
        cont = null;
        if (open && build()) kick();
      }
    });
  }

  /* ---------- proposta: em memória, uma viagem pelo céu até à estrela da Graça ---------- */
  function gracaProp(m) {
    /* o céu, os textos e a altura vêm do Webflow: aqui só se desenha e se anima */
    const s = $(".section_memory-sky", m);
    if (!s) return;
    const cv = $(".memory-sky_canvas", s),
      inn = $(".memory-sky_intro", s),
      bs = $$(".memory-sky_beat", s),
      ctx = cv.getContext("2d");
    if (RM) {
      s.classList.add("is-rm");
      s.style.height = "auto";
    }
    /* o céu: estrelas em profundidade; a câmara avança na direção dela */
    const NS = 1500,
      st = Array.from({ length: NS }, () => ({
        x: (Math.random() * 2 - 1) * 3.2,
        y: (Math.random() * 2 - 1) * 2.2,
        z: 0.02 + Math.random() * 1.1,
        r: 0.4 + Math.random() * 1.1,
        ph: Math.random() * 6.3,
        sp: 0.4 + Math.random() * 1.2,
      }));
    let W = 0,
      H = 0,
      dpr = 1,
      p = 0,
      pe = 0,
      raf = 0,
      vis = false,
      mx = 0,
      my = 0,
      tmx = 0,
      tmy = 0;
    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = cv.clientWidth * dpr;
      H = cv.clientHeight * dpr;
      cv.width = W;
      cv.height = H;
    };
    const frame = () => {
      const now = performance.now() / 1000;
      pe += (p - pe) * (RM ? 1 : 0.08);
      mx += (tmx - mx) * 0.05;
      my += (tmy - my) * 0.05;
      const cz = pe * 0.955,
        f = Math.min(W, H) * 0.42,
        cx = W / 2 - mx * 30 * dpr,
        cy = H * (W < H ? 0.34 : 0.38) - my * 20 * dpr;
      ctx.clearRect(0, 0, W, H);
      const dim = 1 - Math.min(1, Math.max(0, (pe - 0.55) / 0.4)) * 0.65;
      ctx.fillStyle = "#f4f1e4";
      for (const s_ of st) {
        const dz = s_.z - cz;
        if (dz <= 0.015) continue;
        const k = f / dz,
          X = cx + s_.x * k - ((mx * 12 * dpr) / dz) * 0.05,
          Y = cy + s_.y * k;
        if (X < -10 || X > W + 10 || Y < -10 || Y > H + 10) continue;
        const tw = 0.55 + 0.45 * Math.sin(now * s_.sp + s_.ph),
          a = Math.min(1, 0.1 / dz + 0.3) * tw * dim * Math.min(1, dz * 8);
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(X, Y, Math.min(3.2, s_.r * (0.6 + 0.08 / dz)) * dpr, 0, 6.283);
        ctx.fill();
      }
      /* a estrela dela */
      const dz = 1.0 - cz,
        R = Math.min(Math.min(W, H) * 0.085, (3 + 0.9 / (dz * dz)) * dpr),
        pul = 1 + Math.sin(now * 1.3) * 0.06;
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 9 * pul);
      g.addColorStop(0, "rgba(255,243,214,.95)");
      g.addColorStop(0.08, "rgba(255,226,166,.55)");
      g.addColorStop(0.35, "rgba(255,226,166,.12)");
      g.addColorStop(1, "rgba(255,226,166,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 9 * pul, 0, 6.283);
      ctx.fill();
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.8);
      cg.addColorStop(0, "rgba(255,250,236,1)");
      cg.addColorStop(0.45, "rgba(255,243,214,.85)");
      cg.addColorStop(1, "rgba(255,226,166,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.8, 0, 6.283);
      ctx.fill();
      raf = vis && !RM ? requestAnimationFrame(frame) : 0;
    };
    const show = (el, a) => {
      el.style.opacity = a;
      el.style.visibility = a > 0.01 ? "visible" : "hidden";
    };
    const n = bs.length;
    const upd = (q) => {
      p = q;
      show(inn, 1 - Math.min(1, q / 0.06));
      bs.forEach((b, i) => {
        const c = 0.14 + i * (0.76 / Math.max(1, n - 1)),
          w = 0.5 / n,
          d = (q - c) / w;
        show(b, Math.max(0, Math.min(1, 1.6 - Math.abs(d) * 1.6)));
        b.style.transform = "translateY(" + (-d * 40).toFixed(1) + "px)";
      });
      if (!raf && vis) raf = requestAnimationFrame(frame);
    };
    size();
    on(window, "resize", () => {
      size();
      if (!raf) frame();
    });
    if (FINE && !RM)
      on(
        window,
        "pointermove",
        (e) => {
          tmx = e.clientX / innerWidth - 0.5;
          tmy = e.clientY / innerHeight - 0.5;
        },
        { passive: true },
      );
    const io = new IntersectionObserver(([e]) => {
      vis = e.isIntersecting;
      if (vis && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(cv);
    cleanups.push(() => {
      io.disconnect();
      cancelAnimationFrame(raf);
      raf = 0;
      vis = false;
    });
    if (RM) {
      bs.forEach((b) => show(b, 1));
      p = 0.5;
      frame();
      return;
    }
    ScrollTrigger.create({
      trigger: s,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (x) => upd(x.progress),
      onRefresh: (x) => upd(x.progress),
    });
    upd(0);
    frame();
    gsap.set($$(".memory-sky_intro>*", s), { autoAlpha: 0, y: 26 });
    gate.then(() =>
      gsap.to($$(".memory-sky_intro>*", s), {
        autoAlpha: 1,
        y: 0,
        duration: 1.4,
        ease: "expo.out",
        stagger: 0.12,
        delay: 0.5,
      }),
    );
  }

  /* ---------- proposta: o retrato sai da grelha e torna-se a página da pessoa ---------- */
  let fx = null;
  document.addEventListener(
    "click",
    (e) => {
      fx = null;
      if (RM) return;
      const a =
        e.target.closest &&
        e.target.closest(".rostos-library_card, .home-rostos_card, .rosto-next_component, .home-index_link");
      if (!a) return;
      const im =
        a.matches(".home-index_link, .rostos-library_card") &&
        fol &&
        getComputedStyle(fol).visibility !== "hidden" &&
        fol.lastElementChild
          ? fol.lastElementChild
          : $("img", a);
      if (!im) return;
      const r = im.getBoundingClientRect();
      if (r.width < 40 || r.bottom < 0 || r.top > innerHeight) return;
      fx = {
        src: im.currentSrc || im.src,
        r,
        rad: getComputedStyle(im.closest('[class*="image"]') || im).borderRadius,
      };
    },
    true,
  );
  function fxCover() {
    return new Promise((res) => {
      const f = fx,
        c = document.createElement("div");
      c.className = "transition_portrait";
      c.innerHTML = '<img alt="" src="' + f.src + '">';
      Object.assign(c.style, {
        left: f.r.left + "px",
        top: f.r.top + "px",
        width: f.r.width + "px",
        height: f.r.height + "px",
        borderRadius: f.rad,
      });
      document.body.appendChild(c);
      f.el = c;
      pn.textContent = "";
      pt.classList.add("on");
      stop();
      gsap.set(pa, { yPercent: 101 });
      gsap.set(pc, { autoAlpha: 0 });
      gsap.set(pb, { yPercent: 0, clipPath: "none", autoAlpha: 0 });
      pb.classList.add("is-fx");
      gsap
        .timeline({ onComplete: res })
        .to(pb, { autoAlpha: 1, duration: 0.5, ease: "power2.out" }, 0)
        .to(c, { scale: 1.06, duration: 0.5, ease: "power3.out" }, 0);
    });
  }
  function fxUncover() {
    return new Promise((res) => {
      const c = fx.el,
        t = $(".rosto_image-wrap") || $("main img");
      fx = null;
      const end = () => {
        pt.classList.remove("on");
        pb.classList.remove("is-fx");
        gsap.set(pb, { yPercent: 101, autoAlpha: 1 });
        gsap.set(pc, { autoAlpha: 1 });
        c.remove();
        start();
        res();
      };
      if (!t) {
        gsap.to(c, { autoAlpha: 0, duration: 0.3 });
        gsap.to(pb, { autoAlpha: 0, duration: 0.5, onComplete: end });
        openGate();
        return;
      }
      /* só transform e clip-path: a moldura já tem o tamanho final e é encolhida até ao retrato de partida.
     Animar left/top/width/height obrigava o browser a refazer o recorte da imagem a cada frame e, no telemóvel, a imagem tremia. */
      const r = t.getBoundingClientRect(),
        cr = c.getBoundingClientRect(),
        rad = parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0,
        r0 = parseFloat(c.style.borderRadius) || rad;
      const k = Math.max(cr.width / r.width, cr.height / r.height),
        ix = (r.width - cr.width / k) / 2,
        iy = (r.height - cr.height / k) / 2;
      const tm = t.querySelector("img");
      if (tm && tm.complete && tm.naturalWidth) {
        const ci = $("img", c);
        ci.src = tm.currentSrc || tm.src;
      }
      gsap.set(c, {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        borderRadius: 0,
        scale: k,
        x: cr.left + cr.width / 2 - (r.left + r.width / 2),
        y: cr.top + cr.height / 2 - (r.top + r.height / 2),
        force3D: true,
        clipPath: "inset(" + iy + "px " + ix + "px " + iy + "px " + ix + "px round " + r0 / k + "px)",
      });
      gsap
        .timeline({ onComplete: end })
        .to(
          c,
          {
            x: 0,
            y: 0,
            scale: 1,
            clipPath: "inset(0px 0px 0px 0px round " + rad + "px)",
            duration: 0.9,
            ease: "io",
          },
          0,
        )
        .to(pb, { autoAlpha: 0, duration: 0.5, ease: "power2.inOut" }, 0.4)
        .add(openGate, 0.45);
    });
  }
  /* ---------- retrato e legenda, como na parede de um museu: a estrutura e o campo em-memoria vêm do Webflow ---------- */
  function rostoFrame(m, ld) {
    const top = $(".rosto-hero_component", m),
      foto = $(".rosto_fact-foto", m);
    /* a série é do Emanuel Bento e isso já se diz no fim da página: só se nomeia quem fotografou quando é outra pessoa */
    if (foto) {
      const t = foto.textContent.trim();
      if (!t || /Emanuel Bento/i.test(t)) foto.closest(".rosto_fact")?.remove();
      else $("div", foto).textContent = t.replace(/^Fotografia de\s+/i, "");
    }
    /* o texto de abertura lê-se calmo: entra inteiro, sem palavra a palavra */
    if (ld) ld.dataset.r = "fade";
    const im = top && $(".rosto_image-wrap img", top);
    /* quem chega pelo retrato já teve a entrada (a moldura que cresce): sem zoom por cima, senão a imagem salta no fim */
    if (!RM && im) {
      if (!(fx && fx.el)) gsap.fromTo(im, { scale: 1.08 }, { scale: 1, duration: 1.8, ease: "out" });
      gsap.to(im, {
        yPercent: 10,
        ease: "none",
        scrollTrigger: { trigger: top, start: "top top", end: "bottom top", scrub: true },
      });
    }
  }

  /* ---------- proposta: o ano em volta, como um relógio ---------- */
  const MESF = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  /* calendário nativo: o mês de hoje e o próximo encontro acendem-se aqui */
  function calMark(cal) {
    const mes = new Date().getMonth();
    $$(".cal_month", cal).forEach((s, i) => {
      const head = $(".cal_head", s),
        nx = s.classList.contains("is-next");
      s.style.setProperty("--i", i);
      if (nx) head.insertAdjacentHTML("beforeend", '<span class="cal_tag">A seguir</span>');
      if (i === mes) {
        s.classList.add("is-now");
        if (!nx) head.insertAdjacentHTML("beforeend", '<span class="cal_now">Este mês</span>');
      }
    });
    if (!RM) when(cal, () => cal.classList.add("is-in"), "top 80%");
    else cal.classList.add("is-in");
  }
  function sobreProp(m) {
    const cal = $(".cal_component", m);
    if (cal) calMark(cal);
  }
  function caminhadaProp(m) {
    const it = $(".section_walk-intro", m),
      box = it && $(".walk-timer_component", it);
    if (!box) return;
    /* a contagem e a nota vêm do Webflow: o ano lê-se da nota, aqui só correm os números */
    const y = (box.textContent.match(/15 de agosto de (\d{4})/) || [])[1];
    if (!y) return;
    const t = new Date(+y, 7, 15, 1, 30);
    const bs = $$("b", box),
      tick = () => {
        let s = Math.max(0, Math.floor((t - new Date()) / 1000));
        const v = [
          Math.floor(s / 86400),
          Math.floor((s % 86400) / 3600),
          Math.floor((s % 3600) / 60),
          s % 60,
        ];
        v.forEach((x, i) => {
          const tt = i ? String(x).padStart(2, "0") : String(x);
          if (bs[i].textContent !== tt) bs[i].textContent = tt;
        });
      };
    tick();
    const iv = setInterval(tick, 1000);
    cleanups.push(() => clearInterval(iv));
    if (!RM) {
      gsap.set(box, { autoAlpha: 0, y: 24 });
      gate.then(() =>
        gsap.to(box, {
          autoAlpha: 1,
          y: 0,
          duration: 1.2,
          ease: "expo.out",
          delay: 0.6,
        }),
      );
    }
  }
  const tx1 = (el, s) => {
    const e = $(s, el);
    return e ? e.textContent.trim() : "";
  };

  /* ---------- proposta: sobre, capítulos sem sobreposição ---------- */
  function sobreChapters(m) {
    const sec = $(".section_about-chapters", m),
      chs = sec ? $$(".chapter_component", sec) : [];
    if (!sec || chs.length < 2) return;
    /* a cor muda sozinha de capítulo para capítulo: a secção toma a cor do capítulo que se lê, sem cortes */
    const lum = (c) => {
      const v = (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
      return (v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114) / 255;
    };
    /* à noite: do 15.08 (noite fechada) a 2026 (o nascer do sol); 2025, o ano do fogo, fica em brasa */
    const NOITE = ["#0c1510", "#111d16", "#1b2a1f", "#2e4632", "#1d120c", "#e9ece4"];
    const cols = chs.map((c, i) => {
      if (NOITE[i]) return { bg: NOITE[i], fg: i === NOITE.length - 1 ? "rgb(27, 42, 31)" : "rgb(246, 248, 243)" };
      const cs = getComputedStyle(c);
      return { bg: cs.backgroundColor, fg: cs.color };
    });
    let tc = -1;
    const tint = (i) => {
      if (i === tc) return;
      tc = i;
      sec.style.backgroundColor = cols[i].bg;
      sec.style.color = cols[i].fg;
      sec.classList.toggle("is-dark", lum(cols[i].fg) > 0.5);
      /* o logo e a barra seguem a cor do capítulo: texto claro pede "claro" (logo branco) */
      if (lum(cols[i].fg) > 0.5) sec.dataset.tema = "claro";
      else if (tema0 === undefined) delete sec.dataset.tema;
      else sec.dataset.tema = tema0;
    };
    const tema0 = sec.dataset.tema;
    /* cada capítulo trazia o seu data-tema do Designer (os claros com ""): dentro da secção pintada mandava
       esse, e o logo ficava verde no escuro. Enquanto a secção pinta, só ela diz o tema. */
    const inner = $$("[data-tema]", sec),
      chTema = inner.map((c) => c.getAttribute("data-tema"));
    inner.forEach((c) => c.removeAttribute("data-tema"));
    sec.classList.add("is-tint");
    tint(0);
    const tsts = chs.map((c, i) =>
      ScrollTrigger.create({
        trigger: c,
        start: "top 55%",
        end: "bottom 55%",
        onToggle: (st) => {
          if (st.isActive) tint(i);
        },
      }),
    );
    cleanups.push(() => {
      tsts.forEach((t) => t.kill());
      sec.classList.remove("is-tint");
      inner.forEach((c, i) => c.setAttribute("data-tema", chTema[i]));
      if (tema0 === undefined) delete sec.dataset.tema;
      else sec.dataset.tema = tema0;
      sec.style.backgroundColor = "";
      sec.style.color = "";
    });
    /* telemóvel: cada capítulo com o seu ano */
    const perChapter = () => {
      const sps = [];
      chs.forEach((c) => {
        const y = $(".chapter_year", c);
        if (!y || RM) return;
        const sp = SplitText.create(y, { type: "lines", mask: "lines" });
        sps.push(sp);
        gsap.set(sp.lines, { yPercent: 110 });
        when(c, () => gsap.to(sp.lines, { yPercent: 0, duration: 1.1, ease: "expo.out" }), "top 70%");
      });
      return () => sps.forEach((sp) => sp.revert());
    };
    /* computador: o ano do capítulo fica fixo à esquerda, grande; por baixo, todos os anos, para saber onde estás e saltar */
    const mm = gsap.matchMedia();
    cleanups.push(() => mm.revert());
    mm.add("(min-width: 992px)", () => {
      const aside = $(".about-years_aside", sec);
      if (!aside) return;
      const years = chs.map((c) => tx1(c, ".chapter_year"));
      chs.forEach((c) => {
        const im = $("img", c),
          w = $(".image-wrapper", c);
        if (!im || !w) return;
        const ar = () => {
          if (im.naturalWidth)
            w.style.setProperty(
              "--ar",
              Math.min(2.35, Math.max(1.25, im.naturalWidth / im.naturalHeight)).toFixed(3),
            );
        };
        ar();
        if (!im.complete)
          im.addEventListener(
            "load",
            () => {
              ar();
              ScrollTrigger.refresh();
            },
            { once: true },
          );
      });
      const big = $(".about-years_year-text", aside),
        links = $$(".about-years_link", aside);
      const jump = (e) => {
        e.preventDefault();
        const c = chs[links.indexOf(e.currentTarget)],
          y = c.getBoundingClientRect().top + scrollY - innerHeight * 0.3;
        lenis ? lenis.scrollTo(y, { duration: 1.4 }) : scrollTo({ top: y, behavior: "smooth" });
      };
      links.forEach((a) => a.addEventListener("click", jump));
      /* o ano troca inteiro: o anterior sai, só depois entra o novo. Nunca há dois anos ao mesmo tempo */
      let cur = -1,
        first = true;
      const set = (i) => {
        if (i === cur) return;
        const down = i > cur;
        cur = i;
        links.forEach((a, k) => {
          a.classList.toggle("is-current", k === i);
          k === i ? a.setAttribute("aria-current", "step") : a.removeAttribute("aria-current");
        });
        if (RM || first) {
          first = false;
          big.textContent = years[i];
          return;
        }
        gsap.killTweensOf(big);
        gsap
          .timeline()
          .to(big, {
            yPercent: down ? -30 : 30,
            autoAlpha: 0,
            duration: 0.22,
            ease: "power2.in",
          })
          .add(() => {
            big.textContent = years[i];
          })
          .fromTo(
            big,
            { yPercent: down ? 30 : -30, autoAlpha: 0 },
            { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: "expo.out" },
          );
      };
      const sts = chs.map((c, i) =>
        ScrollTrigger.create({
          trigger: c,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => {
            if (self.isActive) set(i);
          },
        }),
      );
      set(0);
      if (!RM)
        chs.forEach((c) => {
          const f = $(".chapter_image", c);
          if (f)
            gsap.fromTo(
              f,
              { clipPath: "inset(12% 0% 0% 0% round 22px)" },
              {
                clipPath: "inset(0% 0% 0% 0% round 22px)",
                ease: "none",
                scrollTrigger: {
                  trigger: c,
                  start: "top 95%",
                  end: "top 45%",
                  scrub: 0.6,
                },
              },
            );
        });
      requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => {
        sts.forEach((t) => t.kill());
        links.forEach((a) => a.removeEventListener("click", jump));
      };
    });
    mm.add("(max-width: 991px)", perChapter);
  }

  /* ---------- proposta: início, os rostos como um índice de nomes ---------- */
  function rostosIndex(m) {
    /* a lista do CMS já é o índice, com as ligações: aqui só entra o seguidor da fotografia */
    const ul = $(".home-index_list", m);
    if (!ul) return;
    $$(".home-index_link", ul).forEach((a) => {
      const n = $(".home-index_name", a).textContent.trim(),
        im = $("img", a);
      a.dataset.pt = first(n);
      if (im) a.dataset.img = im.currentSrc || im.src;
    });
    follower(ul);
    if (!RM) {
      const its = $$(".home-index_item", ul);
      gsap.set(its, { autoAlpha: 0, y: 30 });
      when(ul, () =>
        gsap.to(its, {
          autoAlpha: 1,
          y: 0,
          duration: 1,
          ease: "expo.out",
          stagger: 0.05,
          clearProps: "transform,opacity,visibility",
        }),
      );
    }
  }

  /* ---------- redesenho (só com a proposta) ---------- */
  let pillTo = () => {};
  function propNav() {
    const ls_ = $(".nav_links");
    if (!ls_) return;
    const pill =
      $(".nav_pill", ls_) ||
      ls_.insertBefore(el("span", "nav_pill", { "aria-hidden": "true" }), ls_.firstChild);
    const links = $$(".nav_link", ls_);
    const to = (a) => {
      if (!a) {
        pill.style.opacity = 0;
        return;
      }
      pill.style.opacity = 1;
      pill.style.width = a.offsetWidth + "px";
      pill.style.transform = "translateX(" + a.offsetLeft + "px)";
    };
    pillTo = () => {
      ls_.classList.remove("is-hover");
      links.forEach((x) => x.classList.remove("is-hover"));
      to(links.find((a) => a.getAttribute("aria-current") === "page"));
    };
    links.forEach((a) => {
      a.addEventListener("pointerenter", () => {
        links.forEach((x) => x.classList.toggle("is-hover", x === a));
        ls_.classList.add("is-hover");
        to(a);
      });
    });
    ls_.addEventListener("pointerleave", () => {
      ls_.classList.remove("is-hover");
      links.forEach((x) => x.classList.remove("is-hover"));
      pillTo();
    });
    addEventListener("resize", () => pillTo());
    /* some ao descer, volta ao subir */
    let ly = scrollY;
    addEventListener(
      "scroll",
      () => {
        const y = scrollY,
          d = y - ly;
        ly = y;
        if (Math.abs(d) < 4) return;
        const hid = d > 0 && y > innerHeight * 0.6 && !document.body.classList.contains("lock");
        if (hid && !nav.classList.contains("is-hidden")) pillTo();
        nav.classList.toggle("is-hidden", hid);
      },
      { passive: true },
    );
  }
  function propPrep(m) {
    nav.classList.remove("is-hidden");
  }
  function propAfter(m) {
    pillTo();
    /* a fotografia abre como uma janela */
    $$(".section_picture", m).forEach((sec) => {
      const fig = $(".picture_figure", sec),
        im = $(".picture_image", sec);
      if (!fig || RM || sec.hidden) return;
      const hero = sec.previousElementSibling && sec.previousElementSibling.matches(".section_home-hero");
      const box = () => {
        const W = innerWidth,
          gx = Math.max(20, Math.min(56, W * 0.034)),
          ph = W < 768;
        return hero
          ? ph
            ? [0, gx, 0, gx]
            : [0, gx, 0, W * 0.5]
          : ph
            ? [6, gx, 6, gx]
            : [8, W * 0.17, 8, W * 0.17];
      };
      const clip = (b) =>
        "inset(" +
        b[0] +
        "% " +
        b[1] +
        "px " +
        b[2] +
        "% " +
        b[3] +
        "px round " +
        (innerWidth < 768 ? 14 : 22) +
        "px)";
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: sec,
            start: () => Math.max(0, sec.getBoundingClientRect().top + scrollY - innerHeight),
            end: "top top",
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        })
        .fromTo(fig, { clipPath: () => clip(box()) }, { clipPath: "inset(0% 0px 0% 0px round 0px)" }, 0)
        .fromTo(im, { scale: 1.3 }, { scale: 1 }, 0)
        .fromTo($(".picture_caption", sec), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0.7);
    });
    /* listas: o fundo entra pelo lado de onde vem o rato */
    if (FINE)
      $$(".documents_list li, .about-board_list>div", m).forEach((li) => {
        li.classList.add("dh");
        const side = (e) => {
          const r = li.getBoundingClientRect();
          li.style.setProperty("--o", e.clientY < r.top + r.height / 2 ? "0%" : "100%");
        };
        on(li, "pointerenter", (e) => {
          side(e);
          li.classList.add("is-in");
        });
        on(li, "pointerleave", (e) => {
          side(e);
          li.classList.remove("is-in");
        });
      });
    /* rodapé: revela-se por baixo */
    const ft = $(".footer_component");
    if (ft && !RM)
      gsap.fromTo(
        $$(":scope>*:not(.footer_mark)", ft),
        { yPercent: -28 },
        {
          yPercent: 0,
          ease: "none",
          scrollTrigger: {
            trigger: ft,
            start: "top bottom",
            end: "bottom bottom",
            scrub: true,
          },
        },
      );
  }

  /* ---------- início novo: fotografias dentro do título, a ponte que cresce ---------- */
  /* ---------- rostos: um monte de retratos para atirar ---------- */

  /* ================= HOME ================= */
  const loadScript = (src) =>
    new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = rej;
      document.head.appendChild(s);
    });
  let threeP = null;
  const three = () =>
    threeP ||
    (threeP = (
      window.THREE
        ? Promise.resolve()
        : loadScript(BASE + "three-slim.min.js")
    ).catch(() => {
      threeP = null;
    }));

  /* ---------- início: a subida real ao Colcurinho, em 3D ---------- */
  let ascP = null;
  const ascLoad = () =>
    ascP ||
    (ascP = Promise.all([
      three().then(() => (window.AlvAscent ? null : loadScript(BASE + "ascent.min.js"))),
      fetch(BASE + "alvoco-terreno.json").then((r) => r.json()),
    ])
      .then((r) => r[1])
      .catch((e) => {
        ascP = null;
        throw e;
      }));
  function ascentHome(m) {
    const s = $(".section_home-ascent", m);
    if (!s) return null;
    const cv = $(".home-ascent_canvas", s),
      inn = $(".home-ascent_intro", s),
      bs = $$(".home-ascent_beat", s),
      end = $(".home-ascent_end", s),
      dawn = $(".home-ascent_dawn", s),
      sun = $(".home-ascent_sun", s),
      hud = $(".home-ascent_hud", s);
    const hT = $(".home-ascent_hud-time", s),
      hE = $(".home-ascent_hud-altitude", s),
      hK = $(".home-ascent_hud-distance", s);
    let api = null,
      dead = false,
      last = -1;
    const fmt = (mm) =>
      String(Math.floor(mm / 60)).padStart(2, "0") + "h" + String(Math.floor(mm % 60)).padStart(2, "0");
    const show = (el, a) => {
      el.style.opacity = a;
      el.style.visibility = a > 0.01 ? "visible" : "hidden";
    };
    const upd = (p) => {
      if (p === last) return;
      last = p;
      const t = Math.min(1, Math.max(0, (p - 0.05) / 0.83));
      const d = api ? api.set(t) : { km: 0, ele: 293 };
      hT.textContent = fmt(120 + t * 240);
      hE.textContent = Math.round(d.ele);
      hK.textContent = d.km.toFixed(1).replace(".", ",");
      show(inn, 1 - Math.min(1, p / 0.05));
      bs.forEach((b, i) => {
        const c = 0.1 + i * (0.68 / Math.max(1, bs.length - 1)),
          q = 1 - Math.min(1, Math.abs(t - c) / 0.075);
        show(b, Math.max(0, q * 1.6 - 0.3));
        b.style.transform = "translateY(" + ((c - t) * 260).toFixed(1) + "px)";
      });
      const dw = Math.min(1, Math.max(0, (t - 0.72) / 0.26));
      dawn.style.opacity = dw;
      sun.style.opacity = Math.max(0, (t - 0.86) / 0.14);
      sun.style.transform = "translateY(" + (1 - dw) * 18 + "vh)";
      const ea = Math.min(1, Math.max(0, (p - 0.9) / 0.05));
      show(end, ea);
      hud.style.opacity = 1 - ea;
    };
    on($(".home-ascent_skip", s), "click", (e) => {
      e.preventDefault();
      const y = s.offsetTop + s.offsetHeight - innerHeight;
      lenis ? lenis.scrollTo(y, { duration: 2.4 }) : scrollTo({ top: y, behavior: "smooth" });
    });
    if (RM) {
      s.classList.add("is-rm");
    } else
      ScrollTrigger.create({
        trigger: s,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (st) => upd(st.progress),
        onRefresh: (st) => {
          last = -1;
          upd(st.progress);
        },
      });
    upd(RM ? 1 : 0);
    if (!RM) {
      gsap.set([$(".home-ascent_title", s), $(".home-ascent_eyebrow", s), $(".home-ascent_hint", s), hud], {
        autoAlpha: 0,
        y: 30,
      });
      gate.then(() =>
        gsap.to([$(".home-ascent_eyebrow", s), $(".home-ascent_title", s), $(".home-ascent_hint", s), hud], {
          autoAlpha: 1,
          y: 0,
          duration: 1.4,
          ease: "expo.out",
          stagger: 0.12,
          delay: 0.3,
        }),
      );
    }
    cleanups.push(() => {
      dead = true;
      api && api.destroy();
    });
    return ascLoad()
      .then((D) => {
        if (dead) return;
        return window.AlvAscent && AlvAscent(cv, D, { reduced: RM, dead: () => dead });
      })
      .then((a) => {
        if (!a) return;
        if (dead) return a.destroy();
        api = a;
        {
          s.classList.add("is-webgl");
          last = -1;
          upd(RM ? 1 : ScrollTrigger.getAll().find((x) => x.trigger === s)?.progress || 0);
        }
      })
      .catch(() => {});
  }

  function loader(ready) {
    {
      const mk = $("#alv-mark"),
        wd = $("#alv-word");
      if (mk && wd) {
        $(".loader_line").innerHTML = $(".loader_solid").innerHTML = mk.innerHTML;
        $(".loader_word").innerHTML = wd.innerHTML;
      }
    }
    const ld = $(".loader_component"),
      svg = $(".loader_svg", ld),
      lines = $$(".loader_line path", ld),
      rect = $(".loader_rect", ld),
      word = $$(".loader_word path", ld),
      cols = $$(".loader_digit-strip", ld),
      bg = $(".loader_background", ld),
      bot = $(".loader_bottom", ld),
      navIn = $(".nav_bar"),
      nlogo = $(".nav_component .site-logo");
    ss.set("alv-seen", 1);
    stop();
    const c = { v: 0 };
    const od = () => {
      const v = c.v,
        u = v % 10,
        t = (Math.floor(v / 10) % 10) + Math.max(0, u - 9),
        h = Math.floor(v / 100) + Math.max(0, (v % 100) - 99);
      [h, t, u].forEach((x, i) => {
        cols[i].style.transform = `translateY(${-x}em)`;
      });
    };
    gsap.set(nav, { autoAlpha: 1 });
    gsap.set(navIn, { autoAlpha: 0, y: -18 });
    gsap.set(nlogo, { autoAlpha: 0 });
    gsap.set(lines, { drawSVG: "0%" });
    gsap.set(word, { y: 16 });
    const tl = gsap.timeline();
    tl.to(lines, { drawSVG: "100%", duration: 2, ease: "power2.inOut", stagger: 0.05 }, 0.2)
      .to(c, { v: 62, duration: 1.8, ease: "power2.inOut", onUpdate: od }, 0.2)
      .to(rect, { attr: { y: -3 }, duration: 1.5, ease: "io" }, 1.35)
      .to(c, { v: 100, duration: 1.3, ease: "power3.inOut", onUpdate: od }, 2.05)
      .to(lines, { autoAlpha: 0, duration: 0.5 }, 2.7)
      .to(word, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.028, ease: "out" }, 2.55)
      .addPause(3.75, () => {
        Promise.race([ready, wait(2500)]).then(() => tl.play());
      })
      .to(bot, { autoAlpha: 0, y: 24, duration: 0.45, ease: "power2.in" }, 3.75)
      .add(() => {
        const a = svg.getBoundingClientRect(),
          b = nlogo.getBoundingClientRect(),
          ua = a.width / 642.46,
          ub = b.width / 636.46;
        gsap.to(svg, {
          x: b.left - a.left - 3 * ub,
          y: b.top - a.top - 3 * ub,
          scale: ub / ua,
          transformOrigin: "0 0",
          duration: 1.15,
          ease: "io",
        });
      }, 3.85)
      .to(bg, { yPercent: -100, duration: 1.05, ease: "io" }, 4)
      .add(openGate, 4.3)
      .to(navIn, { autoAlpha: 1, y: 0, duration: 0.8, ease: "out" }, 4.5)
      .add(() => {
        gsap.set(nlogo, { autoAlpha: 1 });
        html.classList.remove("ld-on");
        gsap.set(nav, { clearProps: "opacity,visibility" });
        start();
      }, 5.05);
  }
  function memory(m) {
    const s = $(".section_home-memory", m);
    if (!s) return;
    stars($(".stars-canvas", s), 240, true);
    const b = $(".home-memory_star", s),
      set = (v) => {
        s.classList.toggle("on", v);
        b.setAttribute("aria-expanded", v);
      };
    /* o nome aparece mal a secção entra: quem passa depressa também a vê. Depois de aceso, fica */
    on(b, "click", () => set(true));
    if (FINE) on(b, "pointerenter", () => set(true));
    let t;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.intersectionRatio > 0.25 && !t)
          t = setTimeout(() => {
            set(true);
            io.disconnect();
          }, 500);
      },
      { threshold: [0, 0.25] },
    );
    io.observe(s);
    cleanups.push(() => {
      io.disconnect();
      clearTimeout(t);
    });
  }
  function home(m, firstLoad) {
    const ready = ascentHome(m);
    memory(m);
    yearRuler(m);
    rostosIndex(m);
    return ready;
  }

  /* ---------- privacidade e cookies: o índice mostra onde estás ---------- */
  function legalSpy(m) {
    $$(".legal_table table", m).forEach((t) => {
      const hs = $$("thead th", t).map((h) => h.textContent.trim());
      $$("tbody tr", t).forEach((r) =>
        [...r.cells].forEach((c, i) => {
          if (hs[i]) c.dataset.label = hs[i];
        }),
      );
    });
    const nav = $(".legal_nav", m);
    if (!nav) return;
    const links = $$('a[href^="#"]', nav),
      secs = links.map((a) => document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))));
    const set = (k) =>
      links.forEach((a, i) => {
        const cur = i === k;
        a.classList.toggle("is-current", cur);
        if (cur) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    secs.forEach((s, i) => {
      if (s)
        ScrollTrigger.create({
          trigger: s,
          start: "top 45%",
          end: "bottom 45%",
          onToggle: (self) => {
            if (self.isActive) set(i);
          },
        });
    });
    set(0);
  }
  /* ================= OTHER PAGES ================= */
  function sobre(m) {
    return sobreChapters(m);
  }
  function rostos(m) {
    const sh = $(".rostos-library_shelf", m),
      recs = $$(".rostos-library_card", sh);
    recs.forEach((c) => {
      const n = $(".rostos-library_name", c).textContent.trim(),
        im = $("img", c);
      c.dataset.pt = first(n);
      if (im) {
        c.dataset.img = im.currentSrc || im.src;
        if (!im.alt) im.alt = "Retrato de " + n;
      }
    });
    $(".rostos-library_count", m).textContent = recs.length + " rostos";
    const btns = $$(".rostos-library_toggle button", m),
      mark = (v) => btns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === v));
    const set = (v, anim) => {
      mark(v);
      const list = v === "list";
      ls.set("alv-vista", v);
      if (!anim || RM) {
        sh.classList.toggle("is-list", list);
        ScrollTrigger.refresh();
        return;
      }
      const state = Flip.getState($$(".rostos-library_image-wrap", sh));
      sh.classList.toggle("is-list", list);
      gsap.fromTo(
        $$(".rostos-library_meta", sh),
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.5, delay: 0.3, stagger: 0.02 },
      );
      Flip.from(state, {
        duration: 0.85,
        ease: "io",
        stagger: 0.02,
        scale: true,
        onComplete: () => ScrollTrigger.refresh(),
      });
    };
    btns.forEach((b) =>
      on(b, "click", () => {
        if (b.getAttribute("aria-pressed") !== "true") set(b.dataset.v, true);
      }),
    );
    if (ls.get("alv-vista") === "list") set("list", false);
    if (!RM) {
      gsap.set($$(".rostos-library_card", sh), { autoAlpha: 0, y: 44 });
      when(
        sh,
        () =>
          gsap.to($$(".rostos-library_card", sh), {
            autoAlpha: 1,
            y: 0,
            duration: 1.1,
            ease: "out",
            stagger: 0.06,
            clearProps: "transform,opacity,visibility",
          }),
        "top 98%",
      );
    }
  }
  function rosto(m) {
    const slug = decodeURIComponent(location.pathname.replace(/\/+$/, "").split("/").pop());
    const n = $(".rosto_title", m).textContent.trim(),
      f = first(n);
    const fill = (e, t) => {
      e.classList.remove("w-dyn-bind-empty");
      e.textContent = t;
    };
    const im = $(".rosto_image-wrap img", m);
    if (im && !im.alt) im.alt = "Retrato de " + n;
    const ld = $(".rosto_lede", m),
      col = $(".rosto_column", m);
    if (!ld.textContent.trim()) {
      fill(ld, "O registo de " + f + " ainda está por escrever.");
      col.classList.remove("w-dyn-bind-empty");
      col.innerHTML =
        "<p>Conheces a história de " +
        f +
        '? Uma alcunha, um ofício, uma casa, uma tarde que ficou. Conta-nos e ajudas a completar este registo.</p><p><a class="button is-outline" href="/contactos#memoria">Contar uma memória</a></p>';
    }
    rostoFrame(m, ld);
    /* the collection list holds every face: only the one after this page stays */
    const its = $$(".rosto-next_item", m),
      at = its.findIndex((x) => $(".rosto-next_component", x).dataset.slug === slug),
      nx = its[(at + 1) % its.length];
    its.forEach((x) => {
      if (x !== nx) x.remove();
    });
    if (nx) {
      const a = $(".rosto-next_component", nx);
      a.dataset.pt = first($(".rosto-next_title", a).textContent.trim());
    }
    dots(m);
    if (!RM && nx)
      gsap.fromTo(
        $(".rosto-next_image img", nx),
        { scale: 1.25 },
        {
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: nx,
            start: "top bottom",
            end: "bottom bottom",
            scrub: true,
          },
        },
      );
  }
  /* ---------- vídeo: a fotografia fica como capa e o leitor da Bunny só carrega quando alguém carrega em "Ver o vídeo" ----------
   No Webflow: na figura, atributo data-video="ID-DA-BIBLIOTECA/ID-DO-VIDEO" (Bunny Stream, separador Embed).
   Opcionais: data-video-titulo (nome lido por leitores de ecrã) e data-video-duracao (ex. 3:12). Sem um ID válido, a figura fica só fotografia. */
  const VID = /^(\d+)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  function filme(m) {
    $$("[data-video]", m).forEach((fig) => {
      const v = (fig.dataset.video || "").trim().match(VID);
      if (!v || fig._vid) return;
      fig._vid = 1;
      const t = fig.dataset.videoTitulo || "Vídeo da Caminhada Noturna",
        d = (fig.dataset.videoDuracao || "").trim();
      const b = document.createElement("button");
      b.type = "button";
      b.className = "video_play";
      b.setAttribute("aria-label", "Ver o vídeo: " + t + (d ? ", " + d : ""));
      b.innerHTML =
        '<span class="video_play-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 6.5v11l9-5.5z"/></svg></span><span class="video_play-text" aria-hidden="true">Ver o vídeo' +
        (d ? '<span class="video_play-time">' + d + "</span>" : "") +
        "</span>";
      fig.classList.add("is-video");
      fig.append(b);
      const play = () => {
        const f = document.createElement("iframe");
        f.src =
          "https://player.mediadelivery.net/embed/" +
          v[1] +
          "/" +
          v[2] +
          "?autoplay=true&preload=true&rememberSettings=false";
        f.title = t;
        f.className = "video_frame";
        f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        f.allowFullscreen = true;
        f.referrerPolicy = "strict-origin-when-cross-origin";
        const h0 = fig.offsetHeight;
        fig.classList.add("is-playing");
        const h1 = fig.offsetHeight;
        b.remove();
        fig.append(f);
        f.focus();
        if (RM || Math.abs(h1 - h0) < 2) return ScrollTrigger.refresh();
        gsap.fromTo(
          fig,
          { height: h0 },
          {
            height: h1,
            duration: 0.9,
            ease: "io",
            onComplete: () => {
              gsap.set(fig, { clearProps: "height" });
              ScrollTrigger.refresh();
            },
          },
        );
      };
      /* sem "Aceitar" no aviso de cookies, o leitor da Bunny não carrega: pede-se primeiro, aqui mesmo */
      const ask = () => {
        const q = document.createElement("div");
        q.className = "video_consent";
        q.setAttribute("role", "group");
        q.setAttribute("aria-label", "Ver o vídeo");
        q.innerHTML =
          '<p>Este vídeo vem da Bunny, um serviço de fora do site. Para o ver, aceitas os conteúdos externos.</p><div class="video_consent-actions"><button type="button" class="video_consent-yes">Aceitar e ver</button><a href="/cookies">Saber mais</a></div>';
        b.replaceWith(q);
        const y = $(".video_consent-yes", q);
        y.focus();
        y.addEventListener("click", () => {
          setConsent("aceitar");
          q.remove();
          play();
        });
      };
      b.addEventListener("click", () => (externos() ? play() : ask()));
    });
  }
  function caminhada(m) {
    stars($(".walk-scene_stars", m), 320, true);
    const sc = $(".section_walk-scene", m),
      st = $(".walk-scene_sticky", m),
      sun = $(".walk-scene_sun", m),
      sm = $("#summit", m),
      trail_ = $("#trail", m);
    const clk = $(".walk-scene_clock", m),
      km = $(".walk-scene_km b", m),
      bar = $(".walk-scene_progress .walk-scene_bar i", m),
      tks = $$(".walk-scene_progress .walk-scene_ticks span", m),
      caps = $$(".walk-scene_captions>div", m);
    const q = (s) => $$(s, m);
    /* o rasto e as lanternas passam à frente do cume e da capela: nunca ficam escondidos atrás do monte */
    {
      const lg = $(".walk-scene_lamps", m);
      if (sm && trail_) {
        sm.before(trail_);
        if (lg) sm.before(lg);
      }
    }
    const placeSun = (p) => {
      const r = sm.getBoundingClientRect(),
        s = st.getBoundingClientRect(),
        z = sun.offsetWidth;
      gsap.set(sun, {
        x: r.left - s.left - z / 2,
        y: r.top - s.top - z / 2 + (1 - p) * z * 1.15,
      });
    };
    const S = { t: 0 },
      sunP = { p: 0 };
    const upd = () => {
      const p = S.t,
        mm = Math.min(360, 120 + p * 250);
      clk.textContent =
        String(Math.floor(mm / 60)).padStart(2, "0") + ":" + String(Math.floor(mm % 60)).padStart(2, "0");
      const d = gsap.utils.clamp(0, 1, (p - 0.02) / 0.9);
      km.textContent = (d * 11.8).toFixed(1).replace(".", ",");
      gsap.set(bar, { scaleX: d });
      tks.forEach((t, i) => t.classList.toggle("on", d >= [0, 0.5, 0.99][i]));
    };
    const tl = gsap.timeline({ defaults: { ease: "none" }, onUpdate: upd });
    tl.to(S, { t: 1, duration: 1 }, 0).fromTo(
      trail_,
      { drawSVG: "0%" },
      { drawSVG: "100%", duration: 0.64 },
      0.02,
    );
    /* fila de lanternas com o mesmo espaço entre elas; no fim todas chegam à capela e juntam-se à porta */
    {
      const L = trail_.getTotalLength(),
        ws = q(".walk-scene_walker"),
        n = ws.length,
        gap = 0.05,
        o = { D: 0 };
      const put = () =>
        ws.forEach((w, i) => {
          const raw = o.D - i * gap,
            d = gsap.utils.clamp(0, 1, raw),
            pt = trail_.getPointAtLength(L * d),
            k = gsap.utils.clamp(0, 1, (d - 0.9) / 0.1),
            e = k * k * (3 - 2 * k);
          w.setAttribute("cx", (pt.x + (i - (n - 1) / 2) * 7 * e).toFixed(2));
          w.setAttribute("cy", pt.y.toFixed(2));
          w.setAttribute("opacity", raw > 0 ? 1 : 0);
        });
      put();
      tl.to(o, { D: 1 + (n - 1) * gap, duration: 0.8, onUpdate: put }, 0.02);
    }
    tl.to(q(".walk-scene_sky .walk-scene_sky-1"), { autoAlpha: 1, duration: 0.2 }, 0.3)
      .to(q(".walk-scene_sky .walk-scene_sky-2"), { autoAlpha: 1, duration: 0.22 }, 0.52)
      .to(q(".walk-scene_sky .walk-scene_sky-3"), { autoAlpha: 1, duration: 0.14 }, 0.84)
      .to(q(".walk-scene_stars"), { autoAlpha: 0, duration: 0.3 }, 0.4)
      .to(q(".walk-scene_moon"), { y: "42vh", autoAlpha: 0, duration: 0.5 }, 0.2)
      .to(q(".walk-scene_lights"), { autoAlpha: 0, duration: 0.2 }, 0.55)
      .to(q(".walk-scene_lamps"), { autoAlpha: 0, duration: 0.08 }, 0.92);
    [
      ["#r4", "#8e8b98", "#a8b5bf"],
      ["#r3", "#6a6972", "#7e8e8e"],
      ["#r2, .vil, .r2c", "#4a4a47", "#566550"],
      [".chp", "#34332f", "#3e4a38"],
      ["#r1", "#2b2d27", "#3d4c36"],
      ["#r0", "#151a14", "#253120"],
    ].forEach(([id, a, b]) =>
      tl
        .to(q(id), { attr: { fill: a }, duration: 0.3 }, 0.5)
        .to(q(id), { attr: { fill: b }, duration: 0.15 }, 0.85),
    );
    tl.to(q(".walk-scene_fog"), { autoAlpha: 0.85, duration: 0.2, stagger: 0.05 }, 0.68)
      .to(q(".walk-scene_fog"), { xPercent: 5, duration: 0.32 }, 0.68)
      .to(sun, { autoAlpha: 1, duration: 0.1 }, 0.7)
      .to(sunP, { p: 1, duration: 0.24, onUpdate: () => placeSun(sunP.p) }, 0.7)
      .to(q(".walk-scene_captions"), { color: "#14201a", duration: 0.04 }, 0.835);
    caps.forEach((c, i) => {
      if (!i) tl.set(c, { autoAlpha: 1 }, 0);
      else
        tl.fromTo(
          c,
          { autoAlpha: 0, y: 36 },
          { autoAlpha: 1, y: 0, duration: 0.05 },
          [0, 0.26, 0.5, 0.76][i],
        );
      if (i < caps.length - 1) tl.to(c, { autoAlpha: 0, y: -28, duration: 0.05 }, [0.2, 0.44, 0.7][i]);
    });
    placeSun(0);
    cleanups.push(() => tl.kill());
    if (RM) {
      tl.progress(1);
      upd();
      caps.forEach((c) => gsap.set(c, { autoAlpha: 1, y: 0, position: "relative" }));
    } else
      ScrollTrigger.create({
        trigger: sc,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.8,
        animation: tl,
        onRefresh: () => placeSun(sunP.p),
      });
    on(window, "resize", () => placeSun(sunP.p));
  }
  /* agenda: o calendário vem do CMS, um mês por lista. Aqui só se acende o próximo encontro. */
  function agenda(m) {
    const cal = $(".cal_component", m);
    if (!cal) return;
    const now = new Date(),
      mo = now.getMonth(),
      hoje = now.getDate(),
      yr = now.getFullYear();
    const evs = $$(".cal_event", cal).map((e) => {
      const mes = +e.dataset.mes - 1,
        dia = +e.dataset.dia || 0,
        when = $(".cal_when", e),
        rot = (when?.dataset.rotulo || "").replace(/ de \d{4}$/, ""),
        a = $(".cal_link", e);
      if (when && / ou /.test(rot)) when.textContent = rot;
      if (a && (a.classList.contains("w-dyn-bind-empty") || !a.textContent.trim())) a.remove();
      // ainda este ano se o mês não passou; sem dia certo, o mês corrente ainda conta
      const y = mes > mo || (mes === mo && (!dia || dia >= hoje)) ? yr : yr + 1;
      return { e, mes, dia, rot, y, k: y * 400 + mes * 32 + (dia || 16) };
    });
    if (!evs.length) return calMark(cal);
    const nx = evs.reduce((a, b) => (b.k < a.k ? b : a));
    nx.e.closest(".cal_month")?.classList.add("is-next");
    let left = "Data a anunciar";
    if (nx.dia) {
      const d = Math.ceil((new Date(nx.y, nx.mes, nx.dia) - now) / 864e5);
      left = d > 1 ? "Faltam " + d + " dias" : d === 1 ? "Falta 1 dia" : "É hoje";
    }
    const t = $(".agenda-next_title", m),
      dt = $(".agenda-next_date", m);
    if (t) t.textContent = tx1(nx.e, ".cal_title");
    if (dt) dt.textContent = nx.rot + " de " + nx.y + ". " + left + ".";
    calMark(cal);
  }
  function contactos(m) {
    const map = {
      caminhada: "Caminhada Noturna",
      socios: "Sócios e quotas",
      memoria: "Partilhar uma memória",
    };
    const f = $("#form", m),
      ok = $(".form_sent", f),
      mx = $(".form_memory-extra", f),
      radios = $$("input[name=assunto]", f);
    const sync = () => {
      const v = (radios.find((r) => r.checked) || {}).value,
        show = v === "Partilhar uma memória";
      if (mx.hidden === !show) return;
      mx.hidden = !show;
      if (show && !RM)
        gsap.from(mx, {
          autoAlpha: 0,
          y: 16,
          duration: 0.6,
          ease: "out",
          clearProps: "transform,opacity,visibility",
        });
      ScrollTrigger.refresh();
    };
    const pick = () => {
      const v = map[location.hash.slice(1)];
      if (v) {
        const r = radios.find((i) => i.value === v);
        if (r) r.checked = true;
      }
      sync();
    };
    pick();
    on(window, "hashchange", pick);
    radios.forEach((r) => on(r, "change", sync));
    const cp = $(".contact_copy", m);
    cp &&
      on(cp, "click", () => {
        const o = cp.textContent,
          done = (k) => {
            cp.textContent = k ? "Email copiado" : "Seleciona o email e copia";
            setTimeout(() => {
              cp.textContent = o;
            }, 2200);
          };
        navigator.clipboard
          ? navigator.clipboard.writeText(cp.dataset.copy).then(
              () => done(true),
              () => done(false),
            )
          : done(false);
      });
    liveForm(f);
    dropzone(f);
    on(f, "submit", (e) => {
      e.preventDefault();
      const bad = $$(".form_field", f).filter((fl) => !validate(fl, f));
      if (bad.length) {
        $("input,textarea", bad[0]).focus();
        ok.textContent = "";
        return;
      }
      ok.textContent = "Mensagem enviada. Respondemos por email.";
      f.reset();
      $$(".form_field", f).forEach((fl) => fl.classList.remove("ok"));
      $(".form_thumbs", f).innerHTML = "";
      pick();
    });
    const mp = $(".contact-map_component", m);
    /* o texto do mapa nunca fica abaixo de 15 px no ecrã, seja qual for a escala do SVG */
    if (mp) {
      const svg = $("svg", mp);
      const fit = () => {
        const k = (svg && svg.getScreenCTM() && svg.getScreenCTM().a) || 1;
        $$("text, tspan", svg).forEach((t) => {
          t.style.fontSize = (t.classList.contains("contact-map_name") ? 17 : 15) / k + "px";
          if (t.tagName.toLowerCase() === "tspan" && !t.classList.contains("contact-map_wrap"))
            t.setAttribute("dy", "1.3em");
        });
        wrapName(k);
      };
      const wrapName = (k) => {
        const n = $(".contact-map_name", svg);
        if (!n) return;
        const vb = svg.viewBox.baseVal,
          first = n.firstChild;
        let w = $(".contact-map_wrap", n);
        if (!n.dataset.full) n.dataset.full = first.nodeValue;
        if (w) w.remove();
        first.nodeValue = n.dataset.full;
        const b = n.getBBox();
        if (vb && vb.width && b.x + b.width > vb.x + vb.width - 12 / k) {
          const ws = n.dataset.full.split(" ");
          first.nodeValue = ws.shift();
          w = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
          w.setAttribute("class", "contact-map_wrap");
          w.setAttribute("x", n.getAttribute("x"));
          w.setAttribute("dy", "1.1em");
          w.textContent = ws.join(" ");
          n.insertBefore(w, first.nextSibling);
        }
      };
      fit();
      on(window, "resize", fit);
    }
    if (mp && !RM) {
      const outl = $(".contact-map_outline", mp),
        ls_ = $$(".contact-map_route", mp),
        cs = $$(".contact-map_city circle, .contact-map_city text, .contact-map_name, .contact-map_pin", mp);
      gsap.set(outl, { drawSVG: "0%" });
      gsap.set(ls_, { drawSVG: "0%" });
      gsap.set(cs, { autoAlpha: 0 });
      when(mp, () =>
        gsap
          .timeline()
          .to(outl, { drawSVG: "100%", duration: 2.2, ease: "power2.inOut" }, 0.2)
          .to($$(".contact-map_pin, .contact-map_name", mp), { autoAlpha: 1, duration: 0.8 }, 1.3)
          .to(ls_, { drawSVG: "100%", duration: 1, stagger: 0.12, ease: "power2.out" }, 1.6)
          .to(
            $$(".contact-map_city circle, .contact-map_city text", mp),
            { autoAlpha: 1, duration: 0.6, stagger: 0.06 },
            2,
          ),
      );
    }
  }
  function graca(m) {
    return gracaProp(m);
  }
  /* ---------- A Sala na home: a luz apaga-se ao descer e um ecrã passa as fitas dos filmes.
     Os filmes vêm da própria página /arquivo (a lista do CMS), lidos só quando a faixa se aproxima. ---------- */
  function salaHome(m) {
    const sec = $(".section_sala-home", m);
    if (!sec) return;
    const scr = $(".sala-home_screen", sec),
      list = $(".sala-home_list", sec),
      cta = $(".sala-home_cta", sec);
    if (cta && !$("b", cta))
      cta.insertAdjacentHTML(
        "afterbegin",
        '<b aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7 4v16l13-8z"/></svg></b>',
      );
    if (RM) sec.style.setProperty("--k", 1);
    else
      ScrollTrigger.create({
        trigger: sec,
        start: "top bottom",
        end: "top 25%",
        onUpdate: (st) => sec.style.setProperty("--k", st.progress.toFixed(3)),
        onRefresh: (st) => sec.style.setProperty("--k", st.progress.toFixed(3)),
      });
    if (!scr || !list) return;
    scr.insertAdjacentHTML("beforeend", '<span class="sala-home_tc">00:00</span><span class="sala-home_now"></span>');
    const tc = $(".sala-home_tc", scr),
      now = $(".sala-home_now", scr);
    const secs = (d) => {
      const p = (d || "").split(":").map(Number);
      return p.length === 2 && !p.some(isNaN) ? p[0] * 60 + p[1] : 0;
    };
    const fmt = (s) => String((s / 60) | 0).padStart(2, "0") + ":" + String(s % 60 | 0).padStart(2, "0");
    let F = [],
      as = [],
      i = 0,
      f = 3,
      t = 0,
      live = false;
    const show = () => {
      const x = F[i];
      scr.style.backgroundImage = `url("${x.fita}")`;
      scr.style.backgroundPosition = `${(f * 100) / 7}% 0`;
      tc.textContent = fmt((secs(x.d) * (f + 0.5)) / 8);
      now.textContent = x.n + " · " + x.t;
    };
    const film = (n) => {
      i = n;
      f = RM ? 3 : 0;
      as.forEach((a, j) => a.classList.toggle("is-on", j === i));
      if (!RM) {
        as[i].classList.remove("is-on");
        void as[i].offsetWidth;
        as[i].classList.add("is-on");
      }
      show();
    };
    const step = () => {
      if (++f > 7) film((i + 1) % F.length);
      else show();
    };
    const play = (on_) => {
      clearInterval(t);
      live = on_;
      if (on_ && !RM && F.length) t = setInterval(step, 420);
    };
    cleanups.push(() => clearInterval(t));
    const load = () =>
      fetchPage(new URL("/arquivo", location.href).href)
        .then((d) => {
          if (!sec.isConnected) return;
          const tx = (r, q) => ($(q, r)?.textContent || "").trim(),
            im = (r, q) => {
              const e = $(q, r);
              return e && !e.classList.contains("w-dyn-bind-empty") ? e.getAttribute("src") || "" : "";
            };
          F = $$(".sala_row", d)
            .map((r) => {
              const g = (r.dataset.bunny || "").match(GUID);
              return {
                slug: r.dataset.slug || "",
                n: tx(r, ".sala_n"),
                t: tx(r, ".sala_t"),
                w: tx(r, '[data-f="onde"]'),
                y: tx(r, '[data-f="ano"]') || "s/d",
                d: tx(r, '[data-f="dura"]'),
                k: tx(r, ".sala_k"),
                g: g && g[0],
                fita: im(r, ".sala_fita"),
                capa: im(r, ".sala_capa"),
              };
            })
            .filter((x) => x.fita && x.t && x.g);
          if (!F.length) return;
          F.forEach((x, j) => (x.i = j));
          list.innerHTML = F.map(
            (x) =>
              `<li><a href="/arquivo#${x.slug}"><span>${x.n}</span><strong>${x.t}</strong><span>${x.d}</span></a></li>`,
          ).join("");
          as = $$("a", list);
          /* a sala abre aqui mesmo, por cima da home: um clique e o filme começa */
          const vis = () => {
            const b = scr.getBoundingClientRect();
            return b.bottom > 0 && b.top < innerHeight && b.width ? scr : null;
          };
          const R = salaRoom(F, { thumb: vis, back: (j) => as[j] });
          const play_ = (e, j) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            R.openFilm(j, { from: vis(), f: j === i ? f : 3, click: true });
          };
          as.forEach((a, j) => on(a, "click", (e) => play_(e, j)));
          if (cta) on(cta, "click", (e) => play_(e, i));
          on(scr, "click", (e) => play_(e, i));
          scr.classList.add("is-live");
          if (!$(".sala-home_more", sec))
            list.insertAdjacentHTML(
              "afterend",
              `<div class="sala-home_more">${externos() ? "" : '<p>Os filmes vêm da Bunny, um serviço de fora do site. Ao carregar num filme, aceitas ver conteúdos externos. <a href="/cookies">Saber mais</a></p>'}<a class="sala-home_all" href="/arquivo">Ver o arquivo todo</a></div>`,
            );
          F.forEach((x, j) => {
            const im = new Image();
            im.decoding = "async";
            setTimeout(() => (im.src = x.fita), j * 250);
          });
          as.forEach((a, j) =>
            on(a, "pointerenter", () => {
              if (!FINE || j === i) return;
              film(j);
              play(live);
            }),
          );
          film(0);
          play(live);
          ScrollTrigger.refresh();
        })
        .catch(() => {});
    ScrollTrigger.create({ trigger: sec, start: "top 200%", once: true, onEnter: load });
    ScrollTrigger.create({
      trigger: sec,
      start: "top bottom",
      end: "bottom top",
      onToggle: (st) => play(st.isActive),
    });
  }


  /* ================= A LANTERNA =================
     Nos cabeçalhos das páginas interiores a fotografia da página está lá, apagada, e uma luz quente revela-a:
     segue o rato no computador e desce com o scroll no telemóvel. O título está sempre por cima de um véu escuro.
     A fotografia é a da secção .section_picture logo a seguir ao cabeçalho, que deixa de se ver (CSS). */
  /* sobre: a aldeia à noite; rostos: um mosaico com os retratos da biblioteca, e a luz vai encontrando caras */
  const LANTERNA = { sobre: { x: 0.52, y: 0.5, k: 0.34 }, rostos: { x: 0.62, y: 0.42, k: 0.26, mosaico: ".rostos-library_image" } };
  function lanterna(m) {
    const cfg = LANTERNA[m.dataset.page],
      ph = cfg && $(".section_page-header", m);
    if (!ph) return;
    let box;
    if (cfg.mosaico) {
      const all = $$(cfg.mosaico, m)
        .map((i) => i.currentSrc || i.getAttribute("src"))
        .filter(Boolean);
      if (all.length < 3) return;
      /* o mosaico desenha-se uma vez num canvas, em vez de 48 retratos inteiros rodados e com filtro.
         Com 20 retratos de 1600 px o telemóvel guardava centenas de MB de imagem para pintar quadrados de 130 px. */
      const srcs = all.slice(0, FINE ? 24 : 12);
      box = el("div", "lanterna_img is-mosaico", { "aria-hidden": "true" }, '<div class="is-off"><canvas></canvas></div><div class="is-on"><canvas></canvas></div><i class="is-glow"></i>');
      const [c0, c1] = $$("canvas", box);
      let imgs = null,
        lastW = 0;
      const paint = () => {
        const Wd = ph.offsetWidth * 1.04,
          Hd = ph.offsetHeight * 1.04;
        if (!imgs || !Wd || Math.abs(Wd - lastW) < 2) return;
        lastW = Wd;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5),
          cols = innerWidth <= 899 ? 3 : 6,
          rows = Math.ceil(24 / cols),
          gap = 6,
          w = (Wd - gap * (cols - 1)) / cols,
          h = (Hd - gap * (rows - 1)) / rows;
        c0.width = c1.width = Math.round(Wd * dpr);
        c0.height = c1.height = Math.round(Hd * dpr);
        const g = c0.getContext("2d");
        g.scale(dpr, dpr);
        g.translate(Wd / 2, Hd / 2);
        g.rotate((-4 * Math.PI) / 180);
        g.scale(1.12, 1.12);
        g.translate(-Wd / 2, -Hd / 2);
        for (let k = 0; k < cols * rows; k++) {
          const im = imgs[k % imgs.length],
            iw = im.width,
            ih = im.height;
          if (!iw || !ih) continue;
          const x = (k % cols) * (w + gap),
            y = Math.floor(k / cols) * (h + gap),
            sc = Math.max(w / iw, h / ih),
            sw = w / sc,
            sh = h / sc;
          g.save();
          g.beginPath();
          if (g.roundRect) g.roundRect(x, y, w, h, 3);
          else g.rect(x, y, w, h);
          g.clip();
          g.drawImage(im, (iw - sw) * 0.5, (ih - sh) * 0.3, sw, sh, x, y, w, h);
          g.restore();
        }
        c1.getContext("2d").drawImage(c0, 0, 0);
      };
      const load = (u) =>
        new Promise((ok) => {
          const im = new Image();
          im.decoding = "async";
          im.onload = () => {
            /* guarda só uma cópia pequena: o retrato inteiro sai da memória */
            const c = document.createElement("canvas"),
              k = Math.min(1, 480 / im.naturalWidth);
            c.width = Math.round(im.naturalWidth * k);
            c.height = Math.round(im.naturalHeight * k);
            c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
            ok(c);
          };
          im.onerror = () => ok(null);
          im.src = u;
        });
      Promise.all(srcs.map(load)).then(
        inCtx((list) => {
          imgs = list.filter(Boolean);
          if (imgs.length) paint();
        }),
      );
      on(window, "resize", () => paint(), { passive: true });
    } else {
      const img = $(".section_picture img", m),
        src = img && (img.currentSrc || img.getAttribute("src"));
      if (!src) return;
      box = el("div", "lanterna_img", { "aria-hidden": "true" }, '<i class="is-off"></i><i class="is-on"></i><i class="is-glow"></i>');
      box.style.setProperty("--src", `url("${src}")`);
    }
    ph.classList.add("is-lanterna");
    ph.prepend(box);
    cleanups.push(() => {
      box.remove();
      ph.classList.remove("is-lanterna", "is-lit");
    });
    let W = 0,
      H = 0,
      R = 0;
    const size = () => {
      W = ph.offsetWidth;
      H = ph.offsetHeight;
      R = Math.max(W, H) * (FINE ? cfg.k : 0.36);
    };
    size();
    on(window, "resize", size, { passive: true });
    const put = (x, y, r) => {
      ph.style.setProperty("--lx", x.toFixed(1) + "px");
      ph.style.setProperty("--ly", y.toFixed(1) + "px");
      ph.style.setProperty("--lr", r.toFixed(1) + "px");
    };
    /* sem movimento: luz parada no ponto que a fotografia pede */
    if (RM) {
      put(W * cfg.x, H * cfg.y, R * 0.9);
      ph.classList.add("is-lit");
      return;
    }
    let tx = W * cfg.x,
      ty = H * cfg.y,
      x = tx,
      y = ty,
      r = 0,
      inside = false,
      live = true,
      t0 = 0,
      px = -1,
      py = -1,
      pr = -1;
    gate.then(inCtx(() => (t0 = performance.now() + 250)));
    if (FINE) {
      on(ph, "pointermove", (e) => {
        const b = ph.getBoundingClientRect();
        tx = e.clientX - b.left;
        ty = e.clientY - b.top;
        inside = true;
      });
      on(ph, "pointerleave", () => {
        inside = false;
        tx = W * cfg.x;
        ty = H * cfg.y;
      });
    }
    /* a luz só trabalha enquanto o cabeçalho se vê */
    ScrollTrigger.create({ trigger: ph, start: "top bottom", end: "bottom top", onToggle: (st) => (live = st.isActive) });
    const tick = () => {
      if (!live || !t0) return;
      const t = performance.now(),
        p = Math.min(1, Math.max(0, (t - t0) / 1400)),
        /* acende à segunda, com dois tremores curtos, e depois respira */
        ig = (1 - Math.pow(1 - p, 3)) * (p < 0.35 ? (Math.sin(p * 60) > 0.2 ? 1 : 0.35) : 1),
        /* no telemóvel a luz não respira: cada mudança da máscara repinta o ecrã inteiro */
        br = FINE ? 1 + Math.sin(t / 900) * 0.025 + Math.sin(t / 330) * 0.012 : 1;
      if (!FINE) {
        /* no telemóvel desce da aldeia até à calçada com o scroll */
        const q = Math.min(1, Math.max(0, -ph.getBoundingClientRect().top / (H * 0.8)));
        tx = W * (cfg.x + 0.1 - 0.34 * q);
        ty = H * (cfg.y - 0.04 + 0.34 * q);
      }
      x += (tx - x) * (FINE ? 0.09 : 0.06);
      y += (ty - y) * (FINE ? 0.09 : 0.06);
      r += (R * (FINE && inside ? 1 : 0.85) * br * ig - r) * 0.12;
      if (p >= 1 && !ph.classList.contains("is-lit")) ph.classList.add("is-lit");
      /* parada, não toca na máscara: sem repintura quando nada mexe */
      if (Math.abs(x - px) < 0.3 && Math.abs(y - py) < 0.3 && Math.abs(r - pr) < 0.3) return;
      px = x;
      py = y;
      pr = r;
      put(x, y, r);
    };
    gsap.ticker.add(tick);
    cleanups.push(() => gsap.ticker.remove(tick));
  }


  /* ================= SOBRE: o ano como uma caminhada =================
     O calendário do "O que fazemos" vira uma linha de janeiro a dezembro. A secção fica presa e uma luz percorre o ano
     com o scroll; cada encontro acende quando a luz lá chega. As duas datas que a associação acrescentou brilham mais.
     Os textos vêm do calendário do Webflow (.cal_event), que fica escondido. */
  const MESES_ANO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  function anoCaminhada(m) {
    if (m.dataset.page !== "sobre" || RM) return;
    const cal = $(".cal_component", m);
    if (!cal) return;
    const nosso = /Caminhada|Almoço/;
    const ev = $$(".cal_event", cal).map((e) => {
      const mes = ($(".cal_name", e.closest(".cal_month"))?.textContent || "").trim(),
        dia = $(".cal_day", e),
        t = ($(".cal_title", e)?.textContent || "").trim();
      let w = dia ? `${dia.textContent.trim()} de ${mes.toLowerCase()}` : ($(".cal_when", e)?.textContent || "").trim();
      if (/Caminhada/.test(t)) w = "Noite de 14 para 15 de agosto";
      if (/a anunciar/i.test(w)) w = "";
      return { mes, mi: MESES_ANO.indexOf(mes), t, x: ($(".cal_text", e)?.textContent || "").trim(), w, nosso: nosso.test(t) };
    });
    if (ev.length < 3 || ev.some((e) => e.mi < 0)) return;
    ev.forEach((e) => {
      const same = ev.filter((o) => o.mi === e.mi);
      e.pos = (e.mi + 0.3 + 0.4 * same.indexOf(e)) / 12;
    });
    const curto = innerWidth < 900;
    const box = el("div", "ano", {});
    box.innerHTML =
      `<div class="ano_track" aria-hidden="true"><div class="ano_line"></div><div class="ano_lit"></div>` +
      MESES_ANO.map((n, i) => `<span class="ano_m" style="left:${((i + 0.5) / 12) * 100}%">${curto ? n.slice(0, 3) : n}</span>`).join("") +
      ev.map((e) => `<i class="ano_e${e.nosso ? " is-nosso" : ""}" style="left:${e.pos * 100}%"></i>`).join("") +
      `<div class="ano_l"></div></div><ol class="ano_stage">` +
      ev
        .map(
          (e, i) =>
            `<li class="ano_card${e.nosso ? " is-nosso" : ""}"><span class="ano_n">${String(i + 1).padStart(2, "0")} / ${String(ev.length).padStart(2, "0")}</span><h3 class="ano_t">${e.t}</h3><p class="ano_w">${e.w || e.mes}</p><p class="ano_x">${e.x}</p>${e.nosso ? '<p class="ano_tag">Uma das duas datas que a associação acrescentou</p>' : ""}</li>`,
        )
        .join("") +
      `</ol>`;
    cal.hidden = true;
    cal.after(box);
    cleanups.push(() => {
      box.remove();
      cal.hidden = false;
    });
    const cards = $$(".ano_card", box),
      dots = $$(".ano_e", box),
      ms = $$(".ano_m", box);
    let cur = -2;
    const upd = (p) => {
      box.style.setProperty("--ap", p.toFixed(4));
      let c = -1;
      ev.forEach((e, i) => {
        const lit = p >= e.pos - 0.004;
        dots[i].classList.toggle("is-on", lit);
        if (lit) c = i;
      });
      ms.forEach((x, i) => x.classList.toggle("is-past", p >= (i + 0.5) / 12));
      if (c === cur) return;
      cur = c;
      cards.forEach((k, i) => {
        k.classList.toggle("is-cur", i === Math.max(c, 0));
        k.classList.toggle("is-gone", i < c);
      });
    };
    upd(0);
    ScrollTrigger.create({
      trigger: box,
      start: "top top",
      end: () => "+=" + innerHeight * 3.2,
      pin: true,
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (st) => upd(st.progress * 0.97 + 0.01),
    });
  }

  /* ================= A SALA: o arquivo de filmes =================
   Cada linha da lista vem da coleção Arquivo: data-slug, data-bunny (o ID do vídeo na Bunny),
   a capa (.sala_capa) e a fita (.sala_fita, oito fotogramas lado a lado numa só imagem).
   O filme corre num <video> próprio, a partir dos MP4 da Bunny, e só depois de aceitar os conteúdos externos. */
  const SALA_CDN = "https://vz-b9b6e1dd-011.b-cdn.net/";
  const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const PRATELEIRAS = ["Encontros", "Memórias", "Saberes"];
  const ICON = {
    play: "M7 4v16l13-8z",
    pause: "M6 4h4v16H6zM14 4h4v16h-4z",
    som: "M3 9v6h4l5 4V5L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z",
    mudo: "M3 9v6h4l5 4V5L7 9zm13.6-.4 1.4 1.4-2 2 2 2-1.4 1.4-2-2-2 2-1.4-1.4 2-2-2-2 1.4-1.4 2 2z",
    ecra: "M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z",
  };
  /* a sala: o ecrã escuro onde os filmes correm. Serve o Arquivo e a faixa da home.
     F: lista de filmes {n, t, w, y, d, k, slug, g, fita, capa}; o: { thumb(i), back(i), hash } */
  function salaRoom(F, o) {
    const secs = (d) => {
      const p = (d || "").trim().split(":").map(Number);
      return p.length === 2 && !p.some(isNaN) ? p[0] * 60 + p[1] : 0;
    };
    const fmt = (s) => {
      s = Math.max(0, s | 0);
      return String((s / 60) | 0).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    };
    const paint = (node, x, f) => {
      if (x.fita) {
        node.classList.remove("is-capa");
        node.style.backgroundImage = `url("${x.fita}")`;
        node.style.backgroundPosition = `${(f * 100) / 7}% 0`;
      } else {
        node.classList.add("is-capa");
        node.style.backgroundImage = x.capa ? `url("${x.capa}")` : "";
      }
    };
    const svg = (d, c = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path ${c}d="${d}"/></svg>`;
    const room = el(
      "div",
      "sala_room",
      { role: "dialog", "aria-modal": "true", "aria-labelledby": "sala-ct", "data-lenis-prevent": "" },
      `<div class="sala_stage">
        <div class="sala_screen">
          <div class="sala_poster" aria-hidden="true"></div>
          <video playsinline preload="none" disablepictureinpicture></video>
          <div class="sala_ask"><p>Este filme vem da Bunny, um serviço de fora do site. Para o ver, aceitas os conteúdos externos.</p><div class="sala_ask-row"><button class="sala_pill" data-a="yes" type="button"><b>${svg(ICON.play)}</b>Aceitar e ver</button><a href="/cookies">Saber mais</a></div></div>
          <button class="sala_big" data-a="toggle" type="button" aria-label="Continuar">${svg(ICON.play)}</button>
          <div class="sala_end"><div><small>A seguir</small><strong class="sala_nx"></strong></div><button class="sala_pill" data-a="next" type="button"><b>${svg(ICON.play)}</b><span class="sala_go">Ver o seguinte</span><i class="sala_ring" aria-hidden="true"></i></button><p class="sala_cd" aria-live="polite"></p><div class="sala_end-row"><button class="sala_again" data-a="again" type="button">Ver outra vez</button><button class="sala_again" data-a="stay" type="button">Ficar aqui</button></div></div>
          <div class="sala_hud">
            <button class="sala_ic" data-a="toggle" data-pp type="button" aria-label="Pausa">${svg(ICON.pause, 'class="sala_ppi" ')}</button>
            <span class="sala_time">00:00 / 00:00</span>
            <div class="sala_scrub" role="slider" tabindex="0" aria-label="Posição no filme" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="sala_scrub-tr"><i class="sala_scrub-bf"></i><i class="sala_scrub-pl"></i></div><i class="sala_scrub-kn"></i></div>
            <button class="sala_ic" data-a="mute" type="button" aria-label="Tirar o som">${svg(ICON.som, 'class="sala_mui" ')}</button>
            <button class="sala_ic" data-a="fs" type="button" aria-label="Ecrã inteiro">${svg(ICON.ecra)}</button>
          </div>
        </div>
        <div class="sala_credits">
          <p class="sala_kicker"></p>
          <h2 id="sala-ct"></h2>
          <p class="sala_cm"></p>
          <nav aria-label="Outros filmes"><button data-a="prev" type="button">Anterior</button><button data-a="next" type="button">Seguinte</button></nav>
        </div>
        <p class="sala_rotate" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>Roda o telemóvel para ver em grande</p>
      </div>
      <button class="sala_lights" data-a="close" type="button">Acender as luzes</button>`,
    );
    document.body.append(room);
    const q = (s) => $(s, room);
    const scr = q(".sala_screen"),
      vid = q("video"),
      poster = q(".sala_poster"),
      sc = q(".sala_scrub"),
      pl = q(".sala_scrub-pl"),
      bf = q(".sala_scrub-bf"),
      kn = q(".sala_scrub-kn"),
      time = q(".sala_time"),
      pp = q("[data-pp]");
    let open = -1,
      lastFocus = null,
      idleT = 0,
      drag = false,
      tries = [];
    const isOpen = () => html.classList.contains("sala-dark");
    const S = (c) => {
      scr.classList.remove("is-ask", "is-playing", "is-paused", "is-ended");
      c && scr.classList.add(c);
    };
    /* a qualidade vem da largura real do ecrã; em telemóvel fica no máximo em 720p, para poupar dados */
    const renditions = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2),
        w = Math.max(scr.clientWidth, innerWidth < 900 ? Math.max(innerWidth, innerHeight) : 0) * dpr;
      const all = ["1080p", "720p", "480p"];
      const top = w >= 1600 && FINE ? 0 : w >= 900 ? 1 : 2;
      return all.slice(top);
    };
    const load = () => {
      const x = F[open];
      if (!x.g) return;
      tries = renditions();
      vid.src = SALA_CDN + x.g + "/play_" + tries.shift() + ".mp4";
    };
    on(vid, "error", () => {
      if (open < 0 || !vid.getAttribute("src")) return;
      const nx = tries.shift();
      if (!nx) return S("is-paused");
      const t = vid.currentTime;
      vid.src = SALA_CDN + F[open].g + "/play_" + nx + ".mp4";
      vid.currentTime = t;
      vid.play().catch(() => S("is-paused"));
    });
    const begin = () => {
      load();
      S("is-playing");
      vid.play().catch(() => S("is-paused"));
      nudge();
    };
    const setFilm = (i, f = 3) => {
      stopCd();
      const x = F[i];
      open = i;
      paint(poster, x, f);
      q(".sala_kicker").textContent = `${x.n} · ${x.k}`;
      q("#sala-ct").textContent = x.t;
      q(".sala_cm").textContent = `${x.w} · ${x.y} · ${x.d}`;
      q(".sala_nx").textContent = F[(i + 1) % F.length].t;
      vid.setAttribute("aria-label", x.t);
      vid.removeAttribute("src");
      vid.load();
      pl.style.transform = bf.style.transform = "scaleX(0)";
      kn.style.left = "0%";
      time.textContent = `00:00 / ${fmt(secs(x.d))}`;
      if (o.hash && isOpen() && x.slug) history.replaceState(history.state, "", "#" + x.slug);
      if (externos()) begin();
      else {
        S("is-ask");
        setTimeout(() => q('[data-a="yes"]').focus({ preventScroll: true }), 400);
      }
    };
    /* abrir: o ecrã nasce da fita (ou da imagem do cartão) e cresce até ao seu lugar */
    const flipFrom = (from, dir) => {
      if (RM || !from) return null;
      const a = from.getBoundingClientRect(),
        b = scr.getBoundingClientRect();
      if (!a.width || !b.width) return null;
      const k = [
        { transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` },
        { transform: "none" },
      ];
      return scr.animate(dir < 0 ? k.reverse() : k, {
        duration: dir < 0 ? 650 : 1000,
        easing: dir < 0 ? "cubic-bezier(.625,.05,0,1)" : "cubic-bezier(.16,1,.3,1)",
        fill: "both",
      });
    };
    /* click: quem carrega num filme, com o aviso à vista, está a pedir para o ver; isso vale como aceitar os conteúdos externos */
    const openFilm = (i, { from = null, f = 3, click = false } = {}) => {
      if (!F[i] || !F[i].g) return;
      lastFocus = document.activeElement;
      if (click && !externos()) setConsent("aceitar");
      stop();
      document.body.classList.add("lock");
      html.classList.add("sala-dark");
      setFilm(i, f);
      if (o.hash && F[i].slug) history.replaceState(history.state, "", "#" + F[i].slug);
      if (click && externos()) tryLandscape();
      if (!flipFrom(from, 1))
        scr.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], {
          duration: RM ? 1 : 800,
          easing: "cubic-bezier(.16,1,.3,1)",
        });
      requestAnimationFrame(() => html.classList.add("sala-shown"));
    };
    const reset = () => {
      stopCd();
      html.classList.remove("sala-dark", "sala-shown");
      document.body.classList.remove("lock");
      scr.getAnimations().forEach((a) => a.cancel());
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
      S();
      open = -1;
      start();
    };
    const close = () => {
      if (!isOpen()) return;
      vid.pause();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      try {
        screen.orientation?.unlock?.();
      } catch (e) {}
      const i = open;
      html.classList.remove("sala-shown");
      if (o.hash) history.replaceState(history.state, "", location.pathname + location.search);
      const done = () => {
        reset();
        (lastFocus && lastFocus.isConnected ? lastFocus : o.back(i))?.focus({ preventScroll: true });
      };
      const a = flipFrom(o.thumb(i), -1);
      if (a) a.onfinish = done;
      else
        scr.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.97)" }], {
          duration: RM ? 1 : 450,
          easing: "cubic-bezier(.625,.05,0,1)",
          fill: "forwards",
        }).onfinish = done;
    };
    cleanups.push(() => {
      if (isOpen()) reset();
      if (document.fullscreenElement === room) document.exitFullscreen().catch(() => {});
      clearTimeout(idleT);
      room.remove();
    });

    /* Android: ao carregar em ver com o telemóvel de pé, pede ecrã inteiro deitado. No iPhone basta rodar. */
    const tryLandscape = () => {
      if ((FINE && innerWidth >= 900) || !matchMedia("(orientation: portrait)").matches || !room.requestFullscreen) return;
      room
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => screen.orientation?.lock?.("landscape"))
        .catch(() => {});
    };
    const toggle = () => {
      if (scr.classList.contains("is-ask") || scr.classList.contains("is-ended")) return;
      if (!vid.getAttribute("src")) return begin();
      vid.paused ? vid.play().catch(() => {}) : vid.pause();
    };
    const mute = () => {
      vid.muted = !vid.muted;
      const b = q('[data-a="mute"]');
      b.setAttribute("aria-label", vid.muted ? "Pôr o som" : "Tirar o som");
      q(".sala_mui").setAttribute("d", vid.muted ? ICON.mudo : ICON.som);
    };
    const full = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (scr.requestFullscreen) scr.requestFullscreen().catch(() => {});
      else vid.webkitEnterFullscreen?.();
    };
    const go_ = (d) => setFilm((open + d + F.length) % F.length);
    on(room, "click", (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a;
      if (a === "close") close();
      else if (a === "yes") {
        setConsent("aceitar");
        begin();
        pp.focus({ preventScroll: true });
        tryLandscape();
      } else if (a === "toggle") toggle();
      else if (a === "prev") go_(-1);
      else if (a === "next") go_(1);
      else if (a === "stay") {
        stopCd();
        q('[data-a="stay"]').hidden = true;
      } else if (a === "again") {
        stopCd();
        vid.currentTime = 0;
        vid.play().catch(() => {});
      } else if (a === "mute") mute();
      else if (a === "fs") full();
    });

    /* comandos */
    const ppIcon = (paused) => {
      q(".sala_ppi").setAttribute("d", paused ? ICON.play : ICON.pause);
      pp.setAttribute("aria-label", paused ? "Continuar" : "Pausa");
    };
    on(vid, "play", () => {
      S("is-playing");
      ppIcon(false);
      nudge();
    });
    on(vid, "pause", () => {
      if (!vid.ended && vid.getAttribute("src")) {
        S("is-paused");
        ppIcon(true);
      }
    });
    /* no fim, o seguinte começa sozinho passados alguns segundos; o último filme não salta para o primeiro */
    const WAIT = 8;
    let cdT = 0;
    const stopCd = () => {
      clearInterval(cdT);
      cdT = 0;
      scr.classList.remove("is-cd");
      q(".sala_cd").textContent = "";
    };
    cleanups.push(stopCd);
    on(vid, "ended", () => {
      S("is-ended");
      const last = open === F.length - 1;
      q(".sala_go").textContent = last ? "Ver o primeiro" : "Ver o seguinte";
      q('[data-a="stay"]').hidden = last;
      q('.sala_end [data-a="next"]').focus({ preventScroll: true });
      if (last) return;
      let n = WAIT;
      const cd = q(".sala_cd");
      cd.textContent = `Começa daqui a ${n} s`;
      scr.style.setProperty("--wait", WAIT + "s");
      scr.classList.add("is-cd");
      cdT = setInterval(() => {
        n--;
        if (n > 0) cd.textContent = `Começa daqui a ${n} s`;
        else {
          stopCd();
          go_(1);
        }
      }, 1000);
    });
    const upd = () => {
      if (open < 0) return;
      const d = vid.duration || secs(F[open].d) || 1,
        p = Math.min(1, vid.currentTime / d);
      pl.style.transform = `scaleX(${p})`;
      kn.style.left = p * 100 + "%";
      time.textContent = `${fmt(vid.currentTime)} / ${fmt(d)}`;
      sc.setAttribute("aria-valuenow", Math.round(p * 100));
      sc.setAttribute("aria-valuetext", fmt(vid.currentTime));
    };
    on(vid, "timeupdate", upd);
    on(vid, "progress", () => {
      if (vid.buffered.length && vid.duration)
        bf.style.transform = `scaleX(${vid.buffered.end(vid.buffered.length - 1) / vid.duration})`;
    });
    on(vid, "click", () => {
      if (FINE) toggle();
      else if (scr.classList.contains("is-idle")) nudge();
      else toggle();
    });
    const seek = (e) => {
      const r = sc.getBoundingClientRect(),
        p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      if (vid.duration) vid.currentTime = p * vid.duration;
      upd();
    };
    on(sc, "pointerdown", (e) => {
      drag = true;
      sc.classList.add("is-drag");
      sc.setPointerCapture(e.pointerId);
      seek(e);
    });
    on(sc, "pointermove", (e) => drag && seek(e));
    const up = () => {
      drag = false;
      sc.classList.remove("is-drag");
      nudge();
    };
    on(sc, "pointerup", up);
    on(sc, "pointercancel", up);
    on(sc, "keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      e.stopPropagation();
      vid.currentTime += e.key === "ArrowRight" ? 5 : -5;
      upd();
    });
    /* os comandos somem quando o filme corre e ninguém mexe */
    const nudge = () => {
      scr.classList.remove("is-idle");
      clearTimeout(idleT);
      idleT = setTimeout(() => {
        if (!drag && !vid.paused) scr.classList.add("is-idle");
      }, 2400);
    };
    on(scr, "pointermove", nudge);
    on(scr, "pointerdown", nudge);

    /* teclado: Esc fecha, espaço ou K pausa, setas andam 5 s, M som, F ecrã inteiro; o foco fica preso na sala */
    on(document, "keydown", (e) => {
      if (!isOpen()) return;
      if (e.key === "Escape" && !document.fullscreenElement) return close();
      if (e.target.closest("button,a") && (e.key === " " || e.key === "Enter")) return;
      if (e.key === " " || e.key === "k") {
        e.preventDefault();
        toggle();
        nudge();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (!vid.getAttribute("src")) return;
        vid.currentTime += e.key === "ArrowRight" ? 5 : -5;
        nudge();
      } else if (e.key === "m") mute();
      else if (e.key === "f") full();
      else if (e.key === "Tab") {
        const f = $$("button,a,[tabindex='0']", room).filter((x) => x.offsetParent || x.getClientRects().length);
        const a = f[0],
          z = f[f.length - 1];
        if (!room.contains(document.activeElement)) {
          e.preventDefault();
          a.focus();
        } else if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    });

    return { openFilm, setFilm, isOpen, cur: () => open };
  }

  function arquivo(m) {
    const list = $(".sala_list", m),
      rows = $$(".sala_row", m);
    if (!list || !rows.length) return;
    const secs = (d) => {
      const p = (d || "").trim().split(":").map(Number);
      return p.length === 2 && !p.some(isNaN) ? p[0] * 60 + p[1] : 0;
    };
    const fmt = (s) => {
      s = Math.max(0, s | 0);
      return String((s / 60) | 0).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    };
    const txt = (r, s) => ($(s, r)?.textContent || "").trim();
    const src = (r, s) => {
      const i = $(s, r);
      return i && !i.classList.contains("w-dyn-bind-empty") ? i.getAttribute("src") || "" : "";
    };
    const F = rows.map((r, i) => {
      const y = txt(r, '[data-f="ano"]'),
        g = (r.dataset.bunny || "").match(GUID);
      return {
        r,
        li: r.closest(".sala_item") || r,
        i,
        n: txt(r, ".sala_n"),
        t: txt(r, ".sala_t"),
        w: txt(r, '[data-f="onde"]'),
        y: y || "sem data",
        d: txt(r, '[data-f="dura"]'),
        k: txt(r, ".sala_k"),
        slug: r.dataset.slug || "",
        g: g && g[0],
        fita: src(r, ".sala_fita"),
        capa: src(r, ".sala_capa"),
      };
    });

    /* cada linha: ligação própria (#slug), rótulo completo para leitores de ecrã e a linha de baixo do cartão no telemóvel */
    F.forEach((x) => {
      const ano = $('[data-f="ano"]', x.r);
      /* sem ano, a célula fica com "s/d"; o Webflow esconde campos vazios, por isso tira-se essa marca */
      if (ano && !ano.textContent.trim()) {
        ano.textContent = "s/d";
        ano.classList.remove("w-dyn-bind-empty");
      }
      x.r.setAttribute("href", "#" + x.slug);
      x.r.setAttribute("aria-label", `${x.t}, ${x.w}, ${x.y}, ${x.d}`);
      x.r.dataset.i = x.i;
      const k = $(".sala_k", x.r);
      if (k) {
        k.dataset.meta = `  ·  ${x.y}  ·  ${x.d}`;
        if (!$("i", k)) k.insertAdjacentHTML("beforeend", '<i aria-hidden="true">Ver</i>');
      }
    });

    /* prateleiras, com contagem, e o total de filmes e minutos */
    const shelf = $(".sala_shelf", m),
      count = $(".sala_count", m);
    const countTxt = (a) => {
      const s = a.reduce((t, x) => t + secs(x.d), 0);
      return `${a.length} ${a.length === 1 ? "filme" : "filmes"}, ${Math.floor(s / 60)} min ${s % 60} s`;
    };
    if (count) count.textContent = countTxt(F);
    if (shelf) {
      const ks = [...new Set([...PRATELEIRAS, ...F.map((x) => x.k)])].filter((k) => F.some((x) => x.k === k));
      shelf.innerHTML = [["*", "Tudo", F.length], ...ks.map((k) => [k, k, F.filter((x) => x.k === k).length])]
        .map(
          ([k, l, c], j) =>
            `<button type="button" data-k="${k}" aria-pressed="${j === 0}">${l}<sup aria-hidden="true">${c}</sup><span class="u-sr-only"> (${c})</span></button>`,
        )
        .join("");
      $$(".u-sr-only", shelf).forEach((s) => (s.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"));
      on(shelf, "click", (e) => {
        const b = e.target.closest("button[data-k]");
        if (!b || b.getAttribute("aria-pressed") === "true") return;
        $$("button", shelf).forEach((o) => o.setAttribute("aria-pressed", o === b));
        const k = b.dataset.k,
          before = new Map(F.map((x) => [x, x.li.hidden ? null : x.li.getBoundingClientRect().top]));
        F.forEach((x) => (x.li.hidden = !(k === "*" || x.k === k)));
        if (count) count.textContent = countTxt(F.filter((x) => !x.li.hidden));
        hide();
        if (RM) return;
        let j = 0;
        F.forEach((x) => {
          if (x.li.hidden) return;
          const was = before.get(x),
            now = x.li.getBoundingClientRect().top;
          if (was == null)
            x.li.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], {
              duration: 700,
              delay: 60 * j,
              easing: "cubic-bezier(.16,1,.3,1)",
              fill: "backwards",
            });
          else if (was !== now)
            x.li.animate([{ transform: `translateY(${was - now}px)` }, { transform: "none" }], {
              duration: 800,
              easing: "cubic-bezier(.625,.05,0,1)",
            });
          j++;
        });
      });
    }

    /* entrada: os títulos sobem um a um quando a lista aparece */
    const titles = F.map((x) => $(".sala_t", x.r)).filter(Boolean);
    if (!RM && titles.length) {
      gsap.set(titles, { yPercent: 108 });
      when(list, () =>
        gsap.to(titles, { yPercent: 0, duration: 1.1, stagger: 0.07, ease: "out", delay: 0.12, clearProps: "transform" }),
      );
    }

    /* ---------- a fita: y preso à linha, x segue o rato com atraso e inclina com a velocidade ---------- */
    const reel = el("div", "sala_reel", { "aria-hidden": "true" }, '<span class="sala_tc">00:00</span>');
    const tc = $(".sala_tc", reel);
    document.body.append(reel);
    cleanups.push(() => reel.remove());
    const wide = () => FINE && innerWidth >= 900;
    let cur = -1,
      fr = 0,
      tick = 0,
      mx = innerWidth / 2,
      ty = 0,
      rx = mx,
      ry = 0,
      rot = 0,
      lo = 0,
      hi = 0;
    const loaded = new Set();
    const sprite = (x) => {
      if (x.fita && !loaded.has(x.fita)) {
        loaded.add(x.fita);
        const im = new Image();
        im.decoding = "async";
        im.src = x.fita;
      }
    };
    const paint = (node, x, f) => {
      if (x.fita) {
        node.classList.remove("is-capa");
        node.style.backgroundImage = `url("${x.fita}")`;
        node.style.backgroundPosition = `${(f * 100) / 7}% 0`;
      } else {
        node.classList.add("is-capa");
        node.style.backgroundImage = x.capa ? `url("${x.capa}")` : "";
      }
    };
    const step = () => {
      if (cur < 0) return;
      paint(reel, F[cur], fr);
      tc.textContent = fmt((secs(F[cur].d) * (fr + 0.5)) / 8);
      fr = (fr + 1) % 8;
    };
    /* a fita fica sempre logo abaixo da linha (ou acima, sem espaço) e nunca entra nas colunas de dados */
    const bounds = (i) => {
      const r = F[i].r,
        w = reel.offsetWidth,
        meta = $$(".sala_m, .sala_k", r)
          .map((e) => e.getBoundingClientRect())
          .filter((b) => b.width)[0];
      lo = $(".sala_t-mask", r).getBoundingClientRect().left;
      hi = Math.max(lo, (meta ? meta.left : innerWidth) - w - 40);
    };
    const anchorY = (i) => {
      const r = F[i].r.getBoundingClientRect(),
        h = reel.offsetHeight;
      return r.bottom + h + 12 < innerHeight ? r.bottom + h / 2 + 12 : r.top - h / 2 - 12;
    };
    const show = (i) => {
      if (i === cur) return;
      const firstShow = cur < 0;
      cur = i;
      F.forEach((x) => x.r.classList.toggle("is-on", x.i === i));
      list.classList.add("is-hov");
      fr = 0;
      clearInterval(tick);
      if (F[i].fita) reel.style.backgroundSize = "";
      else reel.style.backgroundSize = "cover";
      step();
      if (!RM && F[i].fita) tick = setInterval(step, 420);
      bounds(i);
      ty = anchorY(i);
      if (firstShow) {
        ry = ty;
        rx = Math.min(Math.max(mx - reel.offsetWidth / 2, lo), hi);
      }
      reel.classList.add("is-on");
    };
    const hide = () => {
      cur = -1;
      clearInterval(tick);
      reel.classList.remove("is-on");
      list.classList.remove("is-hov");
      F.forEach((x) => x.r.classList.remove("is-on"));
    };
    cleanups.push(() => clearInterval(tick));
    on(list, "pointerover", (e) => {
      if (!wide() || e.pointerType === "touch") return;
      const r = e.target.closest(".sala_row");
      if (r) {
        sprite(F[+r.dataset.i]);
        show(+r.dataset.i);
      }
    });
    on(list, "pointerleave", hide);
    on(list, "focusin", (e) => {
      const r = e.target.closest(".sala_row");
      r && sprite(F[+r.dataset.i]);
    });
    on(window, "pointermove", (e) => (mx = e.clientX), { passive: true });
    on(window, "scroll", () => cur >= 0 && (ty = anchorY(cur)), { passive: true });
    const loop = () => {
      if (cur < 0 && !reel.classList.contains("is-on")) return;
      const h = reel.offsetHeight,
        tx = Math.min(Math.max(mx - reel.offsetWidth / 2, lo), hi),
        px = rx;
      rx += (tx - rx) * (RM ? 1 : 0.12);
      ry += (ty - ry) * (RM ? 1 : 0.16);
      rot += ((rx - px) * 0.35 - rot) * 0.1;
      rot = Math.max(-4, Math.min(4, rot));
      reel.style.transform = `translate3d(${rx}px,${ry - h / 2}px,0) rotate(${RM ? 0 : rot}deg)`;
    };
    gsap.ticker.add(loop);
    cleanups.push(() => gsap.ticker.remove(loop));


    /* a sala */
    const thumbOf = (i) => {
      const t = $(".sala_thumb", F[i].r);
      return t && t.offsetParent && t.getBoundingClientRect().bottom > 0 && t.getBoundingClientRect().top < innerHeight ? t : null;
    };
    const R = salaRoom(F, { thumb: thumbOf, back: (i) => F[i].r, hash: true });
    on(list, "click", (e) => {
      const r = e.target.closest(".sala_row");
      if (!r || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const i = +r.dataset.i,
        fromReel = cur === i && reel.classList.contains("is-on");
      const f = fromReel ? (fr + 7) % 8 : 3,
        from = fromReel ? reel : thumbOf(i);
      hide();
      R.openFilm(i, { from, f, click: true });
    });

    /* o aviso fica à vista antes do clique: carregar num filme é aceitar os conteúdos externos */
    const bar = $(".sala_bar", m);
    if (!externos() && bar && !$(".sala_note", m))
      bar.insertAdjacentHTML(
        "afterend",
        '<p class="sala_note">Os filmes vêm da Bunny, um serviço de fora do site. Ao carregar num filme, aceitas ver conteúdos externos. <a href="/cookies">Saber mais</a></p>',
      );

    /* ligação direta: /arquivo#o-sino abre o filme (sem clique, pede licença primeiro) */
    const fromHash = () => {
      const s = decodeURIComponent(location.hash.slice(1));
      const x = s && F.find((f) => f.slug === s);
      if (x && R.cur() !== x.i) {
        if (R.isOpen()) R.setFilm(x.i);
        else R.openFilm(x.i);
      }
    };
    on(window, "hashchange", fromHash);
    if (location.hash.length > 1) gate.then(inCtx(() => setTimeout(fromHash, 350)));
  }

  /* ================= cantos do main =================
     O main tem cantos redondos em baixo, por cima do rodapé. Se o fundo dele for claro e a última secção escura,
     o contorno do canto mostra uma linha clara. Por baixo da última secção, o main passa a ter a cor dela. */
  function fundoFinal(m) {
    const last = m.lastElementChild,
      foot = $(".footer_component");
    if (!last) return;
    /* algumas secções só ganham a cor com o scroll: lê-se a cor quando o rodapé está para aparecer */
    const apply = () => {
      const c = getComputedStyle(last).backgroundColor,
        a = c.match(/[\d.]+/g);
      if (!a || (a.length > 3 && +a[3] < 0.99)) return;
      /* só por baixo da última secção: as secções transparentes de cima continuam no fundo do main */
      const g = `linear-gradient(to top, ${c} ${last.offsetHeight + 2}px, transparent 0)`;
      if (m.style.backgroundImage !== g) m.style.backgroundImage = g;
    };
    apply();
    if (foot) ScrollTrigger.create({ trigger: foot, start: "top bottom", onEnter: apply, onEnterBack: apply, onRefresh: apply });
    cleanups.push(() => (m.style.backgroundImage = ""));
  }

  /* ================= MOUNT ================= */
  let ro = null,
    rzT = 0,
    lastH = 0,
    bodyCls = "";
  function mount(firstLoad) {
    const m = $("main"),
      page = m.dataset.page;
    if (bodyCls) document.body.classList.remove(bodyCls);
    bodyCls = m.dataset.cls || "";
    if (bodyCls) document.body.classList.add(bodyCls);
    document.body.dataset.page = page;
    setCurrent(fileOf(location));
    dots(m);
    let ready;
    const c = (ctx = gsap.context(() => {
      propPrep(m);
      ready = {
        home,
        sobre,
        rostos,
        rosto,
        caminhada,
        agenda,
        contactos,
        graca,
        arquivo,
      }[page]?.(m, firstLoad);
      join(m);
      propAfter(m);
    }));
    const rest = () => {
      if (ctx !== c) return;
      c.add(() => {
        legalSpy(m);
        filme(m);
        salaHome(m);
        lanterna(m);
        anoCaminhada(m);
        ({ sobre: sobreProp, caminhada: caminhadaProp })[page]?.(m);
        reveal(m);
        fundoFinal(m);
        navInit(m.dataset.tema || "");
        footer();
      });
      requestAnimationFrame(() => ScrollTrigger.refresh());
    };
    /* on the first load the page is already on screen: give the main thread back between the two
       halves so a tap is never kept waiting. Between pages the cover hides everything, so run it in one go. */
    if (firstLoad) setTimeout(rest, 0);
    else rest();
    /* late images or fonts change the page height: measure again */
    if (ro) ro.disconnect();
    lastH = m.offsetHeight;
    ro = new ResizeObserver(() => {
      const h = m.offsetHeight;
      if (Math.abs(h - lastH) < 4) return;
      lastH = h;
      clearTimeout(rzT);
      rzT = setTimeout(() => ScrollTrigger.refresh(), 220);
    });
    ro.observe(m);
    return ready;
  }
  const boot = () => {
    $$('svg[viewBox="0 0 268 298"]').forEach((s) => s.setAttribute("viewBox", "0 0 292 298"));
    {
      const lr = $(".loader_rect");
      lr && lr.setAttribute("width", 300);
    }
    dots();
    menuInit();
    drawer();
    propNav();
    propMenu();
    cookieBar();
    gsap.set([pa, pb], { y: 0, yPercent: 101 });
    const ldOn = html.classList.contains("ld-on");
    if (!ldOn && !html.classList.contains("first")) {
      gsap.set(pb, { yPercent: 0 });
      gsap.set(pc, { autoAlpha: 1, y: 0 });
      pt.classList.add("on");
      stop();
    }
    html.classList.add("app");
    newGate();
    /* a new task for the page itself, so the setup above and the page do not add up to one long task */
    setTimeout(() => {
      const ready = mount(true) || Promise.resolve();
      if (ldOn) loader(ready);
      else if (html.classList.contains("first")) {
        /* nothing covers the first page: it is already on screen, so the reveals may start now */
        openGate();
        start();
      } else
        Promise.race([ready, wait(1100)])
          .then(() => wait(250))
          .then(uncover);
    }, 0);
    if (location.hash === "#socio") setTimeout(openDrawer, ldOn ? 5400 : 1400);
    addEventListener("load", () => ScrollTrigger.refresh());
  };
  (document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, wait(1500)])
    : Promise.resolve()
  ).then(() => requestAnimationFrame(boot));
})();
