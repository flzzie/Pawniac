// pawniac.fun/improve  (Pawniac Improve).
// NOTE: this is a screen in a public static site, so the hiding is for the interface only. Nothing private is stored here.
(function(){
  'use strict';
  var KEY = 'improve';
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  var asVisitor = false;

  var css = '#screen-improve,#improvePublic{--bg:#f4f1ea;--ink:#22201b;--muted:#7a766c;--line:#d9d3c4;--accent:#1f6f5c}' +
    '[data-theme=dark] #screen-improve,[data-theme=dark] #improvePublic{--bg:#1b1a17;--ink:#e8e4d8;--muted:#a39c8c;--line:#3a372f;--accent:#4fb59a}' +
    '#improvePublic{background:var(--bg);color:var(--ink)}' +
    '.imp{max-width:640px;margin:0 auto;padding:8px 0 40px;display:flex;flex-direction:column;gap:16px}' +
    '.imp h2{margin:0}.imp .sub{color:var(--muted);line-height:1.6;margin:0}' +
    '.imp-card{border:1px solid var(--line);border-radius:12px;padding:18px;display:flex;flex-direction:column;gap:10px}' +
    '.imp-pill{align-self:flex-start;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border:1px solid var(--accent);color:var(--accent);border-radius:999px;padding:3px 12px}' +
    '.imp form{display:flex;gap:8px;flex-wrap:wrap}.imp input[type=email],.imp #impMail{flex:1 1 220px;min-width:0}'+
    '.imp .imp-seg{display:inline-flex;gap:4px;padding:4px;border-radius:12px;background:var(--soft);margin:0 0 10px}.imp .imp-seg label{cursor:pointer}.imp .imp-seg input{position:absolute;opacity:0;pointer-events:none}.imp .imp-seg span{display:block;padding:7px 16px;border-radius:9px;font-size:14px;font-weight:600;color:var(--muted)}.imp .imp-seg input:checked+span{background:var(--accent);color:#fff}.imp .imp-seg input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}' +
    '.imp a{color:var(--accent);font-weight:600}.imp #impMsg:empty{display:none}' +
    '.imp-ok{color:var(--accent);font-weight:600}.imp-err{color:#b3261e}' +
    '.imp ul{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px}' +
    '.imp-done{opacity:.6;text-decoration:line-through}' +
    '.imp-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between}';

  css += '.ibd{position:relative;width:100%;max-width:340px;aspect-ratio:1;justify-self:center;border-radius:12px;overflow:hidden;box-shadow:0 24px 50px -18px rgba(0,0,0,.45);border:1px solid var(--line)}' +
  '.ibg8{display:grid;grid-template-columns:repeat(8,1fr);height:100%}.ibg8 i.l{background:#ecdcb8}.ibg8 i.d{background:#b58863}' +
  '.ibd .pc{position:absolute;width:12.5%;height:12.5%;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}' +
  '.ibd .mv{animation:impMv 9s cubic-bezier(.6,0,.3,1) infinite;z-index:2}' +
  '@keyframes impMv{0%,38%{left:75%;top:12.5%}46%,70%{left:75%;top:25%}80%,100%{left:75%;top:12.5%}}' +
  '.ibd .cap{animation:impCap 9s linear infinite}' +
  '@keyframes impCap{0%,44%{opacity:1}47%,72%{opacity:0}78%,100%{opacity:1}}' +
  '.ibd .ibad{position:absolute;left:75%;top:25%;width:12.5%;height:12.5%;background:#d32f2f;opacity:0;animation:impBad 9s linear infinite}' +
  '@keyframes impBad{0%,46%{opacity:0}50%{opacity:.55}68%{opacity:.55}74%,100%{opacity:0}}' +
  '.ibd .ibq{position:absolute;left:80%;top:20%;width:11%;height:11%;border-radius:50%;background:#d32f2f;color:#fff;font-weight:900;font-size:clamp(12px,2.4vw,18px);display:grid;place-items:center;z-index:3;opacity:0;transform:scale(.3);animation:impQ 9s cubic-bezier(.3,1.6,.5,1) infinite;box-shadow:0 2px 6px rgba(0,0,0,.4)}' +
  '@keyframes impQ{0%,47%{opacity:0;transform:scale(.3)}52%,68%{opacity:1;transform:scale(1)}73%,100%{opacity:0;transform:scale(.3)}}' +
  '.ibd .itk{position:absolute;left:62%;top:40%;width:22%;height:11%;background:#fff;border-radius:999px;display:flex;gap:7%;align-items:center;justify-content:center;z-index:3;box-shadow:0 2px 8px rgba(0,0,0,.3);animation:impTk 9s linear infinite}' +
  '.ibd .itk:after{content:"";position:absolute;left:60%;top:-26%;width:16%;height:30%;background:#fff;border-radius:50%}' +
  '.ibd .itk span{width:12%;aspect-ratio:1;border-radius:50%;background:#444;animation:impDot 1.1s ease-in-out infinite}.ibd .itk span:nth-child(2){animation-delay:.18s}.ibd .itk span:nth-child(3){animation-delay:.36s}' +
  '@keyframes impTk{0%,4%{opacity:0}9%,34%{opacity:1}39%,100%{opacity:0}}' +
  '@keyframes impDot{0%,100%{transform:translateY(0);opacity:.4}50%{transform:translateY(-35%);opacity:1}}' +
  '.imp.wide{position:relative}.imp.wide > *{position:relative;z-index:1}.imp.wide > .ibgp{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}' +
  '.ibgp img{position:absolute;opacity:.07;animation:impFloat 24s ease-in-out infinite}' +
  '[data-theme=dark] .ibgp img{opacity:.09;filter:invert(.9)}' +
  '@keyframes impFloat{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-28px) rotate(5deg)}}' +
  '#improvePublic,#screen-improve{background-image:conic-gradient(rgba(0,0,0,.035) 25%,transparent 0 50%,rgba(0,0,0,.035) 0 75%,transparent 0);background-size:84px 84px}' +
  '[data-theme=dark] #improvePublic,[data-theme=dark] #screen-improve{background-image:conic-gradient(rgba(255,255,255,.03) 25%,transparent 0 50%,rgba(255,255,255,.03) 0 75%,transparent 0)}' +
  '@media(prefers-reduced-motion:reduce){.ibd .mv,.ibd .cap,.ibd .ibad,.ibd .ibq,.ibd .itk,.ibd .itk span,.ibgp img{animation:none}.ibd .itk{opacity:1}}' +
  '#improvePublic .imp.wide{min-height:calc(100vh - 48px);justify-content:center;gap:16px}.ih{padding:56px 36px}.ih h2{font-size:clamp(34px,5.6vw,62px)}.imp.wide{position:relative}.imp.wide > *{position:relative;z-index:1}.imp.wide > .ibgp{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}' +
  '.ibgp img{position:absolute;opacity:.07;animation:impFloat 24s ease-in-out infinite}' +
  '[data-theme=dark] .ibgp img{opacity:.09;filter:invert(.9)}' +
  '@keyframes impFloat{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-28px) rotate(5deg)}}' +
  '#improvePublic,#screen-improve{background-image:conic-gradient(rgba(0,0,0,.035) 25%,transparent 0 50%,rgba(0,0,0,.035) 0 75%,transparent 0);background-size:84px 84px}' +
  '[data-theme=dark] #improvePublic,[data-theme=dark] #screen-improve{background-image:conic-gradient(rgba(255,255,255,.03) 25%,transparent 0 50%,rgba(255,255,255,.03) 0 75%,transparent 0)}' +
  '@media(prefers-reduced-motion:reduce){.ibd .g,.ibd .ikn,.ibgp img{animation:none}.ibd .g{opacity:.5}}' +
  '.stf-hero{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;margin:14px 0 18px;padding:26px 28px;border-radius:20px;border:1px solid var(--line);background:radial-gradient(700px 300px at 90% -20%,var(--soft),transparent 60%),var(--card)}' +
  '.stf-hero h2{font-size:clamp(30px,5vw,46px);letter-spacing:-1.2px;margin:2px 0 4px}.stf-hero .kick{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}' +
  '.stf-prog{min-width:200px}.stf-n{font-size:15px;color:var(--muted)}.stf-n b{font-size:34px;color:var(--accent);letter-spacing:-1px}.stf-bar{height:8px;border-radius:5px;background:var(--line);overflow:hidden;margin-top:6px}.stf-bar span{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--gold))}' +
  '.stf-app{margin-bottom:18px}.stf-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:18px}@media(max-width:560px){.stf-hero{padding:20px}}' +
  '.stf .imp-card{background:var(--card);border-radius:16px}' +
  '#screen-improve,#improvePublic{--card:#fffdf8;--soft:#e4efe9;--gold:#b98a2e}' +
  '[data-theme=dark] #screen-improve,[data-theme=dark] #improvePublic{--card:#23211d;--soft:#1f3a31;--gold:#e0b45a}' +
  '.imp.wide{max-width:1040px;gap:0;padding:0 0 56px}' +
  '.ih{position:relative;overflow:hidden;border-radius:20px;padding:44px 28px 36px;margin-top:8px;background:radial-gradient(900px 420px at 85% -10%,var(--soft),transparent 60%),var(--card);border:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:28px;align-items:center}' +
  '.ih:before{content:"";position:absolute;inset:0;opacity:.07;pointer-events:none;background-image:linear-gradient(45deg,var(--ink) 25%,transparent 25%,transparent 75%,var(--ink) 75%),linear-gradient(45deg,var(--ink) 25%,transparent 25%,transparent 75%,var(--ink) 75%);background-size:56px 56px;background-position:0 0,28px 28px}' +
  '.ih > *{position:relative}' +
  '.ih h2{font-size:clamp(32px,5.2vw,54px);line-height:1.05;letter-spacing:-1.5px;margin:12px 0 14px}' +
  '.ih h2 em{font-style:normal;color:var(--accent)}' +
  '.ih .lead{font-size:17px;color:var(--muted);line-height:1.6;margin:0 0 20px;max-width:46ch}' +
  '.ih form{margin:0}.ih form button{padding:12px 20px;font-weight:700}.ih input[type=email]{padding:12px 14px}' +
  '.ih .hint{margin-top:8px}' +
  '.iradar{width:100%;max-width:380px;justify-self:center}' +
  '.iradar .pol{fill:var(--accent);fill-opacity:.22;stroke:var(--accent);stroke-width:2.5;stroke-linejoin:round;animation:impMorph 9s ease-in-out infinite}' +
  '@keyframes impMorph{0%,100%{d:path("M190 40 L300 108 L286 228 L190 292 L92 232 L78 112 Z")}50%{d:path("M190 80 L276 126 L300 214 L190 262 L108 214 L112 130 Z")}}' +
  '.iradar .gr{fill:none;stroke:var(--line);stroke-width:1}.iradar text{font-size:12px;fill:var(--muted);font-weight:600}' +
  '.iradar .dot{fill:var(--accent)}' +
  '.isec{margin-top:56px}.isec h3{font-size:clamp(22px,3.4vw,30px);letter-spacing:-.5px;margin:0 0 6px}' +
  '.isec .kick{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px}' +
  '.isec > p{color:var(--muted);margin:0 0 20px;max-width:60ch;line-height:1.6}' +
  '.igrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}' +
  '.ic{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:8px;transition:transform .2s,border-color .2s}' +
  '.ic:hover{transform:translateY(-3px);border-color:var(--accent)}' +
  '.ic b{font-size:16px}.ic span{color:var(--muted);font-size:14px;line-height:1.55}' +
  '.in{width:34px;height:34px;border-radius:10px;background:var(--soft);color:var(--accent);display:grid;place-items:center;font-weight:800}' +
  '.isteps{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--card)}' +
  '.is{padding:22px;border-right:1px solid var(--line);display:flex;flex-direction:column;gap:6px}.is:last-child{border-right:0}' +
  '.is .n{font-size:34px;font-weight:800;color:var(--accent);line-height:1;letter-spacing:-1px}.is b{font-size:15px}.is span{font-size:13.5px;color:var(--muted);line-height:1.55}' +
  '.irev{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:stretch}' +
  '.iq{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:10px}' +
  '.iq .who{font-size:12px;color:var(--muted);font-weight:700;letter-spacing:.06em;text-transform:uppercase}' +
  '.iq p{margin:0;line-height:1.6;font-size:14.5px}.iq .rule{border-left:3px solid var(--gold);padding-left:12px;font-weight:700}' +
  '.itg{display:flex;gap:6px;flex-wrap:wrap}.itg i{font-style:normal;font-size:12px;border:1px solid var(--line);border-radius:999px;padding:2px 10px;color:var(--muted)}' +
  '.istats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-top:22px}' +
  '.istat{text-align:center;padding:18px;border:1px solid var(--line);border-radius:16px;background:var(--card)}.istat b{display:block;font-size:30px;letter-spacing:-1px;color:var(--accent)}.istat span{font-size:13px;color:var(--muted)}' +
  '.icta{margin-top:56px;border-radius:20px;padding:36px 24px;text-align:center;background:var(--accent);color:#fff;display:flex;flex-direction:column;gap:10px;align-items:center}' +
  '.icta h3{margin:0;font-size:clamp(22px,4vw,32px);color:#fff}.icta p{margin:0;opacity:.9}.icta button{background:#fff;color:#1b1a17;border:0;border-radius:10px;padding:12px 22px;font-weight:800;cursor:pointer}' +
  '.itop{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}' +
  '@media(max-width:760px){.ih{grid-template-columns:1fr;padding:30px 20px}.irev{grid-template-columns:1fr}.is{border-right:0;border-bottom:1px solid var(--line)}.is:last-child{border-bottom:0}}' +
  '@media(prefers-reduced-motion:reduce){.iradar .pol{animation:none}.ic{transition:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scr = document.createElement('div'); scr.id = 'screen-improve'; scr.style.display = 'none';
  document.querySelector('.wrap').insertBefore(scr, $('pnFooter') || null);
  // for people who are not logged in: the same page on its own, no login needed
  var pub = $('improvePublic') || document.createElement('div'); pub.id = 'improvePublic'; pub.style.cssText = 'display:none;position:fixed;inset:0;z-index:9000;overflow:auto;padding:24px 16px';
  document.body.appendChild(pub);

  function actions(){
    if(loggedIn()) return '';
    return '<button id="impLogin">Log in to train</button><button class="secondary" id="impSign">Sign up free</button>';
  }
  // Also rendered in the initial HTML by build_routes.py.
  var tour = `
    <main class="imp-tour">
      <section class="hm-hero card">
        <div class="hm-copy">
          <span class="hm-chip">Pawniac Improve</span>
          <h1>Personalised chess training</h1>
          <p>Take a free 10-minute Check-Up to find your strongest and weakest chess skills. Practise five positions a day and track your accuracy over 28 days.</p>
          <div class="hm-btns"><a href="/">Join Pawniac</a></div>
          <a href="/">Back to Pawniac</a>
        </div>
        <figure>
        <a href="/images/improve/training.png" target="_blank" rel="noopener"><img src="/images/improve/training.png" width="810" height="1061" alt="Endgame training plan and six skill estimates after a Check-Up"></a>
          <figcaption>Sample endgame sprint · Day 12 of 28</figcaption>
        </figure>
      </section>
      <section class="opera-preview card">
        <h2 class="hm-h">Inside Improve</h2>
        <div class="opera-choices"></div>
      <article><div><h2>Game reports</h2><p>See how your openings perform and spot recurring habits in your Chess.com and Lichess games. Explore individual moves in <a href="/analyze/">Game Review</a>.</p></div>
        <a href="/images/improve/reports.png" target="_blank" rel="noopener"><img src="/images/improve/reports.png" width="810" height="337" alt="Game report with Lichess and Chess.com options" loading="lazy"></a>
      </article>
      <article><div><h2>Training partners</h2><p>After your Check-Up, find someone who’s strong where you need practice. Choose when you’re free to play.</p></div>
        <a href="/images/improve/partners.png" target="_blank" rel="noopener"><img src="/images/improve/partners.png" width="810" height="598" alt="Partner matching with strengths, weaknesses and playing times" loading="lazy"></a>
      </article>
      <article><div><h2>Community reviews</h2><p>Use training credits to ask a volunteer about a game or position. Share a PGN or FEN and explain what you were considering.</p></div>
        <a href="/images/improve/reviews.png" target="_blank" rel="noopener"><img src="/images/improve/reviews.png" width="810" height="964" alt="Community review request for a game or position" loading="lazy"></a>
      </article>
      </section>
    </main>`;
  function visitorHtml(note){
    return tour.replace('<a href="/">Join Pawniac</a>', actions()) + (note || '');
  }
  function syncTourImages(){
    var dark = document.documentElement.dataset.theme === 'dark';
    document.querySelectorAll('.imp-tour a > img').forEach(function(img){
      var base = img.getAttribute('src').replace(/(-dark)?[.]png$/, '');
      var path = base + (dark ? '-dark.png' : '.png');
      if(img.getAttribute('src') !== path) img.src = path;
      img.parentElement.href = path;
    });
  }
  new MutationObserver(syncTourImages).observe(document.documentElement, {
    attributes:true, attributeFilter:['data-theme']
  });
  function bind(root){
    syncTourImages();
    // With no JavaScript all three examples remain readable.
    var choices = root.querySelector('.opera-choices');
    var examples = root.querySelectorAll('.opera-preview article');
    function select(index){
      examples.forEach(function(article, i){
        article.hidden = i !== index;
        choices.children[i].classList.toggle('secondary', i !== index);
        choices.children[i].setAttribute('aria-pressed', String(i === index));
      });
    }
    examples.forEach(function(article, i){
      var button = document.createElement('button');
      button.textContent = article.querySelector('h2').textContent;
      article.querySelector('h2').hidden = true;
      button.onclick = function(){ select(i); };
      choices.appendChild(button);
    });
    select(0);

    function goAuth(mode){
      if(root.id === 'improvePublic') root.style.display = 'none';
      try{ window.PawniacHome.openAuth(mode); }catch(e){ location.href = '/'; }
    }
    var bl = root.querySelector('#impLogin'), bs = root.querySelector('#impSign');
    if(bl) bl.onclick = function(){ goAuth('login'); };
    if(bs) bs.onclick = function(){ goAuth('signup'); };
  }
  function staffHtml(){
    return '<div class="imp wide stf"><div class="imp-bar"><span class="imp-pill">Free for everyone · Staff</span><button class="secondary" id="impAs">View as visitor</button></div>' +
      '<h2>Improve</h2><div id="impLab" class="stf-app"></div></div>';
  }
  function playerHtml(){
    return '<div class="imp wide stf"><div class="imp-bar"><span class="imp-pill">Free for everyone</span></div>' +
      '<div class="stf-hero"><div><div class="kick">Pawniac</div><h2>Improve</h2><p class="sub">Take the Check-Up for a training plan, or open More for your game report.</p></div></div>' +
      '<div id="impLab" class="stf-app"></div></div>';
  }
  function draw(){
    if(admin() && !asVisitor){
      scr.innerHTML = staffHtml();
      var b = $('impAs'); if(b) b.onclick = function(){ asVisitor = true; draw(); };
      var lab = $('impLab'); if(lab && window.ImproveHub) window.ImproveHub.mount(lab);
    }else if(loggedIn() && !asVisitor){
      scr.innerHTML = playerHtml();
      var lab2 = $('impLab'); if(lab2 && window.ImproveHub) window.ImproveHub.mount(lab2);
    }else{
      scr.innerHTML = visitorHtml(admin() ? '<button class="secondary" id="impBack" style="align-self:flex-start">Back to staff view</button>' : '');
      var bb = $('impBack'); if(bb) bb.onclick = function(){ asVisitor = false; draw(); };
      bind(scr);
    }
  }
  window.renderImprove = async function(){
    if(typeof stopPoll === 'function') stopPoll();
    if(!loggedIn()) return showPublic();
    asVisitor = false;
    showScreen(KEY);
    ready();
    try{ PW.replace('#/improve'); }catch(e){}
    draw();
    window.scrollTo(0, 0);
  };
  // Per account on this browser. Never cover a timed game.
  var seen = new Set();
  function announce(){
    var old = $('impAnnouncement');
    if(!loggedIn() || !['lobby','leaderboard','profile','achievements','friends','settings','analyze'].some(function(id){ var el = $('screen-'+id); return el && el.getClientRects().length; }) ||
       (typeof gameState !== 'undefined' && gameState && gameState.status === 'active')){
      if(old) old.remove();
      return;
    }
    var key = 'pawniac:improve-launch:1:' + ME.username;
    if(old && old.dataset.key !== key) old.remove();
    if(seen.has(key)) return;
    try{ if(localStorage.getItem(key)) return; }catch(e){}
    var box = document.createElement('aside');
    box.id = 'impAnnouncement';
    box.dataset.key = key;
    box.setAttribute('aria-label','Pawniac Improve announcement');
    box.className = 'card';
    box.innerHTML = '<h2>Improve is live!</h2><p class="desc">Take a free chess Check-Up and get five positions to practise each day.</p><button>Try Improve</button><button class="secondary">Dismiss</button>';
    box.querySelector('button').onclick = function(){ box.remove(); window.renderImprove(); };
    box.lastElementChild.onclick = function(){ box.remove(); };
    document.body.appendChild(box);
    seen.add(key);
    try{ localStorage.setItem(key,'1'); }catch(e){}
  }
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    requestAnimationFrame(announce);
    scr.style.display = (n === KEY) ? 'block' : 'none';
    var link = document.querySelector('[data-nav="improve"]');
    if(link) link.classList.toggle('active', n === KEY);
    if(n !== KEY) pub.style.display = 'none';
  };

  // the page needs no login: a logged-out visit to /improve/ shows it over the login screen
  var RT = /^#\/improve\/?$/i;
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function ready(){ document.documentElement.classList.remove('imp-route'); }
  function showPublic(){
    pub.innerHTML = visitorHtml();
    pub.style.display = 'block'; bind(pub); ready();
  }
  function check(){ if(RT.test(PW.hash()) && !loggedIn()) showPublic(); }
  document.addEventListener('DOMContentLoaded', check);
  setTimeout(check, 0);
  var prevAfter = window.afterAuth;
  window.afterAuth = async function(){
    var h = PW.hash(); pub.style.display = 'none';
    var r = await prevAfter.apply(this, arguments);
    try{ if(RT.test(h) && loggedIn() && $('screen-game').style.display !== 'block') window.renderImprove(); }catch(e){ console.error(e); }
    requestAnimationFrame(announce);
    return r;
  };
  window.addEventListener('hashchange', function(){
    if(RT.test(PW.hash()) && scr.style.display !== 'block'){ if(loggedIn()) window.renderImprove(); else showPublic(); }
  });
})();
