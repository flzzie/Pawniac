// theme button for the blog pages (the app uses the same key)
(function(){
  var b = document.getElementById('themeToggle'); if(!b) return;
  b.onclick = function(){
    var root = document.documentElement, next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try{ localStorage.setItem('pawniac-theme', next); }catch(e){}
  };
})();

// dropdown menu (same behaviour as the app's top menu)
(function(){
  var gs = [].slice.call(document.querySelectorAll('.nd')); if(!gs.length) return;
  var fine = window.matchMedia && matchMedia('(hover:hover)').matches;
  function shutAll(except){ gs.forEach(function(g){ if(g !== except) g.classList.remove('open','on'); }); }
  gs.forEach(function(g){
    var panel = g.querySelector('.nd-panel'), t;
    function open(){ clearTimeout(t); shutAll(g); var r = g.getBoundingClientRect();
      panel.style.top = (r.bottom + 2) + 'px'; panel.style.left = Math.max(6, Math.min(r.left, innerWidth - 196)) + 'px'; g.classList.add('open','on'); }
    function shut(){ g.classList.remove('open','on'); }
    if(fine){ g.addEventListener('mouseenter', open); g.addEventListener('mouseleave', function(){ t = setTimeout(shut, 180); }); }
    function tog(e){ e.stopPropagation(); (!fine && g.classList.contains('open')) ? shut() : open(); }
    g.querySelector('.nd-caret').addEventListener('click', tog);
    var top = g.firstElementChild;
    if(top.getAttribute('role') === 'button'){
      top.addEventListener('click', tog);
      top.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); top.click(); } else if(e.key === 'Escape') shut(); });
    }
  });
  document.addEventListener('click', function(e){ if(!e.target.closest('.nd')) shutAll(); });
  window.addEventListener('scroll', function(){ shutAll(); }, {passive:true});
})();

