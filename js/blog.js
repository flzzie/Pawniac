// theme button for the blog pages (the app uses the same key)
(function(){
  var b = document.getElementById('themeToggle'); if(!b) return;
  b.onclick = function(){
    var root = document.documentElement, next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try{ localStorage.setItem('pawniac-theme', next); }catch(e){}
  };
})();

// playable puzzles: data-sol="e5c6" (tap the piece, then the square) or data-pick="c4,g4" (tap the pieces)
(function(){
  document.querySelectorAll('.puz[data-sol],.puz[data-pick]').forEach(function(f){
    var bd = f.querySelector('.bd'), res = f.querySelector('.res'), sol = f.dataset.sol, pick = f.dataset.pick ? f.dataset.pick.split(',') : null;
    var turn = f.dataset.turn, sel = null, found = [], done = false;
    bd.classList.add('live');
    function say(t, c){ res.textContent = t; res.className = 'res ' + (c || ''); }
    function sq(n){ return bd.querySelector('[data-sq="' + n + '"]'); }
    function own(el){ var p = el && el.dataset.p; return !!p && (turn === 'w' ? p === p.toUpperCase() : p === p.toLowerCase()); }
    function clear(){ if(sel){ sel.classList.remove('sel'); sel = null; } }
    function finish(msg){
      done = true; clear(); say(msg, 'ok');
      var d = f.querySelectorAll('details.dt'); if(d.length) d[d.length - 1].open = true;
    }
    function flash(el){ el.classList.add('bad'); setTimeout(function(){ el.classList.remove('bad'); }, 600); }
    bd.addEventListener('click', function(e){
      var el = e.target.closest('.sq'); if(!el || done) return;
      if(pick){
        if(!el.dataset.p) return;
        var n = el.dataset.sq;
        if(pick.indexOf(n) > -1){
          if(found.indexOf(n) < 0){ found.push(n); el.classList.add('hg'); }
          if(found.length === pick.length) finish('Yes, both of them. Here is why.'); else say(found.length + ' of ' + pick.length + ' found.', 'ok');
        } else { flash(el); say('Not that one. Try again, or open the hint.', 'no'); }
        return;
      }
      if(own(el)){ clear(); sel = el; el.classList.add('sel'); say(''); return; }
      if(!sel) return;
      var mv = sel.dataset.sq + el.dataset.sq;
      if(mv === sol){
        var img = sel.querySelector('img'); el.innerHTML = ''; if(img) el.appendChild(img);
        el.classList.add('hg'); finish('Correct. Here is why it works.');
      } else { flash(el); clear(); say('Not that one. Try another move, or open the hint.', 'no'); }
    });
  });
})();
