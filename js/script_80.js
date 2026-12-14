// Christmas logo (temporary, switches itself off on 7 Jan 2027).
//  - a Santa hat on the header logo
//  - one click on the logo goes to the home page (the lobby when logged in, the public home when logged out)
//  - two quick clicks start a medium snowfall for about 12 seconds
(function(){
  'use strict';
  if(Date.now() >= Date.UTC(2027, 0, 7)) return;
  var logo = document.querySelector('.brand-logo'), brand = document.querySelector('.brand');
  if(!logo || !brand) return;

  // ---------- the hat ----------
  var st = document.createElement('style');
  st.textContent = '.brand{position:relative}.brand-logo{cursor:pointer}.xm-hat{position:absolute;left:7px;top:-12px;width:30px;height:20px;pointer-events:none;overflow:visible}' +
    '.xm-snow{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:99999}';
  document.head.appendChild(st);
  brand.insertAdjacentHTML('afterbegin',
    '<svg class="xm-hat" viewBox="0 0 30 20" aria-hidden="true">' +
    '<path d="M5,13 Q6,5 14,3 Q21,2 24,8 Q26,11 28.5,15 L22,12.5 Q14,10.5 5,13 Z" fill="#d62828" stroke="#141210" stroke-width=".8" stroke-linejoin="round"/>' +
    '<path d="M6.5,9 Q8,5 14,3.4 Q17,3 19,3.6 Q13,5 9.5,10 Z" fill="#ee5a5a"/>' +
    '<rect x="2.6" y="11" width="20" height="5" rx="2.5" fill="#fafafa" stroke="#141210" stroke-width=".8"/>' +
    '<circle cx="28.3" cy="15.5" r="2.8" fill="#fafafa" stroke="#141210" stroke-width=".8"/></svg>');

  // ---------- one click: home, two quick clicks: snow ----------
  // "auth" and "ME" are plain top-level variables of the site (not properties of window), so read them by name
  function loggedIn(){
    try{ if(typeof auth !== 'undefined' && auth.currentUser) return true; }catch(e){}
    try{ if(typeof ME !== 'undefined' && ME) return true; }catch(e){}
    return false;
  }
  function goHome(){
    try{
      if(loggedIn()){
        var play = document.querySelector('#navbar [data-nav="play"]');
        if(play) play.click();                                  // same path as the Play tab (asks before leaving a live game)
        return;                                                 // never show the logged-out home to a logged-in player
      }
      if(window.PawniacHome) window.PawniacHome.show();
    }catch(e){ console.error('logo home failed', e); }
  }
  var last = 0;
  logo.addEventListener('click', function(e){
    e.preventDefault();
    var now = Date.now();
    if(last && now - last < 450){ last = 0; snow(); return; }   // second quick click: snow, no second trip home
    last = now;
    goHome();
  });

  // ---------- snow ----------
  var cv = null, ctx = null, flakes = [], until = 0, raf = 0, prev = 0, W = 0, H = 0;
  var COUNT = 80, SECONDS = 12;
  function size(){ W = cv.width = window.innerWidth; H = cv.height = window.innerHeight; }
  function flake(top){
    return {x:Math.random() * W, y:top ? -10 : Math.random() * H, r:1.5 + Math.random() * 2.5, v:35 + Math.random() * 50, ph:Math.random() * 6.28, sw:8 + Math.random() * 14};
  }
  function snow(){
    try{ if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return; }catch(e){}
    until = Date.now() + SECONDS * 1000;
    if(cv) return;                                              // already snowing: just keep it going longer
    cv = document.createElement('canvas'); cv.className = 'xm-snow';
    document.body.appendChild(cv); ctx = cv.getContext('2d'); size();
    window.addEventListener('resize', size);
    flakes = []; for(var i = 0; i < COUNT; i++) flakes.push(flake(false));
    prev = performance.now(); raf = requestAnimationFrame(tick);
  }
  function tick(t){
    var dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    ctx.clearRect(0, 0, W, H);
    var on = Date.now() < until;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = 'rgba(110,150,195,.55)'; ctx.lineWidth = 1;
    for(var i = flakes.length - 1; i >= 0; i--){
      var f = flakes[i];
      f.y += f.v * dt; f.ph += dt; var x = f.x + Math.sin(f.ph) * f.sw;
      if(f.y > H + 10){ if(on) flakes[i] = flake(true); else { flakes.splice(i, 1); continue; } }
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.2832); ctx.fill(); ctx.stroke();
    }
    if(!flakes.length){ cv.remove(); cv = null; window.removeEventListener('resize', size); return; }
    raf = requestAnimationFrame(tick);
  }
})();
