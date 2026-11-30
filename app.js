(() => {
  "use strict";

  const STATUS = [
    { id: "para-ler", label: "Para ler" },
    { id: "lendo", label: "Lendo" },
    { id: "lido", label: "Lido" },
    { id: "emprestado", label: "Emprestado" },
  ];
  const statusLabel = id => (STATUS.find(s => s.id === id) || STATUS[0]).label;
  const LANGS = { pt: "Português", "pt-BR": "Português", en: "Inglês", es: "Espanhol", fr: "Francês", it: "Italiano", de: "Alemão", ja: "Japonês" };

  const state = { books: [], loaded: false, filter: "todos", q: "", sort: "recent" };

  // ---------- Armazenamento (IndexedDB) ----------
  const store = (() => {
    let dbp;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open("minha-estante", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("books", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction("books", mode);
        const req = fn(t.objectStore("books"));
        t.oncomplete = () => res(req ? req.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    };
    return {
      all: () => tx("readonly", s => s.getAll()),
      put: b => tx("readwrite", s => s.put(b)),
      del: id => tx("readwrite", s => s.delete(id)),
    };
  })();
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  async function reload() {
    try { state.books = await store.all(); }
    catch { state.books = []; toast("Não foi possível abrir os dados salvos neste navegador."); }
    state.loaded = true;
    render();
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
  function toast(msg) {
    const t = h("div", { class: "toast", role: "status" }, msg);
    (sheet.open ? sheet : document.body).append(t);
    setTimeout(() => t.remove(), 3000);
  }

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

  // ---------- Imagens ----------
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

  // ---------- Câmera ao vivo ----------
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
      genres: (v.subjects || []).slice(0, 5).map(s => s.name), cover: v.cover && https(v.cover.large || v.cover.medium),
    };
  }
  async function lookup(isbn) {
    const results = await Promise.allSettled([fromBrasilApi(isbn), fromGoogle(isbn), fromOpenLibrary(isbn)]);
    const found = results.filter(r => r.status === "fulfilled" && r.value).map(r => r.value);
    const offline = results.every(r => r.status === "rejected");
    if (!found.length) return { found: false, offline };
    const pick = k => { for (const f of found) { const v = f[k]; if (Array.isArray(v) ? v.length : (v != null && v !== "")) return v; } return Array.isArray(found[0][k]) ? [] : null; };
    return {
      found: true,
      sources: found.map(f => f.src),
      data: {
        isbn, title: pick("title"), subtitle: pick("subtitle"), authors: pick("authors") || [], publisher: pick("publisher"),
        year: pick("year"), pages: pick("pages"), language: pick("language"), genres: (pick("genres") || []).slice(0, 6),
        synopsis: pick("synopsis"), coverUrl: pick("cover"),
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
  function hue(s) { let x = 0; for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % 360; }
  function genCover(b, small) {
    const g = h("div", { class: "gen", style: `--h:${hue(b.title || b.isbn || "?")}` },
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
      // Algumas fontes devolvem uma imagem 1x1 quando não há capa
      img.addEventListener("load", () => { if (img.naturalWidth < 10) img.replaceWith(genCover(b, small)); });
      box.append(img);
    } else box.append(genCover(b, small));
    return box;
  }

  // ---------- Estante ----------
  const coll = new Intl.Collator("pt-BR", { sensitivity: "base" });
  function matches(b) {
    if (state.filter !== "todos" && (b.status || "para-ler") !== state.filter) return false;
    if (!state.q) return true;
    const hay = [b.title, b.subtitle, (b.authors || []).join(" "), b.isbn, b.publisher, b.location, b.lentTo, (b.genres || []).join(" ")]
      .join(" ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    return state.q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).every(w => hay.includes(w));
  }
  function sorted(list) {
    const l = list.slice();
    if (state.sort === "title") l.sort((a, b) => coll.compare(a.title || "", b.title || ""));
    else if (state.sort === "author") l.sort((a, b) => coll.compare((a.authors || [])[0] || "~", (b.authors || [])[0] || "~"));
    else if (state.sort === "year") l.sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (state.sort === "location") l.sort((a, b) => coll.compare(a.location || "~", b.location || "~") || coll.compare(a.title || "", b.title || ""));
    else l.sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""));
    return l;
  }

  function render() {
    const shelf = $("shelf");
    shelf.replaceChildren();
    if (!state.loaded) return;
    const all = state.books;
    const count = id => all.filter(b => (b.status || "para-ler") === id).length;
    const n = all.length;
    $("stats").textContent = n === 0 ? "Nenhum livro catalogado ainda"
      : `${n} ${n === 1 ? "livro" : "livros"} · ${count("lido")} lidos · ${count("lendo")} lendo · ${count("emprestado")} emprestados`;
    $("toolbar").hidden = n === 0;
    $("chips").hidden = n === 0;
    renderBackupNag();

    $("chips").replaceChildren(...[{ id: "todos", label: "Todos" }, ...STATUS].map(s =>
      h("button", { class: "chip", "aria-pressed": String(state.filter === s.id), onclick: () => { state.filter = s.id; render(); } },
        s.label, h("span", { class: "n" }, s.id === "todos" ? n : count(s.id)))));

    if (n === 0) {
      shelf.append(h("section", { class: "empty" },
        h("h2", {}, "Sua estante está vazia"),
        h("ol", {},
          h("li", {}, "Toque em Adicionar livro e aponte a câmera para o código de barras na contracapa."),
          h("li", {}, "O app lê o ISBN e busca título, autor, editora, ano e capa na internet."),
          h("li", {}, "Confira os dados, marque se já leu e onde o livro fica, e salve.")),
        h("div", { class: "row" },
          h("button", { class: "btn primary", onclick: openAdd }, "Catalogar o primeiro livro"),
          h("button", { class: "btn", onclick: () => $("importIn").click() }, "Restaurar um backup"))));
      return;
    }
    const list = sorted(all.filter(matches));
    if (!list.length) { shelf.append(h("p", { class: "notice" }, "Nenhum livro corresponde a essa busca.")); return; }
    shelf.append(h("div", { class: "grid" }, list.map(b => {
      const st = b.status || "para-ler";
      const cov = coverEl(b);
      if (b.rating) cov.append(h("span", { class: "badge", "aria-label": `Nota ${b.rating} de 5` }, "★ " + b.rating));
      return h("button", { class: "book", onclick: () => openForm(b, null), "aria-label": `${b.title || "Sem título"}, ${statusLabel(st)}` },
        cov,
        h("div", { class: "meta" },
          h("div", { class: "t" }, b.title || "Sem título"),
          h("div", { class: "a" }, (b.authors || []).join(", ") || "Autor desconhecido"),
          h("span", { class: "pill s-" + st }, statusLabel(st))));
    })));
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
        h("button", { class: "btn", onclick: openBackup }, "Fazer backup"));
    }
  }

  // ---------- Folha (dialog) ----------
  const sheet = $("sheet"), body = $("sheetBody");
  function showSheet(...kids) {
    stopScanner();
    body.replaceChildren(...kids);
    if (!sheet.open) { try { sheet.showModal(); } catch { sheet.setAttribute("open", ""); } }
    body.scrollTop = 0;
  }
  function closeSheet() { stopScanner(); if (sheet.open) sheet.close(); }
  sheet.addEventListener("close", stopScanner);
  sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });
  const closeX = () => h("button", { class: "x", "aria-label": "Fechar", onclick: closeSheet }, svg('<path d="M6 6l12 12M18 6 6 18"/>'));
  const head = title => h("div", { class: "sheet-head" }, h("h2", {}, title), closeX());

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

    showSheet(head("Adicionar livro"), box, hint, photoRow, h("div", { class: "or" }, "ou digite o ISBN"),
      h("div", { class: "row" }, isbnIn, h("button", { class: "btn primary", onclick: submitManual }, "Buscar")), err);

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
    const st = { rating: b.rating || 0, coverBlob: null, removeCover: false };
    const fld = (id, label, val, opts = {}) => {
      const el = opts.area ? h("textarea", { class: "f", id: "f-" + id }) : h("input", { class: "f", id: "f-" + id, type: "text", inputMode: opts.mode, placeholder: opts.ph || "" });
      el.value = val == null ? "" : val;
      return h("label", { class: "l" + (opts.full ? " full" : ""), for: "f-" + id }, label, el);
    };
    const statusSel = h("select", { class: "f", id: "f-status" }, STATUS.map(s => h("option", { value: s.id, selected: (b.status || "para-ler") === s.id }, s.label)));
    const stars = h("div", { class: "stars", role: "radiogroup", "aria-label": "Nota" });
    const drawStars = () => stars.replaceChildren(...[1, 2, 3, 4, 5].map(n => h("button", {
      type: "button", class: n <= st.rating ? "on" : "", role: "radio", "aria-checked": String(n === st.rating), "aria-label": `${n} estrela${n > 1 ? "s" : ""}`,
      onclick: () => { st.rating = st.rating === n ? 0 : n; drawStars(); },
    }, "★")));
    drawStars();

    const coverBox = h("div", {}, coverEl(b, true));
    const coverBtn = h("button", { class: "btn", type: "button", style: "width:110px;font-size:13px;padding:8px",
      onclick: () => { coverTarget = setCover; $("coverIn").click(); } }, "Foto da capa");
    function setCover(blob) {
      st.coverBlob = blob;
      coverBox.replaceChildren(h("div", { class: "cover" }, h("img", { src: URL.createObjectURL(blob), alt: "" })));
    }

    const srcBox = src ? h("div", { class: "src" }, src.error || `Dados encontrados em ${src.sources.join(", ")}. Confira antes de salvar.`) : null;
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
      if (!b.coverUrl && !b.coverBlob && !st.coverBlob && d.coverUrl) { b = { ...b, coverUrl: d.coverUrl }; coverBox.replaceChildren(coverEl(b, true)); filled++; }
      toast(filled ? `${filled} campo(s) preenchido(s). Salve para manter.` : "Nada novo para preencher.");
    } }, "Completar pela internet") : null;

    async function save() {
      const val = id => $("f-" + id).value.trim();
      const list = id => val(id).split(/[,;]/).map(s => s.trim()).filter(Boolean);
      const num = id => { const n = parseInt(val(id), 10); return Number.isFinite(n) ? n : null; };
      const rawIsbn = val("isbn");
      const isbn = rawIsbn ? normIsbn(rawIsbn) : null;
      const fail = m => { errBox.textContent = m; errBox.hidden = false; };
      if (rawIsbn && !isbn) return fail("O ISBN não confere. Corrija ou deixe em branco.");
      if (!val("title")) return fail("Dê pelo menos um título ao livro.");
      if (isbn && state.books.some(x => x.isbn === isbn && x.id !== b.id)) return fail("Já existe outro livro com esse ISBN na estante.");
      errBox.hidden = true;
      const now = new Date().toISOString();
      const rec = {
        id: b.id || isbn || "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        isbn: isbn || null, title: val("title"), subtitle: val("subtitle") || null, authors: list("authors"),
        publisher: val("publisher") || null, year: num("year"), pages: num("pages"), language: val("language") || null,
        genres: list("genres"), synopsis: val("synopsis") || null, status: $("f-status").value, rating: st.rating || null,
        location: val("location") || null, lentTo: val("lentTo") || null, notes: val("notes") || null,
        coverUrl: b.coverUrl || null, coverBlob: st.coverBlob || b.coverBlob || null,
        addedAt: b.addedAt || now, updatedAt: now,
      };
      try {
        await store.put(rec);
        try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
        closeSheet();
        await reload();
        toast(isNew ? "Livro adicionado à estante" : "Alterações salvas");
      } catch {
        fail("Não foi possível salvar. Verifique se o navegador não está em modo anônimo e se há espaço no aparelho.");
      }
    }

    let confirmRow = null;
    const delBtn = !isNew ? h("button", { class: "btn ghost danger", type: "button", onclick: () => {
      if (confirmRow) return;
      confirmRow = h("div", { class: "confirm" }, "Remover este livro da estante?",
        h("button", { class: "btn danger", type: "button", onclick: async () => {
          try { await store.del(b.id); closeSheet(); await reload(); toast("Livro removido"); }
          catch { toast("Não foi possível remover agora."); }
        } }, "Remover"),
        h("button", { class: "btn ghost", type: "button", onclick: () => { confirmRow.remove(); confirmRow = null; } }, "Manter"));
      delBtn.after(confirmRow);
    } }, "Remover") : null;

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
      h("div", { class: "fgrid" },
        fld("location", "Onde está (estante, prateleira)", b.location, { ph: "Ex.: Sala, prateleira 2" }),
        fld("lentTo", "Emprestado para", b.lentTo, { ph: "Nome de quem pegou" }),
        fld("subtitle", "Subtítulo", b.subtitle, { full: true }),
        fld("publisher", "Editora", b.publisher),
        fld("isbn", "ISBN", b.isbn, { mode: "numeric" }),
        fld("year", "Ano", b.year, { mode: "numeric" }),
        fld("pages", "Páginas", b.pages, { mode: "numeric" }),
        fld("language", "Idioma", b.language),
        fld("genres", "Gêneros / temas", (b.genres || []).join(", ")),
        fld("synopsis", "Sinopse", b.synopsis, { area: true, full: true }),
        fld("notes", "Minhas anotações", b.notes, { area: true, full: true })),
      errBox,
      h("div", { class: "foot" }, delBtn, refetchBtn, h("div", { class: "row" }, saveBtn)));
  }

  // ---------- Backup ----------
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
    return new Blob([JSON.stringify({ app: "minha-estante", version: 1, exportedAt: new Date().toISOString(), books }, null, 1)], { type: "application/json" });
  }
  function csvBlob() {
    const cols = [["isbn","ISBN"],["title","Título"],["subtitle","Subtítulo"],["authors","Autores"],["publisher","Editora"],["year","Ano"],["pages","Páginas"],["language","Idioma"],["genres","Gêneros"],["status","Situação"],["rating","Nota"],["location","Local"],["lentTo","Emprestado para"],["notes","Anotações"],["addedAt","Adicionado em"]];
    const esc = v => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = sorted(state.books).map(b => cols.map(([k]) => {
      let v = b[k];
      if (Array.isArray(v)) v = v.join(", ");
      if (k === "status") v = statusLabel(v);
      return esc(v);
    }).join(";"));
    return new Blob(["﻿" + [cols.map(c => c[1]).join(";"), ...rows].join("\n")], { type: "text/csv" });
  }

  function openBackup() {
    const n = state.books.length;
    const last = +ls.get("lastBackup") || 0;
    const canShare = (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.json", { type: "application/json" })] })); } catch { return false; } })();
    const item = (title, desc, onclick, disabled) => h("button", { class: "btn block", type: "button", onclick, disabled },
      h("span", { style: "text-align:left" }, title, h("small", {}, desc)));
    const markDone = () => { ls.set("lastBackup", String(Date.now())); renderBackupNag(); };

    showSheet(head("Backup e exportação"),
      h("p", { class: "notice" }, n ? `Sua estante tem ${n} ${n === 1 ? "livro" : "livros"}. ` : "", last ? `Último backup: ${new Date(last).toLocaleDateString("pt-BR")}.` : "Nenhum backup feito ainda."),
      h("div", { class: "menu" },
        canShare ? item("Enviar backup", "Manda o arquivo para o Drive, e-mail, WhatsApp ou outro app.", async () => {
          try {
            const file = new File([await backupBlob()], `minha-estante-${stamp()}.json`, { type: "application/json" });
            await navigator.share({ files: [file], title: "Backup da Minha Estante" });
            markDone(); toast("Backup enviado");
          } catch (e) { if (!e || e.name !== "AbortError") toast("Não foi possível compartilhar o arquivo."); }
        }, !n) : null,
        item("Baixar backup (.json)", "Arquivo completo, com capas e anotações. Use para restaurar ou levar para outro aparelho.", async () => {
          saveFile(await backupBlob(), `minha-estante-${stamp()}.json`); markDone();
        }, !n),
        item("Exportar planilha (.csv)", "Abre no Excel ou Google Planilhas. Não serve para restaurar.", () => saveFile(csvBlob(), `minha-estante-${stamp()}.csv`), !n),
        item("Restaurar backup", "Junta os livros de um arquivo .json com os que já estão aqui.", () => $("importIn").click())));
  }

  async function importBackup(file) {
    try {
      const j = JSON.parse(await file.text());
      if (!j || j.app !== "minha-estante" || !Array.isArray(j.books)) throw new Error("formato");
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
  $("menuBtn").addEventListener("click", openBackup);
  $("q").addEventListener("input", e => { state.q = e.target.value.trim(); render(); });
  $("sort").addEventListener("change", e => { state.sort = e.target.value; render(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  reload();
})();
