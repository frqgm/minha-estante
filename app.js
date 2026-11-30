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

  const state = {
    books: [], cats: DEFAULT_CATS.slice(), loaded: false,
    view: "estante", status: "todos", saleStatus: "ativos",
    q: "", sort: "recent",
    facets: {}, minRating: 0,
    groupBy: "cat", mode: "spines",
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
    return {
      all: () => tx("books", "readonly", s => s.getAll()),
      put: b => tx("books", "readwrite", s => s.put(b)),
      putMany: list => tx("books", "readwrite", s => { list.forEach(b => s.put(b)); return null; }),
      del: id => tx("books", "readwrite", s => s.delete(id)),
      getMeta: async k => { const r = await tx("meta", "readonly", s => s.get(k)); return r ? r.value : undefined; },
      setMeta: (k, value) => tx("meta", "readwrite", s => s.put({ key: k, value })),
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
  async function saveCats() { try { await store.setMeta("categories", state.cats); } catch {} }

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
  async function loadBitmap(file) {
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
  const canvasToBlob = (c, q = 0.85) => new Promise(r => c.toBlob(r, "image/jpeg", q));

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
  async function startScanner(box, onFound) {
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
      if (i) {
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
    const cls = ["spine", "b" + ((L.k >> 13) % 4), w >= 44 ? "wide" : w <= 28 ? "thin" : "", w >= 38 && hgt >= 172 ? "two" : "", S.reading ? "reading" : "", S.away ? "away" : ""].filter(Boolean).join(" ");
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
      const changed = state.books.filter(b => (b.categories || []).includes(oldName)).map(b => ({ ...b, categories: b.categories.map(c => c === oldName ? newName : c) }));
      if (sel("cat").delete(oldName)) sel("cat").add(newName);
      await saveCats(); if (changed.length) await store.putMany(changed);
      await reload(); draw(); toast("Categoria renomeada");
    }
    async function removeCat(name) {
      state.cats = state.cats.filter(c => c !== name);
      const changed = state.books.filter(b => (b.categories || []).includes(name)).map(b => ({ ...b, categories: b.categories.filter(c => c !== name) }));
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
    showSheet(head("Adicionar livro"), box, hint, photoRow, h("div", { class: "or" }, "ou digite o ISBN"),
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
    try { bmp = await loadBitmap(file); } catch { return showAddError("Não consegui abrir essa imagem. Tente outra foto."); }
    const isbn = await decodeFromPhoto(bmp);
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

  // ---------- Formulário ----------
  function openForm(b, src) {
    const isNew = !b.id;
    const st = { rating: b.rating || 0, coverBlob: null, cats: new Set(b.categories || []) };
    const fld = (id, label, val, opts = {}) => {
      const el = opts.area ? h("textarea", { class: "f", id: "f-" + id }) : h("input", { class: "f", id: "f-" + id, type: "text", inputMode: opts.mode, placeholder: opts.ph || "" });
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
      onclick: () => { coverTarget = setCover; $("coverIn").click(); } }, "Foto da capa");
    function setCover(blob) {
      st.coverBlob = blob;
      coverBox.replaceChildren(h("div", { class: "cover" }, h("img", { src: URL.createObjectURL(blob), alt: "" })));
    }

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
      if (!b.coverUrl && !b.coverBlob && !st.coverBlob && d.coverUrl) { b = { ...b, coverUrl: d.coverUrl }; coverBox.replaceChildren(coverEl(b, true)); filled++; }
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
        status: $("f-status").value, rating: st.rating || null,
        location: val("location") || null, lentTo: val("lentTo") || null, notes: val("notes") || null,
        sale: saleRec,
        coverUrl: b.coverUrl || null, coverBlob: st.coverBlob || b.coverBlob || null,
        addedAt: b.addedAt || now, updatedAt: now,
      };
      try {
        await store.put(rec);
        try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
        closeSheet();
        await reload();
        const wasDone = b.sale && b.sale.status === "concluido";
        toast(saleRec && saleRec.status === "concluido" && !wasDone ? "Desapego concluído. O livro saiu da estante e fica no histórico."
          : saleRec && !b.sale ? "Livro colocado no desapego"
          : isNew ? "Livro adicionado à estante" : "Alterações salvas");
      } catch {
        fail("Não foi possível salvar. Verifique se o navegador não está em modo anônimo e se há espaço no aparelho.");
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
      h("div", { class: "fgrid" },
        fld("location", "Onde está (estante, prateleira)", b.location, { ph: "Ex.: Sala, prateleira 2" }),
        fld("lentTo", "Emprestado para", b.lentTo, { ph: "Nome de quem pegou" })),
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
  const dataUrlToBlob = async u => (await fetch(u)).blob();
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
      books.push(coverBlob instanceof Blob ? { ...rest, coverData: await blobToDataUrl(coverBlob) } : rest);
    }
    return new Blob([JSON.stringify({ app: "minha-estante", version: 2, exportedAt: new Date().toISOString(), categories: state.cats, books }, null, 1)], { type: "application/json" });
  }
  function csvBlob() {
    const cols = [
      ["isbn", "ISBN"], ["title", "Título"], ["subtitle", "Subtítulo"], ["authors", "Autores"], ["publisher", "Editora"], ["year", "Ano"],
      ["pages", "Páginas"], ["language", "Idioma"], ["categories", "Categorias"], ["genres", "Temas"], ["status", "Situação"], ["rating", "Nota"],
      ["location", "Local"], ["lentTo", "Emprestado para"], ["notes", "Anotações"],
      ["saleMode", "Desapego"], ["saleStatus", "Situação do desapego"], ["salePrice", "Preço"], ["saleCond", "Estado"], ["saleTo", "Vendido/trocado com"], ["saleFinal", "Valor recebido"],
      ["addedAt", "Adicionado em"],
    ];
    const esc = v => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const get = (b, k) => {
      const s = b.sale || {};
      switch (k) {
        case "status": return statusLabel(b.status);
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
    showSheet(head("Mais opções"),
      h("div", { class: "menu" },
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
        const { coverData, ...b } = raw;
        if (typeof coverData === "string" && coverData.startsWith("data:image/")) b.coverBlob = await dataUrlToBlob(coverData);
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
  $("coverIn").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f || !coverTarget) return;
    try { coverTarget(await canvasToBlob(drawScaled(await loadBitmap(f), 700), 0.82)); }
    catch { toast("Não consegui abrir essa imagem."); }
  });
  $("importIn").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) importBackup(f); });
  $("addBtn").addEventListener("click", openAdd);
  $("menuBtn").addEventListener("click", openMore);
  $("filterBtn").addEventListener("click", openFilters);
  $("tabEstante").addEventListener("click", () => { state.view = "estante"; render(); });
  $("tabDesapego").addEventListener("click", () => { state.view = "desapego"; render(); });
  $("q").addEventListener("input", e => { state.q = e.target.value.trim(); render(); });
  $("sort").addEventListener("change", e => { state.sort = e.target.value; render(); });
  state.groupBy = ls.get("groupBy") || "cat";
  state.mode = ls.get("mode") === "covers" ? "covers" : "spines";
  $("groupBy").addEventListener("change", e => { state.groupBy = e.target.value; ls.set("groupBy", state.groupBy); render(); });
  $("viewSpines").addEventListener("click", () => { state.mode = "spines"; ls.set("mode", "spines"); render(); });
  $("viewCovers").addEventListener("click", () => { state.mode = "covers"; ls.set("mode", "covers"); render(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  reload();
})();
