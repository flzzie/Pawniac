// Pawniac Improve: Check-Up, Record and Daily Training.
// Bank: js/checkup_bank.js, window.PAWNIAC_CHECKUP = [{i,f,s,r,a,t}] (engine-picked, one clear best move each).
// Saved at hb/lab/record/<username> (private: only you and staff can read it).
(function(){
  'use strict';
  var AREAS = ['Tactics','Calculation','Strategy','Opening','King and defence','Endgame'];
  var PER = 3, START = 1300, STEP = 260, LO = 700, HI = 2300, DAILY = 5;
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(x, d){ x = Number(x); return isFinite(x) ? x : (d || 0); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function today(){ return window.PawniacDaily ? window.PawniacDaily.dayKey(0) : new Date().toISOString().slice(0, 10); }
  function gapDays(a, b){ var x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) ? Math.round((y - x) / 864e5) : 99; }
  // one free missed day per week: a gap of exactly one missed day keeps the streak if the free miss was not used in the last 7 days
  function graceOk(tr, t){ return !tr.fm || gapDays(tr.fm, t) >= 7; }
  function streakNow(tr, t){ var g = gapDays(tr.last || '', t); return g <= 1 || (g === 2 && graceOk(tr, t)) ? num(tr.n) : 0; }
  function yesterday(){ return window.PawniacDaily ? window.PawniacDaily.dayKey(-1) : new Date(Date.now() - 864e5).toISOString().slice(0, 10); }
  function bank(){
    var src = window.PAWNIAC_CHECKUP || [], out = {};
    AREAS.forEach(function(a){ out[a] = []; });
    src.forEach(function(p){ if(p && p.f && p.s && p.s.length && out[p.a]) out[p.a].push(p); });
    return out;
  }
  var CSS = '.lab .kick{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.lab-hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:center;padding:22px;border-radius:16px;background:radial-gradient(520px 260px at 0% 0%,var(--soft),transparent 70%)}' +
    '.lab-radar{justify-self:center;width:100%;max-width:340px}.lab-focus{font-size:clamp(28px,4.5vw,40px);letter-spacing:-1px;margin:0}.lab-rank{display:flex;flex-direction:column;gap:9px;margin-top:10px}.rk-h{display:flex;justify-content:space-between;font-size:13px;font-weight:600}' +
    '.lab-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}.lab-card{border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px}' +
    '.lab-sprint{display:flex;gap:16px;align-items:center}.lab-streak{display:flex;align-items:center;gap:6px;margin-top:6px}.lab-streak b{font-size:18px}.lab-streak span{color:var(--muted);font-size:13px}' +
    '.lab-today{flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:18px;padding:22px}.lab-go{display:flex;flex-direction:column;gap:8px;align-items:flex-start}.lab-go .acts button{padding:13px 26px;font-size:16px}' +
    '.lab-more{border:1px solid var(--line);border-radius:14px;padding:12px 16px}.lab-more summary{cursor:pointer;font-weight:600;color:var(--muted)}.lab-more[open] summary{margin-bottom:6px;color:var(--ink)}' +
    '@media(max-width:700px){.lab-hero{grid-template-columns:1fr}.lab-today{flex-direction:column;align-items:stretch}.lab-go .acts button{width:100%}}' +
    '.ck{display:flex;flex-direction:column;gap:14px}.ck .row{display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start}' +
    '.ckb{position:relative;width:min(100%,380px);aspect-ratio:1;border-radius:10px;overflow:hidden;border:1px solid var(--line);user-select:none;touch-action:none;cursor:pointer}' +
    '.ckb .sq{position:absolute;width:12.5%;height:12.5%}.ckb .l{background:#ecdcb8}.ckb .d{background:#b58863}' +
    '.ckb .sel{box-shadow:inset 0 0 0 4px var(--accent)}.ckb .tg:after{content:"";position:absolute;inset:36%;border-radius:50%;background:rgba(0,0,0,.25)}' +
    '.ckb img{position:absolute;width:12.5%;height:12.5%;pointer-events:none}.ckb img.ghost{z-index:5;cursor:grabbing;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))}.ckb img.lift{opacity:.3}' +
    '.ck .bar{height:8px;border-radius:4px;background:var(--line);overflow:hidden}.ck .bar span{display:block;height:100%;background:var(--accent)}' +
    '.ck .side{flex:1 1 220px;display:flex;flex-direction:column;gap:10px}.ck h3{margin:0}.ck .rk{display:flex;flex-direction:column;gap:3px}' +
    '.ck .lvbtn{text-align:left;padding:14px 16px;line-height:1.35}.ck .acts{display:flex;gap:8px;flex-wrap:wrap}.ck .mini{display:flex;gap:4px;align-items:flex-end;height:46px}.ck .mini i{flex:1;background:var(--accent);border-radius:3px 3px 0 0;min-height:3px;opacity:.85}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  // ---- one board, one question ---------------------------------------------------------------
  function board(el, p, onAnswer, head){
    var ch = new Chess(p.f), sel = null, flip = ch.turn() === 'b', mine = p.s[0] || '', done = false, t0 = Date.now();
    function xy(f, r){ var x = f, y = 7 - r; if(flip){ x = 7 - x; y = 7 - y; } return [x * 12.5, y * 12.5]; }
    function draw(){
      var h = '', bd = ch.board(), legal = {};
      if(sel) ch.moves({square:sel, verbose:true}).forEach(function(m){ legal[m.to] = 1; });
      for(var r = 0; r < 8; r++) for(var f = 0; f < 8; f++){
        var q = xy(f, r), n = 'abcdefgh'[f] + (r + 1);
        h += '<div class="sq ' + ((f + r) % 2 ? 'l' : 'd') + (sel === n ? ' sel' : '') + (legal[n] ? ' tg' : '') + '" data-sq="' + n + '" style="left:' + q[0] + '%;top:' + q[1] + '%"></div>';
      }
      for(var y = 0; y < 8; y++) for(var x = 0; x < 8; x++){
        var pc = bd[y][x]; if(!pc) continue; var q2 = xy(x, 7 - y);
        h += '<img data-p="' + ('abcdefgh'[x] + (8 - y)) + '" src="/images/' + pc.color + pc.type.toUpperCase() + '.svg" alt="" style="left:' + q2[0] + '%;top:' + q2[1] + '%">';
      }
      el.innerHTML = '<div class="ck"><div class="row"><div class="ckb" id="ckb">' + h + '</div><div class="side">' + head(ch.turn() === 'w' ? 'White' : 'Black') + '</div></div></div>';
    }
    function fin(ok, uci){
      if(done) return;
      done = true;
      if(window.playImproveAnswer) setTimeout(function(){ window.playImproveAnswer(!!ok); }, 160);
      onAnswer(ok, Date.now() - t0, uci);
    }
    function sqAt(b, x, y){
      var r = b.getBoundingClientRect(), c = Math.floor(8 * (x - r.left) / r.width), w = Math.floor(8 * (y - r.top) / r.height);
      if(c < 0 || c > 7 || w < 0 || w > 7) return null;
      var f = flip ? 7 - c : c, rk = flip ? w : 7 - w; return 'abcdefgh'[f] + (rk + 1);
    }
    function attempt(from, to){
      var mv = ch.moves({square:from, verbose:true}).filter(function(m){ return m.to === to; })[0]; if(!mv) return false;
      var uci = mv.from + mv.to + (mv.promotion || '');
      try{ var cs = new Chess(ch.fen()); cs.move(mv); if(cs.in_check()) playCheckSound(); else if(mv.captured || /e/.test(mv.flags || '')) playCaptureSound(); else playMoveSound(); }catch(e){}
      var ok = uci === mine || (mine.length === 4 && uci.slice(0, 4) === mine) || !!(p.ok && p.ok.indexOf(uci) >= 0);
      if(!ok){ var c = new Chess(p.f); c.move(mv); ok = c.in_checkmate(); }
      fin(ok, uci); return true;
    }
    // click, tap, or drag: all go through the same pointer events
    el.onpointerdown = function(e){
      var b = el.querySelector('#ckb'); if(done || !b || !b.contains(e.target) || (e.button != null && e.button > 0)) return;
      var sq = sqAt(b, e.clientX, e.clientY); if(!sq) return;
      e.preventDefault();
      var prev = sel, pc = ch.get(sq);
      if(prev && prev !== sq && attempt(prev, sq)) return;
      if(!(pc && pc.color === ch.turn())){ sel = null; draw(); return; }
      sel = sq; draw();
      var d = { from: sq, x: e.clientX, y: e.clientY, moved: false, ghost: null, was: prev === sq };
      function pos(ev){ var bb = el.querySelector('#ckb').getBoundingClientRect(), z = bb.width / 8; d.ghost.style.width = d.ghost.style.height = z + 'px'; d.ghost.style.left = (ev.clientX - bb.left - z / 2) + 'px'; d.ghost.style.top = (ev.clientY - bb.top - z / 2) + 'px'; }
      function mv(ev){
        if(!d.moved){ if(Math.abs(ev.clientX - d.x) + Math.abs(ev.clientY - d.y) < 6) return;
          var o = el.querySelector('#ckb img[data-p="' + d.from + '"]'); if(!o) return;
          d.moved = true; d.ghost = o.cloneNode(); d.ghost.className = 'ghost'; d.ghost.removeAttribute('data-p'); o.classList.add('lift'); el.querySelector('#ckb').appendChild(d.ghost); }
        pos(ev);
      }
      function end(ev){
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
        if(d.moved){
          var bb = el.querySelector('#ckb'), to = ev.type === 'pointerup' ? sqAt(bb, ev.clientX, ev.clientY) : null;
          if(to && to !== d.from && attempt(d.from, to)) return;
          draw(); return;
        }
        if(d.was && ev.type === 'pointerup'){ sel = null; draw(); }
      }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    };
    el._ck = { mine: mine };
    draw();
  }

  function radar(v){
    var cx = 130, cy = 120, R = 90, n = AREAS.length, g = '', l = '', pts = [];
    function P(i, k){ var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + R * k * Math.cos(a), cy + R * k * Math.sin(a)]; }
    [.33, .66, 1].forEach(function(k){ g += '<polygon points="' + AREAS.map(function(_, i){ return P(i, k).map(function(q){ return q.toFixed(0); }).join(','); }).join(' ') + '" fill="none" stroke="var(--line)"/>'; });
    AREAS.forEach(function(a, i){ var e = P(i, 1.18), an = e[0] < cx - 4 ? 'end' : e[0] > cx + 4 ? 'start' : 'middle'; l += '<text x="' + e[0].toFixed(0) + '" y="' + e[1].toFixed(0) + '" text-anchor="' + an + '" dominant-baseline="middle" font-size="11" fill="var(--muted)">' + esc(a === 'King and defence' ? 'Defence' : a) + '</text>'; pts.push(P(i, v[i]).join(',')); });
    return '<svg viewBox="-40 0 340 240" style="width:min(100%,360px)" role="img" aria-label="Skill radar">' + g + '<polygon points="' + pts.join(' ') + '" fill="rgba(31,111,92,.25)" stroke="var(--accent)" stroke-width="2"/>' + l + '</svg>';
  }
  function norm(est){ return AREAS.map(function(a){ return Math.max(.12, Math.min(1, (num(est[a], START) - LO) / (HI - LO))); }); }
  function ranked(est){ var v = norm(est); return AREAS.map(function(a, i){ return {a:a, v:v[i], e:num(est[a], START)}; }).sort(function(x, y){ return x.v - y.v; }); }

  // ---- Check-Up ------------------------------------------------------------------------------
  // The player picks a level (where the questions start), then every area is asked 2 questions, a 3rd only when the
  // first two disagree. So 12 to 18 questions. Answer times are recorded but never shown: a wrong answer in under
  // 2 seconds is a guess (it moves nothing), a right answer after a minute counts a little less, and a very long
  // wait (someone left the tab) is ignored.
  var LEVELS = [
    {k:'Beginner', start:700, sub:'Up to about 1000'},
    {k:'Intermediate', start:1300, sub:'About 1000 to 1600'},
    {k:'Advanced', start:1800, sub:'About 1600 to 2000'}
  ];
  var MAXQ = 3, TOOFAST = 2000, SLOW = 60000, AWAY = 240000, LOCK_DAYS = 28, KEEP_DAYS = 14;
  var DESC = {
    'Tactics': 'Finding forcing wins: forks, pins, skewers and mates.',
    'Calculation': 'Seeing a line several moves deep and checking it.',
    'Strategy': 'Plans, piece placement and pawn structure.',
    'Opening': 'The first ten or so moves: development and the main ideas.',
    'King and defence': 'Keeping your king safe and defending under attack.',
    'Endgame': 'Converting and holding positions with few pieces left.'
  };
  function ckNew(lvl){
    var s = {lvl: lvl.k, target: {}, out: {}, used: {}, miss: [], n: 0};
    AREAS.forEach(function(a){ s.target[a] = lvl.start; s.out[a] = []; });
    return s;
  }
  // an area is finished after 3 questions, or after 2 that agree (both right or both wrong, and neither a guess)
  function ckDone(s, a){ var o = s.out[a]; return o.length >= MAXQ || (o.length === 2 && o[0] === o[1] && o[0] !== 'g'); }
  function ckArea(s){
    var best = null;
    AREAS.forEach(function(a){ if(!ckDone(s, a) && (!best || s.out[a].length < s.out[best].length)) best = a; });
    return best;
  }
  function ckApply(s, a, p, ok, ms){
    var guess = !ok && ms < TOOFAST, slow = ok && ms >= SLOW && ms < AWAY;
    s.used[p.i] = 1; s.n++; s.out[a].push(guess ? 'g' : ok ? 'r' : 'w');
    if(!guess) s.target[a] = Math.max(LO, Math.min(HI, s.target[a] + (ok ? (slow ? Math.round(STEP * .6) : STEP) : -STEP)));
    if(!ok) s.miss.push({i: p.i, a: a});
  }
  // The initial adaptive Check-Up seeds ratings. Subsequent positions use Elo.
  function skillState(rec){
    var prior = rec.skills || {};
    var seen = Object.assign({}, prior.seen);
    Object.keys(rec.rep || {}).forEach(function(id){ seen[id] = 1; });
    (rec.miss || []).forEach(function(m){ if(m) seen[m.i] = 1; });
    return { est: Object.assign({}, rec.est), seen: seen,
      evidence: Object.assign({}, prior.evidence || rec.ans) };
  }
  function familiar(state, p){
    return !!state.seen[p.i];
  }
  function scorePosition(state, p, ok, review){
    var a = p.a, rating = num(state.est[a], START);
    var expected = 1 / (1 + Math.pow(10, (num(p.r, START) - rating) / 400));
    var repeat = review || familiar(state, p);
    var change = Math.round((repeat ? 5 : 20) * ((ok ? 1 : 0) - expected));
    state.est[a] = Math.max(LO, Math.min(HI, rating + change));
    // Close matches give more information. Repeats never narrow the range.
    if(!repeat) state.evidence[a] = num(state.evidence[a]) + 4 * expected * (1 - expected);
    state.seen[p.i] = 1;
  }
  async function saveSkills(patch, state){
    var owner = me();
    var skills = {seen: state.seen, evidence: state.evidence};
    try{ await save(Object.assign({skills: skills}, patch)); }
    catch(e){
      // Older database rules can reject the new field. Keep core progress working.
      if(owner !== me() || e.code !== "PERMISSION_DENIED") throw e;
      await save(patch);
      try{ localStorage.setItem('pawniac-skills-' + owner, JSON.stringify(skills)); }catch(ignore){}
    }
  }
  function ckRange(e, n){ var m = n <= 2 ? 300 : Math.max(50, Math.min(220, 380 / Math.sqrt(n))); return [Math.max(LO, Math.round((e - m) / 50) * 50), Math.min(HI, Math.round((e + m) / 50) * 50)]; }
  function ckLocked(rec){ return !!(rec && num(rec.ts) && Date.now() < num(rec.ts) + LOCK_DAYS * 864e5); }
  var PKEY = 'pawniac-ck2-';
  function ckStore(s){ try{ var u = me(); if(u) localStorage.setItem(PKEY + u, JSON.stringify({s: s, t: Date.now()})); }catch(e){} }
  function ckClear(){ try{ var u = me(); if(u) localStorage.removeItem(PKEY + u); }catch(e){} }
  function ckSaved(){
    try{
      var u = me(), o = u && JSON.parse(localStorage.getItem(PKEY + u) || 'null');
      if(o && o.s && o.s.lvl && o.s.out && o.s.n > 0 && Date.now() - num(o.t) < KEEP_DAYS * 864e5 && AREAS.every(function(a){ return o.s.out[a] && o.s.target[a]; })) return o.s;
    }catch(e){}
    return null;
  }
  function checkup(el, state, done){
    var B = bank();
    if(!AREAS.every(function(a){ return B[a].length >= MAXQ; })){ el.innerHTML = '<p class="hint">The position bank is missing or too small.</p>'; return; }
    function pick(a){
      var best = null, bd = 1e9;
      B[a].forEach(function(p){ if(state.used[p.i]) return; var d = Math.abs(p.r - state.target[a]) + Math.random() * 60; if(d < bd){ bd = d; best = p; } });
      return best;
    }
    function next(){
      var a = ckArea(state);
      if(!a) return finish();
      var p = pick(a);
      if(!p){ state.out[a].push('g'); return next(); }
      board(el, p, function(ok, ms){
        ckApply(state, a, p, ok, ms);
        ckStore(state);
        next();
      }, function(side){
        return '<div class="hint">Question ' + (state.n + 1) + '</div><div class="bar"><span style="width:' + Math.min(100, Math.round(state.n / 15 * 100)) + '%"></span></div>' +
          '<h3>' + side + ' to move</h3><p class="hint" style="margin:0">Find the best move. Drag a piece to its square, or click a piece and then the square. No hints and no going back. You can close this page and continue later.</p>';
      });
    }
    function finish(){
      var est = {}, ans = {};
      AREAS.forEach(function(a){ est[a] = Math.round(state.target[a] / 10) * 10; ans[a] = state.out[a].length; });
      var evidence = {};
      AREAS.forEach(function(a){
        evidence[a] = state.out[a].filter(function(x){ return x !== 'g'; }).length;
      });
      done({evidence: evidence, seen: state.used, est: est, ans: ans, lvl: state.lvl, miss: state.miss.slice(0, 40)});
    }
    next();
  }

  // ---- Review of missed positions: a position you miss comes back after 1, 3, 7, 14 and 30 days ----
  // Saved at hb/lab/record/<you>/rep/<id> = {a: area, b: box 0..5 (5 = retired), d: next due day}, so it follows you across devices.
  // A copy is also kept in localStorage in case the save fails (older rules), and any older local schedule is moved up on first use.
  var REP_GAP = [1, 3, 7, 14, 30];
  function repKey(){ return 'pawniac-rep-' + (me() || 'x'); }
  function repLoad(rec){
    var r = {items: {}, done: {}, dirty: {}}, rep = (rec && rec.rep) || {}, loc = null;
    Object.keys(rep).forEach(function(id){ var x = rep[id]; if(!x) return; if(num(x.b) >= REP_GAP.length) r.done[id] = x.a || 1; else r.items[id] = {a: x.a, box: num(x.b), due: x.d || today()}; });
    try{ loc = JSON.parse(localStorage.getItem(repKey()) || 'null'); }catch(e){}
    if(loc){
      Object.keys(loc.items || {}).forEach(function(id){ if(!rep[id]){ r.items[id] = loc.items[id]; r.dirty[id] = 1; } });
      Object.keys(loc.done || {}).forEach(function(id){ if(!rep[id]){ r.done[id] = loc.done[id]; r.dirty[id] = 1; } });
    }
    ((rec && rec.miss) || []).forEach(function(m){ if(m && m.i && !r.items[m.i] && !r.done[m.i] && !rep[m.i]) r.items[m.i] = {a: m.a, box: 0, due: today()}; });   // Check-Up misses start here too
    return r;
  }
  function repSave(r){
    try{ localStorage.setItem(repKey(), JSON.stringify({items: r.items, done: r.done})); }catch(e){}
    var ids = Object.keys(r.dirty || {}); if(!ids.length || !me()) return; r.dirty = {};
    var patch = {};
    ids.forEach(function(id){
      var it = r.items[id];
      patch['rep/' + id] = it ? {a: String(it.a || '').slice(0, 30), b: it.box, d: it.due} : {a: String(r.done[id] === 1 ? '' : r.done[id] || '').slice(0, 30), b: REP_GAP.length, d: today()};
    });
    save(patch).catch(function(e){ console.warn('review sync', e); });
  }
  function addDays(k, n){ return new Date(Date.parse(k + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function repDue(r){ var t = today(); return Object.keys(r.items).filter(function(i){ return r.items[i].due <= t; }).sort(function(a, b){ return r.items[a].due < r.items[b].due ? -1 : 1; }); }
  function repMark(r, id, a, ok){
    var it = r.items[id]; r.dirty = r.dirty || {};
    if(ok){ if(!it) return; it.box++; if(it.box >= REP_GAP.length){ delete r.items[id]; r.done[id] = it.a || a || 1; } else it.due = addDays(today(), REP_GAP[it.box]); r.dirty[id] = 1; }
    else { r.items[id] = {a: a, box: 0, due: addDays(today(), 1)}; delete r.done[id]; r.dirty[id] = 1; }
  }
  function repCount(rec){ try{ return repDue(repLoad(rec)).length; }catch(e){ return 0; } }

  // ---- Daily Training: 5 positions. About 60% on the focus area, 20% on a second area, 20% review of misses ----------
  // The second area is where the mistakes in your own analysed games (stored on this device by "Puzzles from my games")
  // pile up, or else your second-weakest area. Positions are picked so about 7 in 10 should feel solvable: a little
  // below your level in that area, with the level moving after every position (scorePosition).
  var AREA_OF_PHASE = {opening:'Opening', endgame:'Endgame'};
  function mistakeArea(it){
    try{
      var f = String(it.fen || '').split(' '), board = f[0] || '', mv = num(f[5], 40);
      var minors = (board.match(/[nbrqNBRQ]/g) || []).length, all = (board.match(/[a-zA-Z]/g) || []).length;
      if(minors <= 4 || all <= 12) return 'Endgame';
      if(mv <= 12) return 'Opening';
      var tx = String((it.why || '') + ' ' + (it.better || '')).toLowerCase();
      if(/\bking\b|mate|check/.test(tx)) return 'King and defence';
      if(/captur|hang|undefended|unprotected|fork|pin\b|skewer|free|wins? a|win a/.test(tx)) return 'Tactics';
      return 'Calculation';
    }catch(e){ return null; }
  }
  function mineFocus(exclude){
    try{
      var items = JSON.parse(localStorage.getItem('pawniac-puzzles-v1') || '[]') || [];
      items = items.filter(function(it){ return it && it.fen; }).sort(function(a, b){ return num(b.t) - num(a.t); }).slice(0, 40);
      if(items.length < 3) return null;
      var c = {}; items.forEach(function(it){ var a = mistakeArea(it); if(a && a !== exclude) c[a] = (c[a] || 0) + 1; });
      var top = Object.keys(c).sort(function(a, b){ return c[b] - c[a]; })[0];
      return top && c[top] >= 2 ? {a: top, n: c[top], of: items.length} : null;
    }catch(e){ return null; }
  }
  // Your own mistakes: the positions "Puzzles from my games" saved on this device. Needs 5 or more. The one you have
  // solved least often (then the newest) comes first, so the same position is not served every day.
  var OWN_KEY = 'pawniac-puzzles-v1', OWN_MIN = 5;
  function ownList(){
    try{
      var a = JSON.parse(localStorage.getItem(OWN_KEY) || '[]') || [];
      return a.filter(function(it){ return it && it.std === true && it.id && it.fen && it.best && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(it.best); });
    }catch(e){ return []; }
  }
  function ownPosition(room){
    if(!room) return null;
    var l = ownList(); if(l.length < OWN_MIN) return null;
    l.sort(function(a, b){ return (num(a.solved) - num(b.solved)) || (num(b.t) - num(a.t)); });
    var it = l[0];
    return {i: 'own:' + it.id, r: START, a: mistakeArea(it) || 'Calculation', f: it.fen, s: [it.best], ok: (it.ok || []).filter(function(m){ return typeof m === 'string'; }), own: it.id, played: it.played || 'a different move'};
  }
  function ownMark(p, ok){
    try{
      var a = JSON.parse(localStorage.getItem(OWN_KEY) || '[]') || [];
      a.forEach(function(it){ if(it && it.id === p.own){ if(ok) it.solved = num(it.solved) + 1; else it.fails = num(it.fails) + 1; } });
      localStorage.setItem(OWN_KEY, JSON.stringify(a));
    }catch(e){}
  }
  function training(el, rec, done){
    var B = bank(), area = (rec.sprint && rec.sprint.area) || ranked(rec.est)[0].a;
    var R = repLoad(rec), byId = {}; AREAS.forEach(function(x){ B[x].forEach(function(p){ byId[p.i] = p; }); });
    var set = [], rv = {}, note = {}, state = skillState(rec);
    [R.items, R.done].forEach(function(group){
      Object.keys(group).forEach(function(id){ state.seen[id] = 1; });
    });
    var due = repDue(R).filter(function(id){ return byId[id]; });
    var nrev = Math.min(due.length, due.length >= 5 ? 2 : 1);
    due.slice(0, nrev).forEach(function(id){ set.push(byId[id]); rv[id] = 1; });                     // review, from any area
    var mine = mineFocus(area), second, why;
    if(mine){ second = mine.a; why = 'Most of your recent mistakes in your own games are in ' + mine.a + ' (' + mine.n + ' of ' + mine.of + ').'; }
    else { second = ranked(rec.est).filter(function(x){ return x.a !== area; })[0].a; why = 'Your next weakest area, so nothing gets left behind.'; }
    function fill(a, count, tag){
      var est = num(state.est[a], START), aim = est - 150;                // aim a little below your level: about 7 in 10 solvable
      var pool = B[a].filter(function(p){ return p.r >= est - 400 && p.r <= est + 100 && set.indexOf(p) < 0; });
      if(pool.length < count + 2) pool = B[a].filter(function(p){ return set.indexOf(p) < 0; }).sort(function(x, y){ return Math.abs(x.r - aim) - Math.abs(y.r - aim); }).slice(0, 14);
      pool.map(function(p){ return {p: p, order: Number(familiar(state, p)) * 1000 + Math.abs(p.r - aim) + Math.random() * 90}; })
        .sort(function(x, y){ return x.order - y.order; }).slice(0, count).forEach(function(e){ set.push(e.p); note[e.p.i] = tag; });
    }
    fill(second, 1, why);
    var own = ownPosition(set.length < DAILY - 1);            // one of your own mistakes, once 5 or more are saved on this device
    if(own){ set.push(own); note[own.i] = 'From one of your own games: you played ' + own.played + ' here. Find the better move.'; }
    fill(area, DAILY - set.length, '');
    var order = set.slice(), mix = [], i = 0;                              // interleave: focus, review, second, focus...
    var foc = order.filter(function(p){ return !rv[p.i] && p.a === area && !note[p.i]; }), oth = order.filter(function(p){ return foc.indexOf(p) < 0; });
    while(foc.length || oth.length){ if(foc.length) mix.push(foc.shift()); if(foc.length) mix.push(foc.shift()); if(oth.length) mix.push(oth.shift()); }
    set = mix;
    var plan = {focus: area, second: second, byGames: !!mine, nrev: nrev, before: Object.assign({}, state.est)};
    var n = 0, good = 0, fails = [], rn = 0, rgood = 0;
    function next(){
      if(n >= set.length){ repSave(R); return done({ state: state, area: area, good: good, total: set.length, fails: fails, rn: rn, rgood: rgood, plan: plan }); }
      var p = set[n];
      board(el, p, function(ok, ms, uci){
        if(p.own){ ownMark(p, ok); if(ok) good++; }      // your own positions do not move the estimates or the review list
        else{
          scorePosition(state, p, ok, rv[p.i]);
          if(ok) good++; else fails.push(p.i);
          if(rv[p.i]){ rn++; if(ok) rgood++; }
          repMark(R, p.i, p.a || area, ok); repSave(R);
        }
        n++;
        var w = (!ok && uci && window.PawniacWhy) ? window.PawniacWhy.explain(p.f, uci, p.s[0]) : null;
        if(!w) return next();
        var bw = w.bestWhy === 'checkmate' ? ', checkmate.' : (w.bestWhy ? ', which ' + w.bestWhy + '.' : '.');
        el.innerHTML = '<div class="ck"><h3>Not quite</h3>' +
          '<p style="margin:0">' + (w.yoursWhy ? esc(w.yoursWhy) : 'You played <b>' + esc(w.yours) + '</b>.') + '</p>' +
          '<p style="margin:0">Best was <b>' + esc(w.best) + '</b>' + esc(bw) + '</p>' +
          '<div class="acts"><button id="ckNext">Next position</button></div></div>';
        var nb = el.querySelector('#ckNext'); nb.onclick = next; try{ nb.focus(); }catch(e){}
      }, function(side){
        return '<div class="hint">Training: ' + esc(p.a || area) + ', ' + (n + 1) + ' of ' + set.length + '</div><div class="bar"><span style="width:' + Math.round(n / set.length * 100) + '%"></span></div>' +
          '<h3>' + side + ' to move</h3><p class="hint" style="margin:0">' + (rv[p.i] ? 'Review: you missed this one before. Can you find it now?' : note[p.i] ? esc(note[p.i]) : 'Your focus area. Five positions, about five minutes.') + '</p>';
      });
    }
    if(!set.length){ el.innerHTML = '<p class="hint">Nothing to train in this area yet.</p>'; return; }
    next();
  }

  // ---- Sprint retest (after 28 days): six adaptive positions in the sprint area, then compare ----
  function retest(el, rec, done){
    var B = bank(), area = rec.sprint.area, list = B[area], used = {}, state = skillState(rec), n = 0, TOT = 6;
    function pick(){ var best = null, bd = 1e9; list.forEach(function(p){ if(used[p.i]) return; var d = Math.abs(p.r - state.est[area]) + Math.random() * 60 + (familiar(state, p) ? 2000 : 0); if(d < bd){ bd = d; best = p; } }); return best; }
    function next(){
      if(n >= TOT) return done({ area: area, state: state });
      var p = pick(); if(!p) return done({ area: area, state: state }); used[p.i] = 1;
      board(el, p, function(ok){ scorePosition(state, p, ok, false); n++; next(); }, function(side){
        return '<div class="hint">Sprint retest: ' + esc(area) + ', ' + (n + 1) + ' of ' + TOT + '</div><div class="bar"><span style="width:' + Math.round(n / TOT * 100) + '%"></span></div><h3>' + side + ' to move</h3><p class="hint" style="margin:0">Same kind of positions as your Check-Up. Do your best.</p>';
      });
    }
    next();
  }
  // ---- Record: load, show, save --------------------------------------------------------------
  async function load(){ var u = me(); if(!u) return null; try{ return (await db.ref('hb/lab/record/' + u).once('value')).val(); }catch(e){ console.error(e); return null; } }
  function clean(rec){ rec = rec || {};
    if(!rec.skills && me()){
      try{ rec.skills = JSON.parse(localStorage.getItem('pawniac-skills-' + me()) || 'null'); }catch(ignore){}
    }
    rec.est = rec.est || {}; rec.miss = Array.isArray(rec.miss) ? rec.miss : []; return rec; }
  async function save(patch){ var u = me(); if(!u) return; await db.ref('hb/lab/record/' + u).update(patch); }

  function ring(day, total){
    var R = 44, C = 2 * Math.PI * R, k = Math.max(0, Math.min(1, day / total));
    return '<svg viewBox="0 0 110 110" width="118" height="118" role="img" aria-label="Day ' + day + ' of ' + total + '"><circle cx="55" cy="55" r="' + R + '" fill="none" stroke="var(--line)" stroke-width="10"/>' +
      '<circle cx="55" cy="55" r="' + R + '" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * k).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 55 55)"/>' +
      '<text x="55" y="53" text-anchor="middle" font-size="26" font-weight="800" fill="var(--ink)">' + day + '</text><text x="55" y="70" text-anchor="middle" font-size="11" fill="var(--muted)">of ' + total + ' days</text></svg>';
  }
  var FLAME = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="var(--gold)"/></svg>';
  function rngText(rec, x){
    var evidence = (rec.skills && rec.skills.evidence) || rec.ans || {};
    var n = num(evidence[x.a]), r = ckRange(x.e, n);
    return x.e + ' (' + r[0] + ' to ' + r[1] + ') · ' +
      (n < 5 ? 'Early estimate' : n < 15 ? 'Developing' : 'More established');
  }
  function sinceText(rec, x){
    var b = rec.base && rec.base.est && num(rec.n) > 1 ? num(rec.base.est[x.a], 0) : 0;
    var d = b ? Math.round((x.e - b) / 10) * 10 : 0;
    return Math.abs(d) >= 20 ? ' &middot; ' + (d > 0 ? '+' : '') + d + ' since your first' : '';
  }
  // Progress chart: share of positions you got right on each training day (last 30 training days), with a weekly comparison
  function progress(hist, tr){
    var keys = Object.keys(hist || {}).sort(), all = keys.length;
    if(!all) return '<div class="hint" style="margin:6px 0 0">Your first training day will show here.</div>';
    var use = keys.slice(-30), W = 560, H = 170, L = 34, Rr = 10, T = 12, B = 26, pw = W - L - Rr, ph = H - T - B;
    function ms(d){ var q = d.split('-'); return Date.UTC(+q[0], +q[1] - 1, +q[2]); }
    var t0 = ms(use[0]), t1 = ms(use[use.length - 1]), span = Math.max(1, t1 - t0);
    function X(d){ return use.length === 1 ? L + pw / 2 : L + pw * (ms(d) - t0) / span; }
    function Y(v){ return T + ph * (1 - v / 100); }
    function acc(d){ var h = hist[d] || {}; return Math.round(100 * num(h.c) / Math.max(1, num(h.t))); }
    var g = '', pts = use.map(function(d){ return [X(d), Y(acc(d)), d]; });
    [0, 50, 100].forEach(function(v){ g += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + v + '%</text>'; });
    var line = pts.length > 1 ? '<polyline fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" points="' + pts.map(function(q){ return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '"/>' : '';
    var dots = pts.map(function(q){ var h = hist[q[2]] || {}; return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3.5" fill="var(--accent)"><title>' + esc(q[2]) + ': ' + num(h.c) + ' of ' + num(h.t) + ' right</title></circle>'; }).join('');
    var lab = function(d, a){ return '<text x="' + X(d).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + a + '" font-size="10" fill="var(--muted)">' + esc(d.slice(5)) + '</text>'; };
    var ticks = use.length > 1 ? lab(use[0], 'start') + lab(use[use.length - 1], 'end') : lab(use[0], 'middle');
    var tot = 0, right = 0; keys.forEach(function(d){ var h = hist[d] || {}; tot += num(h.t); right += num(h.c); });
    function avg(a){ var c = 0, t = 0; a.forEach(function(d){ c += num((hist[d] || {}).c); t += num((hist[d] || {}).t); }); return t ? 100 * c / t : null; }
    var last = keys.slice(-7), prev = keys.slice(-14, -7), la = avg(last), pa = prev.length >= 3 ? avg(prev) : null, cmp = '';
    if(la !== null && pa !== null){ var df = Math.round(la - pa); cmp = ' ' + (df > 0 ? 'Up ' + df + ' points on the 7 before.' : df < 0 ? 'Down ' + (-df) + ' points on the 7 before.' : 'The same as the 7 before.'); }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="Share of positions right on each training day">' + g + line + dots + ticks + '</svg>' +
      '<div class="hint" style="margin:6px 0 0">' + all + ' training ' + (all === 1 ? 'day' : 'days') + ', ' + right + ' of ' + tot + ' positions right (' + Math.round(100 * right / Math.max(1, tot)) + '%). Last ' + last.length + ' ' + (last.length === 1 ? 'day' : 'days') + ': ' + Math.round(la || 0) + '% right.' + cmp + (tr && num(tr.best) ? ' Best streak ' + num(tr.best) + ' days.' : '') + '</div>';
  }
  function view(el, rec){
    rec = clean(rec);
    var r = ranked(rec.est), f = r[0], tr = rec.train || {}, t = today();
    var live = streakNow(tr, t), did = tr.last === t;
    var hist = rec.hist || {}, days = Object.keys(hist).sort().slice(-14);
    var sp = rec.sprint || {}, dayNo = Math.min(28, num(sp.days)), area = sp.area || f.a;
    var nrep = repCount(rec), locked = ckLocked(rec) && !admin();
    var primary = dayNo >= 28
      ? '<button id="lbRetest">Retest this Sprint</button><button class="secondary" id="lbTrain"' + (did ? ' disabled' : '') + '>' + (did ? 'Done for today' : 'Train today') + '</button>'
      : '<button id="lbTrain"' + (did ? ' disabled' : '') + '>' + (did ? 'Done for today' : 'Start today\'s training') + '</button>';
    el.innerHTML = '<div class="ck lab">' +
      '<div class="lab-card lab-today"><div class="lab-sprint">' + ring(dayNo, 28) + '<div><div class="kick">Sprint, day ' + dayNo + ' of 28</div><b style="font-size:20px">' + esc(area) + '</b>' +
      '<div class="lab-streak">' + FLAME + '<b>' + live + '</b><span>day' + (live === 1 ? '' : 's') + ' in a row</span></div></div></div>' +
      '<div class="lab-go"><div class="acts main">' + primary + '</div><div class="hint" style="margin:0">' + (did ? 'Come back tomorrow to keep your streak.' : '5 positions, about 5 minutes.' + (nrep ? ' ' + nrep + ' to review.' : '')) + '</div></div></div>' +
      '<div class="lab-hero"><div class="lab-radar">' + radar(norm(rec.est)) + '</div><div class="lab-side"><div class="kick">Your focus right now</div><h3 class="lab-focus">' + esc(f.a) + '</h3>' +
      '<p style="margin:0">' + esc(DESC[f.a] || '') + '</p><div class="lab-rank">' +
      r.map(function(x, i){ return '<div class="rk"><div class="rk-h"><span>' + (i + 1) + '. ' + esc(x.a) + '</span><span class="muted">' + rngText(rec, x) + sinceText(rec, x) + '</span></div><div class="bar"><span style="width:' + Math.round(x.v * 100) + '%;opacity:' + (i === 0 ? 1 : .55) + '"></span></div></div>'; }).join('') + '</div>' +
      '<p class="hint" style="margin:0">Ranges are approximate.</p></div></div>' +
      '<div class="lab-card"><div class="kick">Progress</div>' + progress(hist, tr) + '</div>' +
      '<details class="lab-more" id="lbPracticeBox"><summary>Practice a position against a bot</summary><div id="lbPractice"></div></details>' +
      '<details class="lab-more"><summary>Check-Up</summary><p class="hint" style="margin:8px 0">The Check-Up measures your level in each area. Retaking it resets your estimates' + (locked ? '. Next one opens on ' + new Date(num(rec.ts) + LOCK_DAYS * 864e5).toLocaleDateString(undefined, {day:'numeric', month:'short'}) + '.' : '.') + '</p>' +
      (locked ? '' : '<button class="secondary" id="lbRe">Retake the Check-Up</button>') + '</details></div>';
    try{ var _pr = el.querySelector('#lbPractice'); if(_pr && window.ImprovePractice) window.ImprovePractice.mount(_pr, rec, area); else { var _pb = el.querySelector('#lbPracticeBox'); if(_pb) _pb.remove(); } }catch(e){ console.error(e); }
    var _lbRe = el.querySelector('#lbRe'); if(_lbRe) _lbRe.onclick = function(){ run(el, rec); };
    var _lbRt = el.querySelector('#lbRetest'); if(_lbRt) _lbRt.onclick = function(){ runRetest(el, rec); };
    var _lbTrain = el.querySelector('#lbTrain'); if(_lbTrain) _lbTrain.onclick = function(){ train(el, rec); };
  }
  // what today's session was made of, and how the level moved in each area it touched
  function mixNote(res){
    try{
      var pl = res.plan, bits = [];
      if(!pl) return '';
      bits.push('Today: ' + esc(pl.focus) + ' (focus), ' + esc(pl.second) + (pl.byGames ? ' (from your own games)' : ' (second weakest)') + (pl.nrev ? ', and ' + pl.nrev + ' review' : '') + '.');
      var ch = [pl.focus, pl.second].filter(function(a, i, arr){ return arr.indexOf(a) === i; }).map(function(a){
        var d = num(res.state.est[a]) - num(pl.before[a]); return esc(a) + ' ' + (d > 0 ? '+' : '') + d;
      });
      return '<p class="hint" style="margin:0">' + bits.join(' ') + ' Level change: ' + ch.join(', ') + '.</p>';
    }catch(e){ return ''; }
  }
  // Retry the same result without replaying the session or issuing rewards twice.
  async function saveResult(el, patch, state){
    var owner = me();
    while(owner && owner === me()){
      el.innerHTML = '<p role="status">Saving your progress…</p>';
      try{
        await saveSkills(patch, state);
        // Leave room for the last answer cue and celebrate only a saved session.
        if(window.playWinSound) setTimeout(function(){
          if(owner === me() && el.isConnected && el.getClientRects().length) window.playWinSound();
        }, 520);
        return owner === me();
      }catch(e){
        if(owner !== me()) return false;
        el.innerHTML = '<div role="alert">Could not save your progress. Check your connection and retry before leaving this page. <button id="lbRetry">Retry save</button></div>';
        await new Promise(function(resolve){ el.querySelector('#lbRetry').onclick = resolve; });
      }
    }
    return false;
  }
  function train(el, rec){
    if(window.playGameStartSound) window.playGameStartSound();
    training(el, rec, async function(res){
      var t = today(), tr = rec.train || {}, gp = gapDays(tr.last || '', t), fm = tr.fm, n;
      if(gp === 0) n = num(tr.n); else if(gp === 1) n = num(tr.n) + 1; else if(gp === 2 && graceOk(tr, t)){ n = num(tr.n) + 1; fm = yesterday(); } else n = 1;
      var est = res.state.est, a = res.area;
      var sp = Object.assign({}, rec.sprint || {area: a, start: t, days: 0}); if(tr.last !== t) sp.days = Math.min(28, num(sp.days) + 1);
      var patch = { est: est, sprint: sp, train: Object.assign({ last: t, n: n, best: Math.max(num(tr.best), n) }, fm ? { fm: fm } : {}) };
      patch['hist/' + t] = { c: res.good, t: res.total, a: a };
      if(!await saveResult(el, patch, res.state)) return;
      try{ if(window.PawniacStreak) window.PawniacStreak.touch(); }catch(e){}
      try{ if(window.ImproveCredits && tr.last !== t) await window.ImproveCredits.add(1, t, "daily"); }catch(e){}
      var fresh = (await load()) || rec;
      el.innerHTML = '<div class="ck"><h3>Training done</h3><p>' + res.good + ' of ' + res.total + ' correct overall.' + (res.rn ? ' Review: fixed ' + res.rgood + ' of ' + res.rn + ' missed ' + (res.rn === 1 ? 'position' : 'positions') + '.' : '') + ' Streak ' + n + (n === 1 ? ' day' : ' days') + '.</p>' + mixNote(res) + '<div class="acts"><button id="lbBack">Back to my Record</button></div></div>';
      var _lbBack = el.querySelector('#lbBack'); if(_lbBack) _lbBack.onclick = function(){ view(el, fresh); };
    });
  }
  function runRetest(el, rec){
    if(window.playGameStartSound) window.playGameStartSound();
    retest(el, rec, async function(res){
      var a = res.area, before = num(rec.sprint.startEst, num(rec.est[a], START)), t = today(), after = res.state.est[a];
      var est = res.state.est;
      var nxt = ranked(est).filter(function(x){ return x.a !== a; })[0].a;
      var patch = { est: est, sprint: { area: nxt, start: t, days: 0, startEst: num(est[nxt], START) } };
      var sprintId = Date.now().toString(36);
      patch['sprints/' + sprintId] = { area: a, from: before, to: after, ts: firebase.database.ServerValue.TIMESTAMP };
      if(!await saveResult(el, patch, res.state)) return;
      try{ if(window.ImproveCredits) await window.ImproveCredits.add(5, sprintId, "sprint"); }catch(e){ console.error(e); }
      var d = after - before, fresh = (await load()) || rec;
      el.innerHTML = '<div class="ck"><div class="lab-card" style="align-items:center;text-align:center;gap:8px"><div class="kick">Sprint finished: ' + esc(a) + '</div>' +
        '<div style="font-size:42px;font-weight:800;letter-spacing:-1px">' + before + ' <span class="muted">to</span> <span style="color:var(--accent)">' + after + '</span></div>' +
        '<p style="margin:0">' + (d > 0 ? 'Up about ' + d + ' points in four weeks.' : d < 0 ? 'Down about ' + (-d) + ' points. That happens, and the next Sprint is a fresh start.' : 'About the same. The next Sprint will push further.') + '</p>' +
        '<p class="hint" style="margin:0">+5 credits. Next Sprint: ' + esc(nxt) + '.</p><div class="acts"><button id="lbBack">See my Record</button></div></div></div>';
      var _b = el.querySelector('#lbBack'); if(_b) _b.onclick = function(){ view(el, fresh); };
    });
  }
  function run(el, rec){
    var saved = ckSaved();
    el.innerHTML = '<div class="ck"><h3>Check-Up</h3>' +
      (saved ? '<div class="lab-card"><div><b>You have a Check-Up in progress</b><div class="hint">' + saved.n + ' ' + (saved.n === 1 ? 'question' : 'questions') + ' answered, level ' + esc(saved.lvl) + '.</div></div><div class="acts"><button id="ckCont">Continue</button></div></div>' : '') +
      '<p style="margin:0">' + (saved ? 'Or start again. ' : '') + 'Pick the level that fits you best. It only sets where the questions start, and they adjust as you answer.</p>' +
      '<div class="lab-grid">' + LEVELS.map(function(l){ return '<button class="secondary lvbtn" data-lv="' + l.k + '"><b>' + l.k + '</b><br><span class="hint">' + l.sub + '</span></button>'; }).join('') + '</div>' +
      '<p class="hint" style="margin:0">12 to 18 positions, about 10 minutes. No hints and no skipping. You can stop and continue later.</p></div>';
    function go(state){
      if(window.playGameStartSound) window.playGameStartSound();
      try{ if(window.pawniacUsage) window.pawniacUsage.checkup(); }catch(e){} checkup(el, state, function(res){ finishRun(el, rec, res); }); }
    var c = el.querySelector('#ckCont'); if(c) c.onclick = function(){ go(saved); };
    el.querySelectorAll('.lvbtn').forEach(function(b){
      b.onclick = function(){ var l = LEVELS.filter(function(x){ return x.k === b.dataset.lv; })[0]; ckClear(); go(ckNew(l)); };
    });
  }
  async function finishRun(el, rec, res){
    var r = rec || {}, w = ranked(res.est)[0].a;
    var patch = { est: res.est, ans: res.ans, lvl: res.lvl, ts: firebase.database.ServerValue.TIMESTAMP, n: num(r.n) + 1, miss: res.miss, sprint: { area: w, start: today(), days: 0, startEst: res.est[w] } };
    if(!r.base) patch.base = { est: res.est, ts: firebase.database.ServerValue.TIMESTAMP, lvl: res.lvl };   // the first Check-Up stays as the starting point
    var state = skillState(r);
    Object.assign(state.seen, res.seen);
    state.evidence = res.evidence;
    if(!await saveResult(el, patch, state)) return;
    ckClear();
    try{ if(window.ImproveCredits && !num(r.n)) await window.ImproveCredits.add(5, "first"); }catch(e){ console.error(e); }
    var fresh = (await load()) || { est: res.est, ans: res.ans, miss: res.miss, sprint: patch.sprint };
    view(el, fresh);
    try{ window.dispatchEvent(new Event('improve-checkup-done')); }catch(e){}
  }
  async function mount(el){
    if(!me()){ el.innerHTML = '<p class="hint">Log in first.</p>'; return; }
    el.innerHTML = '<p class="hint">Loading your Record...</p>';
    var rec = await load();
    if(!el.isConnected) return;
    if(rec && rec.est && Object.keys(rec.est).length) view(el, rec);
    else {
      el.innerHTML = '<div class="ck"><p>A short test (12 to 18 positions, about 10 minutes) finds where you lose points. Your Record is private to you.</p><div class="acts"><button id="lbGo">' + (ckSaved() ? 'Continue the Check-Up' : 'Start the Check-Up') + '</button></div></div>';
      var _lbGo = el.querySelector('#lbGo'); if(_lbGo) _lbGo.onclick = function(){ run(el, null); };
    }
  }
  // Start a Sprint in a chosen area (used by the Lichess report). Never replaces a Sprint that is under way without a yes.
  async function startSprint(area, force){
    var rec = await load();
    if(!rec || !rec.est || !Object.keys(rec.est).length) return {status: 'nocheckup'};
    if(AREAS.indexOf(area) < 0) return {status: 'bad'};
    var cur = rec.sprint;
    if(cur && cur.area === area) return {status: 'same', days: num(cur.days)};
    if(cur && num(cur.days) > 0 && !force) return {status: 'confirm', cur: {area: cur.area, days: num(cur.days)}};
    await save({sprint: {area: area, start: today(), days: 0, startEst: num(rec.est[area], START)}});
    return {status: 'started'};
  }
  window.ImproveLab = { mount: mount, startSprint: startSprint };
})();
