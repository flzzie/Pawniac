// Match predictions (step 1): staff add a match, signed-in players predict before it starts, predictions lock at the start time.
// Data:  hb/pred/matches/<id>  = {title, event, white, black, start (ms), round (broadcast id, optional), status:'open'|'done',
//                                 result, opening, moves, capture, end (filled in when the game is over), by, ts}
//        hb/pred/entries/<id>/<username> = {result, opening, moves, capture, end, ts}   (one per player, changeable until the start)
// Scoring and the leaderboard come in the next steps.
(function(){
  'use strict';
  var OPS = window.PAWNIAC_OPENINGS || [];
  var CAPS = [['pawn','a pawn'], ['knight','a knight'], ['bishop','a bishop'], ['rook','a rook'], ['queen','the queen']];
  var ENDS = [['mate','Checkmate'], ['resign','Resignation'], ['time','Timeout'], ['agreement','Draw by agreement'], ['fifty','50-move rule'], ['material','Insufficient material'], ['gaveup','Someone gives up'], ['draw','A draw']];
  var WINEND = ['mate', 'resign', 'time'], DRAWEND = ['agreement', 'fifty', 'material'];
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function isStaff(){ return typeof window.pawniacIsAdmin === 'function' && window.pawniacIsAdmin(); }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }
  function opName(id){ for(var i = 0; i < OPS.length; i++) if(OPS[i].i === id) return OPS[i].n; return id || '-'; }
  function label(list, key){ for(var i = 0; i < list.length; i++) if(list[i][0] === key) return list[i][1]; return key || '-'; }
  function resultText(m, r){ return r === '1-0' ? m.white + ' wins' : r === '0-1' ? m.black + ' wins' : r === '1/2-1/2' ? 'Draw' : '-'; }
  function when(ms){ return new Date(ms).toLocaleString([], {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}); }
  function left(ms){
    var s = Math.max(0, Math.floor((ms - now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60);
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + mi + 'm' : mi + 'm';
  }

  // ---------- scoring ----------
  // Fixed points for every call, plus a bonus for calls few players got right (only once a match has 20+ predictions).
  var BASE = {result:10, end:15, capture:15, opening:40, family:20, moves:20, step:2};
  var BONUS = {result:10, end:15, capture:15, opening:40, moves:10};
  var MIN_CROWD = 20;
  function famOf(id){ for(var i = 0; i < OPS.length; i++) if(OPS[i].i === id) return OPS[i].f; return null; }
  function rk(v){ return v === '1-0' ? 'w' : v === '0-1' ? 'b' : v === '1/2-1/2' ? 'd' : v; }   // '/' is not allowed in a database key
  function crowdOf(entries){
    var c = {n:0, result:{}, end:{}, capture:{}, opening:{}, moves:{}};
    Object.keys(entries).forEach(function(u){
      var e = entries[u]; c.n++;
      ['result','end','capture','opening','moves'].forEach(function(k){ var key = k === 'result' ? rk(e[k]) : e[k]; c[k][key] = (c[k][key] || 0) + 1; });
    });
    return c;
  }
  function bonusFor(kind, key, crowd){
    if(!crowd || crowd.n < MIN_CROWD) return 0;
    var share = ((crowd[kind] || {})[key] || 0) / crowd.n;
    return Math.round(BONUS[kind] * (1 - share));
  }
  function scoreEntry(e, act, crowd){
    var parts = {}, total = 0, hit = 0;
    function put(k, ok, base, bonus){ parts[k] = {ok:!!ok, base:base, bonus:bonus}; total += base + bonus; if(ok) hit++; }
    ['result','end','capture'].forEach(function(k){
      var ok = e[k] === act[k]; put(k, ok, ok ? BASE[k] : 0, ok ? bonusFor(k, k === 'result' ? rk(e[k]) : e[k], crowd) : 0);
    });
    var exact = e.opening === act.opening, fam = !exact && famOf(e.opening) && famOf(e.opening) === famOf(act.opening);
    put('opening', exact, exact ? BASE.opening : fam ? BASE.family : 0, exact ? bonusFor('opening', e.opening, crowd) : 0);
    var d = Math.abs((e.moves | 0) - (act.moves | 0));
    put('moves', d === 0, Math.max(0, BASE.moves - BASE.step * d), d === 0 ? bonusFor('moves', e.moves, crowd) : 0);
    return {total:total, hit:hit, parts:parts};
  }

  // ---------- reading a finished game from its PGN ----------
  // a Lichess broadcast link: /broadcast/<tournament-slug>/<round-slug>/<roundId>[/<gameId>] or /broadcast/<tournament-slug>/<tournamentId>
  function parseLink(txt){
    var t = String(txt || '').trim().split(/[?#]/)[0].replace(/\/+$/, ''); if(!t) return {};
    var segs = t.split('/'), i = segs.indexOf('broadcast');
    if(i < 0) return /^[A-Za-z0-9]{8}$/.test(t) ? {round:t} : {};
    var rest = segs.slice(i + 1).filter(Boolean);
    if(rest.length >= 3 && /^[A-Za-z0-9]{8}$/.test(rest[2])) return {round:rest[2]};
    if(rest.length === 2 && /^[A-Za-z0-9]{8}$/.test(rest[1])) return {tour:rest[1]};
    return {};
  }
  function norm(m){ return String(m).replace(/[+#!?]/g, ''); }
  function splitPgn(txt){
    return String(txt).replace(/\r/g, '').split(/\n\s*\n(?=\[Event )/).map(function(x){ return x.trim(); }).filter(Boolean);
  }
  function header(g, tag){ var m = g.match(new RegExp('\\[' + tag + ' "([^"]*)"\\]')); return m ? m[1] : ''; }
  function pickGame(games, match){
    if(games.length === 1) return games[0];
    function last(n){ return String(n || '').toLowerCase().split(/[ ,]+/).filter(function(x){ return x.length > 2; }); }
    var best = null, bs = -1;
    games.forEach(function(g){
      var w = header(g, 'White').toLowerCase(), b = header(g, 'Black').toLowerCase(), sc = 0;
      last(match.white).forEach(function(t){ if(w.indexOf(t) >= 0) sc += 2; if(b.indexOf(t) >= 0) sc += 1; });
      last(match.black).forEach(function(t){ if(b.indexOf(t) >= 0) sc += 2; if(w.indexOf(t) >= 0) sc += 1; });
      if(sc > bs){ bs = sc; best = g; }
    });
    return bs > 0 ? best : null;
  }
  var PIECE = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen'};
  function openingOf(sans){
    var best = null, bl = -1;
    OPS.forEach(function(o){
      var mv = o.m.split(' ').map(norm);
      if(mv.length <= sans.length && mv.length > bl && mv.every(function(x, i){ return x === sans[i]; })){ best = o; bl = mv.length; }
    });
    return best;
  }
  // returns {ok, why} or {ok:true, data:{result, opening, moves, capture, end}, names:{white, black}}
  function deriveFromPgn(txt, match, ChessCls){
    var games = splitPgn(txt); if(!games.length) return {ok:false, why:'The broadcast has no games yet.'};
    var g = pickGame(games, match); if(!g) return {ok:false, why:'No game between ' + match.white + ' and ' + match.black + ' in this round. Check the player names.'};
    var res = header(g, 'Result');
    if(res !== '1-0' && res !== '0-1' && res !== '1/2-1/2') return {ok:false, why:'That game is not finished yet.'};
    var c = new ChessCls();
    if(!c.load_pgn(g, {sloppy:true})) return {ok:false, why:'Could not read the moves of that game.'};
    var hist = c.history({verbose:true}); if(!hist.length) return {ok:false, why:'That game has no moves yet.'};
    var sans = hist.map(function(h){ return norm(h.san); }), cap = null;
    for(var i = 0; i < hist.length; i++){ if(hist[i].captured){ cap = PIECE[hist[i].captured]; break; } }
    var mate = c.in_checkmate ? c.in_checkmate() : false, term = (header(g, 'Termination') || '').toLowerCase(), end;
    if(res === '1/2-1/2') end = c.insufficient_material && c.insufficient_material() ? 'material' : hist.length >= 100 && !c.in_threefold_repetition() ? 'fifty' : 'agreement';
    else end = mate ? 'mate' : /time|flag|clock/.test(term) ? 'time' : 'resign';
    var op = openingOf(sans);
    return {ok:true, names:{white:header(g, 'White'), black:header(g, 'Black')}, data:{
      result:res, moves:Math.ceil(hist.length / 2), capture:cap || 'pawn',
      end:end, opening:op ? op.i : 'other-first-move'}, noCapture:!cap};
  }
  window.PawniacPredict = {scoreEntry:scoreEntry, crowdOf:crowdOf, deriveFromPgn:deriveFromPgn, BASE:BASE, BONUS:BONUS};

  var css = '#screen-predict{--soft:#efe9db;--line:#e4ddcf;--muted:#5f5b52;--accent:#1f6f5c}[data-theme=dark] #screen-predict{--soft:#2c2a25;--line:#3a372f;--muted:#a39d8e;--accent:#52c4a4}' +
    '#screen-predict .pr-wrap{max-width:860px;margin:0 auto}' +
    '#screen-predict h2{margin:0 0 6px}#screen-predict .pr-sub{color:var(--muted,#7a766c);margin:0 0 18px}' +
    '#screen-predict .pr-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:0 0 22px}' +
    '#screen-predict .pr-how div{background:var(--soft,#efe9db);border-radius:12px;padding:12px 14px;font-size:14px}#screen-predict .pr-how b{display:block;margin-bottom:2px}' +
    '#screen-predict .pr-card{margin-bottom:16px}#screen-predict .pr-top{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;justify-content:space-between}' +
    '#screen-predict .pr-vs{font-size:20px;font-weight:700}#screen-predict .pr-ev{font-size:13px;color:var(--muted,#7a766c)}' +
    '#screen-predict .pr-chip{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border-radius:999px;padding:3px 12px;border:1px solid var(--line,#ddd)}' +
    '#screen-predict .pr-chip.open{color:var(--accent,#1f6f5c);border-color:var(--accent,#1f6f5c)}' +
    '#screen-predict .pr-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 16px;margin-top:14px}' +
    '#screen-predict .pr-form label{display:block;font-size:13px;font-weight:600;margin-bottom:4px}#screen-predict .pr-form select,#screen-predict .pr-form input{width:100%;box-sizing:border-box}' +
    '#screen-predict .pr-form label{font-size:13px;font-weight:700;margin-bottom:8px;letter-spacing:.01em}#screen-predict .pr-form label em{font-style:normal;font-weight:500;color:var(--muted)}' +
    '#screen-predict .pr-tiles{display:grid;gap:10px}#screen-predict .pr-tiles.r3,#screen-predict .pr-tiles.c3{grid-template-columns:repeat(3,1fr)}#screen-predict .pr-tiles.c5{grid-template-columns:repeat(5,1fr)}' +
    '#screen-predict .pr-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:78px;padding:12px 8px;text-align:center;font:inherit;color:inherit;cursor:pointer;background:rgba(127,127,127,.10);border:2px solid var(--line);border-radius:14px;transition:border-color .12s,background .12s,transform .12s}' +
    '#screen-predict .pr-tile:hover{border-color:var(--accent);transform:translateY(-1px)}' +
    '#screen-predict .pr-tile.on{border-color:var(--accent);background:var(--soft);box-shadow:0 0 0 3px rgba(82,196,164,.25)}' +
    '#screen-predict .pr-tile b{font-size:15px;line-height:1.2}#screen-predict .pr-tile small{font-size:12px;color:var(--muted);line-height:1.3}' +
    '#screen-predict .pr-tile img{width:34px;height:34px}#screen-predict .pr-tile.pc img{width:40px;height:40px}#screen-predict .pr-tile .half{font-size:30px;line-height:34px;font-weight:700}' +
    '#screen-predict .pr-mv{display:flex;align-items:center;gap:10px}#screen-predict .pr-mv input{flex:1;min-width:0;text-align:center;font-size:24px;font-weight:700;height:52px;border-radius:12px}' +
    '#screen-predict .pr-st{width:52px;height:52px;border-radius:12px;font-size:26px;line-height:1;padding:0;background:rgba(127,127,127,.14);color:inherit;border:2px solid var(--line);cursor:pointer}#screen-predict .pr-st:hover{border-color:var(--accent)}' +
    '#screen-predict .pr-quick{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}#screen-predict .pr-q{padding:6px 14px;border-radius:999px;font-size:13px;background:transparent;color:inherit;border:1px solid var(--line);cursor:pointer}#screen-predict .pr-q:hover{border-color:var(--accent)}' +
    '#screen-predict .pr-mvw{max-width:440px}' +
    '#screen-predict .pr-tabs{display:flex;gap:8px;margin:0 0 18px}#screen-predict .prTab{padding:9px 20px;border-radius:999px;background:transparent;color:inherit;border:1px solid var(--line,#8884);font-weight:600;cursor:pointer}#screen-predict .prTab.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    '#screen-predict .pr-pills{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}#screen-predict .prEv{padding:7px 16px;border-radius:999px;background:transparent;color:inherit;border:1px solid var(--line,#8884);cursor:pointer}#screen-predict .prEv.on{border-color:var(--accent);background:var(--soft);font-weight:700}' +
    '#screen-predict .pr-lb{padding:6px 8px}#screen-predict .pr-lbh,#screen-predict .pr-lbr{display:grid;grid-template-columns:44px 1fr 90px 90px;gap:8px;align-items:center;padding:11px 12px;border-radius:10px}#screen-predict .pr-lbh{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}#screen-predict .pr-lbr:nth-child(even){background:rgba(127,127,127,.07)}#screen-predict .pr-lbr.me{background:var(--soft);box-shadow:inset 0 0 0 2px var(--accent)}' +
    '#screen-predict .pr-pay{margin:0 0 20px;border:1px solid var(--line,#8884);border-radius:12px;padding:12px 16px}#screen-predict .pr-pay summary{cursor:pointer;font-weight:700}#screen-predict .pr-table{margin-top:10px;display:grid;gap:6px}#screen-predict .pr-table div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line,#8884);padding:6px 0}' +
    '#screen-predict .pr-bd{margin-top:14px;border:1px solid var(--line,#8884);border-radius:14px;padding:6px 14px 10px}#screen-predict .pr-bdh{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line,#8884)}#screen-predict .pr-pts{font-size:22px;font-weight:800;color:var(--accent)}' +
    '#screen-predict .pr-bdr{display:grid;grid-template-columns:26px 120px 1fr auto;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line,#8884);font-size:14.5px}#screen-predict .pr-bdr:last-child{border-bottom:0}#screen-predict .pr-bdr i{font-style:normal;font-weight:800;text-align:center}#screen-predict .pr-bdr em{font-style:normal;color:var(--muted)}#screen-predict .pr-bdr.ok i{color:var(--accent)}#screen-predict .pr-bdr.no i{color:#b3392f}#screen-predict .pr-bdr.part i{color:#c98a1b}#screen-predict .pr-bdr small{font-weight:400;color:var(--muted)}' +
    '@media(max-width:560px){#screen-predict .pr-bdr{grid-template-columns:22px 1fr auto}#screen-predict .pr-bdr em{grid-column:2/4;order:3}#screen-predict .pr-lbh,#screen-predict .pr-lbr{grid-template-columns:34px 1fr 64px 64px}}' +
    '#screen-predict .pr-hint{font-size:12.5px;color:var(--muted);margin-top:8px}' +
    '#screen-predict .pr-op input.pr-opq{width:100%;box-sizing:border-box;height:50px;border-radius:12px;font-size:16px;padding:0 16px}' +
    '#screen-predict .pr-opsel[hidden],#screen-predict .pr-opq[hidden]{display:none}#screen-predict .pr-opsel{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:50px;padding:0 8px 0 18px;border:2px solid var(--accent);background:var(--soft);border-radius:12px;font-weight:700;font-size:16px}' +
    '#screen-predict .pr-opx{width:36px;height:36px;border-radius:50%;font-size:22px;line-height:1;padding:0;background:transparent;color:inherit;border:0;cursor:pointer}' +
    '#screen-predict .pr-fams{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#screen-predict .pr-opfam{padding:7px 14px;border-radius:999px;font-size:13.5px;background:transparent;color:inherit;border:1px solid var(--line);cursor:pointer}#screen-predict .pr-opfam:hover{border-color:var(--accent);background:var(--soft)}' +
    '#screen-predict .pr-rows{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin-top:10px}' +
    '#screen-predict .pr-opit{display:flex;flex-direction:column;align-items:flex-start;gap:1px;text-align:left;padding:10px 14px;border-radius:12px;font:inherit;color:inherit;background:rgba(127,127,127,.10);border:1px solid var(--line);cursor:pointer}#screen-predict .pr-opit:hover{border-color:var(--accent);background:var(--soft)}' +
    '#screen-predict .pr-opit b{font-size:14.5px}#screen-predict .pr-opit small{font-size:12px;color:var(--muted)}#screen-predict .pr-none{padding:10px 4px;color:var(--muted);font-size:14px}' +
    '@media(max-width:560px){#screen-predict .pr-tiles.r3,#screen-predict .pr-tiles.c3{grid-template-columns:1fr}#screen-predict .pr-tiles.c5{grid-template-columns:repeat(5,1fr);gap:6px}#screen-predict .pr-tile.pc{min-height:70px;padding:8px 2px}}' +
    '#screen-predict .pr-seg{display:flex;gap:6px;flex-wrap:wrap}#screen-predict .pr-seg label{display:inline-flex;align-items:center;gap:6px;margin:0;font-weight:500;border:1px solid var(--line,#ddd);border-radius:9px;padding:8px 12px;cursor:pointer}' +
    '#screen-predict .pr-seg input{width:auto;margin:0}#screen-predict .pr-wide{grid-column:1/-1}' +
    '#screen-predict .pr-msg{min-height:20px;font-size:14px;margin-top:8px}#screen-predict .pr-msg.ok{color:var(--accent,#1f6f5c);font-weight:600}#screen-predict .pr-msg.bad{color:#b3392f}' +
    '#screen-predict .pr-mine{margin-top:12px;font-size:15px;line-height:1.7}#screen-predict .pr-mine span{display:inline-block;background:var(--soft,#efe9db);border-radius:8px;padding:2px 10px;margin:2px 6px 2px 0}' +
    '#screen-predict .pr-staff{border:1px dashed var(--line,#ddd);border-radius:14px;padding:16px;margin-bottom:22px}#screen-predict .pr-staff h3{margin:0 0 10px;font-size:16px}' +
    '#screen-predict details.pr-res{margin-top:14px;border-top:1px solid var(--line,#ddd);padding-top:10px}#screen-predict details.pr-res summary{cursor:pointer;font-weight:600;font-size:14px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scr = document.createElement('div'); scr.id = 'screen-predict'; scr.style.display = 'none';
  document.querySelector('.wrap').insertBefore(scr, $('pnFooter') || null);
  var root = document.createElement('div'); scr.appendChild(root);

  // ---------- form pieces: tiles instead of plain drop-downs ----------
  var CAPIMG = {pawn:'wP', knight:'wN', bishop:'wB', rook:'wR', queen:'wQ'};
  var ENDSUB = {mate:'The king is trapped', resign:'A player gives up', time:'A clock runs out', agreement:'Both sides agree', fifty:'No capture or pawn move', material:'Not enough pieces to mate'};
  function endTiles(pfx, res, cur){
    if(!res) return '<p class="pr-hint" style="margin:0">Pick who wins, or a draw, above first.</p>';
    var list = res === '1/2-1/2' ? DRAWEND : WINEND;
    return '<div class="pr-tiles c3">' + list.map(function(k){ return tile(pfx, 'end', k, cur, '<b>' + esc(label(ENDS, k)) + '</b><small>' + ENDSUB[k] + '</small>'); }).join('') + '</div>';
  }
  function refreshEnd(cd, pfx, res){
    var inp = cd.querySelector('#' + pfx + 'end'), list = res === '1/2-1/2' ? DRAWEND : WINEND;
    if(list.indexOf(inp.value) < 0) inp.value = '';
    cd.querySelector('#' + pfx + 'endbox').innerHTML = endTiles(pfx, res, inp.value);
  }
  function tile(pfx, key, val, cur, inner, cls){
    return '<button type="button" class="pr-tile ' + (cls || '') + (val === cur ? ' on' : '') + '" data-for="' + pfx + key + '" data-val="' + esc(val) + '">' + inner + '</button>';
  }
  function resultTiles(pfx, m, cur){
    return '<div class="pr-tiles r3">' +
      tile(pfx, 'res', '1-0', cur, '<img src="/images/wK.svg" alt=""><b>' + esc(m.white) + '</b><small>wins</small>') +
      tile(pfx, 'res', '1/2-1/2', cur, '<span class="half">&frac12;</span><b>Draw</b><small>no winner</small>') +
      tile(pfx, 'res', '0-1', cur, '<img src="/images/bK.svg" alt=""><b>' + esc(m.black) + '</b><small>wins</small>') + '</div>' +
      '<input type="hidden" id="' + pfx + 'res" value="' + esc(cur || '') + '">';
  }
  function opPicker(pfx, cur){
    var name = cur ? opName(cur) : '';
    return '<div class="pr-op" data-pfx="' + pfx + '"><input type="hidden" id="' + pfx + 'op" value="' + esc(cur || '') + '">' +
      '<div class="pr-opsel"' + (cur ? '' : ' hidden') + '><span>' + esc(name) + '</span><button type="button" class="pr-opx" aria-label="Clear">&times;</button></div>' +
      '<input type="search" class="pr-opq" autocomplete="off" placeholder="Search: Sicilian, Ruy Lopez, London..."' + (cur ? ' hidden' : '') + '>' +
      '<div class="pr-oplist"></div></div>';
  }
  function movesBox(pfx, cur){
    return '<div class="pr-mv"><button type="button" class="pr-st" data-for="' + pfx + 'mv" data-d="-1" aria-label="One fewer">&minus;</button>' +
      '<input type="number" id="' + pfx + 'mv" min="10" max="150" step="1" value="' + esc(cur || '') + '" placeholder="42" inputmode="numeric">' +
      '<button type="button" class="pr-st" data-for="' + pfx + 'mv" data-d="1" aria-label="One more">+</button></div>' +
      '<div class="pr-quick">' + [25, 35, 45, 60, 80].map(function(n){ return '<button type="button" class="pr-q" data-for="' + pfx + 'mv" data-set="' + n + '">' + n + '</button>'; }).join('') + '</div>';
  }
  function fields(pfx, m, v){
    v = v || {};
    return '<div class="pr-wide"><label>Who wins?</label>' + resultTiles(pfx, m, v.result) + '</div>' +
      '<div class="pr-wide"><label>Opening <em>(the hardest call, worth the most)</em></label>' + opPicker(pfx, v.opening) + '</div>' +
      '<div class="pr-wide pr-mvw"><label>How many moves will it last?</label>' + movesBox(pfx, v.moves) + '<div class="pr-hint">Full moves, the number you see at the end of the game.</div></div>' +
      '<div class="pr-wide"><label>How does it end?</label><div id="' + pfx + 'endbox">' + endTiles(pfx, v.result, v.end) + '</div><input type="hidden" id="' + pfx + 'end" value="' + esc(v.end || '') + '"></div>' +
      '<div class="pr-wide"><label>First piece to be captured</label><div class="pr-tiles c5">' +
        CAPS.map(function(x){ return tile(pfx, 'cap', x[0], v.capture, '<img src="/images/' + CAPIMG[x[0]] + '.svg" alt=""><small>' + esc(x[0]) + '</small>', 'pc'); }).join('') +
      '</div><input type="hidden" id="' + pfx + 'cap" value="' + esc(v.capture || '') + '"></div>';
  }
  function read(pfx, card){
    var mv = parseInt(card.querySelector('#' + pfx + 'mv').value, 10);
    return {result:card.querySelector('#' + pfx + 'res').value, opening:card.querySelector('#' + pfx + 'op').value, moves:mv, capture:card.querySelector('#' + pfx + 'cap').value, end:card.querySelector('#' + pfx + 'end').value};
  }
  // clicks inside a form: tiles, steppers, quick numbers, opening search
  function wireForm(cd){
    cd.addEventListener('click', function(e){
      var t = e.target.closest('.pr-tile, .pr-st, .pr-q, .pr-opx, .pr-opit, .pr-opfam');
      if(!t || !cd.contains(t)) return;
      if(t.classList.contains('pr-tile')){
        var inp = cd.querySelector('#' + t.dataset.for); inp.value = t.dataset.val;
        [].forEach.call(t.parentNode.children, function(x){ x.classList.toggle('on', x === t); });
        if(/res$/.test(t.dataset.for)) refreshEnd(cd, t.dataset.for.slice(0, -3), t.dataset.val);
      } else if(t.classList.contains('pr-st') || t.classList.contains('pr-q')){
        var n = cd.querySelector('#' + t.dataset.for), cur = parseInt(n.value, 10);
        n.value = t.dataset.set ? +t.dataset.set : Math.max(10, Math.min(150, (isFinite(cur) ? cur : 40) + (+t.dataset.d)));
      } else {
        var box = t.closest('.pr-op'), pf = box.dataset.pfx, hid = box.querySelector('#' + pf + 'op'), q = box.querySelector('.pr-opq'), sel = box.querySelector('.pr-opsel');
        if(t.classList.contains('pr-opx')){ hid.value = ''; sel.hidden = true; q.hidden = false; q.value = ''; box.querySelector('.pr-oplist').innerHTML = famChips(); q.focus(); }
        else if(t.classList.contains('pr-opfam')){ box.querySelector('.pr-oplist').innerHTML = opRows(OPS.filter(function(o){ return o.f === t.dataset.f; }), true); }
        else { hid.value = t.dataset.id; sel.firstChild.textContent = opName(t.dataset.id); sel.hidden = false; q.hidden = true; box.querySelector('.pr-oplist').innerHTML = ''; }
      }
    });
    cd.addEventListener('input', function(e){
      var q = e.target.closest('.pr-opq'); if(!q) return;
      var v = q.value.trim().toLowerCase(), list = q.parentNode.querySelector('.pr-oplist');
      list.innerHTML = v ? opRows(OPS.filter(function(o){ return (o.n + ' ' + o.f).toLowerCase().indexOf(v) >= 0; }).slice(0, 12), false) : famChips();
    });
    cd.addEventListener('focusin', function(e){
      var q = e.target.closest('.pr-opq'); if(!q) return;
      var list = q.parentNode.querySelector('.pr-oplist'); if(!list.innerHTML) list.innerHTML = famChips();
    });
  }
  function famChips(){
    var seen = {}, out = [];
    OPS.forEach(function(o){ if(!seen[o.f]){ seen[o.f] = 1; out.push('<button type="button" class="pr-opfam" data-f="' + esc(o.f) + '">' + esc(o.f) + '</button>'); } });
    return '<div class="pr-fams">' + out.join('') + '</div>';
  }
  function opRows(list, back){
    if(!list.length) return '<div class="pr-none">No opening matches that.</div>';
    return (back ? '<div class="pr-fams"><button type="button" class="pr-opfam" data-f="" onclick="this.closest(\'.pr-op\').querySelector(\'.pr-oplist\').innerHTML=\'\'">&larr; All families</button></div>' : '') +
      '<div class="pr-rows">' + list.map(function(o){ return '<button type="button" class="pr-opit" data-id="' + esc(o.i) + '"><b>' + esc(o.n) + '</b><small>' + esc(o.f) + '</small></button>'; }).join('') + '</div>';
  }
  function complete(v){
    if(!v.result) return 'Pick the result.';
    if(!v.opening) return 'Pick an opening.';
    if(!(v.moves >= 10 && v.moves <= 150)) return 'Enter a number of moves between 10 and 150.';
    if(!v.capture) return 'Pick the first piece captured.';
    if(!v.end) return 'Pick how the game ends.';
    if((v.result === '1/2-1/2' ? DRAWEND : WINEND).indexOf(v.end) < 0) return 'Pick how the game ends.';
    return '';
  }
  function mineView(v){
    return '<div class="pr-mine"><span>' + esc(v.resultText) + '</span><span>' + esc(opName(v.opening)) + '</span><span>' + esc(v.moves) + ' moves</span><span>First capture: ' + esc(label(CAPS, v.capture)) + '</span><span>' + esc(label(ENDS, v.end)) + '</span></div>';
  }

  // ---------- one match ----------
  function breakdown(m, mine, res){
    var rows = [['result', 'Result', resultText(m, mine.result)], ['opening', 'Opening', opName(mine.opening)], ['moves', 'Moves', mine.moves + ' (it was ' + m.moves + ')'],
      ['capture', 'First capture', label(CAPS, mine.capture)], ['end', 'How it ended', label(ENDS, mine.end)]];
    return '<div class="pr-bd"><div class="pr-bdh"><b>Your prediction</b><span class="pr-pts">' + esc(res.total) + ' points</span></div>' + rows.map(function(r){
      var p = (res.parts || {})[r[0]] || {}, got = (p.base || 0) + (p.bonus || 0);
      var fam = r[0] === 'opening' && !p.ok && p.base > 0;
      return '<div class="pr-bdr ' + (p.ok ? 'ok' : got ? 'part' : 'no') + '"><i>' + (p.ok ? '&#10003;' : got ? '&asymp;' : '&times;') + '</i><span>' + esc(r[1]) + '</span><em>' + esc(r[2]) + '</em><b>' + (got ? '+' + got : '0') +
        (p.bonus ? ' <small>(' + esc(p.bonus) + ' bonus for a rare call)</small>' : fam ? ' <small>(same family)</small>' : '') + '</b></div>';
    }).join('') + '</div>';
  }
  function qKey(m){ return m.event ? evKey(m) : '*'; }   // matches queue within their event; matches without an event queue together
  // a match waits while an earlier match of the same event is not finished yet
  function waitingOn(id, m, matches){
    if(m.status === 'done') return null;
    var k = qKey(m), best = null;
    Object.keys(matches).forEach(function(o){
      var x = matches[o]; if(o === id || x.status === 'done' || qKey(x) !== k) return;
      if(x.start < m.start || (x.start === m.start && o < id)) if(!best || x.start > best.start) best = x;
    });
    return best;
  }
  function card(id, m, mine, res, wait){
    var locked = now() >= m.start, done = m.status === 'done';
    var chip = wait ? '<span class="pr-chip">Opens later</span>' : done ? '<span class="pr-chip">Finished</span>' : locked ? '<span class="pr-chip">Locked, game on</span>' : '<span class="pr-chip open">Open, closes in ' + left(m.start) + '</span>';
    var h = '<div class="card pr-card" data-id="' + esc(id) + '"><div class="pr-top"><div><div class="pr-vs">' + esc(m.white) + ' vs ' + esc(m.black) + '</div>' +
      '<div class="pr-ev">' + esc(m.title) + (m.event ? ' &middot; ' + esc(m.event) : '') + ' &middot; ' + esc(when(m.start)) + '</div></div>' + chip + '</div>';
    if(done){
      h += '<div class="pr-mine"><b>What happened:</b> <span>' + esc(resultText(m, m.result)) + '</span><span>' + esc(opName(m.opening)) + '</span><span>' + esc(m.moves) + ' moves</span><span>First capture: ' + esc(label(CAPS, m.capture)) + '</span><span>' + esc(label(ENDS, m.end)) + '</span></div>';
    }
    if(wait){
      h += '<p class="pr-sub" style="margin:12px 0 0">Predictions open as soon as ' + esc(wait.white) + ' vs ' + esc(wait.black) + ' (' + esc(when(wait.start)) + ') is finished.</p>';
    } else if(!loggedIn()){
      h += '<p class="pr-sub" style="margin:12px 0 0">' + (locked ? 'Predictions for this match are closed.' : 'Log in to make your prediction.') + '</p>';
    } else if(!locked){
      h += '<div class="pr-form">' + fields('p_' + id, m, mine) + '</div><div class="pr-wide" style="margin-top:12px"><button class="prSave">' + (mine ? 'Update my prediction' : 'Lock in my prediction') + '</button><div class="pr-msg" role="status"></div></div>';
    } else if(mine){
      mine.resultText = resultText(m, mine.result);
      h += done && res ? breakdown(m, mine, res) : '<div style="margin-top:12px;font-weight:600">Your prediction</div>' + mineView(mine) + (done ? '<p class="pr-sub" style="margin:8px 0 0">Points are being counted.</p>' : '');
    } else {
      h += '<p class="pr-sub" style="margin:12px 0 0">You did not make a prediction for this one.</p>';
    }
    if(isStaff()){
      h += '<details class="pr-res"><summary>Staff: enter the result</summary><div class="pr-form">' + fields('r_' + id, m, done ? m : null) +
        '<div class="pr-wide"><label>Broadcast link ' + (m.round || m.tour ? '(saved)' : '(not set)') + '</label><div style="display:flex;gap:8px;flex-wrap:wrap"><input class="prLink" style="flex:1;min-width:200px" placeholder="Paste the round link from lichess.org/broadcast"><button class="secondary prLinkSave">Save link</button></div></div>' +
        '</div><div class="pr-wide" style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">' + '<button class="secondary prImp">Fill in from the broadcast</button>' +
        '<button class="prFin">Save result, mark finished and score</button>' + (done ? '<button class="secondary prRe">Score again</button>' : '') + '<button class="secondary prDel">Delete match</button><div class="pr-msg" role="status"></div></div>' +
        (m.crowd ? '<p class="pr-hint">' + esc(m.crowd.n) + ' players predicted this match.</p>' : '') + '</details>';
    }
    return h + '</div>';
  }

  async function render(){
    root.innerHTML = '<div class="pr-wrap"><p class="pr-sub">Loading...</p></div>';
    var matches = {}, mine = {}, myRes = {};
    try{ matches = (await db.ref('hb/pred/matches').once('value')).val() || {}; }
    catch(e){ root.innerHTML = '<div class="pr-wrap"><h2>Predict the match</h2><p class="pr-sub">Predictions are not switched on yet. Please check back soon.</p></div>'; return; }
    var ids = Object.keys(matches);
    if(loggedIn()){
      await Promise.all(ids.map(function(id){
        var a = db.ref('hb/pred/entries/' + id + '/' + ME.username).once('value').then(function(s){ if(s.val()) mine[id] = s.val(); }).catch(function(){});
        var b = matches[id].status === 'done' ? db.ref('hb/pred/results/' + id + '/' + ME.username).once('value').then(function(s){ if(s.val()) myRes[id] = s.val(); }).catch(function(){}) : null;
        return Promise.all([a, b]);
      }));
    }
    if(loggedIn()){      // count predictions made earlier towards the achievements, then let them check for new ones
      var up = {}; Object.keys(mine).forEach(function(k){ up[k] = 1; });
      var go = function(){ if(window.pawniacAchCheck) window.pawniacAchCheck(); };
      if(Object.keys(up).length) db.ref('hb/achievements/' + ME.username + '/c/pm').update(up).then(go).catch(go); else go();
    }
    ids.sort(function(a, b){
      var A = matches[a], B = matches[b], da = A.status === 'done', dbn = B.status === 'done';
      if(da !== dbn) return da ? 1 : -1;
      return da ? B.start - A.start : A.start - B.start;
    });
    var staff = '';
    if(isStaff()){
      staff = '<div class="pr-staff"><h3>Staff: add a match</h3><div class="pr-form">' +
        '<div><label>Title</label><input id="sTitle" maxlength="80" placeholder="World Championship, Game 9"></div>' +
        '<div><label>Event (optional)</label><input id="sEvent" maxlength="60" placeholder="FIDE World Championship 2026"></div>' +
        '<div><label>White</label><input id="sW" maxlength="40"></div><div><label>Black</label><input id="sB" maxlength="40"></div>' +
        '<div><label>Starts at (your local time)</label><input id="sStart" type="datetime-local"></div>' +
        '<div><label>Broadcast round link (optional)</label><input id="sRound" placeholder="Paste the round link"></div></div>' +
        '<div style="margin-top:12px"><button id="sAdd">Add match</button><div class="pr-msg" id="sMsg" role="status"></div></div></div>';
    }
    var tabs = '<div class="pr-tabs"><button class="prTab' + (tab === 'm' ? ' on' : '') + '" data-t="m">Matches</button><button class="prTab' + (tab === 'l' ? ' on' : '') + '" data-t="l">Leaderboard</button></div>';
    if(tab === 'l'){ root.innerHTML = '<div class="pr-wrap"><h2>Predict the match</h2>' + tabs + await leaderboard(matches) + '</div>'; wireTabs(); return; }
    root.innerHTML = '<div class="pr-wrap"><h2>Predict the match</h2><p class="pr-sub">Call the result, the opening, the number of moves and how the game ends before it starts. The harder the call, the more it is worth.</p>' + tabs +
      '<div class="pr-how"><div><b>1. Pick</b>Before the first move, choose your five calls.</div><div><b>2. Lock</b>Everything closes when the game starts. You can change it until then.</div><div><b>3. Score</b>When the game ends you get points for each right call. Rare calls pay a bonus.</div></div>' +
      '<details class="pr-pay"><summary>How points work</summary><div class="pr-table"><div><b>Result</b><span>10</span></div><div><b>How it ends</b><span>15</span></div><div><b>First piece captured</b><span>15</span></div><div><b>Opening</b><span>40 (20 for the right family)</span></div><div><b>Moves</b><span>20, minus 2 for each move you are off</span></div></div>' +
      '<p class="pr-hint">A right call that few players made earns a bonus on top: up to +10 for the result, +15 for how it ends and the first capture, +40 for the opening and +10 for the exact move count. Bonuses only count once at least 20 players have predicted the match.</p></details>' +
      staff + (ids.length ? ids.map(function(id){ return card(id, matches[id], mine[id], myRes[id], waitingOn(id, matches[id], matches)); }).join('') : '<div class="card"><p class="pr-sub" style="margin:0">No matches yet. The next featured game will appear here.</p></div>') + '</div>';
    wireTabs(); wire(matches);
  }

  var tab = 'm', evSel = '';
  function wireTabs(){
    root.querySelectorAll('.prTab').forEach(function(b){ b.onclick = function(){ tab = b.dataset.t; render(); }; });
    root.querySelectorAll('.prEv').forEach(function(b){ b.onclick = function(){ evSel = b.dataset.k; render(); }; });
  }
  function evKey(m){ return String(m.event || m.title || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'other'; }
  async function leaderboard(matches){
    var all = {}; try{ all = (await db.ref('hb/predScore').once('value')).val() || {}; }catch(e){}
    var evs = {}; Object.keys(matches).forEach(function(id){ var m = matches[id]; if(m.status === 'done') evs[evKey(m)] = m.event || m.title; });
    var keys = Object.keys(evs), rows = Object.keys(all).map(function(u){
      var t = all[u], x = evSel ? ((t.ev || {})[evSel] || {}) : t;
      return {u:u, pts:x.points || 0, n:x.n || 0};
    }).filter(function(r){ return r.n > 0; }).sort(function(a, b){ return b.pts - a.pts || b.n - a.n || a.u.localeCompare(b.u); }).slice(0, 50);
    var pills = '<div class="pr-pills"><button class="prEv' + (!evSel ? ' on' : '') + '" data-k="">All time</button>' + keys.map(function(k){ return '<button class="prEv' + (evSel === k ? ' on' : '') + '" data-k="' + esc(k) + '">' + esc(evs[k]) + '</button>'; }).join('') + '</div>';
    if(!rows.length) return pills + '<div class="card"><p class="pr-sub" style="margin:0">No scores yet. They appear after the first match is finished.</p></div>';
    var me = loggedIn() ? ME.username : '';
    return pills + '<div class="card pr-lb"><div class="pr-lbh"><span>#</span><span>Player</span><span>Points</span><span>Matches</span></div>' + rows.map(function(r, i){
      return '<div class="pr-lbr' + (r.u === me ? ' me' : '') + '"><span>' + (i + 1) + '</span><b>' + esc(r.u) + '</b><span>' + esc(r.pts) + '</span><span>' + esc(r.n) + '</span></div>';
    }).join('') + '</div>';
  }
  async function totals(matches){
    var all = (await db.ref('hb/pred/results').once('value')).val() || {}, tot = {};
    Object.keys(all).forEach(function(mid){
      var m = matches[mid]; if(!m) return; var ek = evKey(m);
      Object.keys(all[mid]).forEach(function(u){
        var r = all[mid][u], t = tot[u] = tot[u] || {points:0, n:0, hit:0, called:0, perfect:0, opn:0, exact:0, ev:{}, seq:[]}, pt = r.parts || {};
        t.points += r.total || 0; t.n++; t.hit += r.hit || 0;
        if((pt.result || {}).ok) t.called++;
        if((r.hit || 0) >= 5) t.perfect++;
        if((pt.opening || {}).ok) t.opn++;
        if((pt.moves || {}).ok) t.exact++;
        t.seq.push([m.start || 0, (r.total || 0) > 0 ? 1 : 0]);
        var e = t.ev[ek] = t.ev[ek] || {points:0, n:0}; e.points += r.total || 0; e.n++;
      });
    });
    Object.keys(tot).forEach(function(u){      // longest run of matches in a row where the player scored
      var run = 0, best = 0; tot[u].seq.sort(function(x, y){ return x[0] - y[0]; }).forEach(function(x){ run = x[1] ? run + 1 : 0; if(run > best) best = run; });
      tot[u].best = best; delete tot[u].seq;
    });
    var cur = (await db.ref('hb/predScore').once('value')).val() || {}, upd = {};
    Object.keys(cur).forEach(function(u){ if(!tot[u]) upd[u] = null; });
    Object.keys(tot).forEach(function(u){ upd[u] = tot[u]; });
    if(Object.keys(upd).length) await db.ref('hb/predScore').update(upd);
  }
  async function scoreMatch(id, act, matches){
    var entries = (await db.ref('hb/pred/entries/' + id).once('value')).val() || {}, crowd = crowdOf(entries), res = {};
    Object.keys(entries).forEach(function(u){ var r = scoreEntry(entries[u], act, crowd); res[u] = {total:r.total, hit:r.hit, parts:r.parts}; });
    await db.ref('hb/pred/results/' + id).set(Object.keys(res).length ? res : null);
    await db.ref('hb/pred/matches/' + id).update({crowd:crowd, scored:firebase.database.ServerValue.TIMESTAMP});
    await totals(matches);
  }
  function fillForm(cd, pfx, v){
    cd.querySelector('#' + pfx + 'end').value = v.end || '';
    [['res', 'result'], ['cap', 'capture']].forEach(function(k){
      var inp = cd.querySelector('#' + pfx + k[0]); inp.value = v[k[1]] || '';
      [].forEach.call(cd.querySelectorAll('.pr-tile[data-for="' + pfx + k[0] + '"]'), function(t){ t.classList.toggle('on', t.dataset.val === inp.value); });
    });
    refreshEnd(cd, pfx, v.result);
    cd.querySelector('#' + pfx + 'mv').value = v.moves || '';
    var hid = cd.querySelector('#' + pfx + 'op'), box = hid.closest('.pr-op'), sel = box.querySelector('.pr-opsel'), q = box.querySelector('.pr-opq');
    hid.value = v.opening || ''; sel.querySelector('span').textContent = opName(v.opening); sel.hidden = !v.opening; q.hidden = !!v.opening;
  }
  function msg(el, t, c){ if(el){ el.textContent = t; el.className = 'pr-msg ' + (c || ''); } }

  function wire(matches){
    var add = $('sAdd');
    if(add) add.onclick = async function(){
      var t = $('sTitle').value.trim(), w = $('sW').value.trim(), b = $('sB').value.trim(), s = $('sStart').value, ev = $('sEvent').value.trim(), rl = $('sRound').value.trim(), out = $('sMsg');
      if(!t || !w || !b || !s){ msg(out, 'Fill in the title, both players and the start time.', 'bad'); return; }
      var start = new Date(s).getTime(); if(!isFinite(start)){ msg(out, 'That start time is not valid.', 'bad'); return; }
      var m = {title:t, white:w, black:b, start:start, status:'open', by:ME.username, ts:firebase.database.ServerValue.TIMESTAMP};
      if(ev) m.event = ev;
      if(rl){ var pl = parseLink(rl); if(pl.round) m.round = pl.round; else if(pl.tour) m.tour = pl.tour; else { msg(out, 'That broadcast link does not look right. Paste the link of the round from lichess.org/broadcast, or leave it empty.', 'bad'); return; } }
      try{ await db.ref('hb/pred/matches').push().set(m); await render(); }catch(e){ msg(out, 'Could not save. Are the new Firebase rules published?', 'bad'); }
    };
    root.querySelectorAll('.pr-card').forEach(function(cd){
      wireForm(cd);
      var id = cd.dataset.id, m = matches[id];
      var sv = cd.querySelector('.prSave');
      if(sv) sv.onclick = async function(){
        var out = cd.querySelector('.pr-msg'), v = read('p_' + id, cd), bad = complete(v);
        if(bad){ msg(out, bad, 'bad'); return; }
        if(waitingOn(id, m, matches)){ msg(out, 'Predictions for this match are not open yet.', 'bad'); return; }
        if(now() >= m.start){ msg(out, 'This match has started, so predictions are closed.', 'bad'); return; }
        v.ts = firebase.database.ServerValue.TIMESTAMP;
        sv.disabled = true;
        try{ await db.ref('hb/pred/entries/' + id + '/' + ME.username).set(v); try{ await db.ref('hb/achievements/' + ME.username + '/c/pm/' + id).set(1); if(window.pawniacAchCheck) window.pawniacAchCheck(); }catch(e2){} msg(out, 'Saved. You can change it until the game starts.', 'ok'); sv.textContent = 'Update my prediction'; }
        catch(e){ msg(out, 'Could not save. The match may have just started.', 'bad'); }
        sv.disabled = false;
      };
      var lk = cd.querySelector('.prLinkSave');
      if(lk) lk.onclick = async function(){
        var out = cd.querySelector('.pr-res .pr-msg'), pl = parseLink(cd.querySelector('.prLink').value);
        if(!pl.round && !pl.tour){ msg(out, 'That broadcast link does not look right. Paste the link of the round from lichess.org/broadcast.', 'bad'); return; }
        try{
          await db.ref('hb/pred/matches/' + id).update({round:pl.round || null, tour:pl.tour || null});
          m.round = pl.round || null; m.tour = pl.tour || null; msg(out, 'Broadcast link saved. Now press Fill in from the broadcast.', 'ok');
        }catch(e){ msg(out, 'Could not save the link (' + (e && (e.code || e.message) || 'error') + ').', 'bad'); }
      };
      var imp = cd.querySelector('.prImp');
      if(imp) imp.onclick = async function(){
        var out = cd.querySelector('.pr-res .pr-msg');
        if(!m.round && !m.tour){ msg(out, 'Paste the broadcast link above and press Save link first.', 'bad'); return; }
        msg(out, 'Fetching the game...'); imp.disabled = true;
        try{
          var round = m.round;
          if(!round){   // only the tournament is known: take the round that starts closest to this match
            var tr = await fetch('https://lichess.org/api/broadcast/' + m.tour); if(!tr.ok) throw new Error('Lichess answered ' + tr.status + ' for the tournament');
            var rounds = ((await tr.json()).rounds || []).filter(function(x){ return x.id; }); if(!rounds.length) throw new Error('The tournament has no rounds yet');
            rounds.sort(function(x, y){ return Math.abs((x.startsAt || 0) - m.start) - Math.abs((y.startsAt || 0) - m.start); }); round = rounds[0].id;
          }
          var r = await fetch('https://lichess.org/api/broadcast/round/' + round + '.pgn'); if(!r.ok) throw new Error('Lichess answered ' + r.status + (r.status === 404 ? ' (round not found, check the link)' : ''));
          var d = deriveFromPgn(await r.text(), m, window.Chess);
          if(!d.ok){ msg(out, d.why, 'bad'); imp.disabled = false; return; }
          fillForm(cd, 'r_' + id, d.data);
          msg(out, 'Filled in from ' + d.names.white + ' vs ' + d.names.black + '. Check it, then press Save.' + (d.noCapture ? ' No piece was captured, so I put pawn. Change it if needed.' : ''), 'ok');
        }catch(e){ msg(out, 'Could not read the broadcast: ' + (e && e.message ? e.message : 'no connection') + '. Fill the result in by hand.', 'bad'); }
        imp.disabled = false;
      };
      var fin = cd.querySelector('.prFin');
      if(fin) fin.onclick = async function(){
        var out = cd.querySelector('.pr-res .pr-msg'), v = read('r_' + id, cd), bad = complete(v);
        if(bad){ msg(out, bad, 'bad'); return; }
        fin.disabled = true; msg(out, 'Saving and scoring...');
        try{
          await db.ref('hb/pred/matches/' + id).update(Object.assign({status:'done'}, v));
          matches[id] = Object.assign({}, matches[id], v, {status:'done'});
          await scoreMatch(id, v, matches); await render();
        }catch(e){ msg(out, 'Could not save and score. Are the latest Firebase rules published?', 'bad'); fin.disabled = false; }
      };
      var re = cd.querySelector('.prRe');
      if(re) re.onclick = async function(){
        var out = cd.querySelector('.pr-res .pr-msg'); msg(out, 'Scoring...');
        try{ await scoreMatch(id, m, matches); await render(); }catch(e){ msg(out, 'Could not score.', 'bad'); }
      };
      var del = cd.querySelector('.prDel');
      if(del) del.onclick = async function(){
        if(!confirm('Delete this match and every prediction for it?')) return;
        var out = cd.querySelector('.pr-res .pr-msg'); del.disabled = true; msg(out, 'Deleting...');
        try{ await db.ref('hb/pred/matches/' + id).remove(); }
        catch(e){ msg(out, 'Could not delete (' + (e && (e.code || e.message) || 'error') + '). The Firebase rules must let staff remove hb/pred/matches.', 'bad'); del.disabled = false; return; }
        delete matches[id];
        // the match is gone for everyone; clearing its predictions is a tidy-up that must not block the delete
        try{ await db.ref('hb/pred/entries/' + id).remove(); }catch(e){}
        try{ await db.ref('hb/pred/results/' + id).remove(); }catch(e){}
        try{ await totals(matches); }catch(e){}
        await render();
      };
    });
  }

  // ---------- nav link (inside the Play menu), screen, route ----------
  var nav = $('navbar');
  var link = document.createElement('a'); link.setAttribute('data-nav', 'predict'); link.textContent = 'Predict';
  var playA = nav.querySelector('[data-nav="play"]'), grp = playA && playA.parentNode, panel = grp && grp.querySelector && grp.querySelector('.nd-panel');
  if(panel){ panel.appendChild(link); if(grp._kids) grp._kids.push(link); }
  else { var dn = nav.querySelector('[data-nav="donate"]'); if(dn) nav.insertBefore(link, dn); else nav.appendChild(link); }

  window.renderPredict = async function(){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen('predict');
    try{ PW.replace('#/predict'); }catch(e){}
    await render();
    window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    scr.style.display = (n === 'predict') ? 'block' : 'none';
    if(n === 'predict') nav.querySelectorAll('[data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === 'predict'); });
  };
  function open(){
    var s = $('screen-game');
    if(loggedIn() && s && s.style.display === 'block' && typeof gameState !== 'undefined' && gameState && gameState.status === 'active' && !confirm('Your clock keeps running while you are away. Leave the game?')) return;
    window.renderPredict();
  }
  link.onclick = open;
  var RT = /^#\/predict\/?$/i;
  window.addEventListener('hashchange', function(){ if(RT.test(PW.hash()) && scr.style.display !== 'block') open(); });
  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{ var gs = $('screen-game'); if(RT.test(h) && !(gs && gs.style.display === 'block')) window.renderPredict(); }catch(e){ console.error(e); }
    return r;
  };
})();
