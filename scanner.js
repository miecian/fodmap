// ---------- SKANER: kod kreskowy, zdjęcie składu, analiza FODMAP ----------
"use strict";
const ZXING_URL = "https://cdn.jsdelivr.net/npm/@zxing/browser@0.2.1/umd/zxing-browser.min.js";
const TESS_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";
var scanStop = null;

function loadScript(src){
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) { res(); return; }
    const s = document.createElement("script"); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error("load"));
    document.head.appendChild(s);
  });
}

// --- reguły: wzorzec -> produkt z bazy (status bierzemy z Twojej bazy) albo stała ocena ---
const L = "a-ząćęłńóśźż";
const W = s => new RegExp(`(?<![${L}])(?:${s})`, "giu");
const RULES = [
  {re: W("syrop(?:u|em)? glukozowo[- ]?fruktozow|syrop(?:u|em)? fruktozowo[- ]?glukozow|syrop(?:u|em)? fruktozow|izoglukoz"), p: "Syrop glukozowo-fruktozowy"},
  {re: W("fruktoz[a-ząćęłńóśźż]*"), sev: "high", why: "nadmiar fruktozy"},
  {re: W("inulin|cykori|fruktooligosacharyd|oligofruktoz|fos(?![a-ząćęłńóśźż])"), p: "Inulina / błonnik z cykorii"},
  {re: W("cebul"), p: "Cebula"},
  {re: W("czosn[a-ząćęłńóśźż]*"), p: "Czosnek", not: /(oliw|olej)[a-ząćęłńóśźż]* czosnk|czosnkow[a-ząćęłńóśźż]* (oliw|olej)/iu},
  {re: W("szalotk"), sev: "high", why: "jak cebula – fruktany"},
  {re: W("por(?:a|em)?(?![a-ząćęłńóśźż])"), p: "Por (biała część)"},
  {re: W("mi[oó]d(?:u|em)?(?![a-ząćęłńóśźż])"), p: "Miód"},
  {re: W("agaw"), p: "Syrop z agawy"},
  {re: W("sorbitol|mannitol|ksylitol|maltitol|izomalt|laktitol|e ?42[01](?!\\d)|e ?96[567](?!\\d)|e ?953(?!\\d)"), p: "Sorbitol, mannitol, ksylitol, maltitol, izomalt"},
  {re: W("erytrytol|e ?968(?!\\d)"), p: "Erytrytol"},
  {re: W("laktoz|mlek[oa]? w proszku|serwatk|mleko(?![a-ząćęłńóśźż])|mleka(?![a-ząćęłńóśźż])|maślank|śmietan|jogurt|kefir"), p: "Mleko krowie", dairy: true},
  {re: W("pszen[a-ząćęłńóśźż]*"), sev: "med", why: "fruktany – liczy się ilość (pieczywo zwykle do ok. 1 kromki)", not: /skrobi[a-ząćęłńóśźż]* pszen|glukoz[a-ząćęłńóśźż]* (?:z )?pszen|białk[a-ząćęłńóśźż]* pszen|gluten[a-ząćęłńóśźż]* pszen/iu},
  {re: W("żyt[a-ząćęłńóśźż]*"), p: "Chleb żytni"},
  {re: W("jęczmi[a-ząćęłńóśźż]*|jęczmien"), sev: "med", why: "fruktany; ekstrakt słodu w małej ilości zwykle OK"},
  {re: W("orkisz[a-ząćęłńóśźż]*"), sev: "med", why: "orkisz – zależy od rodzaju i ilości (sprawdź w bazie)"},
  {re: W("soczewic"), p: "Soczewica z puszki (odsączona)"},
  {re: W("ciecierzyc"), p: "Ciecierzyca z puszki (odsączona)"},
  {re: W("fasol(?!k)"), sev: "med", why: "GOS – fasola z puszki tylko w małej porcji"},
  {re: W("groch(?:u|em)?(?![a-ząćęłńóśźż])"), sev: "high", why: "GOS"},
  {re: W("groszek|groszku"), p: "Groszek zielony"},
  {re: W("soj[a-ząćęłńóśźż]*"), sev: "med", why: "soja – całe ziarna/mąka sojowa to GOS; białko sojowe i lecytyna są OK", not: /lecytyn[a-ząćęłńóśźż]* soj|olej[a-ząćęłńóśźż]* soj|sos[a-ząćęłńóśźż]* soj|białk[a-ząćęłńóśźż]* soj|izolat[a-ząćęłńóśźż]* soj/iu},
  {re: W("nerkow"), p: "Nerkowce"},
  {re: W("pistacj"), p: "Pistacje"},
  {re: W("jabł[a-ząćęłńóśźż]*"), p: "Jabłko"},
  {re: W("grusz[a-ząćęłńóśźż]*"), p: "Gruszka"},
  {re: W("mango"), p: "Mango"},
  {re: W("arbuz"), p: "Arbuz"},
  {re: W("wiśn|wiśni"), p: "Wiśnie"},
  {re: W("śliw"), p: "Śliwka"},
  {re: W("brzoskwi"), p: "Brzoskwinia"},
  {re: W("nektaryn"), p: "Nektarynka"},
  {re: W("morel"), p: "Morela"},
  {re: W("czereś"), p: "Czereśnie"},
  {re: W("daktyl"), p: "Daktyle suszone"},
  {re: W("rodzyn|sułtank"), p: "Rodzynki"},
  {re: W("fig(?:i|a|ami)?(?![a-ząćęłńóśźż])"), p: "Figi"},
  {re: W("jeżyn"), p: "Jeżyny"},
  {re: W("pieczar|grzyb[a-ząćęłńóśźż]*|shiitake"), p: "Pieczarki"},
  {re: W("szparag"), p: "Szparagi"},
  {re: W("karczoch"), p: "Karczochy"},
  {re: W("kalafior"), p: "Kalafior"},
  {re: W("warzyw[a-ząćęłńóśźż]* suszon|suszon[a-ząćęłńóśźż]* warzyw"), sev: "med", why: "mieszanka warzyw – często z cebulą i czosnkiem"},
  {re: W("przypraw[a-ząćęłńóśźż]*"), sev: "med", why: "mieszanka przypraw – może zawierać cebulę lub czosnek"},
  {re: W("bulion|kostk[a-ząćęłńóśźż]* rosoł"), sev: "med", why: "bulion – zwykle z cebulą"},
  {re: W("aromat[a-ząćęłńóśźż]*"), sev: "info", why: "aromaty mogą zawierać ekstrakt z cebuli lub czosnku (zwykle w małej ilości)"},
  {re: W("błonnik[a-ząćęłńóśźż]*"), sev: "info", why: "sprawdź, czy to nie inulina / błonnik z cykorii"},
];

