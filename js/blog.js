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
  var NS = 'http://www.w3.org/2000/svg';
  [].forEach.call(document.querySelectorAll('.puz'), function(f){
    var kind = f.dataset.kind; if(!kind) return;
    var bd = f.querySelector('.bd'), msg = f.querySelector('.msg'), sqs = {};
    var flip = f.dataset.turn === 'b', mine = f.dataset.turn;
    [].forEach.call(bd.querySelectorAll('.sq'), function(i){ sqs[i.dataset.sq] = i; });
    var sol = f.dataset.sol, targets = f.dataset.targets.split(',').filter(Boolean), hl = f.dataset.hl;
    var sel = null, picks = [], done = false, orig = {}, drag = null, skipClick = false;
    Object.keys(sqs).forEach(function(k){ orig[k] = sqs[k].innerHTML; });
    function say(t, c){ msg.textContent = t; msg.className = 'msg' + (c ? ' ' + c : ''); }
    function clear(){ Object.keys(sqs).forEach(function(k){ sqs[k].classList.remove('sel','pick','ok','bad'); }); }
    function paintAnswer(){ hl.split(',').forEach(function(p){ var x = p.split(':'); if(sqs[x[0]]) sqs[x[0]].classList.add(x[1] === 'a' ? 'ha' : 'hg'); }); }
    function colour(k){ var im = sqs[k].querySelector('img'); return im ? im.getAttribute('src').split('/').pop()[0] : ''; }
    function hasPiece(k){ return !!colour(k); }
    function own(k){ return colour(k) === mine; }
    function arrow(a, b){
      var old = bd.querySelector('svg.arr'); if(old) old.remove();
      function c(sq){ var x = 'abcdefgh'.indexOf(sq[0]), y = 8 - +sq[1]; if(flip){ x = 7 - x; y = 7 - y; } return [x + .5, y + .5]; }
      var p = c(a), q = c(b), dx = q[0] - p[0], dy = q[1] - p[1], n = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / n, uy = dy / n;
      var hx = q[0] - ux * .32, hy = q[1] - uy * .32, nx = -uy * .28, ny = ux * .28;
      var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'arr'); svg.setAttribute('viewBox', '0 0 8 8'); svg.setAttribute('aria-hidden', 'true');
      var l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', p[0] + ux * .2); l.setAttribute('y1', p[1] + uy * .2); l.setAttribute('x2', hx); l.setAttribute('y2', hy);
      var g = document.createElementNS(NS, 'polygon');
      g.setAttribute('points', (q[0] - ux * .05) + ',' + (q[1] - uy * .05) + ' ' + (hx + nx) + ',' + (hy + ny) + ' ' + (hx - nx) + ',' + (hy - ny));
      svg.appendChild(l); svg.appendChild(g); bd.appendChild(svg);
    }
    function reset(){
      done = false; sel = null; picks = [];
      Object.keys(sqs).forEach(function(k){ sqs[k].innerHTML = orig[k]; sqs[k].className = sqs[k].className.replace(/\b(sel|pick|ok|bad|from|to|ha|hg|drag)\b/g, '').trim(); });
      var old = bd.querySelector('svg.arr'); if(old) old.remove();
      say(f.dataset.prompt);
    }
    function play(from, to){
      sqs[to].innerHTML = sqs[from].innerHTML; sqs[from].innerHTML = '';
      sqs[from].classList.add('from'); sqs[to].classList.add('to');
    }
    function attempt(from, to){
      clear(); sel = null;
      if(from === to) return;
      if(from + to === sol){
        done = true; play(from, to); paintAnswer(); arrow(from, to);
        say('Yes! That is the move. Open the answer to see why.', 'good');
        var d = f.querySelector('.ansd'); if(d) d.open = true;
      } else { sqs[to].classList.add('bad'); say('Not that one. Look for a move that makes a threat the other side cannot ignore.', 'no'); }
    }
    bd.addEventListener('dragstart', function(e){ e.preventDefault(); });
    bd.addEventListener('selectstart', function(e){ e.preventDefault(); });
    if(kind === 'move'){
      // mark your own pieces as draggable (stops the page scrolling when you touch one)
      Object.keys(sqs).forEach(function(k){ if(own(k)){ sqs[k].classList.add('mine'); } });
      bd.addEventListener('pointerdown', function(ev){
        var s = ev.target.closest('.sq'); if(!s || done || ev.button > 0) return;
        var k = s.dataset.sq; if(!own(k)) return;
        drag = {from:k, x:ev.clientX, y:ev.clientY, moved:false, id:ev.pointerId, ghost:null};
        try{ bd.setPointerCapture(ev.pointerId); }catch(e){}
      });
      bd.addEventListener('pointermove', function(ev){
        if(!drag || ev.pointerId !== drag.id) return;
        if(!drag.moved && Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) < 6) return;
        if(!drag.moved){
          drag.moved = true; clear(); sel = null;
          var im = sqs[drag.from].querySelector('img'), r = sqs[drag.from].getBoundingClientRect();
          var gh = im.cloneNode(); gh.className = 'ghost'; gh.style.width = r.width * 1.05 + 'px'; gh.style.height = r.height * 1.05 + 'px';
          document.body.appendChild(gh); drag.ghost = gh; sqs[drag.from].classList.add('drag'); say('');
        }
        var w = drag.ghost.offsetWidth; drag.ghost.style.left = ev.clientX - w / 2 + 'px'; drag.ghost.style.top = ev.clientY - w / 2 + 'px';
      });
      function end(ev){
        if(!drag || ev.pointerId !== drag.id) return;
        var d = drag; drag = null;
        if(d.ghost) d.ghost.remove();
        sqs[d.from].classList.remove('drag');
        if(!d.moved) return;                       // a plain click: the click handler deals with it
        skipClick = true; setTimeout(function(){ skipClick = false; }, 0);
        var el = document.elementFromPoint(ev.clientX, ev.clientY), t = el && el.closest && el.closest('.sq');
        if(t && bd.contains(t)) attempt(d.from, t.dataset.sq);
      }
      bd.addEventListener('pointerup', end);
      bd.addEventListener('pointercancel', function(ev){ if(drag && drag.ghost) drag.ghost.remove(); if(drag) sqs[drag.from].classList.remove('drag'); drag = null; });
    }
    bd.addEventListener('click', function(ev){
      // after a pointer capture the click lands on the board itself, so find the square under the pointer
      var s = ev.target.closest('.sq');
      if(!s){ var el = document.elementFromPoint(ev.clientX, ev.clientY); s = el && el.closest && el.closest('.sq'); }
      if(!s || done || skipClick) return; var k = s.dataset.sq;
      if(kind === 'move'){
        if(!sel){ if(!own(k)) return; sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.'); return; }
        if(k === sel){ sel = null; clear(); say(f.dataset.prompt); return; }
        if(own(k)){ sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.'); return; }
        attempt(sel, k);
      } else {
        var i = picks.indexOf(k);
        if(i >= 0){ picks.splice(i, 1); s.classList.remove('pick'); } else if(hasPiece(k)){ picks.push(k); s.classList.add('pick'); }
        say(picks.length ? picks.length + ' picked. Press Check when ready.' : f.dataset.prompt);
      }
    });
    var chk = f.querySelector('.chk');
    if(chk) chk.addEventListener('click', function(){
      if(done) return;
      var ok = picks.length === targets.length && targets.every(function(t){ return picks.indexOf(t) >= 0; });
      if(ok){ done = true; clear(); targets.forEach(function(t){ sqs[t].classList.add('ok'); }); say('Right, those are the ones. Open the answer to see why.', 'good');
        var d = f.querySelector('.ansd'); if(d) d.open = true; }
      else { var good = picks.filter(function(p){ return targets.indexOf(p) >= 0; }).length, wrong = picks.length - good, miss = targets.length - good;
        if(!picks.length) say('Click a piece first.', 'no');
        else say((wrong ? wrong + ' of your picks ' + (wrong === 1 ? 'is' : 'are') + ' protected. ' : '') + (miss ? miss + ' loose piece' + (miss === 1 ? ' is' : 's are') + ' still missing. ' : '') + 'Try again.', 'no'); }
    });
    f.querySelector('.rst').addEventListener('click', reset);
    var a = f.querySelector('.ansd summary');
    if(a) a.addEventListener('click', function(){ if(!done && kind === 'squares') targets.forEach(function(t){ sqs[t].classList.add('ok'); }); });
    say(f.dataset.prompt);
  });
})();

// View counter: one +1 per visitor per article per day, kept in the Realtime Database over its REST address (no SDK).
(function(){
  var art = document.querySelector('article[data-slug]'); if(!art) return;
  var slug = art.dataset.slug, url = 'https://anythingchess-46f24-default-rtdb.firebaseio.com/hb/blogViews/' + slug + '.json';
  var box = art.querySelector('.views'), day = new Date().toISOString().slice(0, 10), key = 'pw-bv-' + slug, seen = false;
  try{ seen = localStorage.getItem(key) === day; }catch(e){}
  function show(n){ if(box && typeof n === 'number'){ box.textContent = ' · ' + n.toLocaleString('en-US') + (n === 1 ? ' view' : ' views'); box.hidden = false; } }
  var bot = navigator.webdriver || /[?&]nocount/.test(location.search);
  var req = (seen || bot) ? fetch(url) : fetch(url, {method: 'PUT', body: JSON.stringify({'.sv': {increment: 1}})});
  req.then(function(r){ return r.ok ? r.json() : null; }).then(function(n){
    if(!seen && !bot && typeof n === 'number'){ try{ localStorage.setItem(key, day); }catch(e){} }
    show(n);
  }).catch(function(){});
})();
