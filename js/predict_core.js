// Predict: the rules that do not touch the page (scoring, reading a Lichess broadcast game, season totals).
// Used by the site (js/script_74.js) and by the automatic scorer (tools/predict_auto.js), so both always agree.
(function(root){
  function make(OPS){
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
  function evKey(m){ return String(m.event || m.title || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'other'; }

    function scoreAll(entries, act){
      var crowd = crowdOf(entries), res = {};
      Object.keys(entries).forEach(function(u){ var r = scoreEntry(entries[u], act, crowd); res[u] = {total:r.total, hit:r.hit, parts:r.parts}; });
      return {crowd:crowd, res:res};
    }
    // allResults = hb/pred/results (match id -> user -> score), matches = hb/pred/matches; returns the hb/predScore rows
    function computeTotals(allResults, matches){
      var tot = {};
      Object.keys(allResults).forEach(function(mid){
        var m = matches[mid]; if(!m) return; var ek = evKey(m);
        Object.keys(allResults[mid]).forEach(function(u){
          var r = allResults[mid][u], t = tot[u] = tot[u] || {points:0, n:0, hit:0, ev:{}};
          t.points += r.total || 0; t.n++; t.hit += r.hit || 0;
          var e = t.ev[ek] = t.ev[ek] || {points:0, n:0}; e.points += r.total || 0; e.n++;
        });
      });
      return tot;
    }
    return {BASE:BASE, BONUS:BONUS, MIN_CROWD:MIN_CROWD, famOf:famOf, rk:rk, crowdOf:crowdOf, bonusFor:bonusFor, scoreEntry:scoreEntry, parseLink:parseLink,
      deriveFromPgn:deriveFromPgn, evKey:evKey, scoreAll:scoreAll, computeTotals:computeTotals};
  }
  if(typeof module !== 'undefined' && module.exports) module.exports = make; else root.PawniacPredictCore = make;
})(this);