function extractIngredients(raw){
  let t = String(raw||"").replace(/-\s*\n\s*/g, "").replace(/\s+/g, " ").trim();
  const m = t.match(/sk[łl]ad(?:niki)?\s*[:;]/i);
  if (m) t = t.slice(m.index + m[0].length);
  const end = t.search(/warto[śs][ćc] od[żz]ywcz|przechowywa[ćc]|najlepiej spo[żz]y[ćc]|data minimalnej|produkt mo[żz]e zawiera[ćc]|mo[żz]e zawiera[ćc]/i);
  let trace = "";
  if (end > 0) { trace = /mo[żz]e zawiera[ćc]/i.test(t.slice(end, end+40)) ? t.slice(end, end+160) : ""; t = t.slice(0, end); }
  return {text: t.trim(), trace};
}
function splitTop(t){
  const parts = []; let depth = 0, cur = "";
  for (const ch of t){
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth = Math.max(0, depth-1);
    if ((ch === "," || ch === ";") && depth === 0){ if (cur.trim()) parts.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim().replace(/\.$/, ""));
  return parts;
}
function analyzeIngredients(raw){
  const {text, trace} = extractIngredients(raw);
  const lower = text.toLowerCase();
  const parts = splitTop(lower);
  const lactoseFree = /bez laktoz|laktaz/i.test(lower);
  const pm = prodMap();
  const hits = []; const taken = [];
  for (const r of RULES){
    r.re.lastIndex = 0; let m;
    while ((m = r.re.exec(lower))){
      const a = m.index, b = a + m[0].length;
      if (taken.some(([x,y]) => a < y && b > x)) continue;
      const ctx = lower.slice(Math.max(0,a-25), Math.min(lower.length,b+25));
      if (r.not && r.not.test(ctx)) continue;
      taken.push([a,b]);
      // pozycja na liście
      let pos = 0, acc = 0;
      for (let i=0;i<parts.length;i++){ const k = lower.indexOf(parts[i], acc); if (k<0) continue; if (a >= k && a < k+parts[i].length){ pos = i+1; break; } acc = k + parts[i].length; }
      const after = lower.slice(b, b+40).split(/[,;]/)[0];
      const pct = (after.match(/(\d+(?:[.,]\d+)?)\s?%/)||[])[1];
      let sev = r.sev, why = r.why, prod = null;
      if (r.p){ prod = pm[r.p];
        if (prod){ sev = prod.s==="High" ? "high" : prod.s==="Bez FODMAP" ? null : "med";
          why = prod.s==="High" ? `w Twojej bazie: High${prod.g&&prod.g!=="—"?" ("+prod.g+")":""}` : `w Twojej bazie: ${prod.s}${prod.low?", do "+fmt(prod.low)+" g":""}`; }
        else { sev = "med"; why = "sprawdź w bazie"; } }
      if (r.dairy && lactoseFree){ sev = "info"; why = "produkt oznaczony jako bez laktozy – OK"; }
      if (!sev) continue;
      if (prod && hits.some(h => h.prod === prod.n)) continue;
      let e2 = b; while (e2 < lower.length && /[a-ząćęłńóśźż-]/.test(lower[e2])) e2++;
      hits.push({word: lower.slice(a, e2), sev, why, prod: prod ? prod.n : null, pos, of: parts.length, pct});
    }
  }
  const order = {high:0, med:1, info:2};
  hits.sort((x,y) => order[x.sev]-order[y.sev] || (x.pos||99)-(y.pos||99));
  const verdict = hits.some(h=>h.sev==="high") ? "high" : hits.some(h=>h.sev==="med") ? "med" : "ok";
  return {text, trace, parts, hits, verdict, lactoseFree};
}

// --- UI ---
function openScanner(){
  openSheet(`<h2>Sprawdź produkt</h2>
    <p class="small muted">Zeskanuj kod kreskowy – skład pobierzemy z bazy Open Food Facts. Jeśli produktu tam nie ma, zrób zdjęcie składu.</p>
    <button class="btn" id="sc-bar" style="width:100%">Skanuj kod kreskowy</button><div style="height:8px"></div>
    <button class="btn ghost" id="sc-photo" style="width:100%">Zdjęcie składu</button><div style="height:8px"></div>
    <button class="btn ghost" id="sc-text" style="width:100%">Wpisz lub wklej skład</button>
    <input type="file" id="sc-file" accept="image/*" capture="environment" style="display:none">`, el=>{
    el.querySelector("#sc-bar").onclick = () => scanBarcode();
    el.querySelector("#sc-text").onclick = () => manualIngredients("", null);
    const f = el.querySelector("#sc-file");
    el.querySelector("#sc-photo").onclick = () => f.click();
    f.onchange = () => { if (f.files[0]) ocrPhoto(f.files[0], null); };
  });
}

async function scanBarcode(){
  openSheet(`<h2>Skanuj kod kreskowy</h2>
    <div style="position:relative;border-radius:12px;overflow:hidden;background:#000;aspect-ratio:4/3"><video id="sc-v" playsinline muted autoplay style="width:100%;height:100%;object-fit:cover"></video>
    <div style="position:absolute;left:10%;right:10%;top:42%;height:16%;border:2px solid rgba(255,255,255,.8);border-radius:8px"></div></div>
    <p class="small muted" id="sc-st">Uruchamiam aparat…</p>
    <label class="f">Albo wpisz numer z kodu</label><div class="row"><input id="sc-ean" inputmode="numeric" placeholder="np. 5900000000000"><button class="btn" id="sc-go">Szukaj</button></div>`, async el=>{
    const st = el.querySelector("#sc-st"), v = el.querySelector("#sc-v");
    el.querySelector("#sc-go").onclick = () => { const e = el.querySelector("#sc-ean").value.replace(/\D/g,""); if (e.length >= 8) lookupEAN(e); };
    let found = false;
    const onCode = code => { if (found) return; found = true; if (navigator.vibrate) navigator.vibrate(80); lookupEAN(code); };
    try{
      if ("BarcodeDetector" in window){
        const det = new BarcodeDetector({formats:["ean_13","ean_8","upc_a","upc_e"]});
        const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});
        v.srcObject = stream; await v.play();
        let alive = true; scanStop = () => { alive = false; stream.getTracks().forEach(t=>t.stop()); };
        st.textContent = "Skieruj aparat na kod kreskowy.";
        const tick = async () => { if (!alive || found) return; try{ const r = await det.detect(v); if (r[0]) { onCode(r[0].rawValue); return; } }catch(e){} setTimeout(tick, 200); };
        tick();
      } else {
        st.textContent = "Wczytuję czytnik kodów…";
        await loadScript(ZXING_URL);
        const reader = new ZXingBrowser.BrowserMultiFormatReader();
        const ctrl = await reader.decodeFromConstraints({video:{facingMode:"environment"}}, v, (res) => { if (res) onCode(res.getText()); });
        scanStop = () => { try{ ctrl.stop(); }catch(e){} };
        st.textContent = "Skieruj aparat na kod kreskowy.";
      }
    }catch(e){
      st.textContent = e && e.name==="NotAllowedError" ? "Brak zgody na aparat. Zezwól w ustawieniach przeglądarki albo wpisz numer ręcznie." : "Nie udało się uruchomić aparatu. Wpisz numer z kodu ręcznie.";
    }
  });
}

