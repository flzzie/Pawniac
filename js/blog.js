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
      say(f.dataset.prompt);
    }
    function play(from, to){
      sqs[to].innerHTML = sqs[from].innerHTML; sqs[from].innerHTML = '';
      sqs[from].classList.add('from'); sqs[to].classList.add('to');
    }
    bd.addEventListener('click', function(ev){
      var s = ev.target.closest('.sq'); if(!s || done) return; var k = s.dataset.sq;
      if(kind === 'move'){
        if(!sel){ if(!hasPiece(k)) return; sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.'); return; }
        if(k === sel){ sel = null; clear(); say(f.dataset.prompt); return; }
        if(sel + k === sol){
          done = true; clear(); play(sel, k); paintAnswer();
          say('Yes! That is the move. Open the answer to see why.', 'good');
          var d = f.querySelector('.ansd'); if(d) d.open = true;
        } else if(hasPiece(k) && sqs[k].querySelector('img').src.split('/').pop()[0] === sqs[sel].querySelector('img').src.split('/').pop()[0]){
          sel = k; clear(); s.classList.add('sel'); say('Now click the square it goes to.');
        } else { clear(); s.classList.add('bad'); say('Not that one. Look for a move that makes a threat the other side cannot ignore.', 'no'); sel = null; }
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
      if(ok){ done = true; clear(); targets.forEach(function(t){ sqs[t].classList.add('ok'); }); say('Right: both are loose. Open the answer to see why.', 'good');
        var d = f.querySelector('.ansd'); if(d) d.open = true; }
      else { var good = picks.filter(function(p){ return targets.indexOf(p) >= 0; }).length;
        say(picks.length ? (good + ' of your ' + picks.length + ' picks are loose, and ' + (targets.length - good) + ' still missing. Try again.') : 'Click a piece first.', 'no'); }
    });
    f.querySelector('.rst').addEventListener('click', reset);
    var a = f.querySelector('.ansd summary');
    if(a) a.addEventListener('click', function(){ if(!done && kind === 'squares') targets.forEach(function(t){ sqs[t].classList.add('ok'); }); });
  });
})();
