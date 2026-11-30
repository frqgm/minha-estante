(() => {
  "use strict";

  // ---------- Constantes ----------
  const STATUS = [
    { id: "para-ler", label: "Para ler" },
    { id: "lendo", label: "Lendo" },
    { id: "lido", label: "Lido" },
    { id: "emprestado", label: "Emprestado" },
  ];
  const statusLabel = id => (STATUS.find(s => s.id === id) || STATUS[0]).label;

  const SALE_MODES = [
    { id: "venda", label: "Venda" },
    { id: "troca", label: "Troca" },
    { id: "venda-ou-troca", label: "Venda ou troca" },
    { id: "doacao", label: "Doação" },
  ];
  const SALE_STATUS = [
    { id: "disponivel", label: "Disponível" },
    { id: "reservado", label: "Reservado" },
    { id: "concluido", label: "Concluído" },
  ];
  const CONDITIONS = [
    { id: "novo", label: "Novo" },
    { id: "otimo", label: "Ótimo" },
    { id: "bom", label: "Bom" },
    { id: "regular", label: "Regular" },
    { id: "desgastado", label: "Desgastado" },
  ];
  const lbl = (list, id) => (list.find(x => x.id === id) || {}).label || "";

  const DEFAULT_CATS = [
    "Romance e ficção", "Fantasia", "Ficção científica", "Suspense e policial", "Terror", "Clássicos", "Poesia",
    "HQ e mangá", "Infantil e juvenil", "Biografia", "História", "Filosofia", "Ciências", "Negócios",
    "Autoajuda", "Religião", "Técnicos e estudo", "Arte e design", "Culinária", "Viagem",
  ];
  // Traduz os gêneros que vêm da internet para categorias. Para cada gênero vale a primeira regra que bater.
  const CAT_RULES = [
    [/fantas/i, "Fantasia"],
    [/science fiction|fic[cç][aã]o cient|sci-fi|dystop|distop/i, "Ficção científica"],
    [/myster|thriller|crime|detective|suspense|policia/i, "Suspense e policial"],
    [/horror|terror/i, "Terror"],
    [/comic|graphic novel|mang[aá]|quadrinho|\bhqs?\b/i, "HQ e mangá"],
    [/juvenile|young adult|children|infant|juvenil/i, "Infantil e juvenil"],
    [/poetry|poesia|poems/i, "Poesia"],
    [/biograph|memoir|biografia|mem[oó]rias/i, "Biografia"],
    [/histor/i, "História"],
    [/philosoph|filosof/i, "Filosofia"],
    [/self-help|autoajuda|auto-ajuda|desenvolvimento pessoal|personal growth/i, "Autoajuda"],
    [/business|econom|neg[oó]cio|administra|finan/i, "Negócios"],
    [/religio|bible|b[ií]blia|christian|crist|esp[ií]rit|theolog|teolog/i, "Religião"],
    [/computer|technolog|engineering|inform[aá]tica|programa|tecnolog|engenharia|education|study aids|did[aá]tic/i, "Técnicos e estudo"],
    [/science|ci[eê]ncia|mathemat|matem[aá]t|physics|f[ií]sica|biolog|chemis|qu[ií]mic|nature|medic/i, "Ciências"],
    [/\bart\b|arte|design|photograph|fotograf|architect|arquitet|music|m[uú]sica/i, "Arte e design"],
    [/cook|culin|receita|gastronom/i, "Culinária"],
    [/travel|viage|turismo/i, "Viagem"],
    [/classic|cl[aá]ssico/i, "Clássicos"],
    [/fiction|fic[cç][aã]o|romance|novel|literat|contos|short stories/i, "Romance e ficção"],
  ];
  const LANGS = { pt: "Português", "pt-BR": "Português", en: "Inglês", es: "Espanhol", fr: "Francês", it: "Italiano", de: "Alemão", ja: "Japonês" };
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const money = v => (v == null || v === "" || isNaN(v) ? "" : brl.format(v));
  const parseMoney = s => {
    const t = String(s || "").replace(/[^\d,.-]/g, "");
    if (!t) return null;
    const n = parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };

  const APP_VERSION = "2026-12-01c (recorte da capa)";
  // Datas locais no formato aaaa-mm-dd
  const pad = n => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const dayNum = s => { const [y, m, d] = String(s).split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const daysBetween = (a, b) => Math.round(dayNum(b) - dayNum(a));
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const fmtDate = s => { if (!s) return ""; const [y, m, d] = s.split("-"); return `${d}/${m}/${y}`; };
  const fmtShort = s => { const [, m, d] = s.split("-"); return `${+d} ${MONTHS[+m - 1].slice(0, 3)}`; };
  function ago(days) {
    if (days == null) return "sem data";
    if (days <= 0) return "desde hoje";
    if (days === 1) return "há 1 dia";
    if (days < 60) return `há ${days} dias`;
    const m = Math.round(days / 30.4);
    return m < 24 ? `há ${m} meses` : `há ${Math.round(days / 365)} anos`;
  }
  const LATE_DAYS = 60;
  function loanInfo(b) {
    const days = b.lentAt ? daysBetween(b.lentAt, today()) : null;
    const late = b.lentDue ? b.lentDue < today() : days != null && days > LATE_DAYS;
    return { days, late };
  }

  const state = {
    books: [], cats: DEFAULT_CATS.slice(), loaded: false,
    view: "estante", status: "todos", saleStatus: "ativos",
    q: "", sort: "recent",
    facets: {}, minRating: 0,
    groupBy: "cat", mode: "spines", year: new Date().getFullYear(),
  };

  // ---------- Armazenamento (IndexedDB) ----------
  const store = (() => {
    let dbp;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open("minha-estante", 2);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("books")) db.createObjectStore("books", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (name, mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction(name, mode);
        const req = fn(t.objectStore(name));
        t.oncomplete = () => res(req && "result" in req ? req.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    };
    const getMeta = async k => { const r = await tx("meta", "readonly", s => s.get(k)); return r ? r.value : undefined; };
    const setMeta = (k, value) => tx("meta", "readwrite", s => s.put({ key: k, value }));
    // Toda alteração feita pelo usuário avisa a sincronização (quiet = escrita feita pela própria sincronização)
    const changed = r => { try { onLocalChange(); } catch {} return r; };
    return {
      all: () => tx("books", "readonly", s => s.getAll()),
      put: (b, quiet) => tx("books", "readwrite", s => s.put(b)).then(r => quiet ? r : changed(r)),
      putMany: (list, quiet) => tx("books", "readwrite", s => { list.forEach(b => s.put(b)); return null; }).then(r => quiet ? r : changed(r)),
      del: async (id, quiet) => {
        const r = await tx("books", "readwrite", s => s.delete(id));
        if (!quiet) {
          // Lembra que o livro foi apagado, para a exclusão chegar aos outros aparelhos
          const d = (await getMeta("deleted")) || {};
          d[id] = new Date().toISOString();
          await setMeta("deleted", d);
          changed();
        }
        return r;
      },
      getMeta, setMeta,
    };
  })();
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  async function reload() {
    try {
      const [books, cats] = await Promise.all([store.all(), store.getMeta("categories")]);
      state.books = books;
      if (Array.isArray(cats)) state.cats = cats;
    } catch { state.books = []; toast("Não foi possível abrir os dados salvos neste navegador."); }
    state.loaded = true;
    render();
  }
  async function saveCats() {
    try { await store.setMeta("categories", state.cats); await store.setMeta("categoriesAt", new Date().toISOString()); onLocalChange(); } catch {}
  }

  // ---------- DOM ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== "list") el[k] = v;
      else el.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
    return el;
  }
  const $ = id => document.getElementById(id);
  function svg(inner) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.innerHTML = inner; // apenas marcação fixa
    return s;
  }
  const xIcon = () => svg('<path d="M6 6l12 12M18 6 6 18"/>');
  function toast(msg) {
    const t = h("div", { class: "toast", role: "status" }, msg);
    (sheet.open ? sheet : document.body).append(t);
    setTimeout(() => t.remove(), 3000);
  }
  const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  // ---------- ISBN ----------
  function isbn13ok(s) {
    if (!/^\d{13}$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += (+s[i]) * (i % 2 ? 3 : 1);
    return (10 - (sum % 10)) % 10 === +s[12];
  }
  function isbn10ok(s) {
    if (!/^\d{9}[\dX]$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (s[i] === "X" ? 10 : +s[i]) * (10 - i);
    return sum % 11 === 0;
  }
  function to13(s10) {
    const core = "978" + s10.slice(0, 9);
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += (+core[i]) * (i % 2 ? 3 : 1);
    return core + ((10 - (sum % 10)) % 10);
  }
  function normIsbn(raw) {
    const s = String(raw || "").toUpperCase().replace(/[^0-9X]/g, "");
    if (s.length === 13 && /^97[89]/.test(s) && isbn13ok(s)) return s;
    if (s.length === 10 && isbn10ok(s)) return to13(s);
    return null;
  }
  const fmtIsbn = s => s && s.length === 13 ? `${s.slice(0, 3)}-${s.slice(3, 12)}-${s[12]}` : (s || "");

  // ---------- Imagens e leitura do código ----------
  // Fotos de celular podem ter 12–50 megapixels. Pedimos ao navegador para já decodificar reduzido
  // (onde ele suporta), para não estourar a memória do aparelho.
  async function loadBitmap(file, maxSide) {
    if (maxSide && typeof createImageBitmap === "function") {
      try { return await createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: maxSide, resizeQuality: "high" }); } catch {}
    }
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch {
      const url = URL.createObjectURL(file);
      try { const img = new Image(); img.src = url; await img.decode(); return img; }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
  }
  function drawScaled(src, maxSide, rot = 0) {
    const w0 = src.width, h0 = src.height;
    const k = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.round(w0 * k), hh = Math.round(h0 * k);
    const c = document.createElement("canvas");
    const swap = rot % 180 !== 0;
    c.width = swap ? hh : w; c.height = swap ? w : hh;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rot * Math.PI / 180);
    ctx.drawImage(src, -w / 2, -hh / 2, w, hh);
    return c;
  }
  const freeBitmap = bmp => { try { bmp && bmp.close && bmp.close(); } catch {} };

  async function makeDetector() {
    if (!("BarcodeDetector" in window)) return null;
    try {
      const fmts = await BarcodeDetector.getSupportedFormats();
      return fmts.includes("ean_13") ? new BarcodeDetector({ formats: ["ean_13"] }) : null;
    } catch { return null; }
  }
  function makeZxing(tryHarder) {
    const Z = window.ZXing;
    if (!Z) return null;
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13]);
    if (tryHarder) hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const reader = new Z.MultiFormatReader();
    reader.setHints(hints);
    return canvas => {
      try {
        const bb = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
        return reader.decodeWithState(bb).getText();
      } catch { return null; }
    };
  }
  async function decodeFromPhoto(bmp) {
    const det = await makeDetector();
    if (det) {
      for (const side of [1600, 2400]) {
        try {
          const res = await det.detect(drawScaled(bmp, side));
          for (const r of res) { const i = normIsbn(r.rawValue); if (i) return i; }
        } catch {}
      }
    }
    const zx = makeZxing(true);
    if (zx) {
      for (const side of [1400, 900, 2200]) {
        for (const rot of [0, 90]) {
          const i = normIsbn(zx(drawScaled(bmp, side, rot)));
          if (i) return i;
          await new Promise(r => setTimeout(r, 0));
        }
      }
    }
    return null;
  }

  let scan = null;
  function stopScanner() {
    if (!scan) return;
    scan.stopped = true;
    scan.stream.getTracks().forEach(t => t.stop());
    scan = null;
  }
  async function startScanner(box, onFound, opts = {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("sem câmera");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    if (!box.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    const video = h("video", { muted: true, autoplay: true });
    video.setAttribute("playsinline", "");
    video.srcObject = stream;
    box.prepend(video);
    const me = { stream, stopped: false };
    scan = me;
    try { await video.play(); } catch {}
    const det = await makeDetector();
    const zx = det ? null : makeZxing(false);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const tick = async () => {
      if (me.stopped) return;
      let raw = null;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          if (det) {
            const r = await det.detect(video);
            raw = r[0] && r[0].rawValue;
          } else if (zx) {
            const vw = video.videoWidth, vh = video.videoHeight;
            const cw = vw * 0.85, ch = vh * 0.5;
            const k = Math.min(1, 1100 / cw);
            canvas.width = Math.round(cw * k); canvas.height = Math.round(ch * k);
            ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
            raw = zx(canvas);
          }
        }
      } catch {}
      if (me.stopped) return;
      const i = normIsbn(raw);
      if (i && opts.continuous) {
        const now = Date.now();
        if (i !== me.last || now - me.lastAt > 4000) {
          me.last = i; me.lastAt = now;
          box.classList.remove("hit"); void box.offsetWidth; box.classList.add("hit");
          onFound(i);
          setTimeout(tick, 900);
          return;
        }
      } else if (i) {
        stopScanner();
        try { navigator.vibrate && navigator.vibrate(80); } catch {}
        onFound(i);
        return;
      }
      setTimeout(tick, det ? 120 : 180);
    };
    tick();
  }

  // ---------- Busca na internet ----------
  async function fetchJson(url, ms = 9000) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(url, { signal: c.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const plain = s => {
    if (!s) return null;
    const d = new DOMParser().parseFromString(String(s), "text/html");
    return (d.body.textContent || "").replace(/\s+/g, " ").trim() || null;
  };
  const https = u => (u ? String(u).replace(/^http:/, "https:") : null);
  const yearOf = s => { const m = String(s || "").match(/\d{4}/); return m ? +m[0] : null; };

  async function fromBrasilApi(isbn) {
    const j = await fetchJson(`https://brasilapi.com.br/api/isbn/v1/${isbn}`);
    if (!j || !j.title) return null;
    return {
      src: "BrasilAPI", title: j.title, subtitle: j.subtitle, authors: j.authors || [], publisher: j.publisher,
      year: yearOf(j.year), pages: j.page_count, synopsis: plain(j.synopsis), genres: j.subjects || [], cover: https(j.cover_url),
    };
  }
  async function fromGoogle(isbn) {
    const j = await fetchJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
    const v = j.items && j.items[0] && j.items[0].volumeInfo;
    if (!v) return null;
    const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
    return {
      src: "Google Books", title: v.title, subtitle: v.subtitle, authors: v.authors || [], publisher: v.publisher,
      year: yearOf(v.publishedDate), pages: v.pageCount, synopsis: plain(v.description), genres: v.categories || [],
      language: LANGS[v.language] || v.language, cover: img ? https(img).replace("&edge=curl", "") : null,
    };
  }
  async function fromOpenLibrary(isbn) {
    const j = await fetchJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    const v = j["ISBN:" + isbn];
    if (!v) return null;
    return {
      src: "Open Library", title: v.title, subtitle: v.subtitle, authors: (v.authors || []).map(a => a.name),
      publisher: v.publishers && v.publishers[0] && v.publishers[0].name, year: yearOf(v.publish_date), pages: v.number_of_pages,
      genres: (v.subjects || []).slice(0, 8).map(s => s.name), cover: v.cover && https(v.cover.large || v.cover.medium),
    };
  }
  function suggestCats(genres) {
    const out = new Set();
    for (const g of genres || []) {
      for (const [re, cat] of CAT_RULES) {
        if (re.test(g)) { if (state.cats.includes(cat)) out.add(cat); break; }
      }
    }
    return [...out].slice(0, 3);
  }
  async function lookup(isbn) {
    const results = await Promise.allSettled([fromBrasilApi(isbn), fromGoogle(isbn), fromOpenLibrary(isbn)]);
    const found = results.filter(r => r.status === "fulfilled" && r.value).map(r => r.value);
    const offline = results.every(r => r.status === "rejected");
    if (!found.length) return { found: false, offline };
    const pick = k => { for (const f of found) { const v = f[k]; if (Array.isArray(v) ? v.length : (v != null && v !== "")) return v; } return Array.isArray(found[0][k]) ? [] : null; };
    const allGenres = [...new Set(found.flatMap(f => f.genres || []))];
    return {
      found: true,
      sources: found.map(f => f.src),
      data: {
        isbn, title: pick("title"), subtitle: pick("subtitle"), authors: pick("authors") || [], publisher: pick("publisher"),
        year: pick("year"), pages: pick("pages"), language: pick("language"), genres: (pick("genres") || []).slice(0, 6),
        categories: suggestCats(allGenres), synopsis: pick("synopsis"), coverUrl: pick("cover"),
      },
    };
  }

  // ---------- Capas ----------
  const blobUrls = new Map();
  function coverSrc(b) {
    if (typeof b.coverData === "string" && b.coverData.startsWith("data:image/")) return b.coverData;
    if (b.coverBlob instanceof Blob) {
      const cached = blobUrls.get(b.id);
      if (cached && cached.blob === b.coverBlob) return cached.url;
      if (cached) URL.revokeObjectURL(cached.url);
      const url = URL.createObjectURL(b.coverBlob);
      blobUrls.set(b.id, { blob: b.coverBlob, url });
      return url;
    }
    return b.coverUrl || null;
  }
  // Cores de lombada (tecido de encadernação). Cada livro ganha sempre a mesma, a partir do seu id.
  const SPINE_COLORS = ["#7b2d2d", "#1f3a5f", "#2f5d4a", "#c9a227", "#5b3a6b", "#b5562f", "#2a6f73", "#e9dfc4",
    "#3b3b3b", "#8c4a5a", "#4f6b2f", "#d98b5f", "#274b7a", "#a33b55", "#efe3b8", "#556b6b"];
  function hashStr(s) { let x = 2166136261; for (const ch of String(s)) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
  function textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150 ? "#2a1a0c" : "#fbf3e2";
  }
  function looks(b) {
    const k = hashStr(b.id || b.isbn || b.title || "?");
    const c = SPINE_COLORS[k % SPINE_COLORS.length];
    const t = textOn(c);
    const light = t === "#2a1a0c";
    return { k, c, t, band: light ? "rgba(90,60,20,.55)" : "rgba(240,200,110,.8)", band2: light ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.14)" };
  }
  function genCover(b, small) {
    const L = looks(b);
    const g = h("div", { class: "gen", style: `--c:${L.c};--t:${L.t}` },
      h("div", {}, h("div", { class: "gt" }, b.title || "Sem título"), h("div", { class: "rule" })),
      h("div", { class: "ga" }, (b.authors || []).join(", ")));
    if (small) g.querySelector(".gt").style.fontSize = "12px";
    return g;
  }
  function coverEl(b, small) {
    const box = h("div", { class: "cover" });
    const src = coverSrc(b);
    if (src) {
      const img = h("img", { src, alt: "", loading: "lazy", referrerPolicy: "no-referrer" });
      img.addEventListener("error", () => img.replaceWith(genCover(b, small)));
      img.addEventListener("load", () => { if (img.naturalWidth < 10) img.replaceWith(genCover(b, small)); });
      box.prepend(img);
    } else box.prepend(genCover(b, small));
    return box;
  }

  // ---------- Filtros ----------
  const decadeOf = y => `Anos ${Math.floor(y / 10) * 10}`;
  const saleActive = b => b.sale && b.sale.status !== "concluido";
  const FACETS = [
    { key: "cat", label: "Categoria", get: b => b.categories || [] },
    { key: "author", label: "Autor", get: b => b.authors || [], search: true },
    { key: "publisher", label: "Editora", get: b => (b.publisher ? [b.publisher] : []), search: true },
    { key: "location", label: "Local", get: b => (b.location ? [b.location] : []) },
    { key: "language", label: "Idioma", get: b => (b.language ? [b.language] : []) },
    { key: "decade", label: "Década de publicação", get: b => (b.year ? [decadeOf(b.year)] : []), order: "desc" },
    { key: "lentTo", label: "Emprestado para", view: "estante", get: b => (b.lentTo ? [b.lentTo] : []) },
    { key: "inSale", label: "Desapego", view: "estante", get: b => [saleActive(b) ? "No desapego" : "Fora do desapego"] },
    { key: "saleMode", label: "Modalidade", view: "desapego", get: b => (b.sale ? [lbl(SALE_MODES, b.sale.mode)] : []) },
    { key: "condition", label: "Estado de conservação", view: "desapego", get: b => (b.sale && b.sale.condition ? [lbl(CONDITIONS, b.sale.condition)] : []) },
  ];
  const facetsFor = view => FACETS.filter(f => !f.view || f.view === view);
  const sel = key => state.facets[key] || (state.facets[key] = new Set());
  const activeFilterCount = () => facetsFor(state.view).reduce((n, f) => n + sel(f.key).size, 0) + (state.minRating ? 1 : 0);

  function baseList() {
    if (state.view === "desapego") return state.books.filter(b => b.sale);
    return state.books.filter(b => !(b.sale && b.sale.status === "concluido"));
  }
  function passStatus(b) {
    if (state.view === "desapego") {
      const s = b.sale.status || "disponivel";
      return state.saleStatus === "ativos" ? s !== "concluido" : s === state.saleStatus;
    }
    return state.status === "todos" || (b.status || "para-ler") === state.status;
  }
  function passSearch(b) {
    if (!state.q) return true;
    const hay = fold([b.title, b.subtitle, (b.authors || []).join(" "), b.isbn, b.publisher, b.location, b.lentTo,
      (b.genres || []).join(" "), (b.categories || []).join(" "), b.sale && b.sale.notes].join(" "));
    return fold(state.q).split(/\s+/).every(w => hay.includes(w));
  }
  function passFacets(b, except) {
    for (const f of facetsFor(state.view)) {
      if (f.key === except) continue;
      const s = sel(f.key);
      if (s.size && !f.get(b).some(v => s.has(v))) return false;
    }
    if (state.minRating && except !== "rating" && (b.rating || 0) < state.minRating) return false;
    return true;
  }
  const visible = () => baseList().filter(b => passStatus(b) && passSearch(b) && passFacets(b));

  const coll = new Intl.Collator("pt-BR", { sensitivity: "base" });
  function sorted(list) {
    const l = list.slice();
    if (state.sort === "title") l.sort((a, b) => coll.compare(a.title || "", b.title || ""));
    else if (state.sort === "author") l.sort((a, b) => coll.compare((a.authors || [])[0] || "~", (b.authors || [])[0] || "~"));
    else if (state.sort === "year") l.sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (state.sort === "location") l.sort((a, b) => coll.compare(a.location || "~", b.location || "~") || coll.compare(a.title || "", b.title || ""));
    else if (state.sort === "price") l.sort((a, b) => ((a.sale && a.sale.price) ?? 1e9) - ((b.sale && b.sale.price) ?? 1e9));
    else l.sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""));
    return l;
  }

  // ---------- Render ----------
  function render() {
    const shelf = $("shelf");
    shelf.replaceChildren();
    if (!state.loaded) return;
    const all = state.books;
    const inEstante = all.filter(b => !(b.sale && b.sale.status === "concluido"));
    const count = id => inEstante.filter(b => (b.status || "para-ler") === id).length;
    const n = inEstante.length;
    $("stats").textContent = n === 0 ? "Nenhum livro catalogado ainda"
      : `${n} ${n === 1 ? "livro" : "livros"} · ${count("lido")} lidos · ${count("lendo")} lendo · ${count("emprestado")} emprestados`;

    const saleBooks = all.filter(b => b.sale);
    const activeSale = saleBooks.filter(saleActive).length;
    $("desapegoCount").textContent = activeSale ? String(activeSale) : "";
    $("tabs").hidden = all.length === 0;
    $("tabEstante").setAttribute("aria-pressed", String(state.view === "estante"));
    $("tabDesapego").setAttribute("aria-pressed", String(state.view === "desapego"));
    $("tabLeituras").setAttribute("aria-pressed", String(state.view === "leituras"));
    renderLoanNag();
    if (state.view === "leituras" && all.length) {
      for (const id of ["toolbar", "chips", "activeFilters", "saleSummary", "legend"]) $(id).hidden = true;
      renderBackupNag();
      renderReading(shelf);
      return;
    }

    const base = baseList();
    $("toolbar").hidden = base.length === 0;
    $("chips").hidden = base.length === 0;
    $("sort").querySelector('[value="price"]').hidden = state.view !== "desapego";
    if (state.view !== "desapego" && state.sort === "price") { state.sort = "recent"; $("sort").value = "recent"; }
    const fc = activeFilterCount();
    $("filterCount").hidden = !fc;
    $("filterCount").textContent = String(fc);
    renderBackupNag();
    renderActiveFilters();
    renderSaleSummary(saleBooks);

    // Chips de situação
    let chipDefs;
    if (state.view === "desapego") {
      const sc = id => saleBooks.filter(b => (b.sale.status || "disponivel") === id).length;
      chipDefs = [{ id: "ativos", label: "Ativos", n: activeSale }, ...SALE_STATUS.map(s => ({ ...s, n: sc(s.id) }))];
      $("chips").replaceChildren(...chipDefs.map(s => h("button", { class: "chip", "aria-pressed": String(state.saleStatus === s.id),
        onclick: () => { state.saleStatus = s.id; render(); } }, s.label, h("span", { class: "n" }, s.n))));
    } else {
      chipDefs = [{ id: "todos", label: "Todos", n }, ...STATUS.map(s => ({ ...s, n: count(s.id) }))];
      $("chips").replaceChildren(...chipDefs.map(s => h("button", { class: "chip", "aria-pressed": String(state.status === s.id),
        onclick: () => { state.status = s.id; render(); } }, s.label, h("span", { class: "n" }, s.n))));
    }

    $("groupBy").value = state.groupBy;
    $("viewSpines").setAttribute("aria-pressed", String(state.mode === "spines"));
    $("viewCovers").setAttribute("aria-pressed", String(state.mode === "covers"));
    $("legend").hidden = true;

    if (all.length === 0) {
      shelf.append(emptyCase("Estante nova", "Sua estante está vazia",
        h("ol", {},
          h("li", {}, "Toque em Adicionar livro e aponte a câmera para o código de barras na contracapa."),
          h("li", {}, "O app lê o ISBN e busca título, autor, editora, ano e capa na internet."),
          h("li", {}, "Confira os dados, escolha a categoria, marque se já leu e onde o livro fica, e salve.")),
        h("div", { class: "row" },
          h("button", { class: "btn primary", onclick: openAdd }, "Catalogar o primeiro livro"),
          h("button", { class: "btn", onclick: () => $("importIn").click() }, "Restaurar um backup"))));
      return;
    }
    if (state.view === "desapego" && saleBooks.length === 0) {
      shelf.append(emptyCase("Desapego", "Nenhum livro no desapego",
        h("ol", {},
          h("li", {}, "Abra um livro da estante e ligue a opção Colocar no desapego."),
          h("li", {}, "Escolha se é venda, troca ou doação, o preço e o estado do livro."),
          h("li", {}, "Aqui você acompanha o que está disponível, reservado e concluído, e copia a lista para divulgar."))));
      return;
    }
    const list = sorted(visible());
    if (!list.length) {
      shelf.append(h("div", { class: "notice" }, "Nenhum livro corresponde a esses filtros. ",
        h("button", { class: "linkbtn", onclick: clearFilters }, "Limpar filtros")));
      return;
    }
    shelf.append(shelvesEl(list));
    $("legend").hidden = false;
  }

  function emptyCase(plate, title, ...kids) {
    return h("div", { class: "shelves" }, h("section", { class: "unit" },
      h("div", { class: "plate" }, h("span", {}, plate)),
      h("div", { class: "case empty-case" }, h("div", { class: "books" },
        h("div", { class: "note" }, h("h2", {}, title), ...kids)))));
  }

  // ---------- Prateleiras ----------
  const NO_GROUP = { cat: "Sem categoria", location: "Sem local definido", author: "Autor desconhecido" };
  function groupOf(b) {
    if (state.groupBy === "none") return state.view === "desapego" ? "Desapego" : "Minha estante";
    if (state.groupBy === "status") {
      return state.view === "desapego" ? lbl(SALE_STATUS, b.sale.status || "disponivel") : statusLabel(b.status || "para-ler");
    }
    if (state.groupBy === "cat") return (b.categories && b.categories[0]) || NO_GROUP.cat;
    if (state.groupBy === "location") return b.location || NO_GROUP.location;
    if (state.groupBy === "author") return (b.authors && b.authors[0]) || NO_GROUP.author;
    return "Minha estante";
  }
  function groupOrder(names) {
    const fixed = state.groupBy === "status" ? (state.view === "desapego" ? SALE_STATUS : STATUS).map(s => s.label)
      : state.groupBy === "cat" ? state.cats : [];
    const rank = n => { const i = fixed.indexOf(n); return i < 0 ? 1e6 : i; };
    const last = NO_GROUP[state.groupBy];
    return names.sort((a, b) => (a === last) - (b === last) || rank(a) - rank(b) || coll.compare(a, b));
  }
  function shelvesEl(list) {
    const groups = new Map();
    for (const b of list) { const g = groupOf(b); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
    return h("div", { class: "shelves" }, groupOrder([...groups.keys()]).map(name => {
      const books = groups.get(name);
      return h("section", { class: "unit" + (books.length > 9 ? " big" : ""), "aria-label": `${name}, ${books.length} ${books.length === 1 ? "livro" : "livros"}` },
        h("div", { class: "plate" }, h("span", {}, name), h("small", {}, books.length)),
        h("div", { class: "case" }, h("div", { class: "books" }, books.map(b => state.mode === "covers" ? faceSlot(b) : spineSlot(b)))));
    }));
  }

  const lastName = b => { const a = (b.authors || [])[0]; return a ? a.trim().split(/\s+/).pop() : ""; };
  function saleShort(sale) {
    const p = sale.price != null ? "R$ " + (Number.isInteger(sale.price) ? sale.price : sale.price.toFixed(2).replace(".", ",")) : "";
    if (sale.mode === "doacao") return "doação";
    if (sale.mode === "troca") return "troca";
    if (sale.mode === "venda-ou-troca") return p ? p + " ou troca" : "venda ou troca";
    return p || "à venda";
  }
  function doneWord(sale) {
    if (sale.mode === "doacao") return "doado";
    if (sale.mode === "troca" || (sale.got && sale.finalPrice == null)) return "trocado";
    return "vendido";
  }
  function bookState(b) {
    const st = b.status || "para-ler";
    const done = !!(b.sale && b.sale.status === "concluido");
    const away = state.view === "desapego" ? done : st === "emprestado";
    const showTag = !!b.sale && !done;
    return { st, done, away, showTag, reading: st === "lendo" && !away, read: st === "lido" && !away };
  }
  function ariaFor(b, S) {
    const parts = [b.title || "Sem título"];
    if ((b.authors || []).length) parts.push(b.authors.join(", "));
    if (state.view === "desapego") parts.push(lbl(SALE_STATUS, b.sale.status), saleShort(b.sale));
    else { parts.push(statusLabel(S.st) + (S.st === "emprestado" && b.lentTo ? " para " + b.lentTo : "")); if (S.showTag) parts.push("no desapego"); }
    return parts.join(", ");
  }
  function spineSlot(b) {
    const L = looks(b), S = bookState(b);
    const w = b.pages ? Math.max(24, Math.min(60, Math.round(18 + b.pages / 16))) : 26 + ((L.k >> 4) % 18);
    const hgt = 150 + ((L.k >> 9) % 40);
    const late = S.away && state.view !== "desapego" && loanInfo(b).late;
    const cls = ["spine", late ? "late" : "", "b" + ((L.k >> 13) % 4), w >= 44 ? "wide" : w <= 28 ? "thin" : "", w >= 38 && hgt >= 172 ? "two" : "", S.reading ? "reading" : "", S.away ? "away" : ""].filter(Boolean).join(" ");
    const bottom = S.away
      ? (state.view === "desapego" ? doneWord(b.sale) : (b.lentTo ? "com " + b.lentTo : "emprestado"))
      : lastName(b);
    const el = h("button", {
      class: cls, title: b.title || "", "aria-label": ariaFor(b, S), onclick: () => openForm(b, null),
      style: `--c:${L.c};--t:${L.t};--band:${L.band};--band2:${L.band2};width:${w}px;height:${hgt}px`,
    },
      h("span", { class: "st" }, b.title || "Sem título"),
      S.read ? h("span", { class: "star", "aria-hidden": "true" }, "★") : null,
      h("span", { class: "sa" }, bottom));
    if (S.showTag) el.append(h("span", { class: "ptag", "aria-hidden": "true" }, saleShort(b.sale).replace(" ou troca", "")));
    return h("div", { class: "slot" }, el);
  }
  function faceSlot(b) {
    const S = bookState(b);
    const el = h("button", { class: "face" + (S.away ? " away" : "") + (S.reading ? " reading" : ""), title: b.title || "",
      "aria-label": ariaFor(b, S), onclick: () => openForm(b, null) }, coverEl(b, true));
    if (S.away) el.append(h("span", { class: "lent" }, state.view === "desapego" ? doneWord(b.sale) : (b.lentTo ? "com " + b.lentTo : "emprestado")));
    if (S.showTag) el.append(h("span", { class: "ptag", "aria-hidden": "true" }, saleShort(b.sale)));
    return h("div", { class: "slot facing" }, el);
  }

  function renderActiveFilters() {
    const box = $("activeFilters");
    const chips = [];
    for (const f of facetsFor(state.view)) {
      for (const v of sel(f.key)) {
        chips.push(h("span", { class: "fchip" }, h("span", {}, h("b", {}, f.label + ": "), v),
          h("button", { "aria-label": `Tirar filtro ${f.label}: ${v}`, onclick: () => { sel(f.key).delete(v); render(); } }, xIcon())));
      }
    }
    if (state.minRating) chips.push(h("span", { class: "fchip" }, h("span", {}, h("b", {}, "Nota: "), `${state.minRating}★ ou mais`),
      h("button", { "aria-label": "Tirar filtro de nota", onclick: () => { state.minRating = 0; render(); } }, xIcon())));
    box.hidden = !chips.length;
    if (chips.length) {
      const shown = visible().length;
      box.replaceChildren(h("span", { style: "color:var(--muted);font-size:13px" }, `${shown} ${shown === 1 ? "livro" : "livros"}:`), ...chips,
        h("button", { class: "linkbtn", onclick: clearFilters }, "Limpar filtros"));
    }
  }
  function clearFilters() { state.facets = {}; state.minRating = 0; state.q = ""; $("q").value = ""; render(); }

  function renderSaleSummary(saleBooks) {
    const box = $("saleSummary");
    box.hidden = state.view !== "desapego" || !saleBooks.length;
    if (box.hidden) return;
    const avail = saleBooks.filter(b => b.sale.status === "disponivel");
    const reserved = saleBooks.filter(b => b.sale.status === "reservado");
    const done = saleBooks.filter(b => b.sale.status === "concluido");
    const sum = list => list.reduce((s, b) => s + (b.sale.mode === "doacao" || b.sale.mode === "troca" ? 0 : (b.sale.price || 0)), 0);
    const received = done.reduce((s, b) => s + (b.sale.finalPrice != null ? b.sale.finalPrice : (b.sale.mode === "venda" || b.sale.mode === "venda-ou-troca" ? (b.sale.price || 0) : 0)), 0);
    const fig = (k, v) => h("div", { class: "fig" }, h("span", { class: "k" }, k), h("span", { class: "v" }, v));
    box.replaceChildren(
      h("div", { class: "figs" },
        fig("Disponíveis", String(avail.length)),
        fig("Reservados", String(reserved.length)),
        fig("Valor anunciado", money(sum([...avail, ...reserved]))),
        fig("Concluídos", String(done.length)),
        fig("Recebido", money(received))),
      h("button", { class: "btn primary", onclick: openShareList, disabled: !avail.length && !reserved.length }, "Divulgar lista"));
  }

  function renderBackupNag() {
    const nag = $("backupNag");
    const n = state.books.length;
    const last = +ls.get("lastBackup") || 0;
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    const lastAdd = state.books.reduce((m, b) => Math.max(m, Date.parse(b.updatedAt || b.addedAt || 0) || 0), 0);
    const show = n >= 5 && (!last || (days >= 30 && lastAdd > last));
    nag.hidden = !show;
    if (show) {
      nag.replaceChildren(
        h("span", {}, last ? `Seu último backup foi há ${days} dias.` : `Você tem ${n} livros e ainda não fez backup.`, " Se você limpar o navegador ou trocar de aparelho, a estante se perde."),
        h("button", { class: "btn", onclick: openMore }, "Fazer backup"));
    }
  }

  // ---------- Folha (dialog) ----------
  const sheet = $("sheet"), body = $("sheetBody");
  function showSheet(...kids) {
    stopScanner();
    body.replaceChildren(...kids);
    if (!sheet.open) { try { sheet.showModal(); } catch { sheet.setAttribute("open", ""); } }
    sheet.scrollTop = 0;
  }
  function closeSheet() { stopScanner(); if (sheet.open) sheet.close(); }
  sheet.addEventListener("close", stopScanner);
  sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });
  const closeX = () => h("button", { class: "x", "aria-label": "Fechar", onclick: closeSheet }, xIcon());
  const head = title => h("div", { class: "sheet-head" }, h("h2", {}, title), closeX());

  // ---------- Painel de filtros ----------
  function openFilters() {
    const list = baseList().filter(b => passStatus(b) && passSearch(b));
    const seeBtn = h("button", { class: "btn primary", onclick: closeSheet });
    const refresh = () => {
      const n = visible().length;
      seeBtn.textContent = `Ver ${n} ${n === 1 ? "livro" : "livros"}`;
      render();
    };
    const sections = facetsFor(state.view).map(f => {
      const counts = new Map();
      for (const b of list) for (const v of new Set(f.get(b))) counts.set(v, (counts.get(v) || 0) + 1);
      for (const v of sel(f.key)) if (!counts.has(v)) counts.set(v, 0);
      if (!counts.size) return null;
      const entries = [...counts].sort((a, b) => f.order === "desc" ? coll.compare(b[0], a[0]) : (b[1] - a[1]) || coll.compare(a[0], b[0]));
      const selTxt = h("span", { class: "sel" });
      const upd = () => { const k = sel(f.key).size; selTxt.textContent = k ? `${k} selecionado${k > 1 ? "s" : ""}` : ""; };
      upd();
      const opts = h("div", { class: "opts" });
      const draw = q => opts.replaceChildren(...entries.filter(([v]) => !q || fold(v).includes(fold(q))).map(([v, c]) => {
        const cb = h("input", { type: "checkbox", checked: sel(f.key).has(v), onchange: () => { cb.checked ? sel(f.key).add(v) : sel(f.key).delete(v); upd(); refresh(); } });
        return h("label", { class: "opt" }, cb, h("span", { class: "v" }, v), h("span", { class: "c" }, c));
      }));
      draw("");
      const finder = f.search && entries.length > 8 ? h("input", { class: "f", type: "search", placeholder: `Procurar ${f.label.toLowerCase()}…`, "aria-label": `Procurar ${f.label}`, oninput: e => draw(e.target.value) }) : null;
      return h("details", { class: "facet", open: sel(f.key).size > 0 },
        h("summary", {}, f.label, selTxt),
        h("div", { style: "padding:0 6px" }, finder), opts);
    }).filter(Boolean);

    const ratingSeg = h("div", { class: "seg" });
    const drawRating = () => ratingSeg.replaceChildren(...[0, 3, 4, 5].map(r => h("button", { class: "chip", "aria-pressed": String(state.minRating === r),
      onclick: () => { state.minRating = r; drawRating(); refresh(); } }, r ? `${r}★ ou mais` : "Qualquer")));
    drawRating();
    sections.push(h("details", { class: "facet", open: !!state.minRating }, h("summary", {}, "Nota"), ratingSeg));

    refresh();
    showSheet(head("Filtros"),
      h("p", { class: "notice" }, "Marque quantas opções quiser. Dentro de um mesmo grupo vale qualquer uma delas; entre grupos, o livro precisa atender a todos."),
      ...sections,
      h("button", { class: "linkbtn", style: "justify-self:start", onclick: openCategories }, "Editar minhas categorias"),
      h("div", { class: "sticky-foot" },
        h("button", { class: "btn ghost", onclick: () => { state.facets = {}; state.minRating = 0; openFilters(); } }, "Limpar filtros"),
        seeBtn));
  }

  // ---------- Categorias ----------
  function openCategories() {
    const usage = c => state.books.filter(b => (b.categories || []).includes(c)).length;
    const rows = h("div", { class: "menu" });
    const draw = () => rows.replaceChildren(...state.cats.map((c, i) => {
      const inp = h("input", { class: "f", value: c, "aria-label": "Nome da categoria" });
      inp.addEventListener("change", () => renameCat(c, inp.value.trim()));
      return h("div", { class: "cat-row" }, inp, h("span", { class: "c" }, usage(c)),
        h("button", { class: "x", "aria-label": `Apagar ${c}`, onclick: () => removeCat(c) }, xIcon()));
    }));
    const newIn = h("input", { class: "f", placeholder: "Nova categoria", "aria-label": "Nova categoria" });
    const add = async () => {
      const v = newIn.value.trim();
      if (!v) return;
      if (!state.cats.some(c => fold(c) === fold(v))) { state.cats.push(v); state.cats.sort(coll.compare); await saveCats(); }
      newIn.value = ""; draw();
    };
    newIn.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    async function renameCat(oldName, newName) {
      if (!newName || newName === oldName) return draw();
      if (state.cats.some(c => c !== oldName && fold(c) === fold(newName))) { toast("Já existe uma categoria com esse nome."); return draw(); }
      state.cats = state.cats.map(c => c === oldName ? newName : c);
      const changed = state.books.filter(b => (b.categories || []).includes(oldName)).map(b => ({ ...b, categories: b.categories.map(c => c === oldName ? newName : c), updatedAt: new Date().toISOString() }));
      if (sel("cat").delete(oldName)) sel("cat").add(newName);
      await saveCats(); if (changed.length) await store.putMany(changed);
      await reload(); draw(); toast("Categoria renomeada");
    }
    async function removeCat(name) {
      state.cats = state.cats.filter(c => c !== name);
      const changed = state.books.filter(b => (b.categories || []).includes(name)).map(b => ({ ...b, categories: b.categories.filter(c => c !== name), updatedAt: new Date().toISOString() }));
      sel("cat").delete(name);
      await saveCats(); if (changed.length) await store.putMany(changed);
      await reload(); draw(); toast(changed.length ? `Categoria apagada e tirada de ${changed.length} livro(s)` : "Categoria apagada");
    }
    draw();
    showSheet(head("Minhas categorias"),
      h("p", { class: "notice" }, "Renomeie tocando no nome. O número mostra quantos livros estão em cada uma. Apagar uma categoria não apaga os livros."),
      h("div", { class: "row" }, h("div", { class: "newcat" }, newIn, h("button", { class: "btn", onclick: add }, "Adicionar"))),
      rows,
      h("div", { class: "row" }, h("button", { class: "btn", onclick: openFilters }, "Voltar aos filtros")));
  }

  // ---------- Adicionar ----------
  function openAdd() {
    const isbnIn = h("input", { class: "f isbn-in", id: "isbnManual", inputMode: "numeric", placeholder: "978…", autocomplete: "off", "aria-label": "ISBN" });
    const err = h("div", { class: "notice err", hidden: true });
    const submitManual = () => {
      const i = normIsbn(isbnIn.value);
      if (!i) { err.textContent = "Esse ISBN não confere. Ele tem 10 ou 13 dígitos; confira o número abaixo do código de barras."; err.hidden = false; return; }
      startLookup(i);
    };
    isbnIn.addEventListener("keydown", e => { if (e.key === "Enter") submitManual(); });
    const box = h("div", { class: "scanbox" }, h("div", { class: "guide" }), h("div", { class: "laser" }));
    const hint = h("div", { class: "scan-hint" }, "Aponte para o código de barras da contracapa e mantenha o celular firme.");
    const photoRow = h("div", { class: "row" },
      h("button", { class: "btn", onclick: () => $("photoIn").click() }, svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'), "Tirar foto"),
      h("button", { class: "btn", onclick: () => $("galIn").click() }, "Escolher da galeria"));
    const manualBtn = h("button", { class: "linkbtn", onclick: () => openForm({}, null) }, "Livro sem ISBN? Cadastre à mão");
    const pending = batch.items.filter(x => x.state !== "dup").length;
    const batchBtn = h("button", { class: "btn block batch-cta", onclick: openBatch },
      h("span", { style: "text-align:left" }, pending ? `Continuar escaneando vários (${pending} na fila)` : "Escanear vários livros seguidos",
        h("small", {}, "Para cadastrar uma pilha de uma vez: a câmera fica aberta e você revisa tudo no fim.")));
    showSheet(head("Adicionar livro"), batchBtn, box, hint, photoRow, h("div", { class: "or" }, "ou digite o ISBN"),
      h("div", { class: "row" }, isbnIn, h("button", { class: "btn primary", onclick: submitManual }, "Buscar")), err, manualBtn);
    startScanner(box, startLookup).catch(e => {
      box.remove();
      const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      hint.textContent = denied
        ? "O navegador não liberou a câmera. Você pode tirar uma foto do código de barras ou digitar o ISBN. Para usar a câmera ao vivo, permita o acesso à câmera nas configurações do navegador para este site."
        : "A câmera ao vivo não está disponível aqui. Tire uma foto do código de barras ou digite o ISBN.";
    });
  }
  function showAddError(msg) {
    openAdd();
    const n = body.querySelector(".notice.err");
    n.textContent = msg; n.hidden = false;
  }
  async function onPhoto(file) {
    if (!file) return;
    showSheet(head("Lendo o código…"), h("div", { class: "progress" }, h("span", { class: "spin" }), "Procurando o código de barras na foto"));
    let bmp;
    try { bmp = await loadBitmap(file, 2400); } catch { return showAddError("Não consegui abrir essa imagem. Tente outra foto."); }
    const isbn = await decodeFromPhoto(bmp);
    freeBitmap(bmp);
    if (!sheet.open) return;
    if (isbn) startLookup(isbn);
    else showAddError("Não encontrei o código de barras nessa foto. Chegue mais perto, evite reflexo, ou digite o ISBN que aparece abaixo das barras.");
  }
  let lookupSeq = 0;
  async function startLookup(isbn) {
    const dup = state.books.find(b => b.isbn === isbn);
    if (dup) { openForm(dup, null); toast("Esse livro já está na sua estante."); return; }
    const seq = ++lookupSeq;
    showSheet(head("Buscando o livro"),
      h("div", {}, "ISBN ", h("span", { class: "isbn-tag" }, fmtIsbn(isbn))),
      h("div", { class: "progress" }, h("span", { class: "spin" }), "Consultando BrasilAPI, Google Books e Open Library"));
    const res = await lookup(isbn);
    if (seq !== lookupSeq || !sheet.open) return;
    if (res.found) openForm(res.data, { sources: res.sources });
    else openForm({ isbn }, { error: res.offline
      ? "Não consegui acessar a internet agora. Preencha os dados à mão ou tente de novo mais tarde."
      : "Não encontrei esse ISBN nos bancos de livros. Preencha os dados à mão." });
  }

  // ---------- Empréstimos ----------
  async function returnBook(b) {
    const rec = { ...b, status: b.prevStatus || "para-ler",
      loans: [...(b.loans || []), { to: b.lentTo || "alguém", from: b.lentAt || null, back: today() }],
      lentTo: null, lentAt: null, lentDue: null, prevStatus: null, updatedAt: new Date().toISOString() };
    try { await store.put(rec); await reload(); toast(`"${b.title}" voltou para a estante`); }
    catch { toast("Não foi possível salvar agora."); }
  }
  const currentLoans = () => state.books.filter(b => b.status === "emprestado" && !(b.sale && b.sale.status === "concluido"));
  function renderLoanNag() {
    const nag = $("loanNag");
    const late = currentLoans().filter(b => loanInfo(b).late);
    nag.hidden = state.view !== "estante" || !late.length;
    if (nag.hidden) return;
    const b = late[0];
    const L = loanInfo(b);
    const msg = late.length === 1
      ? (b.lentDue && b.lentDue < today() ? `"${b.title}" devia ter voltado em ${fmtDate(b.lentDue)}. Está com ${b.lentTo}.` : `"${b.title}" está com ${b.lentTo} ${ago(L.days)}.`)
      : `${late.length} livros estão emprestados há bastante tempo, como "${b.title}" (com ${b.lentTo}).`;
    nag.replaceChildren(h("span", {}, msg), h("button", { class: "btn", onclick: openLoans }, "Ver empréstimos"));
  }
  function openLoans() {
    const now = currentLoans().sort((a, b) => (a.lentAt || "").localeCompare(b.lentAt || ""));
    const hist = state.books.flatMap(b => (b.loans || []).map(l => ({ b, ...l }))).sort((a, b) => (b.back || "").localeCompare(a.back || "")).slice(0, 30);
    const row = b => {
      const L = loanInfo(b);
      return h("div", { class: "loan-row" + (L.late ? " late" : "") },
        h("div", { class: "lr-main" },
          h("strong", {}, b.title),
          h("span", {}, `com ${b.lentTo || "alguém"} · ${b.lentAt ? ago(L.days) : "sem data"}${b.lentDue ? ` · devolver até ${fmtDate(b.lentDue)}` : ""}`)),
        h("button", { class: "btn", onclick: async () => { await returnBook(b); openLoans(); } }, "Devolvido"));
    };
    showSheet(head("Empréstimos"),
      now.length ? h("div", { class: "menu" }, now.map(row)) : h("p", { class: "notice" }, "Nenhum livro emprestado agora."),
      h("p", { class: "hint" }, `Livros sem prazo de devolução aparecem em destaque depois de ${LATE_DAYS} dias. Para emprestar, abra o livro e mude a situação para Emprestado.`),
      hist.length ? h("h3", { style: "font-size:17px" }, "Histórico") : null,
      hist.length ? h("div", { class: "menu" }, hist.map(x => h("div", { class: "hist-row" },
        h("span", {}, h("strong", {}, x.b.title), ` · ${x.to}`),
        h("span", { class: "hint" }, `${x.from ? fmtDate(x.from) + " → " : ""}${fmtDate(x.back)}${x.from ? ` (${daysBetween(x.from, x.back)} dias)` : ""}`)))) : null);
  }

  // ---------- Escanear vários seguidos ----------
  const batch = { items: [], running: 0 };
  let batchUi = null;
  let actx = null;
  function beep(ok) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = ok ? 880 : 300; g.gain.value = 0.06;
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + (ok ? 0.08 : 0.22));
    } catch {}
    try { navigator.vibrate && navigator.vibrate(ok ? 60 : [40, 60, 40]); } catch {}
  }
  function batchAdd(isbn) {
    if (batch.items.some(x => x.isbn === isbn)) { beep(false); flashBatch("Esse já está na fila"); return; }
    const dup = state.books.some(b => b.isbn === isbn);
    batch.items.unshift({ isbn, state: dup ? "dup" : "queued", data: null });
    beep(!dup);
    if (dup) flashBatch("Esse você já tem na estante");
    pump(); drawBatch();
  }
  function pump() {
    while (batch.running < 2) {
      const it = batch.items.find(x => x.state === "queued");
      if (!it) return;
      it.state = "loading"; batch.running++;
      lookup(it.isbn)
        .then(res => { if (res.found) { it.state = "found"; it.data = res.data; } else it.state = res.offline ? "offline" : "notfound"; })
        .catch(() => { it.state = "offline"; })
        .finally(() => { batch.running--; drawBatch(); pump(); });
    }
  }
  function flashBatch(msg) { if (batchUi && batchUi.flash.isConnected) { batchUi.flash.textContent = msg; clearTimeout(batchUi.t); batchUi.t = setTimeout(() => { batchUi.flash.textContent = ""; }, 2500); } }
  function drawBatch() {
    if (!batchUi || !batchUi.list.isConnected) return;
    const n = batch.items.filter(x => x.state !== "dup").length;
    const ok = batch.items.filter(x => x.state === "found").length;
    batchUi.count.textContent = n ? `${n} na fila · ${ok} encontrado${ok === 1 ? "" : "s"}` : "Nenhum livro lido ainda";
    batchUi.review.disabled = !n || batch.items.some(x => x.state === "loading" || x.state === "queued");
    batchUi.review.textContent = n ? `Revisar e salvar (${n})` : "Revisar e salvar";
    const label = it => ({
      queued: "Na fila…", loading: "Buscando…", dup: "Já está na estante", notfound: "Não encontrado, você preenche na revisão",
      offline: "Sem internet, você preenche na revisão",
    })[it.state];
    batchUi.list.replaceChildren(...batch.items.map(it => h("div", { class: "batch-row s-" + it.state },
      h("div", { class: "lr-main" },
        h("strong", {}, it.data ? it.data.title : fmtIsbn(it.isbn)),
        h("span", {}, it.data ? (it.data.authors || []).join(", ") || "Autor desconhecido" : label(it))),
      h("button", { class: "x", "aria-label": "Tirar da fila", onclick: () => { batch.items = batch.items.filter(x => x !== it); drawBatch(); } }, xIcon()))));
  }
  function openBatch() {
    const box = h("div", { class: "scanbox" }, h("div", { class: "guide" }), h("div", { class: "laser" }));
    const hint = h("div", { class: "scan-hint" }, "Passe os livros um por um na frente da câmera. Cada código lido dá um bipe e entra na fila; os dados são buscados enquanto você continua.");
    const isbnIn = h("input", { class: "f isbn-in", inputMode: "numeric", placeholder: "Ou digite um ISBN", "aria-label": "ISBN" });
    const addTyped = () => { const i = normIsbn(isbnIn.value); if (!i) { flashBatch("Esse ISBN não confere"); return; } isbnIn.value = ""; batchAdd(i); };
    isbnIn.addEventListener("keydown", e => { if (e.key === "Enter") addTyped(); });
    batchUi = { list: h("div", { class: "menu" }), count: h("strong", {}), flash: h("span", { class: "flash", role: "status" }),
      review: h("button", { class: "btn primary", onclick: openBatchReview }, "Revisar e salvar") };
    showSheet(head("Escanear vários"), box, hint,
      h("div", { class: "row" }, isbnIn, h("button", { class: "btn", onclick: addTyped }, "Adicionar")),
      h("div", { class: "batch-bar" }, h("div", { style: "display:grid" }, batchUi.count, batchUi.flash), batchUi.review),
      batchUi.list);
    drawBatch();
    startScanner(box, batchAdd, { continuous: true }).catch(() => {
      box.remove();
      hint.textContent = "A câmera ao vivo não está disponível aqui, então digite os ISBNs um por um. Para usar a câmera, permita o acesso nas configurações do navegador.";
    });
  }
  function openBatchReview() {
    const items = batch.items.filter(x => x.state !== "dup").slice().reverse();
    const dups = batch.items.length - items.length;
    const statusSel = h("select", { class: "f", id: "b-status" }, STATUS.filter(s => s.id !== "emprestado").map(s => h("option", { value: s.id }, s.label)));
    const locIn = h("input", { class: "f", id: "b-loc", placeholder: "Ex.: Sala, prateleira 2" });
    const rows = items.map((it, i) => {
      const d = it.data || {};
      const inc = h("input", { type: "checkbox", checked: true, "aria-label": "Incluir" });
      const title = h("input", { class: "f", value: d.title || "", placeholder: "Título (obrigatório)", "aria-label": "Título" });
      const author = h("input", { class: "f", value: (d.authors || []).join(", "), placeholder: "Autor", "aria-label": "Autor" });
      const cat = h("select", { class: "f", "aria-label": "Categoria" }, h("option", { value: "" }, "Sem categoria"),
        state.cats.map(c => h("option", { value: c, selected: (d.categories || [])[0] === c }, c)));
      return { it, inc, title, author, cat, el: h("div", { class: "review-row" + (it.data ? "" : " missing") },
        h("label", { class: "rv-inc" }, inc),
        h("div", { class: "rv-fields" },
          h("div", { class: "hint" }, fmtIsbn(it.isbn), it.data ? "" : " · não encontrado na internet"),
          title, h("div", { class: "rv-two" }, author, cat))) };
    });
    const err = h("div", { class: "notice err", hidden: true });
    const save = async () => {
      const now = new Date().toISOString();
      const chosen = rows.filter(r => r.inc.checked);
      if (chosen.some(r => !r.title.value.trim())) { err.textContent = "Alguns livros marcados estão sem título. Preencha ou desmarque."; err.hidden = false; return; }
      const status = statusSel.value;
      const recs = chosen.map(r => {
        const d = r.it.data || {};
        return {
          ...d, id: r.it.isbn, isbn: r.it.isbn, title: r.title.value.trim(),
          authors: r.author.value.split(/[,;]/).map(x => x.trim()).filter(Boolean),
          categories: r.cat.value ? [r.cat.value] : [], genres: d.genres || [],
          status, rating: null, location: locIn.value.trim() || null,
          startedAt: status === "lendo" ? today() : null, finishedAt: null, pastReads: [], loans: [],
          addedAt: now, updatedAt: now,
        };
      });
      try {
        if (recs.length) await store.putMany(recs);
        batch.items = [];
        closeSheet(); await reload();
        toast(`${recs.length} ${recs.length === 1 ? "livro adicionado" : "livros adicionados"} à estante`);
      } catch { err.textContent = "Não foi possível salvar. Tente de novo."; err.hidden = false; }
    };
    showSheet(head(`Revisar ${items.length} ${items.length === 1 ? "livro" : "livros"}`),
      dups ? h("p", { class: "hint" }, `${dups} ${dups === 1 ? "livro já estava" : "livros já estavam"} na estante e ${dups === 1 ? "ficou" : "ficaram"} de fora.`) : null,
      h("div", { class: "fgrid" },
        h("label", { class: "l", for: "b-status" }, "Situação de todos", statusSel),
        h("label", { class: "l", for: "b-loc" }, "Onde estão (todos)", locIn)),
      h("p", { class: "hint" }, "Confira títulos e categorias. Detalhes como nota e datas de leitura você ajusta depois, abrindo cada livro."),
      ...rows.map(r => r.el), err,
      h("div", { class: "sticky-foot" },
        h("button", { class: "btn ghost", onclick: openBatch }, "Voltar a escanear"),
        h("button", { class: "btn primary", onclick: save }, "Salvar todos")));
  }

  // ---------- Leituras: diário e resumo do ano ----------
  function readEvents() {
    const ev = [];
    for (const b of state.books) {
      if (b.finishedAt) ev.push({ b, start: b.startedAt, end: b.finishedAt });
      for (const r of b.pastReads || []) if (r.end) ev.push({ b, start: r.start, end: r.end, again: true });
    }
    return ev;
  }
  function monthChart(counts) {
    const W = 360, H = 150, top = 18, bottom = 22, left = 4, right = 4;
    const max = Math.max(1, ...counts);
    const bw = (W - left - right) / 12;
    const ns = "http://www.w3.org/2000/svg";
    const el = (t, a) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const svgEl = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "mchart", role: "img", "aria-label": "Livros terminados por mês: " + counts.map((c, i) => `${MONTHS[i]} ${c}`).join(", ") });
    const base = H - bottom;
    svgEl.append(el("line", { x1: left, x2: W - right, y1: base, y2: base, class: "axis" }));
    const peak = Math.max(...counts);
    counts.forEach((c, i) => {
      const x = left + i * bw + bw * 0.18, w = bw * 0.64;
      const hgt = c ? Math.max(4, (c / max) * (base - top)) : 0;
      const g = el("g", { class: "bar" });
      const hit = el("rect", { x: left + i * bw, y: top - 10, width: bw, height: base - top + 10, fill: "transparent" });
      const t = el("title", {}); t.textContent = `${MONTHS[i]}: ${c} ${c === 1 ? "livro" : "livros"}`;
      g.append(t, hit);
      if (hgt) {
        const r = Math.min(4, w / 2, hgt);
        g.append(el("path", { class: "col", d: `M${x},${base} V${base - hgt + r} Q${x},${base - hgt} ${x + r},${base - hgt} H${x + w - r} Q${x + w},${base - hgt} ${x + w},${base - hgt + r} V${base} Z` }));
        if (c === peak) { const v = el("text", { x: x + w / 2, y: base - hgt - 5, class: "val" }); v.textContent = c; g.append(v); }
      }
      const lab = el("text", { x: left + i * bw + bw / 2, y: H - 6, class: "mlab" }); lab.textContent = MONTHS[i][0].toUpperCase();
      g.append(lab);
      svgEl.append(g);
    });
    return svgEl;
  }
  function renderReading(shelf) {
    const thisYear = new Date().getFullYear();
    const ev = readEvents();
    const years = [...new Set([thisYear, ...ev.map(e => +e.end.slice(0, 4))])].sort((a, b) => b - a);
    if (!years.includes(state.year)) state.year = thisYear;
    const Y = state.year;
    const yev = ev.filter(e => +e.end.slice(0, 4) === Y).sort((a, b) => a.end.localeCompare(b.end));
    const reading = state.books.filter(b => b.status === "lendo");
    const undated = state.books.filter(b => b.status === "lido" && !b.finishedAt).length;

    const yearChips = h("div", { class: "chips" }, years.map(y => h("button", { class: "chip", "aria-pressed": String(y === Y), onclick: () => { state.year = y; render(); } }, String(y))));

    // Números do ano
    const pages = yev.reduce((s, e) => s + (e.b.pages || 0), 0);
    const durs = yev.filter(e => e.start).map(e => Math.max(1, daysBetween(e.start, e.end) + 1));
    const avgDays = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null;
    const rated = [...new Set(yev.map(e => e.b))].filter(b => b.rating);
    const avgRating = rated.length ? (rated.reduce((s, b) => s + b.rating, 0) / rated.length).toFixed(1).replace(".", ",") : null;
    const fig = (k, v) => h("div", { class: "fig" }, h("span", { class: "k" }, k), h("span", { class: "v" }, v));
    const counts = Array(12).fill(0);
    yev.forEach(e => counts[+e.end.slice(5, 7) - 1]++);

    // Destaques
    const tally = arr => { const m = new Map(); arr.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1])[0]; };
    const topAuthor = tally(yev.flatMap(e => e.b.authors || []));
    const topCat = tally(yev.flatMap(e => e.b.categories || []));
    const longest = yev.filter(e => e.b.pages).sort((a, b) => b.b.pages - a.b.pages)[0];
    const fastest = yev.filter(e => e.start).map(e => ({ e, d: Math.max(1, daysBetween(e.start, e.end) + 1) })).sort((a, b) => a.d - b.d)[0];
    const fav = yev.filter(e => e.b.rating === 5).map(e => e.b.title);
    const peakMonth = counts.indexOf(Math.max(...counts));
    const hl = [];
    if (topAuthor && topAuthor[1] > 1) hl.push(["Autor mais lido", `${topAuthor[0]} (${topAuthor[1]} livros)`]);
    if (topCat) hl.push(["Categoria favorita", `${topCat[0]} (${topCat[1]})`]);
    if (yev.length > 1 && counts[peakMonth]) hl.push(["Mês mais animado", `${MONTHS[peakMonth]} (${counts[peakMonth]} ${counts[peakMonth] === 1 ? "livro" : "livros"})`]);
    if (longest) hl.push(["Mais longo", `${longest.b.title} (${longest.b.pages} páginas)`]);
    if (fastest && yev.length > 1) hl.push(["Leitura mais rápida", `${fastest.e.b.title} (${fastest.d} ${fastest.d === 1 ? "dia" : "dias"})`]);
    if (fav.length) hl.push(["Nota máxima", fav.slice(0, 3).join(", ") + (fav.length > 3 ? ` e mais ${fav.length - 3}` : "")]);

    const shareSummary = async () => {
      const lines = [`Minhas leituras de ${Y}`, "", `${yev.length} ${yev.length === 1 ? "livro" : "livros"}${pages ? `, ${pages.toLocaleString("pt-BR")} páginas` : ""}`];
      hl.forEach(([k, v]) => lines.push(`${k}: ${v}`));
      if (yev.length) { lines.push("", "Lidos:"); yev.forEach(e => lines.push(`• ${e.b.title}${(e.b.authors || []).length ? " — " + e.b.authors[0] : ""}`)); }
      const text = lines.join("\n");
      try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(text); toast("Resumo copiado"); } catch { toast("Não foi possível copiar o resumo."); }
    };

    const ficha = h("section", { class: "ficha" },
      h("div", { class: "ficha-head" }, h("span", {}, "Resumo do ano"), h("strong", {}, String(Y))),
      yev.length
        ? h("div", { class: "figs" },
            fig("Livros lidos", String(yev.length)),
            fig("Páginas", pages ? pages.toLocaleString("pt-BR") : "—"),
            fig("Dias por livro", avgDays != null ? String(avgDays) : "—"),
            fig("Nota média", avgRating ? avgRating + " ★" : "—"))
        : h("p", { class: "hint" }, Y === thisYear ? "Nenhuma leitura terminada este ano ainda. Quando você marcar um livro como Lido, ele aparece aqui." : "Nenhuma leitura registrada neste ano."),
      yev.length ? h("div", { class: "chart-wrap" }, h("div", { class: "k" }, "Livros terminados por mês"), monthChart(counts)) : null,
      hl.length ? h("dl", { class: "highlights" }, hl.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))) : null,
      yev.length ? h("button", { class: "btn", onclick: shareSummary }, "Compartilhar resumo") : null);

    const nowCase = reading.length ? h("section", { class: "unit" },
      h("div", { class: "plate" }, h("span", {}, "Lendo agora"), h("small", {}, reading.length)),
      h("div", { class: "case" }, h("div", { class: "books" }, reading.map(spineSlot))),
      h("ul", { class: "diary-list" }, reading.map(b => h("li", {}, h("button", { class: "linkbtn", onclick: () => openForm(b, null) }, b.title),
        b.startedAt ? ` · começou ${ago(daysBetween(b.startedAt, today()))}` : " · sem data de início")))) : null;

    // Diário: uma estante com o ano em ordem, separada por marcadores de mês, e a lista por mês abaixo
    const slots = [];
    let lastM = -1;
    for (const e of yev) {
      const m = +e.end.slice(5, 7) - 1;
      if (m !== lastM) { slots.push(h("div", { class: "slot" }, h("span", { class: "month-mark", "aria-hidden": "true" }, MONTHS[m].slice(0, 3)))); lastM = m; }
      slots.push(spineSlot(e.b));
    }
    const byMonth = new Map();
    yev.slice().reverse().forEach(e => { const m = +e.end.slice(5, 7) - 1; if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(e); });
    const diary = yev.length ? h("section", { class: "unit" },
      h("div", { class: "plate" }, h("span", {}, `Lidos em ${Y}`), h("small", {}, yev.length)),
      h("div", { class: "case" }, h("div", { class: "books" }, slots)),
      h("div", { class: "diary-months" }, [...byMonth].map(([m, list]) => h("div", {},
        h("h3", { class: "dm" }, MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1), h("small", {}, ` · ${list.length} ${list.length === 1 ? "livro" : "livros"}`)),
        h("ul", { class: "diary-list" }, list.map(e => h("li", {},
          h("span", { class: "dd" }, fmtShort(e.end)), " ",
          h("button", { class: "linkbtn", onclick: () => openForm(e.b, null) }, e.b.title),
          (e.b.authors || []).length ? ` — ${e.b.authors[0]}` : "",
          e.start ? ` · ${Math.max(1, daysBetween(e.start, e.end) + 1)} dias` : "",
          e.b.rating ? ` · ${"★".repeat(e.b.rating)}` : "",
          e.again ? " · releitura" : ""))))))) : null;

    shelf.append(h("div", { class: "reading" },
      yearChips, ficha,
      undated ? h("p", { class: "notice" }, `${undated} ${undated === 1 ? "livro marcado como lido não tem" : "livros marcados como lidos não têm"} data de término e não entra${undated === 1 ? "" : "m"} no resumo. Abra o livro e preencha "Terminei em" no diário de leitura.`) : null,
      nowCase ? h("div", { class: "shelves" }, nowCase) : null,
      diary ? h("h2", { class: "sec-title" }, `Diário de ${Y}`) : null,
      diary));
  }


  // ---------- Sincronização pelo GitHub ----------
  // Os livros ficam num arquivo estante.json de um repositório PRIVADO do usuário; capas tiradas
  // com a câmera ficam em capas/. Cada aparelho guarda a chave de acesso só no próprio navegador.
  const sync = { cfg: null, busy: false, again: false, timer: null, lastAt: null, error: null };
  function loadSyncCfg() {
    try { const j = JSON.parse(ls.get("syncCfg") || "null"); if (j && j.repo && j.token) return j; } catch {}
    return null;
  }
  sync.cfg = loadSyncCfg();
  sync.lastAt = +ls.get("syncLastAt") || null;

  function onLocalChange() {
    if (!sync.cfg) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(() => runSync(), 2500);
    drawSyncBadge();
  }
  function b64encodeText(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64decodeText(b64) {
    const bin = atob(b64.replace(/\s/g, ""));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }
  class SyncError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
  async function gh(cfg, path, opts = {}) {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
        method: opts.method || "GET", cache: "no-store",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: opts.raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
    } catch { throw new SyncError("Sem conexão com o GitHub agora.", 0); }
    if (r.status === 401) throw new SyncError("A chave de acesso foi recusada. Ela pode ter expirado ou sido apagada; gere outra e conecte de novo.", 401);
    if (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0") throw new SyncError("O GitHub pediu uma pausa. Tente daqui a alguns minutos.", 403);
    return r;
  }
  async function checkRepo(cfg) {
    const r = await gh(cfg, "");
    if (r.status === 404) throw new SyncError("Não encontrei esse repositório com essa chave. Confira o nome (usuário/repositório) e se a chave tem acesso a ele.", 404);
    if (!r.ok) throw new SyncError(`O GitHub respondeu com erro ${r.status}.`, r.status);
    const j = await r.json();
    if (!j.private) throw new SyncError("Esse repositório é público: qualquer pessoa veria seus livros. Use um repositório privado.", 0);
    if (j.permissions && j.permissions.push === false) throw new SyncError("A chave só tem permissão de leitura. Ela precisa de Contents: Read and write.", 0);
    return j;
  }
  async function readRemote(cfg) {
    const r = await gh(cfg, "/contents/estante.json");
    if (r.status === 404) return { sha: null, data: null, text: null };
    if (!r.ok) throw new SyncError(`Não consegui ler os dados no GitHub (erro ${r.status}).`, r.status);
    const meta = await r.json();
    let text;
    if (meta.content && meta.encoding === "base64") text = b64decodeText(meta.content);
    else {
      const r2 = await gh(cfg, "/contents/estante.json", { raw: true });
      if (!r2.ok) throw new SyncError(`Não consegui ler os dados no GitHub (erro ${r2.status}).`, r2.status);
      text = await r2.text();
    }
    let data = null;
    try { data = JSON.parse(text); } catch { throw new SyncError("O arquivo estante.json no GitHub está corrompido.", 0); }
    return { sha: meta.sha, data, text };
  }
  async function putFile(cfg, path, base64, message, sha) {
    const r = await gh(cfg, "/contents/" + path, { method: "PUT", body: { message, content: base64, ...(sha ? { sha } : {}) } });
    if (r.status === 409 || r.status === 422) throw new SyncError("conflict", 409);
    if (!r.ok) throw new SyncError(`Não consegui salvar no GitHub (erro ${r.status}).`, r.status);
    return r.json();
  }
  async function downloadCover(cfg, path) {
    const r = await gh(cfg, "/contents/" + path.split("/").map(encodeURIComponent).join("/"), { raw: true });
    if (!r.ok) return null;
    const blob = await r.blob();
    return blobToDataUrl(new Blob([blob], { type: "image/jpeg" }));
  }
  // JSON com chaves em ordem fixa, para comparar o conteúdo sem depender da ordem dos campos
  function stableJson(v) {
    if (Array.isArray(v)) return "[" + v.map(stableJson).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stableJson(v[k])).join(",") + "}";
    return JSON.stringify(v === undefined ? null : v);
  }
  const stripLocal = b => { const { coverData, coverBlob, ...rest } = b; return rest; };

  function mergeBooks(localBooks, localDel, remote) {
    const deleted = { ...((remote && remote.deleted) || {}) };
    for (const [id, t] of Object.entries(localDel || {})) if (!deleted[id] || t > deleted[id]) deleted[id] = t;
    const out = new Map();
    for (const rb of (remote && remote.books) || []) out.set(rb.id, { ...rb });
    for (const lb of localBooks) {
      const rb = out.get(lb.id);
      if (!rb || (lb.updatedAt || "") >= (rb.updatedAt || "")) out.set(lb.id, lb);
      // A versão do GitHub é mais nova: aproveita a capa local se for a mesma foto
      else out.set(lb.id, { ...rb, coverData: rb.coverFile && rb.coverFile === lb.coverFile ? lb.coverData : undefined });
    }
    for (const [id, t] of Object.entries(deleted)) { const b = out.get(id); if (b && (b.updatedAt || "") <= t) out.delete(id); }
    return { books: [...out.values()], deleted };
  }

  async function runSync(opts = {}) {
    const cfg = sync.cfg;
    if (!cfg) return;
    if (sync.busy) { sync.again = true; return; }
    sync.busy = true; sync.error = null; drawSyncBadge();
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await syncOnce(cfg); break; }
        catch (e) { if (e.status === 409 && attempt < 2) continue; throw e; }
      }
      sync.lastAt = Date.now(); ls.set("syncLastAt", String(sync.lastAt));
      if (opts.toast) toast("Estante sincronizada");
    } catch (e) {
      sync.error = e.message === "conflict" ? "Outro aparelho salvou ao mesmo tempo. Tente de novo." : (e.message || "Erro ao sincronizar.");
      if (opts.toast) toast(sync.error);
    } finally {
      sync.busy = false; drawSyncBadge(); refreshSyncSheet();
      if (sync.again) { sync.again = false; runSync(); }
    }
  }

  async function syncOnce(cfg) {
    const [localBooks, localDel, localCats, localCatsAt] = await Promise.all([
      store.all(), store.getMeta("deleted"), store.getMeta("categories"), store.getMeta("categoriesAt")]);
    const remote = await readRemote(cfg);
    const rd = remote.data;
    const merged = mergeBooks(localBooks, localDel, rd);
    const now = new Date().toISOString();

    // Capas antigas guardadas como imagem binária passam para texto
    for (const b of merged.books) if (!b.coverData && b.coverBlob instanceof Blob) { b.coverData = await blobToDataUrl(b.coverBlob).catch(() => undefined); delete b.coverBlob; }
    // Envia capas novas (tiradas neste aparelho)
    for (const b of merged.books) {
      if (b.coverData && !b.coverFile) {
        const path = `capas/${b.id}-${Date.now().toString(36)}.jpg`;
        await putFile(cfg, path, b.coverData.split(",")[1], `Capa: ${b.title}`.slice(0, 120));
        b.coverFile = path; b.updatedAt = now;
      }
    }
    // Baixa capas que vieram de outro aparelho
    for (const b of merged.books) {
      if (b.coverFile && !b.coverData) { const d = await downloadCover(cfg, b.coverFile).catch(() => null); if (d) b.coverData = d; }
    }

    // Categorias: vale a lista alterada por último
    let cats = Array.isArray(localCats) ? localCats : state.cats, catsAt = localCatsAt || "";
    if (rd && Array.isArray(rd.categories) && (rd.categoriesAt || "") > catsAt) { cats = rd.categories; catsAt = rd.categoriesAt; }

    // Grava neste aparelho
    const keep = new Set(merged.books.map(b => b.id));
    for (const b of localBooks) if (!keep.has(b.id)) await store.del(b.id, true);
    const toWrite = merged.books.map(b => { const c = { ...b }; if (c.coverData === undefined) delete c.coverData; delete c.coverBlob; return c; });
    if (toWrite.length) await store.putMany(toWrite, true);
    await store.setMeta("deleted", merged.deleted);
    await store.setMeta("categories", cats);
    if (catsAt) await store.setMeta("categoriesAt", catsAt);

    // Grava no GitHub se algo mudou
    const payload = {
      app: "minha-estante", version: 3, categories: cats, categoriesAt: catsAt || null, deleted: merged.deleted,
      books: merged.books.map(stripLocal).sort((a, b) => (a.addedAt || "").localeCompare(b.addedAt || "") || a.id.localeCompare(b.id)),
    };
    const sameAsRemote = rd && stableJson({ ...rd, updatedAt: null }) === stableJson({ ...payload, updatedAt: null });
    if (!sameAsRemote) {
      payload.updatedAt = now;
      const device = (navigator.userAgentData && navigator.userAgentData.platform) || (/iPhone|iPad/.test(navigator.userAgent) ? "iPhone/iPad" : /Android/.test(navigator.userAgent) ? "Android" : "computador");
      await putFile(cfg, "estante.json", b64encodeText(JSON.stringify(payload, null, 1)), `Estante atualizada (${payload.books.length} livros, ${device})`, remote.sha);
    }
    await reload();
  }

  function syncAgo() {
    if (!sync.lastAt) return "ainda não sincronizada";
    const min = Math.round((Date.now() - sync.lastAt) / 60000);
    return min < 1 ? "sincronizada agora" : min < 60 ? `sincronizada há ${min} min` : `sincronizada às ${new Date(sync.lastAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  function drawSyncBadge() {
    const btn = $("syncBtn");
    if (!btn) return;
    btn.hidden = !sync.cfg;
    if (!sync.cfg) return;
    const label = sync.busy ? "Sincronizando…" : sync.error ? "Erro ao sincronizar" : sync.timer && !sync.lastAt ? "Pendente" : "Nuvem";
    btn.className = "btn sync-btn" + (sync.busy ? " busy" : sync.error ? " err" : "");
    btn.querySelector(".lbl").textContent = label;
    btn.title = sync.error || syncAgo();
  }
  let syncSheetRefresh = null;
  function refreshSyncSheet() { if (syncSheetRefresh && sheet.open) syncSheetRefresh(); }

  function openSync() {
    if (sync.cfg) {
      const status = h("p", { class: "notice" });
      const draw = () => {
        status.className = "notice" + (sync.error ? " err" : "");
        status.textContent = sync.busy ? "Sincronizando…" : sync.error ? sync.error : `Conectado a ${sync.cfg.repo}. Estante ${syncAgo()}.`;
      };
      syncSheetRefresh = draw; draw();
      let confirmRow = null;
      const off = h("button", { class: "btn ghost danger", onclick: () => {
        if (confirmRow) return;
        confirmRow = h("div", { class: "confirm" }, "Desconectar este aparelho? Os livros continuam aqui e no GitHub.",
          h("button", { class: "btn danger", onclick: () => { ls.set("syncCfg", ""); sync.cfg = null; sync.error = null; drawSyncBadge(); closeSheet(); toast("Aparelho desconectado da nuvem"); } }, "Desconectar"),
          h("button", { class: "btn ghost", onclick: () => { confirmRow.remove(); confirmRow = null; } }, "Cancelar"));
        off.after(confirmRow);
      } }, "Desconectar este aparelho");
      showSheet(head("Nuvem (GitHub)"), status,
        h("p", { class: "hint" }, "A estante sincroniza sozinha quando você abre o app, depois de cada alteração e quando volta para ele. Se dois aparelhos mudarem o mesmo livro, vale a alteração mais recente."),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => runSync({ toast: true }) }, "Sincronizar agora"), off),
        h("p", { class: "hint" }, "Para conectar outro aparelho, abra o site nele, vá em Mais → Nuvem e use o mesmo repositório e uma chave de acesso (pode ser a mesma ou outra)."));
      return;
    }
    syncSheetRefresh = null;
    const repoIn = h("input", { class: "f", id: "s-repo", placeholder: "seu-usuario/minha-estante-dados", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    const tokIn = h("input", { class: "f", id: "s-token", type: "password", placeholder: "github_pat_…", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    const err = h("div", { class: "notice err", hidden: true });
    const go = h("button", { class: "btn primary", onclick: async () => {
      const repo = repoIn.value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
      const token = tokIn.value.trim();
      err.hidden = true;
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { err.textContent = "Escreva o repositório no formato usuario/nome."; err.hidden = false; return; }
      if (!token) { err.textContent = "Cole a chave de acesso."; err.hidden = false; return; }
      go.disabled = true; go.textContent = "Conectando…";
      try {
        await checkRepo({ repo, token });
        sync.cfg = { repo, token };
        ls.set("syncCfg", JSON.stringify(sync.cfg));
        await runSync();
        if (sync.error) throw new Error(sync.error);
        drawSyncBadge(); closeSheet();
        toast(`Conectado. ${state.books.length} ${state.books.length === 1 ? "livro sincronizado" : "livros sincronizados"}.`);
      } catch (e) {
        if (!sync.lastAt) { sync.cfg = null; ls.set("syncCfg", ""); }
        drawSyncBadge();
        err.textContent = e.message || "Não foi possível conectar."; err.hidden = false;
        go.disabled = false; go.textContent = "Conectar";
      }
    } }, "Conectar");
    const step = (n, ...kids) => h("li", {}, ...kids);
    showSheet(head("Sincronizar entre aparelhos"),
      h("p", { class: "hint" }, "Seus livros ficam guardados num repositório privado do seu GitHub. Só você tem acesso. Faça isto uma vez:"),
      h("ol", { class: "steps" },
        step(1, "Crie um repositório ", h("strong", {}, "privado"), " chamado ", h("code", {}, "minha-estante-dados"), " em ",
          h("a", { href: "https://github.com/new", target: "_blank", rel: "noopener" }, "github.com/new"), ". Marque Private."),
        step(2, "Crie uma chave de acesso em ",
          h("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener" }, "github.com/settings/personal-access-tokens/new"),
          ": em Repository access escolha Only select repositories e marque minha-estante-dados; em Permissions → Repository permissions, deixe Contents como Read and write. Gere e copie a chave."),
        step(3, "Cole abaixo e toque em Conectar. Repita só o passo 3 em cada aparelho.")),
      h("label", { class: "l", for: "s-repo" }, "Repositório privado", repoIn),
      h("label", { class: "l", for: "s-token" }, "Chave de acesso", tokIn),
      h("p", { class: "hint" }, "A chave fica guardada só neste navegador e não vai para o site público. Não mande a chave para ninguém. Se o livro já existir aqui e no GitHub, as duas listas são juntadas, nada é apagado."),
      err, h("div", { class: "row" }, go));
  }

  // ---------- Foto da capa pela câmera dentro do site ----------
  // Abrir o app de câmera do celular faz alguns Android fecharem o navegador por falta de memória;
  // por isso a foto é tirada aqui mesmo, com a câmera ao vivo, sem sair da página.
  function openCoverCamera(onDone, beforeLeave) {
    // A galeria abre outro app; se o Android fechar o navegador nesse meio-tempo, o rascunho guardado
    // em beforeLeave() permite reabrir a ficha preenchida.
    const pick = () => { try { beforeLeave && beforeLeave(); } catch {} coverTarget = onDone; $("coverGal").click(); };
    const fromGallery = () => { close(); pick(); };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { pick(); return; }
    let stream = null;
    const video = h("video", { muted: true, autoplay: true });
    video.setAttribute("playsinline", "");
    const msg = h("div", { class: "cc-msg" }, "Abrindo a câmera…");
    const frame = h("div", { class: "cc-frame" });
    const snap = h("button", { class: "cc-snap", "aria-label": "Tirar foto", disabled: true, onclick: () => {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw) return;
      // Recorta exatamente o retângulo mostrado na tela (o vídeo aparece com object-fit: cover)
      const view = video.getBoundingClientRect(), fr = frame.getBoundingClientRect();
      const k = Math.max(view.width / vw, view.height / vh);
      const ox = view.left + (view.width - vw * k) / 2, oy = view.top + (view.height - vh * k) / 2;
      const sx = Math.max(0, (fr.left - ox) / k), sy = Math.max(0, (fr.top - oy) / k);
      const cw = Math.min(vw - sx, fr.width / k), ch = Math.min(vh - sy, fr.height / k);
      // Guarda a foto inteira (até 1600 px) e abre o recorte já no retângulo que estava na tela
      const f = Math.min(1, 1600 / Math.max(vw, vh));
      const c = document.createElement("canvas");
      c.width = Math.round(vw * f); c.height = Math.round(vh * f);
      c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
      close();
      openCropper(c, onDone, { x: sx * f, y: sy * f, w: cw * f, h: ch * f });
    } });
    const overlay = h("div", { class: "covercam", role: "dialog", "aria-label": "Foto da capa" },
      h("div", { class: "cc-view" }, video, frame, msg),
      h("div", { class: "cc-bar" },
        h("button", { class: "btn", onclick: () => close() }, "Cancelar"),
        snap,
        h("button", { class: "btn", onclick: fromGallery }, "Galeria")));
    function close() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; overlay.remove(); }
    (sheet.open ? sheet : document.body).append(overlay);
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then(async st => {
        if (!overlay.isConnected) { st.getTracks().forEach(t => t.stop()); return; }
        stream = st; video.srcObject = st;
        try { await video.play(); } catch {}
        msg.textContent = "Enquadre a capa dentro do retângulo";
        snap.disabled = false;
      })
      .catch(() => { msg.textContent = "Não consegui abrir a câmera. Use a Galeria, ou permita a câmera para este site nas configurações do navegador."; });
  }

  // ---------- Recorte da capa ----------
  // Mostra a foto com um retângulo ajustável: arrastar os cantos muda o tamanho, arrastar o meio move.
  function openCropper(srcCanvas, onDone, init) {
    let img = srcCanvas;
    const defaultRect = () => {
      // Começa com um retângulo 2:3 no centro, ocupando boa parte da foto
      let hh = img.height * 0.8, ww = hh * 2 / 3;
      if (ww > img.width * 0.9) { ww = img.width * 0.9; hh = ww * 1.5; }
      return { x: (img.width - ww) / 2, y: (img.height - hh) / 2, w: ww, h: hh };
    };
    let rect = init && init.w > 20 && init.h > 20 ? { ...init } : defaultRect();
    const cv = document.createElement("canvas");
    cv.className = "cr-img";
    const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map(c => h("span", { class: "cr-h " + c, "data-h": c }));
    const box = h("div", { class: "cr-box", "data-h": "move" }, ...handles);
    const stage = h("div", { class: "cr-stage" }, cv, box);
    const overlay = h("div", { class: "covercam cropper", role: "dialog", "aria-label": "Recortar a capa" },
      h("div", { class: "cr-top" }, "Arraste os cantos até a borda da capa"),
      stage,
      h("div", { class: "cc-bar" },
        h("button", { class: "btn", onclick: () => overlay.remove() }, "Cancelar"),
        h("button", { class: "btn", onclick: rotate }, "Girar"),
        h("button", { class: "btn primary", onclick: confirm }, "Usar recorte")));
    (sheet.open ? sheet : document.body).append(overlay);

    let scale = 1, offX = 0, offY = 0;
    function layout() {
      const sw = stage.clientWidth, sh = stage.clientHeight;
      if (!sw || !sh) return;
      scale = Math.min(sw / img.width, sh / img.height);
      const w = Math.round(img.width * scale), hgt = Math.round(img.height * scale);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
      cv.style.width = w + "px"; cv.style.height = hgt + "px";
      offX = (sw - w) / 2; offY = (sh - hgt) / 2;
      cv.style.left = offX + "px"; cv.style.top = offY + "px";
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      drawBox();
    }
    function drawBox() {
      box.style.left = offX + rect.x * scale + "px"; box.style.top = offY + rect.y * scale + "px";
      box.style.width = rect.w * scale + "px"; box.style.height = rect.h * scale + "px";
    }
    function rotate() {
      const c = document.createElement("canvas");
      c.width = img.height; c.height = img.width;
      const ctx = c.getContext("2d");
      ctx.translate(c.width / 2, c.height / 2); ctx.rotate(Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2);
      img = c; rect = defaultRect(); layout();
    }
    function confirm() {
      const outH = Math.min(900, Math.round(rect.h)), outW = Math.max(1, Math.round(outH * rect.w / rect.h));
      const c = document.createElement("canvas");
      c.width = outW; c.height = outH;
      c.getContext("2d").drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, outW, outH);
      const data = c.toDataURL("image/jpeg", 0.82);
      c.width = c.height = 0;
      overlay.remove();
      onDone(data);
    }
    // Arrastar
    let drag = null;
    stage.addEventListener("pointerdown", e => {
      const mode = e.target.getAttribute && e.target.getAttribute("data-h");
      if (!mode) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      drag = { mode, x: e.clientX, y: e.clientY, r: { ...rect }, id: e.pointerId };
    });
    stage.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = (e.clientX - drag.x) / scale, dy = (e.clientY - drag.y) / scale;
      const r = { ...drag.r }, min = Math.max(30, 40 / scale);
      const W = img.width, H = img.height;
      if (drag.mode === "move") {
        r.x = Math.min(Math.max(0, r.x + dx), W - r.w);
        r.y = Math.min(Math.max(0, r.y + dy), H - r.h);
      } else {
        let x1 = r.x, y1 = r.y, x2 = r.x + r.w, y2 = r.y + r.h;
        if (drag.mode.includes("w")) x1 = Math.min(Math.max(0, x1 + dx), x2 - min);
        if (drag.mode.includes("e")) x2 = Math.max(Math.min(W, x2 + dx), x1 + min);
        if (drag.mode.includes("n")) y1 = Math.min(Math.max(0, y1 + dy), y2 - min);
        if (drag.mode.includes("s")) y2 = Math.max(Math.min(H, y2 + dy), y1 + min);
        Object.assign(r, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      }
      rect = r; drawBox();
    });
    const end = () => { drag = null; };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    const onResize = () => { if (!overlay.isConnected) { window.removeEventListener("resize", onResize); return; } layout(); };
    window.addEventListener("resize", onResize);
    requestAnimationFrame(layout);
  }

  // ---------- Formulário ----------
  function openForm(b, src) {
    const isNew = !b.id;
    const st = { rating: b.rating || 0, coverData: null, cats: new Set(b.categories || []), pastReads: (b.pastReads || []).slice() };
    const fld = (id, label, val, opts = {}) => {
      const el = opts.area ? h("textarea", { class: "f", id: "f-" + id }) : h("input", { class: "f", id: "f-" + id, type: opts.type || "text", inputMode: opts.mode, placeholder: opts.ph || "" });
      el.value = val == null ? "" : val;
      return h("label", { class: "l" + (opts.full ? " full" : ""), for: "f-" + id }, label, el);
    };
    const select = (id, list, value) => h("select", { class: "f", id: "f-" + id }, list.map(s => h("option", { value: s.id, selected: value === s.id }, s.label)));
    const statusSel = select("status", STATUS, b.status || "para-ler");
    const stars = h("div", { class: "stars", role: "radiogroup", "aria-label": "Nota" });
    const drawStars = () => stars.replaceChildren(...[1, 2, 3, 4, 5].map(n => h("button", {
      type: "button", class: n <= st.rating ? "on" : "", role: "radio", "aria-checked": String(n === st.rating), "aria-label": `${n} estrela${n > 1 ? "s" : ""}`,
      onclick: () => { st.rating = st.rating === n ? 0 : n; drawStars(); },
    }, "★")));
    drawStars();

    // Categorias
    const catBox = h("div", { class: "catpick" });
    const drawCats = () => {
      const names = [...new Set([...state.cats, ...st.cats])];
      catBox.replaceChildren(...names.map(c => h("button", { type: "button", class: "chip", "aria-pressed": String(st.cats.has(c)),
        onclick: () => { st.cats.has(c) ? st.cats.delete(c) : st.cats.add(c); drawCats(); } }, c)),
        h("button", { type: "button", class: "chip add", onclick: () => { addRow.hidden = false; newCat.focus(); } }, "+ Nova"));
    };
    const newCat = h("input", { class: "f", placeholder: "Nome da categoria", "aria-label": "Nova categoria" });
    const addCat = async () => {
      const v = newCat.value.trim();
      if (!v) return;
      const existing = state.cats.find(c => fold(c) === fold(v));
      if (existing) st.cats.add(existing);
      else { state.cats.push(v); state.cats.sort(coll.compare); st.cats.add(v); await saveCats(); }
      newCat.value = ""; addRow.hidden = true; drawCats();
    };
    newCat.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addCat(); } });
    const addRow = h("div", { class: "newcat", hidden: true }, newCat, h("button", { type: "button", class: "btn", onclick: addCat }, "Criar"));
    drawCats();

    // Capa
    const coverBox = h("div", {}, coverEl(b, true));
    const coverBtn = h("button", { class: "btn", type: "button", style: "width:110px;font-size:13px;padding:8px",
      onclick: () => openCoverCamera(setCover, saveDraft) }, "Foto da capa");
    // Rascunho da ficha, usado se o celular recarregar a página enquanto a galeria está aberta
    function saveDraft() {
      const v = id => { const el = $("f-" + id); return el ? el.value.trim() : ""; };
      const list = id => v(id).split(/[,;]/).map(x => x.trim()).filter(Boolean);
      const num = id => { const n = parseInt(v(id), 10); return Number.isFinite(n) ? n : null; };
      const { coverBlob, ...base } = b;
      const draft = { ...base, title: v("title"), subtitle: v("subtitle") || null, authors: list("authors"), publisher: v("publisher") || null,
        isbn: v("isbn") || null, year: num("year"), pages: num("pages"), language: v("language") || null, genres: list("genres"),
        synopsis: v("synopsis") || null, notes: v("notes") || null, location: v("location") || null, status: v("status") || b.status,
        lentTo: v("lentTo") || null, lentAt: v("lentAt") || null, lentDue: v("lentDue") || null,
        startedAt: v("startedAt") || null, finishedAt: v("finishedAt") || null,
        rating: st.rating || null, categories: [...st.cats], coverData: st.coverData || b.coverData || undefined };
      ls.set("formDraft", JSON.stringify({ at: Date.now(), book: draft }));
    }
    function setCover(dataUrl) {
      st.coverData = dataUrl;
      coverBox.replaceChildren(h("div", { class: "cover" }, h("img", { src: dataUrl, alt: "" })));
    }

    // Empréstimo
    const prevStatus = b.status || "para-ler";
    const lastLoan = (b.loans || [])[b.loans ? b.loans.length - 1 : 0];
    const loanBox = h("div", { class: "loan-box" },
      h("div", { class: "box-title" }, "Empréstimo"),
      h("div", { class: "fgrid" },
        fld("lentTo", "Emprestado para", b.lentTo, { ph: "Nome de quem pegou" }),
        fld("lentAt", "Desde", b.lentAt || today(), { type: "date" }),
        fld("lentDue", "Devolver até (opcional)", b.lentDue, { type: "date" })),
      prevStatus === "emprestado" && b.id ? h("div", { class: "row" },
        h("span", { class: "hint" }, b.lentAt ? `Está com ${b.lentTo || "alguém"} ${ago(loanInfo(b).days)}.` : ""),
        h("button", { class: "btn", type: "button", onclick: async () => { closeSheet(); await returnBook(b); } }, "Marcar como devolvido")) : null,
      lastLoan ? h("div", { class: "hint" }, `Já emprestado ${b.loans.length} ${b.loans.length === 1 ? "vez" : "vezes"}. Última: ${lastLoan.to}, devolvido em ${fmtDate(lastLoan.back)}.`) : null);

    // Diário de leitura
    const pastTxt = h("div", { class: "hint" });
    const drawPast = () => { pastTxt.textContent = st.pastReads.length ? `Leituras anteriores: ${st.pastReads.map(r => r.end ? fmtDate(r.end) : "sem data").join(", ")}.` : ""; };
    drawPast();
    const rereadBtn = h("button", { class: "btn ghost", type: "button", onclick: () => {
      const s0 = $("f-startedAt").value, e0 = $("f-finishedAt").value;
      if (e0) st.pastReads.push({ start: s0 || null, end: e0 });
      $("f-startedAt").value = today(); $("f-finishedAt").value = "";
      statusSel.value = "lendo"; drawPast(); syncStatus();
      toast("Nova leitura começada hoje. Salve para manter.");
    } }, "Reler este livro");
    const readBox = h("div", { class: "read-box" },
      h("div", { class: "box-title" }, "Diário de leitura"),
      h("div", { class: "fgrid" },
        fld("startedAt", "Comecei a ler em", b.startedAt, { type: "date" }),
        fld("finishedAt", "Terminei em", b.finishedAt, { type: "date" })),
      pastTxt, rereadBtn);
    function syncStatus() {
      const v = statusSel.value;
      loanBox.hidden = v !== "emprestado";
      // Datas automáticas: começar agora / terminar o que estava lendo
      if (v === "lendo" && !$("f-startedAt").value && prevStatus !== "lendo") $("f-startedAt").value = today();
      if (v === "lido" && prevStatus === "lendo" && !$("f-finishedAt").value) $("f-finishedAt").value = today();
      rereadBtn.hidden = !(v === "lido" && $("f-finishedAt").value);
    }
    statusSel.addEventListener("change", syncStatus);

    // Desapego
    const sale = b.sale || {};
    const saleOn = h("input", { type: "checkbox", id: "f-saleOn", checked: !!b.sale });
    const saleMode = select("saleMode", SALE_MODES, sale.mode || "venda");
    const saleStatus = select("saleStatus", SALE_STATUS, sale.status || "disponivel");
    const saleCond = select("saleCond", CONDITIONS, sale.condition || "bom");
    const priceLbl = fld("salePrice", "Preço (R$)", sale.price != null ? String(sale.price).replace(".", ",") : "", { mode: "decimal", ph: "Ex.: 25,00" });
    const doneBox = h("div", { class: "fgrid full" },
      fld("saleTo", "Vendido / trocado com", sale.to, { ph: "Nome da pessoa" }),
      fld("saleFinal", "Valor recebido (R$)", sale.finalPrice != null ? String(sale.finalPrice).replace(".", ",") : "", { mode: "decimal" }),
      fld("saleGot", "Recebi em troca", sale.got, { full: true, ph: "Ex.: livro X de fulano" }));
    const saleFields = h("div", { class: "fgrid" },
      h("label", { class: "l", for: "f-saleMode" }, "Modalidade", saleMode),
      priceLbl,
      h("label", { class: "l", for: "f-saleCond" }, "Estado de conservação", saleCond),
      h("label", { class: "l", for: "f-saleStatus" }, "Situação do anúncio", saleStatus),
      fld("saleNotes", "Observações do anúncio", sale.notes, { area: true, full: true, ph: "Ex.: tem uma dedicatória na primeira página" }),
      doneBox);
    doneBox.style.gridColumn = "1 / -1";
    const syncSale = () => {
      saleFields.hidden = !saleOn.checked;
      priceLbl.hidden = saleMode.value === "troca" || saleMode.value === "doacao";
      doneBox.hidden = saleStatus.value !== "concluido";
    };
    saleOn.addEventListener("change", syncSale);
    saleMode.addEventListener("change", syncSale);
    saleStatus.addEventListener("change", syncSale);
    syncSale();
    const saleBox = h("div", { class: "sale-box" },
      h("label", { class: "toggle", for: "f-saleOn" }, saleOn, "Colocar no desapego (venda, troca ou doação)"),
      saleFields);

    const srcBox = src ? h("div", { class: "src" }, src.error || `Dados encontrados em ${src.sources.join(", ")}.${st.cats.size ? " Categoria sugerida a partir dos gêneros." : ""} Confira antes de salvar.`) : null;
    const errBox = h("div", { class: "notice err", hidden: true });
    const saveBtn = h("button", { class: "btn primary", type: "button", onclick: save }, isNew ? "Salvar na estante" : "Salvar alterações");

    const refetchBtn = !isNew && b.isbn ? h("button", { class: "btn ghost", type: "button", onclick: async () => {
      refetchBtn.disabled = true; refetchBtn.textContent = "Buscando…";
      const res = await lookup(b.isbn);
      refetchBtn.disabled = false; refetchBtn.textContent = "Completar pela internet";
      if (!res.found) { toast(res.offline ? "Sem acesso à internet agora." : "Não encontrei esse ISBN."); return; }
      let filled = 0;
      const set = (id, v) => { const el = $("f-" + id); if (el && !el.value && v != null && v !== "" && !(Array.isArray(v) && !v.length)) { el.value = Array.isArray(v) ? v.join(", ") : v; filled++; } };
      const d = res.data;
      set("title", d.title); set("subtitle", d.subtitle); set("authors", d.authors); set("publisher", d.publisher); set("year", d.year);
      set("pages", d.pages); set("language", d.language); set("genres", d.genres); set("synopsis", d.synopsis);
      if (!st.cats.size && d.categories.length) { d.categories.forEach(c => st.cats.add(c)); drawCats(); filled++; }
      if (!b.coverUrl && !b.coverData && !b.coverBlob && !st.coverData && d.coverUrl) { b = { ...b, coverUrl: d.coverUrl }; coverBox.replaceChildren(coverEl(b, true)); filled++; }
      toast(filled ? `${filled} campo(s) preenchido(s). Salve para manter.` : "Nada novo para preencher.");
    } }, "Completar pela internet") : null;

    async function save() {
      const val = id => $("f-" + id).value.trim();
      const list = id => val(id).split(/[,;]/).map(s => s.trim()).filter(Boolean);
      const num = id => { const n = parseInt(val(id), 10); return Number.isFinite(n) ? n : null; };
      const rawIsbn = val("isbn");
      const isbn = rawIsbn ? normIsbn(rawIsbn) : null;
      const fail = m => { errBox.textContent = m; errBox.hidden = false; errBox.scrollIntoView({ block: "nearest" }); };
      if (rawIsbn && !isbn) return fail("O ISBN não confere. Corrija ou deixe em branco.");
      if (!val("title")) return fail("Dê pelo menos um título ao livro.");
      if (isbn && state.books.some(x => x.isbn === isbn && x.id !== b.id)) return fail("Já existe outro livro com esse ISBN na estante.");
      const status = $("f-status").value;
      const loans = (b.loans || []).slice();
      let lent = { lentTo: null, lentAt: null, lentDue: null, prevStatus: null };
      if (status === "emprestado") {
        if (!val("lentTo")) return fail("Escreva para quem você emprestou o livro.");
        lent = { lentTo: val("lentTo"), lentAt: val("lentAt") || today(), lentDue: val("lentDue") || null,
          prevStatus: prevStatus === "emprestado" ? (b.prevStatus || "para-ler") : prevStatus };
      } else if (prevStatus === "emprestado" && b.lentTo) {
        loans.push({ to: b.lentTo, from: b.lentAt || null, back: today() });
      }
      const startedAt = val("startedAt") || null, finishedAt = val("finishedAt") || null;
      if (startedAt && finishedAt && finishedAt < startedAt) return fail("A data em que terminou está antes da data em que começou.");
      let saleRec = null;
      if (saleOn.checked) {
        const mode = saleMode.value, status = saleStatus.value;
        const price = mode === "troca" || mode === "doacao" ? null : parseMoney(val("salePrice"));
        if (val("salePrice") && price == null && !priceLbl.hidden) return fail("O preço não ficou claro. Use só números, como 25 ou 25,90.");
        const now = new Date().toISOString();
        saleRec = {
          mode, status, price, condition: saleCond.value, notes: val("saleNotes") || null,
          listedAt: sale.listedAt || now,
          closedAt: status === "concluido" ? (sale.status === "concluido" && sale.closedAt ? sale.closedAt : now) : null,
          to: status === "concluido" ? val("saleTo") || null : null,
          finalPrice: status === "concluido" ? parseMoney(val("saleFinal")) : null,
          got: status === "concluido" ? val("saleGot") || null : null,
        };
      }
      errBox.hidden = true;
      const now = new Date().toISOString();
      const rec = {
        id: b.id || isbn || "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        isbn: isbn || null, title: val("title"), subtitle: val("subtitle") || null, authors: list("authors"),
        publisher: val("publisher") || null, year: num("year"), pages: num("pages"), language: val("language") || null,
        categories: [...st.cats], genres: list("genres"), synopsis: val("synopsis") || null,
        status, rating: st.rating || null,
        location: val("location") || null, notes: val("notes") || null,
        ...lent, loans, startedAt, finishedAt, pastReads: st.pastReads,
        sale: saleRec,
        coverUrl: b.coverUrl || null,
        coverFile: st.coverData ? null : (b.coverFile || null),
        // A capa fica guardada como texto (data URL): o Safari do iPhone falha ao guardar imagens binárias,
        // principalmente com o app na tela inicial.
        coverData: st.coverData || b.coverData || (b.coverBlob instanceof Blob ? await blobToDataUrl(b.coverBlob).catch(() => null) : null),
        addedAt: b.addedAt || now, updatedAt: now,
      };
      try {
        await store.put(rec);
        ls.set("formDraft", "");
        try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
        closeSheet();
        await reload();
        const wasDone = b.sale && b.sale.status === "concluido";
        toast(saleRec && saleRec.status === "concluido" && !wasDone ? "Desapego concluído. O livro saiu da estante e fica no histórico."
          : saleRec && !b.sale ? "Livro colocado no desapego"
          : isNew ? "Livro adicionado à estante" : "Alterações salvas");
      } catch (e) {
        const quota = e && (e.name === "QuotaExceededError" || /quota/i.test(e.message || ""));
        fail(quota
          ? "O navegador não deixou guardar mais dados neste aparelho. Libere espaço ou apague livros que não usa e tente de novo."
          : `Não foi possível salvar (${(e && e.name) || "erro desconhecido"}). Se estiver em uma aba anônima, abra o site numa aba normal.`);
      }
    }

    let confirmRow = null;
    const delBtn = !isNew ? h("button", { class: "btn ghost danger", type: "button", onclick: () => {
      if (confirmRow) return;
      confirmRow = h("div", { class: "confirm" }, "Apagar este livro de vez?",
        h("button", { class: "btn danger", type: "button", onclick: async () => {
          try { await store.del(b.id); closeSheet(); await reload(); toast("Livro apagado"); }
          catch { toast("Não foi possível apagar agora."); }
        } }, "Apagar"),
        h("button", { class: "btn ghost", type: "button", onclick: () => { confirmRow.remove(); confirmRow = null; } }, "Manter"));
      delBtn.after(confirmRow);
    } }, "Apagar") : null;

    showSheet(
      head(isNew ? "Confira e salve" : (b.title || "Editar livro")),
      srcBox,
      h("div", { class: "edit-top" },
        h("div", { style: "display:grid;gap:8px" }, coverBox, coverBtn),
        h("div", { style: "display:grid;gap:12px;min-width:0" },
          fld("title", "Título", b.title),
          fld("authors", "Autores (separe por vírgula)", (b.authors || []).join(", ")),
          h("div", { class: "fgrid" },
            h("label", { class: "l", for: "f-status" }, "Situação", statusSel),
            h("div", { class: "l" }, "Nota", stars)))),
      h("div", { class: "l" }, "Categorias", catBox, addRow),
      fld("location", "Onde está (estante, prateleira)", b.location, { ph: "Ex.: Sala, prateleira 2" }),
      loanBox,
      readBox,
      saleBox,
      h("div", { class: "fgrid" },
        fld("subtitle", "Subtítulo", b.subtitle, { full: true }),
        fld("publisher", "Editora", b.publisher),
        fld("isbn", "ISBN", b.isbn, { mode: "numeric" }),
        fld("year", "Ano", b.year, { mode: "numeric" }),
        fld("pages", "Páginas", b.pages, { mode: "numeric" }),
        fld("language", "Idioma", b.language),
        fld("genres", "Temas / palavras-chave", (b.genres || []).join(", ")),
        fld("synopsis", "Sinopse", b.synopsis, { area: true, full: true }),
        fld("notes", "Minhas anotações", b.notes, { area: true, full: true })),
      errBox,
      h("div", { class: "foot" }, delBtn, refetchBtn, h("div", { class: "row" }, saveBtn)));
    syncStatus();
  }

  // ---------- Divulgar lista do desapego ----------
  function shareText(list) {
    const lines = ["Desapego de livros", ""];
    for (const b of list) {
      const s = b.sale;
      const what = s.mode === "doacao" ? "Doação" : s.mode === "troca" ? "Troca"
        : [money(s.price) || "Preço a combinar", s.mode === "venda-ou-troca" ? "ou troca" : ""].filter(Boolean).join(" ");
      lines.push(`• ${b.title}${(b.authors || []).length ? " — " + b.authors.join(", ") : ""}`);
      lines.push(`  Estado: ${lbl(CONDITIONS, s.condition).toLowerCase() || "não informado"} · ${what}${s.status === "reservado" ? " · reservado" : ""}`);
      if (s.notes) lines.push(`  ${s.notes}`);
    }
    lines.push("", "Interessou? Me chame.");
    return lines.join("\n");
  }
  function openShareList() {
    const prev = state.view;
    state.view = "desapego";
    const candidates = sorted(state.books.filter(b => b.sale && b.sale.status !== "concluido" && passSearch(b) && passFacets(b)));
    state.view = prev;
    let includeReserved = false;
    const ta = h("textarea", { class: "f share-text", id: "shareText", readOnly: true, "aria-label": "Texto da lista" });
    const info = h("span", { style: "color:var(--muted);font-size:13px" });
    const draw = () => {
      const list = candidates.filter(b => includeReserved || b.sale.status === "disponivel");
      ta.value = shareText(list);
      info.textContent = `${list.length} ${list.length === 1 ? "livro" : "livros"} na lista${activeFilterCount() || state.q ? " (respeitando os filtros atuais)" : ""}`;
    };
    const resCb = h("input", { type: "checkbox", onchange: e => { includeReserved = e.target.checked; draw(); } });
    draw();
    const copy = async () => {
      try { await navigator.clipboard.writeText(ta.value); toast("Lista copiada. É só colar no WhatsApp ou onde quiser."); }
      catch { ta.select(); toast("Selecionei o texto. Use Copiar do seu aparelho."); }
    };
    const share = navigator.share ? async () => {
      try { await navigator.share({ text: ta.value }); } catch (e) { if (!e || e.name !== "AbortError") copy(); }
    } : null;
    showSheet(head("Divulgar desapego"),
      info,
      h("label", { class: "opt" }, resCb, h("span", { class: "v" }, "Incluir livros reservados")),
      ta,
      h("div", { class: "row" },
        share ? h("button", { class: "btn primary", onclick: share }, "Compartilhar") : null,
        h("button", { class: share ? "btn" : "btn primary", onclick: copy }, "Copiar texto")));
  }

  // ---------- Mais: backup e categorias ----------
  const blobToDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const stamp = () => new Date().toISOString().slice(0, 10);
  function saveFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = h("a", { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function backupBlob() {
    const books = [];
    for (const b of state.books) {
      const { coverBlob, ...rest } = b;
      books.push(!rest.coverData && coverBlob instanceof Blob ? { ...rest, coverData: await blobToDataUrl(coverBlob) } : rest);
    }
    return new Blob([JSON.stringify({ app: "minha-estante", version: 2, exportedAt: new Date().toISOString(), categories: state.cats, books }, null, 1)], { type: "application/json" });
  }
  function csvBlob() {
    const cols = [
      ["isbn", "ISBN"], ["title", "Título"], ["subtitle", "Subtítulo"], ["authors", "Autores"], ["publisher", "Editora"], ["year", "Ano"],
      ["pages", "Páginas"], ["language", "Idioma"], ["categories", "Categorias"], ["genres", "Temas"], ["status", "Situação"], ["rating", "Nota"],
      ["location", "Local"], ["lentTo", "Emprestado para"], ["notes", "Anotações"],
      ["saleMode", "Desapego"], ["saleStatus", "Situação do desapego"], ["salePrice", "Preço"], ["saleCond", "Estado"], ["saleTo", "Vendido/trocado com"], ["saleFinal", "Valor recebido"],
      ["startedAt", "Comecei em"], ["finishedAt", "Terminei em"], ["lentAt", "Emprestado desde"], ["lentDue", "Devolver até"],
      ["addedAt", "Adicionado em"],
    ];
    const esc = v => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const get = (b, k) => {
      const s = b.sale || {};
      switch (k) {
        case "status": return statusLabel(b.status);
        case "startedAt": case "finishedAt": case "lentAt": case "lentDue": return fmtDate(b[k]);
        case "saleMode": return b.sale ? lbl(SALE_MODES, s.mode) : "";
        case "saleStatus": return b.sale ? lbl(SALE_STATUS, s.status) : "";
        case "salePrice": return s.price != null ? String(s.price).replace(".", ",") : "";
        case "saleCond": return b.sale ? lbl(CONDITIONS, s.condition) : "";
        case "saleTo": return s.to;
        case "saleFinal": return s.finalPrice != null ? String(s.finalPrice).replace(".", ",") : "";
        default: { const v = b[k]; return Array.isArray(v) ? v.join(", ") : v; }
      }
    };
    const rows = sorted(state.books).map(b => cols.map(([k]) => esc(get(b, k))).join(";"));
    return new Blob(["﻿" + [cols.map(c => c[1]).join(";"), ...rows].join("\n")], { type: "text/csv" });
  }

  function openMore() {
    const n = state.books.length;
    const last = +ls.get("lastBackup") || 0;
    const canShare = (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.json", { type: "application/json" })] })); } catch { return false; } })();
    const item = (title, desc, onclick, disabled) => h("button", { class: "btn block", type: "button", onclick, disabled },
      h("span", { style: "text-align:left" }, title, h("small", {}, desc)));
    const markDone = () => { ls.set("lastBackup", String(Date.now())); renderBackupNag(); };
    showSheet(head("Mais opções"), h("p", { class: "hint" }, "Versão do app: " + APP_VERSION),
      h("div", { class: "menu" },
        item("Nuvem (sincronizar aparelhos)", sync.cfg ? `Conectado a ${sync.cfg.repo}. Estante ${syncAgo()}.` : "Veja seus livros em mais de um aparelho, guardados num repositório privado do seu GitHub.", openSync),
        item("Empréstimos", (() => { const n = currentLoans().length; return n ? `${n} ${n === 1 ? "livro emprestado" : "livros emprestados"} agora. Veja há quanto tempo e o histórico.` : "Nenhum livro emprestado agora. Veja o histórico."; })(), openLoans),
        item("Escanear vários livros", "Cadastre uma pilha de livros de uma vez, sem parar a câmera.", openBatch),
        item("Minhas categorias", `${state.cats.length} categorias. Crie, renomeie ou apague.`, openCategories)),
      h("h3", { style: "font-size:17px" }, "Backup"),
      h("p", { class: "notice" }, n ? `Sua estante tem ${n} ${n === 1 ? "livro" : "livros"}. ` : "", last ? `Último backup: ${new Date(last).toLocaleDateString("pt-BR")}.` : "Nenhum backup feito ainda."),
      h("div", { class: "menu" },
        canShare ? item("Enviar backup", "Manda o arquivo para o Drive, e-mail, WhatsApp ou outro app.", async () => {
          try {
            const file = new File([await backupBlob()], `minha-estante-${stamp()}.json`, { type: "application/json" });
            await navigator.share({ files: [file], title: "Backup da Minha Estante" });
            markDone(); toast("Backup enviado");
          } catch (e) { if (!e || e.name !== "AbortError") toast("Não foi possível compartilhar o arquivo."); }
        }, !n) : null,
        item("Baixar backup (.json)", "Arquivo completo, com capas, categorias, desapego e anotações. Use para restaurar ou levar para outro aparelho.", async () => {
          saveFile(await backupBlob(), `minha-estante-${stamp()}.json`); markDone();
        }, !n),
        item("Exportar planilha (.csv)", "Abre no Excel ou Google Planilhas. Não serve para restaurar.", () => saveFile(csvBlob(), `minha-estante-${stamp()}.csv`), !n),
        item("Restaurar backup", "Junta os livros de um arquivo .json com os que já estão aqui.", () => $("importIn").click())));
  }

  async function importBackup(file) {
    try {
      const j = JSON.parse(await file.text());
      if (!j || j.app !== "minha-estante" || !Array.isArray(j.books)) throw new Error("formato");
      if (Array.isArray(j.categories)) {
        for (const c of j.categories) if (typeof c === "string" && c.trim() && !state.cats.some(x => fold(x) === fold(c))) state.cats.push(c.trim());
        state.cats.sort(coll.compare);
        await saveCats();
      }
      const byId = new Map(state.books.map(b => [b.id, b]));
      let added = 0, updated = 0;
      for (const raw of j.books) {
        if (!raw || !raw.id || !raw.title) continue;
        const b = { ...raw };
        delete b.coverBlob;
        if (!(typeof b.coverData === "string" && b.coverData.startsWith("data:image/"))) delete b.coverData;
        if (b.coverUrl && !/^https:\/\//.test(b.coverUrl)) b.coverUrl = null;
        const cur = byId.get(b.id);
        if (!cur) { await store.put(b); added++; }
        else if ((b.updatedAt || "") > (cur.updatedAt || "")) { await store.put(b); updated++; }
      }
      if (!ls.get("lastBackup")) ls.set("lastBackup", String(Date.now()));
      closeSheet();
      await reload();
      toast(`Backup restaurado: ${added} novo(s), ${updated} atualizado(s).`);
    } catch {
      toast("Esse arquivo não é um backup da Minha Estante.");
    }
  }

  // ---------- Entradas ----------
  let coverTarget = null;
  $("photoIn").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; onPhoto(f); });
  $("galIn").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; onPhoto(f); });
  $("coverGal").addEventListener("change", e => onCoverFile(e));
  $("coverIn").addEventListener("change", e => onCoverFile(e));
  async function onCoverFile(e) {
    ls.set("formDraft", "");
    const f = e.target.files[0]; e.target.value = "";
    if (!f || !coverTarget) return;
    let bmp = null;
    try {
      bmp = await loadBitmap(f, 1600);
      const c = drawScaled(bmp, 1600);
      freeBitmap(bmp); bmp = null;
      openCropper(c, coverTarget);
    } catch { toast("Não consegui abrir essa foto. Tente de novo ou escolha outra."); }
    finally { freeBitmap(bmp); }
  }
  $("importIn").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) importBackup(f); });
  $("addBtn").addEventListener("click", openAdd);
  $("menuBtn").addEventListener("click", openMore);
  $("filterBtn").addEventListener("click", openFilters);
  $("tabEstante").addEventListener("click", () => { state.view = "estante"; render(); });
  $("tabDesapego").addEventListener("click", () => { state.view = "desapego"; render(); });
  $("tabLeituras").addEventListener("click", () => { state.view = "leituras"; render(); });
  $("q").addEventListener("input", e => { state.q = e.target.value.trim(); render(); });
  $("sort").addEventListener("change", e => { state.sort = e.target.value; render(); });
  state.groupBy = ls.get("groupBy") || "cat";
  state.mode = ls.get("mode") === "covers" ? "covers" : "spines";
  $("groupBy").addEventListener("change", e => { state.groupBy = e.target.value; ls.set("groupBy", state.groupBy); render(); });
  $("viewSpines").addEventListener("click", () => { state.mode = "spines"; ls.set("mode", "spines"); render(); });
  $("viewCovers").addEventListener("click", () => { state.mode = "covers"; ls.set("mode", "covers"); render(); });

  $("syncBtn").addEventListener("click", openSync);
  drawSyncBadge();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && sync.cfg && (!sync.lastAt || Date.now() - sync.lastAt > 30000)) runSync();
  });
  if (sync.cfg) setTimeout(() => runSync(), 300);

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  reload().then(() => {
    let d = null;
    try { d = JSON.parse(ls.get("formDraft") || "null"); } catch {}
    ls.set("formDraft", "");
    if (d && d.book && Date.now() - d.at < 20 * 60000) {
      const cur = d.book.id ? state.books.find(x => x.id === d.book.id) : null;
      openForm(cur ? { ...cur, ...d.book } : d.book, { error: "O celular recarregou a página para liberar memória enquanto a galeria estava aberta. Recuperei o que você tinha preenchido. Para a capa, prefira a câmera do site (o botão branco)." });
    }
  });
})();
