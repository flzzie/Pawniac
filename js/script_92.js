// Small chart toolkit for the admin Dashboard (script_85): line charts with hover and legend toggles, donuts, bars, sparklines.
// Plain SVG, no libraries. Colours follow the site theme.
(function(){
  'use strict';
  var PAL = ['#4f8cff', '#f5a524', '#3ecf8e', '#e5484d', '#a78bfa', '#2dd4bf', '#f472b6', '#94a3b8'];
  var REG = {}, seq = 0, tip = null;
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nice(max){ if(max <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function fmt(n){ n = Math.round(n * 10) / 10; return n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : String(n); }
  var st = document.createElement('style');
  st.textContent = '.pch{position:relative}.pch svg{display:block;width:100%;height:auto;overflow:visible}.pch text{fill:var(--muted);font-size:9px}' +
    '.pch .lg{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 8px}.pch .lg button{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:999px;padding:3px 10px;font-size:12px;cursor:pointer}' +
    '.pch .lg button i{width:9px;height:9px;border-radius:50%;display:inline-block}.pch .lg button.off{opacity:.4}.pch .lg button.off i{background:var(--line)!important}' +
    '.ptip{position:fixed;z-index:9999;pointer-events:none;background:var(--card,#1c1c1c);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:12px;box-shadow:0 6px 24px rgba(0,0,0,.35);display:none;max-width:220px}' +
    '.ptip b{display:block;margin-bottom:3px}.ptip span{display:flex;align-items:center;gap:6px;justify-content:space-between}.ptip i{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:4px}' +
    '.pdn{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.pdn svg{width:150px;flex:0 0 150px}.pdn circle.sg{transition:stroke-width .15s;cursor:pointer}.pdn .ctr{font-size:15px;font-weight:800;fill:currentColor;text-anchor:middle}.pdn .ctr2{font-size:9px;text-anchor:middle}' +
    '.pdn .rows{flex:1;min-width:140px;display:flex;flex-direction:column;gap:2px}.pdn .rw{display:flex;align-items:center;gap:8px;font-size:13px;padding:3px 6px;border-radius:8px;cursor:default}.pdn .rw.on{background:color-mix(in srgb,var(--ink) 10%,transparent)}' +
    '.pdn .rw i{width:10px;height:10px;border-radius:3px;flex:0 0 10px}.pdn .rw em{margin-left:auto;font-style:normal;color:var(--muted)}' +
    '.phb{display:flex;flex-direction:column;gap:5px}.phb .r{display:grid;grid-template-columns:minmax(70px,130px) 1fr auto;gap:8px;align-items:center;font-size:13px}.phb .r a{cursor:pointer;text-decoration:underline}.phb .t{height:10px;border-radius:5px;background:color-mix(in srgb,var(--ink) 10%,transparent);overflow:hidden}.phb .t i{display:block;height:100%;border-radius:5px;transition:width .5s}' +
    '.pkpi{display:flex;flex-direction:column;gap:2px}.pkpi .v{font-size:24px;font-weight:800;line-height:1.1}.pkpi .d{font-size:12px}.pkpi .up{color:#3ecf8e}.pkpi .dn{color:#e5484d}.pkpi .fl{color:var(--muted)}.pkpi svg{width:100%;height:34px;margin-top:4px}' +
    '.prange{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.prange button,#screen-dash .prange button{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:999px;padding:5px 14px;font-size:13px;cursor:pointer}.prange button.on,#screen-dash .prange button.on{background:var(--accent)!important;border-color:var(--accent)!important;color:#fff!important}';
  document.head.appendChild(st);
  function tipEl(){ if(!tip){ tip = document.createElement('div'); tip.className = 'ptip'; document.body.appendChild(tip); } return tip; }
  function showTip(html, x, y){ var t = tipEl(); t.innerHTML = html; t.style.display = 'block'; var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 14)) + 'px'; t.style.top = Math.max(8, y - h - 10) + 'px'; }
  function hideTip(){ if(tip) tip.style.display = 'none'; }

  // ---- line / area chart. cfg: {labels:[...], series:[{name, vals:[...], color?, area?}], h?, unit?} ----
  function line(cfg){
    var id = 'c' + (++seq); cfg.series.forEach(function(s, i){ s.color = s.color || PAL[i % PAL.length]; s.on = s.on !== false; });
    REG[id] = cfg; return '<div class="pch" data-ch="' + id + '">' + draw(id) + '</div>';
  }
  function draw(id){
    var c = REG[id], W = c.W || 640, H = c.h || 160, L = 34, B = 20, T = 8, R = 8, n = c.labels.length, pw = W - L - R, ph = H - T - B;
    var vis = c.series.filter(function(s){ return s.on; }), mx = 1;
    vis.forEach(function(s){ s.vals.forEach(function(v){ if(v > mx) mx = v; }); }); mx = nice(mx);
    var X = function(i){ return L + (n < 2 ? pw / 2 : pw * i / (n - 1)); }, Y = function(v){ return T + ph - ph * v / mx; };
    var o = '<div class="lg">' + c.series.map(function(s, i){ return '<button data-s="' + i + '" class="' + (s.on ? '' : 'off') + '"><i style="background:' + s.color + '"></i>' + esc(s.name) + '</button>'; }).join('') + '</div>';
    o += '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    for(var g = 0; g <= 4; g++){ var gv = mx * g / 4, gy = Y(gv); o += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '" stroke="currentColor" stroke-opacity=".12"/><text x="' + (L - 5) + '" y="' + (gy + 3) + '" text-anchor="end">' + fmt(gv) + '</text>'; }
    var step = Math.max(1, Math.round(n / 6));
    for(var i = 0; i < n; i += step) o += '<text x="' + X(i) + '" y="' + (H - 5) + '" text-anchor="middle">' + esc(c.labels[i]) + '</text>';
    vis.forEach(function(s){
      var pts = s.vals.map(function(v, i){ return X(i).toFixed(1) + ',' + Y(v).toFixed(1); });
      if(s.area !== false && vis.length <= 2) o += '<polygon points="' + L + ',' + (T + ph) + ' ' + pts.join(' ') + ' ' + X(n - 1).toFixed(1) + ',' + (T + ph) + '" fill="' + s.color + '" opacity=".14"/>';
      o += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    });
    o += '<line class="xl" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" stroke="currentColor" stroke-opacity=".35" style="display:none"/>';
    vis.forEach(function(s, k){ o += '<circle class="dot" data-k="' + k + '" r="4" fill="' + s.color + '" stroke="var(--bg,#111)" stroke-width="2" style="display:none"/>'; });
    o += '<rect class="hit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/></svg>';
    return o;
  }
  function hover(el, e){
    var id = el.getAttribute('data-ch'), c = REG[id]; if(!c) return;
    var svg = el.querySelector('svg'), r = svg.getBoundingClientRect(), W = c.W || 640, L = 34, R = 8, H = c.h || 160, T = 8, B = 20, n = c.labels.length;
    var sx = (e.clientX - r.left) * W / r.width, i = n < 2 ? 0 : Math.round((sx - L) / (W - L - R) * (n - 1));
    i = Math.max(0, Math.min(n - 1, i));
    var vis = c.series.filter(function(s){ return s.on; }), mx = 1; vis.forEach(function(s){ s.vals.forEach(function(v){ if(v > mx) mx = v; }); }); mx = nice(mx);
    var x = L + (n < 2 ? (W - L - R) / 2 : (W - L - R) * i / (n - 1)), ph = H - T - B;
    var xl = svg.querySelector('.xl'); xl.setAttribute('x1', x); xl.setAttribute('x2', x); xl.style.display = '';
    svg.querySelectorAll('.dot').forEach(function(d){ var s = vis[+d.getAttribute('data-k')]; if(!s) return; d.setAttribute('cx', x); d.setAttribute('cy', T + ph - ph * s.vals[i] / mx); d.style.display = ''; });
    showTip('<b>' + esc(c.full ? c.full[i] : c.labels[i]) + '</b>' + vis.map(function(s){ return '<span><em style="font-style:normal"><i style="background:' + s.color + '"></i>' + esc(s.name) + '</em><b style="display:inline;margin:0">' + fmt(s.vals[i]) + (c.unit || '') + '</b></span>'; }).join(''), e.clientX, e.clientY);
  }
  // ---- donut. items: [{name, v, color?}] ----
  function donut(items, opt){
    opt = opt || {}; var tot = 0; items.forEach(function(x){ tot += x.v; });
    if(!tot) return '<p class="hint" style="margin:0">Nothing yet.</p>';
    var r = 40, C = 2 * Math.PI * r, off = 0, id = 'd' + (++seq);
    var segs = items.map(function(x, i){ x.color = x.color || PAL[i % PAL.length]; var len = C * x.v / tot, s = '<circle class="sg" data-i="' + i + '" cx="60" cy="60" r="' + r + '" fill="none" stroke="' + x.color + '" stroke-width="16" stroke-dasharray="' + Math.max(0, len - 1.5).toFixed(2) + ' ' + (C - Math.max(0, len - 1.5)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 60 60)"/>'; off += len; return s; }).join('');
    REG[id] = {items: items, tot: tot, label: opt.label || 'total'};
    return '<div class="pdn" data-pdn="' + id + '"><svg viewBox="0 0 120 120">' + segs + '<text class="ctr" x="60" y="62">' + fmt(tot) + '</text><text class="ctr2" x="60" y="75">' + esc(opt.label || 'total') + '</text></svg><div class="rows">' +
      items.map(function(x, i){ return '<div class="rw" data-i="' + i + '"><i style="background:' + x.color + '"></i>' + esc(x.name) + '<em>' + x.v + ' &middot; ' + Math.round(100 * x.v / tot) + '%</em></div>'; }).join('') + '</div></div>';
  }
  function dnHover(el, i){
    var c = REG[el.getAttribute('data-pdn')]; if(!c) return;
    el.querySelectorAll('.rw').forEach(function(r){ r.classList.toggle('on', i !== null && +r.getAttribute('data-i') === i); });
    el.querySelectorAll('circle.sg').forEach(function(s){ s.setAttribute('stroke-width', i !== null && +s.getAttribute('data-i') === i ? 20 : 16); });
    var t = el.querySelector('.ctr'), u = el.querySelector('.ctr2');
    if(i === null){ t.textContent = fmt(c.tot); u.textContent = c.label; } else { t.textContent = Math.round(100 * c.items[i].v / c.tot) + '%'; u.textContent = c.items[i].name.slice(0, 18); }
  }
  // ---- horizontal bars. items: [{name, v, sub?}] ----
  function hbars(items, opt){
    opt = opt || {}; var mx = 1, tot = 0; items.forEach(function(x){ if(x.v > mx) mx = x.v; tot += x.v; });
    if(!items.length) return '<p class="hint" style="margin:0">Nothing yet.</p>';
    return '<div class="phb">' + items.map(function(x, i){ return '<div class="r" title="' + esc(x.name) + ': ' + (x.label || x.v) + '"><span>' + (opt.link ? '<a data-u="' + esc(x.name) + '">' + esc(x.name) + '</a>' : esc(x.name)) + '</span><div class="t"><i style="width:' + Math.max(2, Math.round(100 * x.v / mx)) + '%;background:' + (x.color || (opt.color || PAL[0])) + '"></i></div><b>' + (x.label ? esc(x.label) : opt.pct ? Math.round(100 * x.v / (tot || 1)) + '%' : fmt(x.v)) + '</b></div>'; }).join('') + '</div>';
  }
  // ---- KPI tile with sparkline and change against the period before. vals = one value per day, newest last ----
  function kpi(label, vals, opt){
    opt = opt || {}; var n = vals.length, half = Math.floor(n / 2), cur = 0, prev = 0, i;
    var sum = opt.avg ? function(a){ return a.reduce(function(x, y){ return x + y; }, 0) / (a.length || 1); } : function(a){ return a.reduce(function(x, y){ return x + y; }, 0); };
    var curV = sum(vals.slice(half)), prevV = sum(vals.slice(0, half));
    var ch = prevV ? Math.round(100 * (curV - prevV) / prevV) : (curV ? 100 : 0), cls = ch > 0 ? 'up' : ch < 0 ? 'dn' : 'fl';
    var W = 100, H = 34, mx = Math.max.apply(null, vals.concat([1])), pts = vals.map(function(v, j){ return (n < 2 ? 0 : W * j / (n - 1)).toFixed(1) + ',' + (H - 3 - (H - 6) * v / mx).toFixed(1); });
    return '<div class="st pkpi"><span>' + esc(label) + '</span><div class="v">' + (opt.fmt ? opt.fmt(sum(vals)) : fmt(sum(vals))) + '</div><div class="d ' + cls + '">' + (ch > 0 ? '+' : '') + ch + '% vs the period before</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><polygon points="0,' + H + ' ' + pts.join(' ') + ' ' + W + ',' + H + '" fill="' + PAL[0] + '" opacity=".15"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + PAL[0] + '" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg></div>';
  }
  // ---- wire up events inside a root element (call after inserting html) ----
  function wire(root){
    if(!root || root.__pw) return; root.__pw = 1;
    root.addEventListener('mousemove', function(e){
      var hit = e.target.closest && e.target.closest('.pch .hit'); if(hit){ hover(hit.closest('.pch'), e); return; }
      var sg = e.target.closest && e.target.closest('.pdn circle.sg, .pdn .rw');
      if(sg){ var d = sg.closest('.pdn'), i = +sg.getAttribute('data-i'); dnHover(d, i); var c = REG[d.getAttribute('data-pdn')]; if(c && sg.tagName === 'circle') showTip('<b>' + esc(c.items[i].name) + '</b>' + c.items[i].v + ' (' + Math.round(100 * c.items[i].v / c.tot) + '%)', e.clientX, e.clientY); else hideTip(); return; }
      hideTip();
    });
    root.addEventListener('mouseleave', function(){ hideTip(); root.querySelectorAll('.pdn').forEach(function(d){ dnHover(d, null); }); root.querySelectorAll('.pch .xl,.pch .dot').forEach(function(x){ x.style.display = 'none'; }); });
    root.addEventListener('mouseout', function(e){
      var h = e.target.closest && e.target.closest('.pch .hit'); if(h && !(e.relatedTarget && h.contains(e.relatedTarget))){ hideTip(); var p = h.closest('.pch'); p.querySelectorAll('.xl,.dot').forEach(function(x){ x.style.display = 'none'; }); }
      var d = e.target.closest && e.target.closest('.pdn'); if(d && !(e.relatedTarget && d.contains(e.relatedTarget))) dnHover(d, null);
    });
    root.addEventListener('click', function(e){
      var b = e.target.closest && e.target.closest('.pch .lg button'); if(!b) return;
      var p = b.closest('.pch'), c = REG[p.getAttribute('data-ch')]; if(!c) return;
      var s = c.series[+b.getAttribute('data-s')]; if(c.series.filter(function(x){ return x.on; }).length === 1 && s.on) return;
      s.on = !s.on; p.innerHTML = draw(p.getAttribute('data-ch'));
    });
  }
  function fit(root){
    (root || document).querySelectorAll('.pch[data-ch]').forEach(function(p){
      var id = p.getAttribute('data-ch'), c = REG[id]; if(!c) return;
      var w = Math.max(300, Math.min(760, Math.round(p.clientWidth))); if(!p.clientWidth || c.W === w) return;
      c.W = w; c.h = c.h0 || (c.h0 = (c.h || 160)); p.innerHTML = draw(id);
    });
  }
  window.PawniacCharts = {fit: fit, line: line, donut: donut, hbars: hbars, kpi: kpi, wire: wire, PAL: PAL, fmt: fmt};
})();
