/* =====================================================
   search.js — Busca Interativa (Linear + Binária)
   Todos os requisitos implementados:
   - Destaque início/meio/fim na binária
   - Intervalo descartado visível
   - Botão Binária desabilitado sem array ordenado (tooltip)
   - Contador de comparações em tempo real
   - Gráfico de crescimento O(n) vs O(log n)
   - Busca exata + substring
   ===================================================== */
'use strict';

const SS = {
  data:        [],
  algorithm:   'linear',
  field:       'gdp',
  size:        16,
  steps:       [],
  stepIdx:     0,
  playing:     false,
  done:        false,
  comparisons: 0,
  found:       [],
  speed:       150,
  timer:       null,
  startTime:   null,
  elapsed:     0,
  isSorted:    false,
  meta:        {},
  // comparison counter per algorithm for display
  linComparisons: 0,
  binComparisons: 0,
};

const $s = id => document.getElementById(id);

function flagUrl(id) {
  return `https://flagcdn.com/w40/${(id||'xx').toLowerCase()}.png`;
}
function fmtVal(val) {
  if (!val && val !== 0) return '?';
  if (val >= 1e12) return (val/1e12).toFixed(1)+'T';
  if (val >= 1e9)  return (val/1e9).toFixed(1)+'B';
  if (val >= 1e6)  return (val/1e6).toFixed(1)+'M';
  if (val >= 1e3)  return (val/1e3).toFixed(1)+'K';
  return val.toFixed(1);
}

// ── INIT ────────────────────────────────────────────
async function searchInit() {
  try {
    const res  = await fetch('/api/search/meta');
    const json = await res.json();
    SS.meta = json;
    updateSearchSide('linear');
  } catch(e) { console.error('search meta:', e); }
  await loadSearchData();
  bindSearchEvents();
}

