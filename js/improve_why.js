// Pawniac Improve: a short, checkable "why" after a wrong answer.
// Only facts the board can prove are shown (checkmate, a free piece, a fork, a capture you allowed). If none applies, only the best move is named.
// window.PawniacWhy.explain(fen, yourUci, bestUci) -> { best, bestWhy, yours, yoursWhy }
(function(){
  'use strict';
  var VAL = {p: 1, n: 3, b: 3, r: 5, q: 9, k: 0}, NAME = {p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king'};
  var FILES = 'abcdefgh';
  function opp(c){ return c === 'w' ? 'b' : 'w'; }
  function sqOf(f, r){ return (f < 0 || f > 7 || r < 1 || r > 8) ? null : FILES[f] + r; }
  function split(u){ return {from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4, 5) || undefined}; }
  function play(ch, u){ var m = split(u); return ch.move({from: m.from, to: m.to, promotion: m.promotion || 'q'}); }
  // squares a piece attacks (ignores pins; used only to describe what a piece attacks)
  function attacks(ch, sq){
    var p = ch.get(sq); if(!p) return []; var f = FILES.indexOf(sq[0]), r = +sq[1], out = [], i, d, x, y, s;
    function ray(dx, dy){ x = f + dx; y = r + dy; while((s = sqOf(x, y))){ out.push(s); if(ch.get(s)) break; x += dx; y += dy; } }
    if(p.type === 'n') [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].forEach(function(d){ s = sqOf(f + d[0], r + d[1]); if(s) out.push(s); });
    else if(p.type === 'k') for(x = -1; x <= 1; x++) for(y = -1; y <= 1; y++){ if(x || y){ s = sqOf(f + x, r + y); if(s) out.push(s); } }
    else if(p.type === 'p'){ var dy = p.color === 'w' ? 1 : -1; [-1, 1].forEach(function(dx){ s = sqOf(f + dx, r + dy); if(s) out.push(s); }); }
    else {
      if(p.type !== 'b') [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){ ray(d[0], d[1]); });
      if(p.type !== 'r') [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(d){ ray(d[0], d[1]); });
    }
    return out;
  }
  function recapture(ch, sq){ return ch.moves({verbose: true}).some(function(m){ return m.to === sq && m.captured; }); }   // ch: side to move is the one who could take back
  // what does the move `u` (played by whoever is to move in fen) do? facts only
  function describe(fen, u){
    var ch = new Chess(fen), me = ch.turn(), mv = play(ch, u); if(!mv) return null;
    var f = {san: mv.san, mate: ch.in_checkmate(), check: ch.in_check() && !ch.in_checkmate(), promo: !!mv.promotion, why: ''};
    if(f.mate){ f.why = 'checkmate'; return f; }
    if(mv.captured){
      var cv = VAL[mv.captured], mvv = VAL[mv.piece];
      if(!recapture(ch, mv.to)) f.why = 'wins a free ' + NAME[mv.captured];
      else if(cv > mvv) f.why = 'wins a ' + NAME[mv.captured] + ' with a ' + NAME[mv.piece];
    }
    if(!f.why){   // fork: the moved piece attacks two or more things worth attacking, and cannot simply be taken
      var targets = [], takers = ch.moves({verbose: true}).filter(function(m){ return m.to === mv.to && m.captured; });
      var safe = !takers.length || (takers.every(function(m){ return VAL[m.piece] > VAL[mv.piece]; }) && true);
      if(safe && mv.piece !== 'k'){
        attacks(ch, mv.to).forEach(function(s){
          var t = ch.get(s); if(!t || t.color === me || t.type === 'p') return;   // pawn forks are too minor to mention
          if(t.type === 'k'){ targets.push('king'); return; }
          var defended = attacks2(ch, s, opp(me));
          if(VAL[t.type] > VAL[mv.piece] || !defended) targets.push(NAME[t.type]);
        });
        if(targets.length >= 2){
          f.why = 'attacks the ' + targets[0] + ' and the ' + targets[1] + ' at once';
        }
      }
    }
    if(!f.why && f.check) f.why = 'gives check';
    if(!f.why && f.promo) f.why = 'promotes a pawn';
    return f;
  }
  function attacks2(ch, sq, byColor){   // is sq attacked by any piece of byColor (so: defended by it)?
    for(var f = 0; f < 8; f++) for(var r = 1; r <= 8; r++){ var s = FILES[f] + r, p = ch.get(s); if(p && p.color === byColor && s !== sq && attacks(ch, s).indexOf(sq) > -1) return true; }
    return false;
  }
  // a capture the opponent gets after `u` that is a real gain, or a mate in one
  function punish(fen, u, bestU){
    var ch = new Chess(fen), me = ch.turn(); if(!play(ch, u)) return null;
    var reps = ch.moves({verbose: true}), found = null;
    for(var i = 0; i < reps.length; i++){   // mate in one
      var c2 = new Chess(ch.fen()); c2.move(reps[i]); if(c2.in_checkmate()) return {san: reps[i].san, mate: true};
    }
    var after = null;
    if(bestU){ try{ var cb = new Chess(fen); if(play(cb, bestU)) after = cb.moves({verbose: true}); }catch(e){} }
    reps.forEach(function(m){
      if(!m.captured || m.captured === 'k') return;
      var c2 = new Chess(ch.fen()); c2.move(m);
      var free = !recapture(c2, m.to), gain = free ? VAL[m.captured] : VAL[m.captured] - VAL[m.piece];
      if(gain < 2) return;
      if(after && after.some(function(a){ return a.to === m.to && a.captured === m.captured && a.piece === m.piece; })) return;   // they could do that anyway
      if(!found || gain > found.gain) found = {san: m.san, piece: m.captured, free: free, gain: gain};
    });
    return found;
  }
  function explain(fen, yourU, bestU){
    var out = {best: '', bestWhy: '', yours: '', yoursWhy: ''};
    try{
      var b = describe(fen, bestU); if(!b) return null;
      out.best = b.san; out.bestWhy = b.why;
      var y = describe(fen, yourU); if(y) out.yours = y.san;
      var pu = y ? punish(fen, yourU, bestU) : null, side = new Chess(fen).turn() === 'w' ? 'Black' : 'White';
      if(pu && pu.mate) out.yoursWhy = 'After ' + y.san + ', ' + side + ' plays ' + pu.san + ', checkmate.';
      else if(pu) out.yoursWhy = 'After ' + y.san + ', ' + side + ' can take your ' + NAME[pu.piece] + ' with ' + pu.san + (pu.free ? ' and you cannot take it back.' : '.');
    }catch(e){ console.error('why', e); return null; }
    return out;
  }
  window.PawniacWhy = {explain: explain, describe: describe};
  if(typeof module !== 'undefined') module.exports = window.PawniacWhy;
})();
