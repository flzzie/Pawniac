// Look back at a live game: click any move in the move list (or use the arrows under the board's side panel,
// or the left and right arrow keys) to see that position. The real game keeps going; "Live" jumps back.
// The board cannot be played on while an older position is shown. Nothing is saved.
(function(){
  'use strict';
  var gscr = document.getElementById('screen-game'); if(!gscr) return;
  // the screen being looked at: the game, or the live game someone is watching (#/watch/CODE)
  function wscr(){ var w = document.getElementById('screen-watch'); return (w && w.style.display !== 'none' && window.pawniacWatch && window.pawniacWatch.game()) ? w : null; }
  function A(){ return wscr() || gscr; }
  var view = null, viewCode = null, lastN = -1, busy = false, cache = {key:'', fens:[], moves:[]};

  var st = document.createElement('style');
  st.textContent = '#screen-game .board.mv-view,#screen-watch .board.mv-view{pointer-events:none}#screen-game .board.mv-view .sq.last{box-shadow:none}' +
    '@media(min-width:900px){#screen-game .board-wrap,#screen-watch .board-wrap{align-items:stretch}#screen-game .panel,#screen-watch .panel{display:flex;flex-direction:column}#screen-game .panel>*,#screen-watch .panel>*{flex:none}' +
    '#screen-game .panel>.movelog-wrap,#screen-watch .panel>.movelog-wrap{flex:1 1 190px;min-height:120px;max-height:none}#screen-game .panel>.movelog-wrap.empty,#screen-watch .panel>.movelog-wrap.empty{flex:none;min-height:0}#screen-game .panel>.movelog-wrap:not(.empty),#screen-watch .panel>.movelog-wrap:not(.empty){border:1px solid color-mix(in srgb,var(--ink) 20%,transparent);border-radius:12px;padding:6px 8px;margin-top:12px}}' +
    '.panel .movelog-wrap{max-height:min(300px,36vh);overflow-x:hidden;padding-right:4px}.movelog-wrap{scrollbar-width:thin;scrollbar-color:#6b665a transparent}.movelog-wrap::-webkit-scrollbar{width:8px}.movelog-wrap::-webkit-scrollbar-track{background:transparent}' +
    '.movelog-wrap::-webkit-scrollbar-thumb{background:#6b665a;border-radius:8px}.movelog-wrap::-webkit-scrollbar-thumb:hover{background:#8a8474}' +
    '.movelog-wrap .move-row{border-radius:6px;padding:1px 0}.movelog-wrap [data-ply]{cursor:pointer;border-radius:5px;padding:4px 8px;margin:0}.movelog-wrap [data-ply]:hover{background:rgba(127,127,127,.18)}' +
    '.movelog-wrap .current{font-weight:700}.movelog-wrap [data-ply].mv-sel{background:var(--accent);color:#fff}.movelog-wrap [data-ply].mv-sel *{color:#fff}' +
    '.mv-nav{display:flex;align-items:center;gap:6px;margin-top:14px}.mv-nav button{padding:5px 11px;font-size:14px;min-width:38px}.mv-nav .mv-pos{flex:1;text-align:center;font-size:12.5px;color:var(--muted)}' +
    '.mv-nav .mv-live{background:var(--accent);color:#fff;border:0;border-radius:8px;cursor:pointer;display:none}.mv-nav.away .mv-live{display:inline-block}' +
    '.mv-nav + .movelog-wrap{margin-top:6px}';
  document.head.appendChild(st);

  function gm(){ try{ var w = wscr(); if(w) return window.pawniacWatch.game().g; return gameState; }catch(e){ return null; } }
  function code(){ try{ var w = wscr(); if(w) return 'w:' + window.pawniacWatch.game().id; return currentGameId; }catch(e){ return null; } }
  // every position of the game, rebuilt from its moves (same way the finished-game viewer does it)
  function build(g){
    var key = code() + '|' + (g.moveLog || []).length + '|' + (g.mvSides || '');
    if(cache.key === key) return cache;
    var fens = [], moves = [];
    try{
      var sf = g.startFen || (window.pawniacStartFenOf ? window.pawniacStartFenOf(g) : null), dbl = g.variant === 'double';
      var c = dbl ? new (window.PawniacChessFor('double'))() : (sf ? new Chess(sf) : new Chess());
      fens.push(c.fen());
      (g.moveLog || []).forEach(function(san, i){
        if(moves.length !== fens.length - 1) return;
        var mv;
        if(dbl){
          var sd = (g.mvSides || '').charAt(i) || (c.turn ? c.turn() : 'w');
          if(c.turn() !== sd){ var pp = c.fen().split(' '); pp[1] = sd; pp[3] = '-'; c.load(pp.join(' ')); }
          var f = c.moves({verbose:true}).filter(function(x){ return x.san === san; })[0];
          mv = f ? c.move({from:f.from, to:f.to, promotion:f.promotion}) : null;
        } else mv = c.move(san);
        if(mv){ moves.push(mv); fens.push(c.fen()); }
      });
    }catch(e){ fens = []; moves = []; }
    cache = {key:key, fens:fens, moves:moves};
    return cache;
  }
  function cellsOf(wrap){
    var out = [];
    wrap.querySelectorAll('.move-row').forEach(function(row){
      Array.prototype.forEach.call(row.children, function(ch){
        if(ch.classList.contains('move-num')) return;
        var d = ch.querySelectorAll('.dm-mv');
        if(d.length){ d.forEach(function(x){ out.push(x); }); return; }
        var t = ch.textContent.trim(); if(t && t !== '\u2026') out.push(ch);
      });
    });
    return out;
  }
  function paintBoard(board, fen, last){
    var b = new (window.PawniacChessFor ? window.PawniacChessFor(gm().variant) : Chess)(fen).board(), files = 'abcdefgh';
    board.querySelectorAll('.sq[data-sq]').forEach(function(sq){
      var n = sq.getAttribute('data-sq'), f = files.indexOf(n.charAt(0)), r = 8 - parseInt(n.charAt(1), 10), p = b[r] && b[r][f];
      Array.prototype.slice.call(sq.querySelectorAll('.piece-img, .pc')).forEach(function(x){ x.remove(); });
      Array.prototype.slice.call(sq.children).forEach(function(x){ if(!x.classList.contains('coord')) x.remove(); });
      sq.classList.remove('last', 'from', 'dest', 'capture', 'in-check');
      if(last && (n === last.from || n === last.to)) sq.classList.add('last');
      if(p){ var img = document.createElement('img'); img.className = 'piece-img'; img.src = pieceImgUrl(p.color, p.type); img.alt = ''; img.draggable = false; sq.appendChild(img); }
    });
  }
  function go(k){
    var g = gm(); if(!g) return; var B = build(g), n = B.moves.length;
    var was = view !== null;
    if(k === null || k >= n) view = null; else view = Math.max(0, k);
    if(was && view === null){ try{ if(wscr()) window.pawniacWatch.redraw(); else if(typeof window.drawGame === 'function') window.drawGame(); }catch(e){ console.error(e); } }   // put the live position back on the board
    enhance();
  }
  function enhance(){
    var g = gm(), c = code();
    if(!g || !c){ return; }
    if(viewCode !== c){ viewCode = c; view = null; lastN = -1; }
    var scr = A(), wrap = scr.querySelector('.panel .movelog-wrap:not(.empty)'), board = scr.querySelector('.board');
    if(!wrap || !board) return;
    busy = true;
    try{
      var B = build(g), cells = cellsOf(wrap), n = B.moves.length;
      if(lastN >= 0 && n > lastN) view = null;      // a new move was played: show it, never leave you looking at an old position
      lastN = n;
      if(B.fens.length && cells.length === n){
        if(view !== null && view >= n) view = null;
        cells.forEach(function(el, i){
          el.setAttribute('data-ply', i + 1);
          el.classList.toggle('mv-sel', view !== null && view === i + 1);
        });
        var nav = scr.querySelector('.mv-nav');
        if(!nav){
          nav = document.createElement('div'); nav.className = 'mv-nav';
          nav.innerHTML = '<button class="secondary" data-a="first" title="First position">\u00ab</button><button class="secondary" data-a="prev" title="Back one move">\u2039</button><span class="mv-pos"></span><button class="secondary" data-a="next" title="Forward one move">\u203a</button><button class="secondary" data-a="last" title="Latest position">\u00bb</button><button class="mv-live" data-a="live">Live</button>';
          wrap.parentNode.insertBefore(nav, wrap);
        }
        nav.classList.toggle('away', view !== null);
        nav.querySelector('.mv-pos').textContent = view === null ? (n ? n + ' moves' : '') : 'Move ' + view + ' of ' + n;
        var key = view === null ? '' : view + '|' + B.key;
        if(view !== null){
          if(board.getAttribute('data-mvk') !== key){ paintBoard(board, B.fens[view], view > 0 ? B.moves[view - 1] : null); board.setAttribute('data-mvk', key); }
          board.classList.add('mv-view');
        } else { board.classList.remove('mv-view'); board.removeAttribute('data-mvk'); }
        var cur = view !== null ? wrap.querySelector('.mv-sel') : wrap.querySelector('.current');
        if(cur){ var top = cur.offsetTop - wrap.offsetTop; if(top < wrap.scrollTop || top > wrap.scrollTop + wrap.clientHeight - 30) wrap.scrollTop = Math.max(0, top - wrap.clientHeight / 2); }
        else if(view === null) wrap.scrollTop = wrap.scrollHeight;
      }
    }catch(e){ console.error('review', e); }
    busy = false; mo.takeRecords();
  }
  var mo = new MutationObserver(function(){ if(!busy) enhance(); });
  mo.observe(gscr, {childList:true, subtree:true});
  (function(){ var w = document.getElementById('screen-watch'); if(w) mo.observe(w, {childList:true, subtree:true}); else document.addEventListener('DOMContentLoaded', function(){ var w2 = document.getElementById('screen-watch'); if(w2) mo.observe(w2, {childList:true, subtree:true}); }); })();

  document.addEventListener('click', function(e){
    var t = e.target; if(!t || !t.closest || !t.closest('#screen-game, #screen-watch')) return;
    var b = t.closest('.mv-nav [data-a]'), g = gm();
    if(b && g){
      var n = build(g).moves.length, cur = view === null ? n : view, a = b.getAttribute('data-a');
      go(a === 'first' ? 0 : a === 'prev' ? cur - 1 : a === 'next' ? (cur + 1 >= n ? null : cur + 1) : null);
      return;
    }
    var p = t.closest('.movelog-wrap [data-ply]'); if(p) go(parseInt(p.getAttribute('data-ply'), 10));
  });
  document.addEventListener('keydown', function(e){
    if((!wscr() && gscr.style.display === 'none') || !gm() || e.ctrlKey || e.metaKey || e.altKey) return;
    var el = document.activeElement; if(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    var n = build(gm()).moves.length, cur = view === null ? n : view;
    if(e.key === 'ArrowLeft'){ go(cur - 1); e.preventDefault(); }
    else if(e.key === 'ArrowRight'){ go(cur + 1 >= n ? null : cur + 1); e.preventDefault(); }
    else if(e.key === 'Home'){ go(0); e.preventDefault(); }
    else if(e.key === 'End'){ go(null); e.preventDefault(); }
  });
})();