async function loadSearchData() {
  try {
    const res  = await fetch(`/api/data?field=${SS.field}&sample_size=${SS.size}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    SS.data     = json.data;
    SS.isSorted = false;
    renderSearchBars(SS.data);
    buildCountrySelector();
    updateSortedNotice();
    updateBinaryBtnState();
    searchReset(false);
  } catch(e) { console.error('loadSearchData:', e); }
}

// ── EVENTS ───────────────────────────────────────────
function bindSearchEvents() {
  $s('sbtn-linear')?.addEventListener('click', () => selectAlgo('linear'));
  $s('sbtn-binary')?.addEventListener('click', () => {
    if (!SS.isSorted) return; // guard — disabled visually too
    selectAlgo('binary');
  });

  $s('search-field-select')?.addEventListener('change', e => {
    SS.field = e.target.value;
    loadSearchData();
  });

  document.querySelectorAll('.sbtn-sample').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sbtn-sample').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      SS.size = parseInt(btn.dataset.n);
      loadSearchData();
    });
  });

  $s('search-type-select')?.addEventListener('change', syncMode);
  $s('sbtn-sort-first')?.addEventListener('click', sortFirst);
  $s('sbtn-execute')?.addEventListener('click', doSearch);
  $s('sbtn-compare-both')?.addEventListener('click', compareBothAlgos);

  $s('sbtn-play')?.addEventListener('click',  sPlay);
  $s('sbtn-pause')?.addEventListener('click', sPause);
  $s('sbtn-step')?.addEventListener('click',  sStep);
  $s('sbtn-reset')?.addEventListener('click', () => searchReset(true));

  const slider = $s('search-speed-slider');
  slider?.addEventListener('input', () => {
    SS.speed = parseInt(slider.value);
    const el = $s('search-speed-val');
    if (el) el.textContent = SS.speed + 'ms';
  });

  $s('sbtn-run-compare')?.addEventListener('click', runGrowthChart);

  // chart size buttons — multi-select toggle
  document.querySelectorAll('.search-size-btn').forEach(btn => {
    btn.addEventListener('click', () => btn.classList.toggle('active'));
  });
}

// ── ALGO SELECT ──────────────────────────────────────
function selectAlgo(algo) {
  if (algo === 'binary' && !SS.isSorted) return;
  SS.algorithm = algo;
  $s('sbtn-linear')?.classList.toggle('active', algo === 'linear');
  $s('sbtn-binary')?.classList.toggle('active', algo === 'binary');
  updateSearchSide(algo);
  updateBinaryBtnState();
  const titleEl = $s('search-viz-title');
  if (titleEl) {
    const name = SS.meta[algo]?.name || (algo === 'binary' ? 'Busca Binária' : 'Busca Linear');
    const parts = name.split(' ');
    titleEl.innerHTML = parts.slice(0,-1).join(' ') + ' <span>' + parts.slice(-1)[0] + '</span>';
  }
}

function updateBinaryBtnState() {
  const btn  = $s('sbtn-binary');
  const warn = $s('sorted-warning');
  if (!btn) return;
  if (SS.isSorted) {
    btn.disabled = false;
    btn.classList.remove('disabled-algo');
    btn.title = '';
    if (warn) warn.classList.add('hidden');
  } else {
    btn.disabled = false; // keep clickable to show warning
    btn.classList.add('disabled-algo');
    btn.title = 'Array não está ordenado. Clique em "Ordenar Primeiro" antes de usar a Busca Binária.';
    if (warn) warn.classList.remove('hidden');
  }
}

// ── SYNC MODE ────────────────────────────────────────
function syncMode() {
  const type  = $s('search-type-select')?.value;
  const wrap  = $s('country-select-wrap');
  const input = $s('search-query-input');
  const lbl   = $s('search-query-label');
  const bbin  = $s('sbtn-binary');

  if (type === 'substring') {
    if (wrap)  wrap.style.display  = 'none';
    if (input) input.style.display = 'block';
    if (lbl)   lbl.textContent = 'Buscar por nome (substring)';
    if (input) input.placeholder = 'ex: "United", "Bra", "land"';
    if (bbin)  { bbin.classList.add('disabled-algo'); bbin.title = 'Busca Binária não suporta substring — apenas valores exatos.'; }
    if (SS.algorithm === 'binary') selectAlgo('linear');
  } else {
    if (wrap)  wrap.style.display  = 'block';
    if (input) input.style.display = 'none';
    if (lbl)   lbl.textContent = 'País a buscar';
    updateBinaryBtnState();
    buildCountrySelector();
  }
}

function buildCountrySelector() {
  const sel = $s('country-select');
  if (!sel || !SS.data.length) return;
  sel.innerHTML = SS.data.map(d =>
    `<option value="${d.val}">${d.flag} ${d.name} — ${d.label}</option>`
  ).join('');
}

// ── SORT FIRST ───────────────────────────────────────
async function sortFirst() {
  const btn = $s('sbtn-sort-first');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Ordenando…'; }
  try {
    const res  = await fetch(`/api/steps?algorithm=merge&field=${SS.field}&sample_size=${SS.size}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    const done = json.steps.find(s => s.type === 'done');
    SS.data     = done?.arr || [...SS.data].sort((a,b)=>a.val-b.val);
    SS.isSorted = true;
    renderSearchBars(SS.data);
    buildCountrySelector();
    updateSortedNotice();
    updateBinaryBtnState();
  } catch(e) { console.error('sortFirst:', e); }
  if (btn) { btn.disabled = false; btn.textContent = '⚡ Ordenar Primeiro'; }
}

// ── EXECUTE SEARCH ────────────────────────────────────
async function doSearch() {
  const type   = $s('search-type-select')?.value || 'exact';
  const substr = type === 'substring' ? ($s('search-query-input')?.value?.trim() || '') : '';
  const target = type !== 'substring' ? ($s('country-select')?.value || '') : '';

  if (type === 'substring' && !substr) {
    setNarr('Digite um termo para busca por substring.'); return;
  }

  const params = new URLSearchParams({
    algorithm:  SS.algorithm,
    field:      SS.field,
    size:       SS.size,
    sorted_asc: (SS.isSorted || SS.algorithm === 'binary') ? 'true' : 'false',
  });
  if (substr) params.set('substring', substr);
  if (target) params.set('target', target);

  setNarr('Buscando…');
  try {
    const res  = await fetch(`/api/search/steps?${params}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);

    SS.data        = json.data || SS.data;
    SS.steps       = json.steps;
    SS.stepIdx     = 0;
    SS.comparisons = 0;
    SS.found       = [];
    SS.done        = false;
    SS.elapsed     = 0;
    SS.startTime   = null;

    renderSearchBars(SS.data);
    setNarr(`✓ ${json.total} passos — pressione Play ▶`);
    highlightPseudo(-1);
    resetBanner();
    const area = $s('search-results-area');
    if (area) area.innerHTML = '';
    updateStats();
    setButtons(false);
    updateCmpCounter(null, null);
  } catch(e) {
    setNarr('Erro: ' + e.message);
    console.error('doSearch:', e);
  }
}

// ── COMPARE BOTH IN ONE CLICK ─────────────────────────
async function compareBothAlgos() {
  const type   = $s('search-type-select')?.value || 'exact';
  const substr = type === 'substring' ? ($s('search-query-input')?.value?.trim()||'') : '';
  const target = type !== 'substring'  ? ($s('country-select')?.value||'') : '';

  const baseParams = { field: SS.field, size: SS.size };
  if (substr) baseParams.substring = substr;
  if (target) baseParams.target    = target;

  const el = $s('cmp-counter');
  if (el) el.textContent = '⏳ Calculando…';

  try {
    // Linear (unsorted)
    const linP = new URLSearchParams({...baseParams, algorithm:'linear', sorted_asc:'false'});
    const linR = await fetch(`/api/search/steps?${linP}`).then(r=>r.json());
    const linCmp = linR.ok ? linR.steps.filter(s=>s.type==='probe').length : '?';

    // Binary (sorted)
    const binP = new URLSearchParams({...baseParams, algorithm:'binary', sorted_asc:'true'});
    const binR = await fetch(`/api/search/steps?${binP}`).then(r=>r.json());
    const binCmp = binR.ok ? binR.steps.filter(s=>s.type==='probe').length : '?';

    SS.linComparisons = linCmp;
    SS.binComparisons = binCmp;
    updateCmpCounter(linCmp, binCmp);
  } catch(e) { console.error('compareBothAlgos:', e); }
}

function updateCmpCounter(lin, bin) {
  const el = $s('cmp-counter');
  if (!el) return;
  if (lin === null) { el.innerHTML = '—'; return; }
  const ratio = typeof lin==='number' && typeof bin==='number' && bin>0
    ? `<span style="color:var(--accent-gold)">${(lin/bin).toFixed(1)}× mais comparações</span>`
    : '';
  el.innerHTML = `
    <div style="display:flex;gap:1.5rem;align-items:center;flex-wrap:wrap">
      <div>
        <span style="font-size:0.65rem;color:var(--text-muted);text-transform:uppercase;font-family:var(--font-mono)">Linear</span>
        <div style="font-size:1.4rem;font-weight:700;color:#ef4444;font-family:var(--font-mono)">${typeof lin==='number'?lin.toLocaleString():lin}</div>
        <span style="font-size:0.62rem;color:var(--text-muted);font-family:var(--font-mono)">comparações O(n)</span>
      </div>
      <div style="font-size:1.5rem;color:var(--text-muted)">vs</div>
      <div>
        <span style="font-size:0.65rem;color:var(--text-muted);text-transform:uppercase;font-family:var(--font-mono)">Binária</span>
        <div style="font-size:1.4rem;font-weight:700;color:#06b6d4;font-family:var(--font-mono)">${typeof bin==='number'?bin.toLocaleString():bin}</div>
        <span style="font-size:0.62rem;color:var(--text-muted);font-family:var(--font-mono)">comparações O(log n)</span>
      </div>
      ${ratio ? `<div style="margin-left:0.5rem">${ratio}</div>` : ''}
    </div>`;
}

// ── ANIMATION ────────────────────────────────────────
function sPlay() {
  if (SS.done || !SS.steps.length) return;
  SS.playing = true;
  if (!SS.startTime) SS.startTime = Date.now() - SS.elapsed;
  setButtons(true);
  tick();
}
function sPause() {
  SS.playing = false;
  if (SS.timer) clearTimeout(SS.timer);
  if (SS.startTime) SS.elapsed = Date.now() - SS.startTime;
  setButtons(false);
}
function sStep() { if (SS.done) return; sPause(); applyStep(); }
function tick()  {
  if (!SS.playing || SS.done) return;
  applyStep();
  if (!SS.done) SS.timer = setTimeout(tick, SS.speed);
}

function applyStep() {
  if (SS.stepIdx >= SS.steps.length) { finish(); return; }
  const step = SS.steps[SS.stepIdx++];
  if (SS.startTime) SS.elapsed = Date.now() - SS.startTime;
  else SS.startTime = Date.now();

  if (step.type === 'probe') SS.comparisons++;
  if (step.type === 'found' && step.i !== undefined && !SS.found.includes(step.i))
    SS.found.push(step.i);
  if (step.arr) SS.data = step.arr;

  renderStep(SS.data, step);
  setNarr(step.msg || '');
  highlightPseudo((step.line||1)-1);
  updateStats();

  if (step.type === 'done' || step.type === 'not_found') finish(step);
}

function finish(lastStep) {
  SS.done    = true;
  SS.playing = false;
  if (SS.timer) clearTimeout(SS.timer);
  setButtons(false);
  updateStats();

  const indices = lastStep?.indices || SS.found;
  if (indices && indices.length > 0) {
    const banner = $s('search-sorted-banner');
    if (banner) { banner.classList.add('visible'); banner.textContent = `✓ ${indices.length} resultado(s) encontrado(s)!`; }
    showResults(indices);
  } else {
    const banner = $s('search-sorted-banner');
    if (banner) {
      banner.textContent = '✗ Não encontrado';
      banner.classList.add('visible');
      banner.style.background  = 'rgba(239,68,68,0.1)';
      banner.style.borderColor = 'rgba(239,68,68,0.3)';
      banner.style.color       = 'var(--accent-red)';
    }
  }
}

// ── BARS ─────────────────────────────────────────────
function renderSearchBars(data) {
  const c = $s('search-bar-container');
  if (!c || !data.length) return;
  const max = Math.max(...data.map(d=>d.val));
  c.innerHTML = '';
  data.forEach(d => c.appendChild(makeBar(d, '', Math.max(2,(d.val/max)*100))));
}

function makeBar(d, cls, pct) {
  const w = document.createElement('div');
  w.className = 'sbar-wrap'; w.title = `${d.name} (${d.id}): ${d.label}`;
  const lbl = document.createElement('div');
  lbl.className='sbar-value'; lbl.textContent=fmtVal(d.val);
  const img = document.createElement('img');
  img.className='sbar-flag-img'; img.src=flagUrl(d.id); img.alt=d.id; img.loading='lazy';
  img.onerror=function(){this.style.display='none';};
  const iso = document.createElement('div');
  iso.className='sbar-iso'; iso.textContent=d.id;
  const bar = document.createElement('div');
  bar.className='sbar'+(cls?' '+cls:''); bar.style.height=pct+'%';
  w.appendChild(lbl); w.appendChild(img); w.appendChild(iso); w.appendChild(bar);
  return w;
}

function renderStep(data, step) {
  const c = $s('search-bar-container');
  if (!c) return;
  const wraps = c.querySelectorAll('.sbar-wrap');
  if (wraps.length !== data.length) { renderSearchBars(data); return; }
  const max = Math.max(...data.map(d=>d.val));
  const n   = data.length;

  // For binary search: determine low, mid, high from step
  const low  = step.low  !== undefined ? step.low  : -1;
  const mid  = step.mid  !== undefined ? step.mid  : step.i;
  const high = step.high !== undefined ? step.high : -1;

  data.forEach((d, i) => {
    const w   = wraps[i];
    const bar = w.querySelector('.sbar');
    const lbl = w.querySelector('.sbar-value');
    const img = w.querySelector('.sbar-flag-img');
    const iso = w.querySelector('.sbar-iso');
    if (!bar) return;
    w.title = `${d.name} (${d.id}): ${d.label}`;
    bar.style.height = Math.max(2,(d.val/max)*100)+'%';
    if (lbl) lbl.textContent = fmtVal(d.val);
    if (img && img.alt !== d.id) { img.src=flagUrl(d.id); img.alt=d.id; }
    if (iso) iso.textContent = d.id;

    // Clear previous marker labels
    w.querySelectorAll('.sbar-marker').forEach(el=>el.remove());

    bar.className = 'sbar';
    if (SS.found.includes(i)) { bar.className = 'sbar found'; return; }

    // Binary search visual states
    if (low >= 0) {
      if (i < low || i > high) {
        bar.className = 'sbar discard';
      } else if (i === mid) {
        bar.className = step.type === 'found' ? 'sbar found' : 'sbar mid';
        addMarker(w, 'MEIO', '#8b5cf6');
      } else if (i === low) {
        bar.className = 'sbar range-start';
        addMarker(w, 'INÍCIO', '#3b82f6');
      } else if (i === high) {
        bar.className = 'sbar range-end';
        addMarker(w, 'FIM', '#3b82f6');
      } else {
        bar.className = 'sbar range';
      }
    } else {
      // Linear / substring
      if (step.type === 'found'    && i === step.i) bar.className = 'sbar found';
      else if (step.type === 'probe' && i === step.i) bar.className = 'sbar probe';
      else if (step.type === 'not_found')             bar.className = 'sbar not-found';
    }
  });
}

function addMarker(wrap, label, color) {
  const m = document.createElement('div');
  m.className = 'sbar-marker';
  m.textContent = label;
  m.style.cssText = `position:absolute;top:-28px;left:50%;transform:translateX(-50%);
    font-family:var(--font-mono);font-size:0.52rem;color:${color};
    background:var(--bg-card);border:1px solid ${color};border-radius:3px;
    padding:1px 4px;white-space:nowrap;pointer-events:none;z-index:5`;
  wrap.appendChild(m);
}

// ── RESULTS ──────────────────────────────────────────
function showResults(indices) {
  const area = $s('search-results-area');
  if (!area) return;
  const items = indices.map(i=>SS.data[i]).filter(Boolean);
  if (!items.length) return;
  area.innerHTML = `
    <div class="search-result-title">${items.length} resultado(s)</div>
    <div class="search-result-grid">
      ${items.map(d=>`
        <div class="search-result-card">
          <img src="${flagUrl(d.id)}" alt="${d.id}" onerror="this.style.display='none'">
          <span class="search-result-name">${d.name}</span>
          <span class="search-result-val">${d.label}</span>
        </div>`).join('')}
    </div>`;
}

// ── SIDE PANEL ───────────────────────────────────────
function updateSearchSide(key) {
  const algo = SS.meta[key]; if (!algo) return;
  const pseudo = $s('search-pseudo-block');
  if (pseudo) {
    pseudo.innerHTML = algo.pseudo.map((line,i)=>{
      const ind = line.match(/^\s*/)[0].length;
      return `<div class="pseudo-line"><span class="pseudo-num">${i+1}</span>
        <span class="pseudo-code" style="margin-left:${ind*6}px">${line.trimStart()}</span></div>`;
    }).join('');
  }
  const how=$s('search-how-text');
  if (how) how.innerHTML=algo.description.split('\n\n').map(p=>`<p>${p.trim()}</p>`).join('');
  const ds=$s('search-ds-info'); if (ds) ds.textContent=algo.ds;
  const cx=algo.complexity;
  if (cx) {
    const set=(id,v)=>{const e=$s(id);if(e)e.textContent=v;};
    set('scx-best',cx.best.val);   set('scx-best-why',cx.best.why);
    set('scx-avg',cx.avg.val);     set('scx-avg-why',cx.avg.why);
    set('scx-worst',cx.worst.val); set('scx-worst-why',cx.worst.why);
    set('scx-space',cx.space.val); set('scx-space-why',cx.space.why);
  }
}

function highlightPseudo(lineIdx) {
  document.querySelectorAll('#search-pseudo-block .pseudo-line').forEach((l,i)=>
    l.classList.toggle('active', i===lineIdx));
}

// ── GROWTH CHART ─────────────────────────────────────
async function runGrowthChart() {
  const btn = $s('sbtn-run-compare');
  if (btn) { btn.disabled=true; btn.textContent='⏳…'; }

  const activeBtns = [...document.querySelectorAll('.search-size-btn.active')];
  const sizes = activeBtns.length >= 2
    ? activeBtns.map(b=>b.dataset.n).join(',')
    : '10,50,100,500';

  try {
    const res  = await fetch(`/api/search/compare?field=${SS.field}&sizes=${sizes}`);
    const json = await res.json();
    if (json.ok) drawGrowthChart(json.results);
  } catch(e) { console.error(e); }

  if (btn) { btn.disabled=false; btn.textContent='📊 Gerar Gráfico'; }
}

function drawGrowthChart(results) {
  const svg = $s('growth-chart');
  if (!svg) return;
  if (!results?.length) {
    svg.innerHTML='<text x="250" y="100" text-anchor="middle" fill="#475569" font-size="12" font-family="monospace">Sem dados</text>';
    return;
  }

  results = [...results].sort((a,b)=>a.n-b.n);
  const W=540, H=230;
  const PAD={top:32,right:30,bottom:52,left:58};
  const iW=W-PAD.left-PAD.right, iH=H-PAD.top-PAD.bottom;
  const maxCmp = Math.max(...results.map(r=>Math.max(r.linear,r.binary)),1);
  const minN=results[0].n, maxN=results[results.length-1].n, rangeN=maxN-minN||1;
  const xS=(n,idx,tot)=> tot===1 ? PAD.left+iW/2 : PAD.left+(idx/(tot-1))*iW;
  const yS=v=>PAD.top+iH-(v/maxCmp)*iH;

  let grid='';
  for(let i=0;i<=5;i++){
    const p=i/5, y=PAD.top+iH*(1-p), v=Math.round(maxCmp*p);
    grid+=`<line x1="${PAD.left}" y1="${y}" x2="${PAD.left+iW}" y2="${y}"
             stroke="rgba(255,255,255,0.07)" stroke-width="1"/>
           <text x="${PAD.left-6}" y="${y+4}" text-anchor="end"
             fill="#475569" font-size="9" font-family="JetBrains Mono,monospace">${v}</text>`;
  }

  let xLbl='', linPts='', binPts='', dots='';
  results.forEach((r,idx)=>{
    const x=xS(r.n,idx,results.length);
    xLbl+=`<text x="${x}" y="${PAD.top+iH+18}" text-anchor="middle"
             fill="#64748b" font-size="10" font-family="JetBrains Mono,monospace">${r.n}</text>`;
    linPts+=`${x},${yS(r.linear)} `;
    binPts+=`${x},${yS(r.binary)} `;
    dots+=`
      <circle cx="${x}" cy="${yS(r.linear)}" r="5" fill="#ef4444" stroke="#0d1117" stroke-width="2"/>
      <text x="${x}" y="${yS(r.linear)-10}" text-anchor="middle"
        fill="#ef4444" font-size="8.5" font-weight="700"
        font-family="JetBrains Mono,monospace">${r.linear}</text>
      <circle cx="${x}" cy="${yS(r.binary)}" r="5" fill="#06b6d4" stroke="#0d1117" stroke-width="2"/>
      <text x="${x}" y="${yS(r.binary)+17}" text-anchor="middle"
        fill="#06b6d4" font-size="8.5" font-weight="700"
        font-family="JetBrains Mono,monospace">${r.binary}</text>`;
  });

  const tot=results.length;
  const linArea=results.map((r,i)=>`${xS(r.n,i,tot)},${yS(r.linear)}`).join(' ')
    +` ${xS(maxN,tot-1,tot)},${PAD.top+iH} ${xS(minN,0,tot)},${PAD.top+iH}`;
  const binArea=results.map((r,i)=>`${xS(r.n,i,tot)},${yS(r.binary)}`).join(' ')
    +` ${xS(maxN,tot-1,tot)},${PAD.top+iH} ${xS(minN,0,tot)},${PAD.top+iH}`;

  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=`
    <defs>
      <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ef4444" stop-opacity="0.2"/>
        <stop offset="100%" stop-color="#ef4444" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="gb" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.15"/>
        <stop offset="100%" stop-color="#06b6d4" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${grid}
    <line x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${PAD.top+iH}"
          stroke="#334155" stroke-width="1.5"/>
    <line x1="${PAD.left}" y1="${PAD.top+iH}" x2="${PAD.left+iW}" y2="${PAD.top+iH}"
          stroke="#334155" stroke-width="1.5"/>
    ${xLbl}
    <text x="${PAD.left+iW/2}" y="${H-5}" text-anchor="middle"
          fill="#475569" font-size="10" font-family="JetBrains Mono,monospace">n (tamanho)</text>
    <text x="12" y="${PAD.top+iH/2}" text-anchor="middle" fill="#475569" font-size="10"
          font-family="JetBrains Mono,monospace"
          transform="rotate(-90,12,${PAD.top+iH/2})">comparações</text>
    <polygon points="${linArea}" fill="url(#gl)"/>
    <polygon points="${binArea}" fill="url(#gb)"/>
    <polyline points="${linPts.trim()}" fill="none" stroke="#ef4444" stroke-width="2.5"
              stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${binPts.trim()}" fill="none" stroke="#06b6d4" stroke-width="2.5"
              stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}`;
}

// ── HELPERS ──────────────────────────────────────────
function searchReset(renderBars=true) {
  sPause();
  SS.steps=[]; SS.stepIdx=0; SS.comparisons=0;
  SS.found=[]; SS.done=false; SS.elapsed=0; SS.startTime=null;
  if (renderBars && SS.data.length) renderSearchBars(SS.data);
  setNarr('Selecione um país e clique em Executar Busca 🔍');
  highlightPseudo(-1);
  resetBanner();
  const area=$s('search-results-area'); if (area) area.innerHTML='';
  updateStats(); setButtons(false);
}

function resetBanner() {
  const b=$s('search-sorted-banner');
  if (b) { b.classList.remove('visible'); b.textContent='✓ Encontrado!'; b.style.cssText=''; }
}

function updateSortedNotice() {
  const n=$s('sorted-notice');
  if (n) {
    n.textContent = SS.isSorted
      ? '✓ Array ordenado — Busca Binária disponível'
      : '↕ Não ordenado — apenas Busca Linear disponível';
    n.className = 'sorted-notice' + (SS.isSorted ? '' : ' warning');
  }
}

function setNarr(msg) { const e=$s('search-narration'); if(e) e.textContent=msg; }

function updateStats() {
  const set=(id,v)=>{const e=$s(id);if(e)e.textContent=v;};
  set('sstat-comparisons', SS.comparisons);
  set('sstat-found',       SS.found.length);
  set('sstat-elapsed',     (SS.elapsed/1000).toFixed(2)+'s');
  set('sstat-steps',       `${SS.stepIdx}/${SS.steps.length}`);
}

function setButtons(playing) {
  const hasSteps = SS.steps.length > 0;
  const p=$s('sbtn-play'), pa=$s('sbtn-pause'), st=$s('sbtn-step');
  if (p)  p.disabled  = playing || SS.done || !hasSteps;
  if (pa) pa.disabled = !playing;
  if (st) st.disabled = playing || SS.done || !hasSteps;
}
