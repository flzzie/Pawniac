// Smoother feel: every page change fades in, the "Loading..." state holds the page height (no jump when the data
// arrives), content that replaces a loading state fades in, new pages start at the top, and buttons / links react softly.
// Loaded last so its showScreen wrapper is the outermost one. Respects "reduce motion".
(function(){
  'use strict';
  var BOARD = {game:1, gamepage:1, bot:1, watch:1, waiting:1, puzzle:1};        // pages with a board: opacity only, no movement
  var SOFT = {leaderboard:1, profile:1, achievements:1, reports:1, settings:1, help:1, donate:1, apply:1, terms:1, home:1, predict:1, improve:1, chessillion:1, lobby:1};   // pages whose "Loading..." gets replaced by content

  var st = document.createElement('style');
  st.textContent =
    '@keyframes pnIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
    '@keyframes pnFade{from{opacity:0}to{opacity:1}}' +
    '@keyframes pnPulse{0%,100%{opacity:.45}50%{opacity:1}}' +
    '.pn-in{animation:pnIn .2s ease-out}.pn-fade{animation:pnFade .2s ease-out}.pn-soft{animation:pnFade .16s ease-out}' +
    '.pn-loading{min-height:46vh}.pn-ld{animation:pnPulse 1.3s ease-in-out infinite}' +
    'button,.secondary,.tcbtn,.seat,#navbar a,.nd-panel a,.backlink,input,select,textarea{transition:background-color .15s ease,color .15s ease,border-color .15s ease,box-shadow .15s ease,opacity .15s ease}' +
    'button:not(:disabled):active,.tcbtn:active{filter:brightness(.94)}' +
    '@media (prefers-reduced-motion:reduce){.pn-in,.pn-fade,.pn-soft,.pn-ld{animation:none !important}button,.secondary,.tcbtn,.seat,#navbar a,input,select,textarea{transition:none !important}}';
  document.head.appendChild(st);

  var reduce = false;
  try{ reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){}

  function visible(){
    var out = [], els = document.querySelectorAll('[id^="screen-"]');
    for(var i = 0; i < els.length; i++) if(els[i].style.display === 'block') out.push(els[i]);
    return out;
  }
  function play(el, cls){
    el.classList.remove('pn-in', 'pn-fade', 'pn-soft');
    void el.offsetWidth;                         // restart the animation
    el.classList.add(cls);
    setTimeout(function(){ el.classList.remove(cls); }, 260);
  }

  var lastKey = '', shownAt = 0, back = 0;
  window.addEventListener('popstate', function(){ back = Date.now(); });
  var prevShow = window.showScreen;
  if(typeof prevShow === 'function'){
    window.showScreen = function(n){
      var r = prevShow.apply(this, arguments);
      try{
        var vis = visible(), key = vis.map(function(e){ return e.id; }).join(',');
        if(key !== lastKey){                    // a different page: a repeated call for the same page does nothing
          lastKey = key; shownAt = Date.now();
          if(!reduce) vis.forEach(function(e){ play(e, BOARD[e.id.slice(7)] ? 'pn-fade' : 'pn-in'); });
          if(Date.now() - back > 500) window.scrollTo(0, 0);      // not on back / forward
        }
      }catch(e){ console.error('smooth', e); }
      return r;
    };
  }

  // ---------- loading states and content that replaces them ----------
  function isLoading(el){
    return el.nodeType === 1 && el.classList && el.classList.contains('desc') && /^\s*Loading/i.test(el.textContent || '');
  }
  function watch(screen){
    var name = screen.id.slice(7);
    if(!SOFT[name]) return;
    new MutationObserver(function(list){
      for(var i = 0; i < list.length; i++){
        var added = list[i].addedNodes;
        for(var j = 0; j < added.length; j++){
          var a = added[j];
          if(a.nodeType !== 1) continue;
          var l = isLoading(a) ? a : (a.querySelector ? [].filter.call(a.querySelectorAll('.desc'), isLoading)[0] : null);
          if(l){ l.classList.add('pn-ld'); var c = l.closest('.card'); if(c){ c.classList.add('pn-loading'); setTimeout(function(){ c.classList.remove('pn-loading'); }, 3000); } continue; }
          // real content arriving soon after the page opened: fade it in (later updates, like timers, are left alone)
          if(!reduce && list[i].target === screen && Date.now() - shownAt < 2500 && screen.style.display === 'block') play(a, 'pn-soft');
        }
      }
    }).observe(screen, {childList: true, subtree: true});
  }
  var all = document.querySelectorAll('[id^="screen-"]');
  for(var i = 0; i < all.length; i++) watch(all[i]);
})();