async function lookupEAN(ean){
  const own = S.customProducts.find(p => p.ean === ean);
  openSheet(`<h2>Szukam produktu…</h2><p class="small muted">Kod ${esc(ean)}</p>`);
  let prod = null;
  try{
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json?fields=product_name,product_name_pl,brands,ingredients_text_pl,ingredients_text,ingredients_text_en,nutriments,quantity`);
    const j = await r.json(); if (j && j.status === 1) prod = j.product;
  }catch(e){
    openSheet(`<h2>Brak połączenia</h2><p>Nie udało się połączyć z bazą produktów. Możesz zrobić zdjęcie składu – rozpoznawanie tekstu też potrzebuje internetu przy pierwszym użyciu.</p>${own?ownNote(own):""}<button class="btn" id="sc-ph" style="width:100%">Zdjęcie składu</button><input type="file" id="sc-f" accept="image/*" capture="environment" style="display:none">`, el=>bindPhoto(el, {ean}));
    return;
  }
  const name = prod ? [prod.product_name_pl || prod.product_name, prod.brands && prod.brands.split(",")[0]].filter(Boolean).join(" – ") : "";
  const ing = prod ? (prod.ingredients_text_pl || prod.ingredients_text || "") : "";
  const meta = {ean, name, nut: prod && prod.nutriments};
  if (!prod || !ing.trim()){
    openSheet(`<h2>${prod ? esc(name) : "Nie ma tego produktu w bazie"}</h2>
      <p>${prod ? "Baza Open Food Facts nie ma składu tego produktu." : `Kod ${esc(ean)} nie występuje w bazie Open Food Facts.`} Zrób zdjęcie listy składników.</p>${own?ownNote(own):""}
      <button class="btn" id="sc-ph" style="width:100%">Zdjęcie składu</button><div style="height:8px"></div><button class="btn ghost" id="sc-tx" style="width:100%">Wpisz skład ręcznie</button>
      <input type="file" id="sc-f" accept="image/*" capture="environment" style="display:none">`, el=>{ bindPhoto(el, meta); el.querySelector("#sc-tx").onclick=()=>manualIngredients("", meta); });
    return;
  }
  showAnalysis(ing, meta, "Skład z Open Food Facts (wpisany przez użytkowników bazy – może mieć błędy).");
}
function ownNote(p){ return `<div class="card small">Ten kod masz już w swoich produktach: <b>${esc(p.n)}</b> ${pill(p.s)}</div>`; }
function bindPhoto(el, meta){ const f = el.querySelector("#sc-f"); el.querySelector("#sc-ph").onclick = () => f.click(); f.onchange = () => { if (f.files[0]) ocrPhoto(f.files[0], meta); }; }

async function ocrPhoto(file, meta){
  openSheet(`<h2>Odczytuję skład…</h2><p class="small muted" id="oc-st">Przygotowuję zdjęcie</p><div style="height:6px;background:var(--line);border-radius:3px;overflow:hidden"><div id="oc-bar" style="height:100%;width:3%;background:var(--brand);transition:width .2s"></div></div>
    <p class="small muted">Pierwsze użycie pobiera ok. 10 MB danych językowych – potem jest szybciej.</p>`, async el=>{
    const st = el.querySelector("#oc-st"), bar = el.querySelector("#oc-bar");
    let worker = null;
    scanStop = () => { if (worker) worker.terminate().catch(()=>{}); };
    try{
      const img = await prepImage(file);
      st.textContent = "Wczytuję rozpoznawanie tekstu…";
      await loadScript(TESS_URL);
      worker = await Tesseract.createWorker("pol", 1, {logger: m => {
        if (m.status === "recognizing text"){ st.textContent = "Rozpoznaję tekst…"; bar.style.width = Math.round(10 + m.progress*90) + "%"; }
        else if (/load|initializ/i.test(m.status)){ st.textContent = "Pobieram dane języka polskiego…"; bar.style.width = Math.max(3, Math.round((m.progress||0)*10)) + "%"; }
      }});
      const {data} = await worker.recognize(img);
      await worker.terminate(); worker = null; scanStop = null;
      manualIngredients(data.text || "", meta, true);
    }catch(e){
      if (!document.querySelector(".sheet-bg")) return;
      openSheet(`<h2>Nie udało się odczytać</h2><p>Sprawdź połączenie z internetem i spróbuj ponownie albo wpisz skład ręcznie.</p><button class="btn" id="oc-m" style="width:100%">Wpisz skład</button>`, el2=>{ el2.querySelector("#oc-m").onclick = () => manualIngredients("", meta); });
    }
  });
}
function prepImage(file){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => { const max = 2000, k = Math.min(1, max/Math.max(im.width, im.height));
      const c = document.createElement("canvas"); c.width = Math.round(im.width*k); c.height = Math.round(im.height*k);
      const x = c.getContext("2d"); x.filter = "grayscale(1) contrast(1.4)"; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c); };
    im.onerror = () => rej(new Error("img")); im.src = url;
  });
}

function manualIngredients(text, meta, fromOcr){
  openSheet(`<h2>${fromOcr ? "Sprawdź odczytany tekst" : "Skład produktu"}</h2>
    ${fromOcr ? '<p class="small muted">Rozpoznawanie tekstu robi błędy. Popraw oczywiste literówki w nazwach składników – szczególnie tych, które Cię interesują.</p>' : '<p class="small muted">Wklej albo przepisz listę składników z opakowania.</p>'}
    ${meta && meta.name ? "" : '<label class="f">Nazwa produktu (opcjonalnie)</label><input id="mi-n">'}
    <label class="f">Skład</label><textarea id="mi-t" style="min-height:160px">${esc(text)}</textarea>
    <div style="height:10px"></div><button class="btn" id="mi-go" style="width:100%">Sprawdź</button>`, el=>{
    el.querySelector("#mi-go").onclick = () => { const t = el.querySelector("#mi-t").value; if (!t.trim()) return;
      const n = el.querySelector("#mi-n"); const m = Object.assign({}, meta||{}); if (n && n.value.trim()) m.name = n.value.trim();
      showAnalysis(t, m, fromOcr ? "Skład odczytany ze zdjęcia." : "Skład wpisany ręcznie."); };
  });
}

function showAnalysis(raw, meta, srcNote){
  const a = analyzeIngredients(raw);
  const V = {high:["s-high","Zawiera składniki High"], med:["s-med","Uważaj na ilość"], ok:["s-none","Nie znalazłem ryzykownych składników"]}[a.verdict];
  const col = {high:"var(--high)", med:"var(--med)", info:"var(--muted)"};
  const hitsHTML = a.hits.length ? a.hits.map(h => `<div class="item"><span class="dot" style="background:${col[h.sev]}"></span><div class="grow"><b>${esc(h.word)}</b>${h.pos?` <span class="small muted">· ${h.pos}. z ${h.of} składników${h.pct?" · "+esc(h.pct)+"%":""}</span>`:""}<div class="small muted">${esc(h.why)}${h.prod?` · <a href="#" data-p="${esc(h.prod)}">pokaż w bazie</a>`:""}</div></div></div>`).join("") : '<div class="empty small">Brak trafień</div>';
  const early = a.hits.find(h=>h.sev!=="info" && h.pos && h.of>3 && h.pos<=Math.ceil(h.of/3));
  const posNote = early ? `„${early.word}” jest na początku listy${early.pct?" ("+early.pct+"%)":""} – to jeden z głównych składników.` : a.hits.length && a.hits.filter(h=>h.sev!=="info").every(h=>h.pos && h.pos>h.of*2/3) ? "Ryzykowne składniki są pod koniec listy – zwykle to mała ilość." : "";
  openSheet(`<h2>${esc(meta && meta.name || "Wynik")}</h2>
    <div class="row" style="margin-bottom:6px"><span class="pill ${V[0]}" style="font-size:14px;padding:4px 12px">${V[1]}</span></div>
    ${posNote?`<div class="small" style="margin:4px 0 8px">${posNote}</div>`:""}
    <div class="card list">${hitsHTML}</div>
    ${a.trace?`<div class="card small"><b>Może zawierać:</b> ${esc(a.trace)}</div>`:""}
    <details class="card small"><summary>Pełny skład</summary><p>${esc(a.text)}</p><p class="muted">${esc(srcNote)}</p></details>
    <p class="small muted">To sprawdzenie słów w składzie, nie analiza laboratoryjna. Etykiety nie podają ilości większości składników, a „przyprawy” i „aromaty” mogą ukrywać cebulę lub czosnek. Zielony wynik oznacza tylko, że nie znalazłem znanych ryzykownych składników.</p>
    <button class="btn" id="an-save" style="width:100%">Zapisz w moich produktach</button>`, el=>{
    el.querySelectorAll("[data-p]").forEach(x => x.onclick = e => { e.preventDefault(); showProduct(x.dataset.p); });
    el.querySelector("#an-save").onclick = () => {
      const n = meta && meta.nut || {};
      const num = v => (v===undefined||v===null||v==="") ? null : Math.round(parseFloat(v)*10)/10;
      const groups = [...new Set(a.hits.filter(h=>h.sev!=="info").map(h=>h.word.toLowerCase()))].join(", ");
      editProduct({_new:true, n:(meta&&meta.name)||"", c:"Inne", s: a.verdict==="high"?"High":a.verdict==="med"?"Medium":"Low", low:null, por:"",
        g: groups, u: (a.hits.length?"Skaner: "+a.hits.filter(h=>h.sev!=="info").map(h=>h.word).join(", ")+". ":"")+"Skład: "+a.text.slice(0,400),
        kcal:num(n["energy-kcal_100g"]), b:num(n.proteins_100g), t:num(n.fat_100g), w:num(n.carbohydrates_100g), f:num(n.fiber_100g), ean: meta && meta.ean || null});
    };
  });
}