// interactive puzzles
(function(){
  [].forEach.call(document.querySelectorAll('.puz'), function(f){
    var kind = f.dataset.kind; if(!kind) return;
    var bd = f.querySelector('.bd'), msg = f.querySelector('.msg'), sqs = {};
    [].forEach.call(bd.children, function(i){ sqs[i.dataset.sq] = i; });
    var sol = f.dataset.sol, targets = f.dataset.targets.split(',').filter(Boolean), hl = f.dataset.hl;
    var sel = null, picks = [], done = false, orig = {};
    Object.keys(sqs).forEach(function(k){ orig[k] = sqs[k].innerHTML; });
    function say(t, c){ msg.textContent = t; msg.className = 'msg' + (c ? ' ' + c : ''); }
    function clear(){ Object.keys(sqs).forEach(function(k){ sqs[k].classList.remove('sel','pick','ok','bad'); }); }
    function paintAnswer(){
      hl.split(',').forEach(function(p){ var x = p.split(':'); if(sqs[x[0]]) sqs[x[0]].classList.add(x[1] === 'a' ? 'ha' : 'hg'); });
    }
    function hasPiece(k){ return !!sqs[k].querySelector('img'); }
    function reset(){
      done = false; sel = null; picks = [];
      Object.keys(sqs).forEach(function(k){ sqs[k].innerHTML = orig[k]; sqs[k].className = sqs[k].className.replace(/\b(sel|pick|ok|bad|from|to|ha|hg)\b/g, '').trim(); });
      var ar = bd.querySelector('.arr'); if(ar) ar.remove();
      say(f.dataset.prompt);
    }
    function play(from, to){
      sqs[to].innerHTML = sqs[from].innerHTML; sqs[from].innerHTML = '';
      sqs[from].classList.add('from'); sqs[to].classList.add('to');
    }
    bd.addEventListener('click', function(ev){
      var s = ev.target.closest('.sq'); if(!s || done) return; var k = s.dataset.sq;
      if(kind === 'move'){
        if(sup){ sup = false; return; }
        if(!sel){ if(!hasPiece(k)) return; sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.'); return; }
        if(k === sel){ sel = null; clear(); say(f.dataset.prompt); return; }
        if(own(k) === own(sel) && hasPiece(k)){ sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.'); return; }
        attempt(sel, k);
      } else {
        var i = picks.indexOf(k);
        if(i >= 0){ picks.splice(i, 1); s.classList.remove('pick'); } else if(hasPiece(k)){ picks.push(k); s.classList.add('pick'); }
        say(picks.length ? picks.length + ' picked. Press Check when ready.' : f.dataset.prompt);
      }
    });
    var sup = false;
    function own(k){ var im = sqs[k].querySelector('img'); return im ? im.src.split('/').pop()[0] : ''; }
    function arrow(a, b){
      var xy = function(q){ var fl = f.dataset.turn === 'b', fi = 'abcdefgh'.indexOf(q[0]), r = +q[1] - 1; return [(fl ? 7 - fi : fi) + .5, (fl ? r : 7 - r) + .5]; };
      var p = xy(a), t = xy(b), dd = Math.hypot(t[0] - p[0], t[1] - p[1]); t = [t[0] - (t[0] - p[0]) / dd * .5, t[1] - (t[1] - p[1]) / dd * .5]; var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 8 8'); svg.setAttribute('class', 'arr');
      svg.innerHTML = '<defs><marker id="ahp" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="#d9822b"/></marker></defs>' +
        '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + t[0] + '" y2="' + t[1] + '" stroke="#d9822b" stroke-width=".2" stroke-linecap="round" marker-end="url(#ahp)" opacity=".92"/>';
      bd.appendChild(svg);
    }
    function attempt(from, to){
      var s = sqs[to];
      if(from + to === sol){
        done = true; sel = null; clear(); play(from, to); paintAnswer(); arrow(from, to);
        say('Yes! That is the move. Open the answer to see why.', 'good');
        var d = f.querySelector('.ansd'); if(d) d.open = true;
      } else { sel = null; clear(); s.classList.add('bad'); say('Not that one. Look for a move that makes a threat the other side cannot ignore.', 'no'); }
    }
    // drag and drop (pointer events: mouse, pen and touch)
    if(kind === 'move') bd.addEventListener('pointerdown', function(ev){
      var s = ev.target.closest('.sq'); if(!s || done || ev.button > 0 || !hasPiece(s.dataset.sq)) return;
      ev.preventDefault(); var from = s.dataset.sq, img = s.querySelector('img'), g = null, moved = false, sx = ev.clientX, sy = ev.clientY;
      function mv(e){
        if(!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) < 6) return;
        if(!moved){ moved = true; g = img.cloneNode(); g.className = 'drag'; document.body.appendChild(g); s.classList.add('dim'); sel = from; clear(); s.classList.add('sel'); }
        g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; e.preventDefault();
      }
      function up(e){
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
        if(!moved) return;
        g.remove(); s.classList.remove('dim'); sup = true; setTimeout(function(){ sup = false; }, 0);
        var t = document.elementFromPoint(e.clientX, e.clientY), q = t && t.closest && t.closest('.sq');
        if(q && bd.contains(q) && q.dataset.sq !== from) attempt(from, q.dataset.sq); else { sel = null; clear(); say(f.dataset.prompt); }
      }
      document.addEventListener('pointermove', mv, {passive:false}); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
    var chk = f.querySelector('.chk');
    if(chk) chk.addEventListener('click', function(){
      if(done) return;
      var ok = picks.length === targets.length && targets.every(function(t){ return picks.indexOf(t) >= 0; });
      if(ok){ done = true; clear(); targets.forEach(function(t){ sqs[t].classList.add('ok'); }); say('Right: those are all of them. Open the answer to see why.', 'good');
        var d = f.querySelector('.ansd'); if(d) d.open = true; }
      else { var good = picks.filter(function(p){ return targets.indexOf(p) >= 0; }).length;
        say(picks.length ? (good + ' of your ' + picks.length + ' picks are loose; ' + (picks.length === good ? 'there are more to find' : 'one or more has a defender') + '. Try again.') : 'Click a piece first.', 'no'); }
    });
    f.querySelector('.rst').addEventListener('click', reset);
    var a = f.querySelector('.ansd summary');
    if(a) a.addEventListener('click', function(){ if(!done && kind === 'squares') targets.forEach(function(t){ sqs[t].classList.add('ok'); }); });
  });
})();
