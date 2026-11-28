// Pawniac Improve: the Check-Up (staff preview for now).
// Bank: js/checkup_bank.js (engine-picked). 18 positions, 3 per area, each area adapts: right = next one harder, wrong = next one easier.
// Bank: window.PAWNIAC_CHECKUP = [{i,f,s,r,a,t}] (a = area). Falls back to the easier puzzles in the main set.
(function(){
  'use strict';
  var AREAS = ['Tactics','Calculation','Strategy','Opening','King and defence','Endgame'];
  var PER = 3, START = 1300, STEP = 260, LO = 700, HI = 2300;
  var MAP = [
    ['Opening',['opening']],
    ['Endgame',['endgame','pawnEndgame','rookEndgame','bishopEndgame','knightEndgame','queenEndgame','promotion','underPromotion']],
    ['King and defence',['defensiveMove','exposedKing','kingsideAttack','queensideAttack','backRankMate','castling']],
    ['Tactics',['fork','pin','skewer','discoveredAttack','discoveredCheck','doubleCheck','hangingPiece','trappedPiece','attraction','deflection','capturingDefender','intermezzo','interference','clearance','attackingF2F7']],
    ['Strategy',['quietMove','zugzwang','advancedPawn','advantage']],
    ['Calculation',['sacrifice','crushing','mate']]];
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function areaOf(p){
    if(p.a && AREAS.indexOf(p.a) > -1) return p.a;
    var t = String(p.t || '').split(/[ ,]+/);
    for(var i = 0; i < MAP.length; i++) for(var j = 0; j < MAP[i][1].length; j++) if(t.indexOf(MAP[i][1][j]) > -1) return MAP[i][0];
    return 'Calculation';
  }
  function bank(){
    var src = window.PAWNIAC_CHECKUP || window.PAWNIAC_LICHESS_SET || [], out = {};
    AREAS.forEach(function(a){ out[a] = []; });
    src.forEach(function(p){ if(p && p.f && p.s && p.s.length) out[areaOf(p)].push(p); });
    return out;
  }
  function pick(list, target, used){
    var best = null, bd = 1e9;
    list.forEach(function(p){ if(used[p.i]) return; var d = Math.abs((p.r || 1500) - target) + Math.random() * 60; if(d < bd){ bd = d; best = p; } });
    return best;
  }
  var CSS = '.ck{display:flex;flex-direction:column;gap:14px}.ck .row{display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start}' +
    '.ckb{position:relative;width:min(100%,380px);aspect-ratio:1;border-radius:10px;overflow:hidden;border:1px solid var(--line);user-select:none;touch-action:manipulation}' +
    '.ckb .sq{position:absolute;width:12.5%;height:12.5%}.ckb .l{background:#ecdcb8}.ckb .d{background:#b58863}' +
    '.ckb .sel{box-shadow:inset 0 0 0 4px var(--accent)}.ckb .tg:after{content:"";position:absolute;inset:36%;border-radius:50%;background:rgba(0,0,0,.25)}' +
    '.ckb img{position:absolute;width:12.5%;height:12.5%;pointer-events:none}' +
    '.ck .bar{height:8px;border-radius:4px;background:var(--line);overflow:hidden}.ck .bar span{display:block;height:100%;background:var(--accent)}' +
    '.ck .side{flex:1 1 220px;display:flex;flex-direction:column;gap:10px}.ck h3{margin:0}.ck .res{display:flex;flex-direction:column;gap:12px}' +
    '.ck .rk{display:flex;flex-direction:column;gap:3px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function mount(el){
    var B = bank(), ST = { used:{}, area:0, n:0, target:{}, hist:[], p:null, ch:null, sel:null, flip:false, mine:null };
    AREAS.forEach(function(a){ ST.target[a] = START; }); el._ck = ST;
    function total(){ return AREAS.length * PER; }
    function next(){
      // interleave areas: round-robin so the test never feels like one long topic
      var a = AREAS[ST.n % AREAS.length], p = pick(B[a], ST.target[a], ST.used);
      if(!p){ var rest = AREAS.filter(function(x){ return pick(B[x], ST.target[x], ST.used); }); if(!rest.length) return finish(); a = rest[0]; p = pick(B[a], ST.target[a], ST.used); }
      ST.used[p.i] = 1; ST.p = p; ST.a = a;
      ST.ch = new Chess(p.f); ST.sel = null; ST.flip = ST.ch.turn() === 'b'; ST.mine = (p.s[0] || '');
      draw();
    }
    function sqXY(f, r){ var x = f, y = 7 - r; if(ST.flip){ x = 7 - x; y = 7 - y; } return [x * 12.5, y * 12.5]; }
    function name(f, r){ return 'abcdefgh'[f] + (r + 1); }
    function boardHtml(){
      var h = '', bd = ST.ch.board(), legal = {};
      if(ST.sel) ST.ch.moves({square:ST.sel, verbose:true}).forEach(function(m){ legal[m.to] = 1; });
      for(var r = 0; r < 8; r++) for(var f = 0; f < 8; f++){
        var xy = sqXY(f, r), n = name(f, r);
        h += '<div class="sq ' + ((f + r) % 2 ? 'l' : 'd') + (ST.sel === n ? ' sel' : '') + (legal[n] ? ' tg' : '') + '" data-sq="' + n + '" style="left:' + xy[0] + '%;top:' + xy[1] + '%"></div>';
      }
      for(var y = 0; y < 8; y++) for(var x = 0; x < 8; x++){
        var pc = bd[y][x]; if(!pc) continue;
        var xy2 = sqXY(x, 7 - y);
        h += '<img src="/images/' + pc.color + pc.type.toUpperCase() + '.svg" alt="" style="left:' + xy2[0] + '%;top:' + xy2[1] + '%">';
      }
      return '<div class="ckb" id="ckb">' + h + '</div>';
    }
    function draw(){
      var side = ST.ch.turn() === 'w' ? 'White' : 'Black';
      el.innerHTML = '<div class="ck"><div class="row">' + boardHtml() + '<div class="side">' +
        '<div class="hint">Question ' + (ST.n + 1) + ' of ' + total() + '</div><div class="bar"><span style="width:' + Math.round(ST.n / total() * 100) + '%"></span></div>' +
        '<h3>' + side + ' to move</h3><p class="hint" style="margin:0">Find the best move. Click a piece, then where it goes. No hints, no going back.</p>' +
        '<button class="secondary" id="ckSkip">Not sure, skip</button></div></div></div>';
      document.getElementById('ckb').onclick = onClick;
      document.getElementById('ckSkip').onclick = function(){ answer(false); };
    }
    function onClick(e){
      var t = e.target.closest('.sq'); if(!t) return; var n = t.getAttribute('data-sq'), pc = ST.ch.get(n);
      if(ST.sel && ST.sel !== n){
        var mv = ST.ch.moves({square:ST.sel, verbose:true}).filter(function(m){ return m.to === n; })[0];
        if(mv){
          var uci = mv.from + mv.to + (mv.promotion || ''), ok = uci === ST.mine || (ST.mine.length === 4 && uci.slice(0, 4) === ST.mine);
          if(!ok){ var c = new Chess(ST.p.f); c.move(mv); ok = c.in_checkmate(); }
          return answer(ok);
        }
      }
      ST.sel = (pc && pc.color === ST.ch.turn()) ? n : null; draw();
    }
    function answer(ok){
      var a = ST.a; ST.hist.push({i:ST.p.i, a:a, ok:ok, r:ST.p.r || 1500, t:ST.p.t || ''});
      ST.target[a] = Math.max(LO, Math.min(HI, ST.target[a] + (ok ? STEP : -STEP)));
      ST.n++; if(ST.n >= total()) finish(); else next();
    }
    function finish(){
      var est = {}, cnt = {};
      AREAS.forEach(function(a){ est[a] = ST.target[a]; cnt[a] = ST.hist.filter(function(h){ return h.a === a; }).length; });
      var norm = AREAS.map(function(a){ return Math.max(.12, Math.min(1, (est[a] - LO) / (HI - LO))); });
      var rank = AREAS.map(function(a, i){ return {a:a, v:norm[i]}; }).sort(function(x, y){ return x.v - y.v; });
      var rec = {ts:Date.now(), est:est, miss:ST.hist.filter(function(h){ return !h.ok; }).map(function(h){ return {i:h.i, a:h.a, t:h.t}; })};
      try{ localStorage.setItem('pawniac_checkup_preview', JSON.stringify(rec)); }catch(e){}
      el.innerHTML = '<div class="ck res"><h3>Your Check-Up</h3><div class="row"><div>' + radar(norm) + '</div><div class="side"><b>Ranked, weakest first</b>' +
        rank.map(function(x, i){ return '<div class="rk"><div class="hint" style="margin:0">' + (i + 1) + '. ' + esc(x.a) + ' <span class="muted">(about ' + Math.round(est[x.a] / 50) * 50 + ')</span></div><div class="bar"><span style="width:' + Math.round(x.v * 100) + '%"></span></div></div>'; }).join('') +
        '<p class="hint"><b>Focus first on ' + esc(rank[0].a.toLowerCase()) + '.</b></p></div></div><button class="secondary" id="ckAgain">Take it again</button></div>';
      document.getElementById('ckAgain').onclick = function(){ mount(el); };
    }
    function radar(v){
      var cx = 130, cy = 120, R = 90, n = AREAS.length, g = '', l = '', pts = [];
      function P(i, k){ var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + R * k * Math.cos(a), cy + R * k * Math.sin(a)]; }
      [.33, .66, 1].forEach(function(k){ g += '<polygon points="' + AREAS.map(function(_, i){ return P(i, k).map(function(q){ return q.toFixed(0); }).join(','); }).join(' ') + '" fill="none" stroke="var(--line)"/>'; });
      AREAS.forEach(function(a, i){ var e = P(i, 1.18), an = e[0] < cx - 4 ? 'end' : e[0] > cx + 4 ? 'start' : 'middle'; l += '<text x="' + e[0].toFixed(0) + '" y="' + e[1].toFixed(0) + '" text-anchor="' + an + '" dominant-baseline="middle" font-size="11" fill="var(--muted)">' + esc(a) + '</text>'; pts.push(P(i, v[i]).join(',')); });
      return '<svg viewBox="0 0 260 240" style="width:min(100%,320px)" role="img" aria-label="Skill radar">' + g + '<polygon points="' + pts.join(' ') + '" fill="rgba(31,111,92,.25)" stroke="var(--accent)" stroke-width="2"/>' + l + '</svg>';
    }
    var enough = AREAS.every(function(a){ return B[a].length >= PER; });
    if(!enough){ el.innerHTML = '<p class="hint">Not enough positions in the bank for every area yet (' + AREAS.map(function(a){ return esc(a) + ' ' + B[a].length; }).join(', ') + ').</p>'; return; }
    next();
  }
  window.ImproveCheckup = { mount: mount, areaOf: areaOf, bank: bank };
})();
