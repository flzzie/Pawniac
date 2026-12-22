// ================= Top menu: dropdown groups =================
// Play  -> Play bot, Minigames        Learn -> Puzzle, Quiz, Articles
// The links keep their own click handlers; this only moves them into hover/tap menus.
(function(){
  var nav = document.getElementById('navbar'); if(!nav || nav.dataset.groups) return;
  nav.dataset.groups = '1';
  function q(s){ return nav.querySelector(s); }
  var play = q('[data-nav="play"]'), bot = q('[data-nav="bot"]'), mini = q('[data-nav="minigames"]');
  var puz = q('[data-nav="puzzle"]'), quiz = q('[data-nav="quiz"]'), art = q('a[href="/blog/"]'), ana = q('[data-nav="analyze"]');
  if(!play) return;

  var st = document.createElement('style');
  st.textContent =
    '.navbar{overflow:visible !important;flex-wrap:wrap}' +
    '.nd{display:flex;align-items:stretch}' +
    '@media(min-width:700px){#navbar{gap:10px;padding:0 14px}#navbar [data-nav="help"]{margin-left:auto}}' +
    '.nd-caret{display:inline-flex;align-items:center;padding:0 8px 0 0;margin-left:-8px;cursor:pointer;color:#a9a498;font-size:10px;border-bottom:3px solid transparent}' +
    '.nd.on > a, .nd.on > .nd-caret{color:#fff !important}' +
    '.nd.act > a, .nd.act > .nd-caret{border-bottom-color:#4fb59a}' +
    '.nd-panel{display:none;position:fixed;z-index:1250;min-width:180px;background:#2e2a24;border:1px solid #3a372f;border-radius:8px;padding:6px;box-shadow:0 12px 30px rgba(0,0,0,.3)}' +
    '.nd.open .nd-panel{display:block}' +
    '.nd-panel a,.nd > a{text-decoration:none !important}' +
    '.nd-panel a{display:block;border:0 !important;padding:11px 14px !important;border-radius:6px;font-size:13px}' +
    '.nd-panel a:hover{background:rgba(255,255,255,.08)}' +
    '.nd-panel a.active{background:rgba(79,181,154,.18)}' +
    ':root:not([data-theme=dark]) .navbar .nd-panel{background:#fffdf9;border-color:#e4ddcf;box-shadow:0 12px 30px rgba(60,50,30,.15)}' +
    ':root:not([data-theme=dark]) .nd-panel a:hover{background:#efe9db}' +
    ':root:not([data-theme=dark]) .nd-panel a.active{background:#e3efe9}' +
    ':root:not([data-theme=dark]) .nd.on > a,:root:not([data-theme=dark]) .nd.on > .nd-caret{color:#22201b !important}' +
    ':root:not([data-theme=dark]) .nd-caret{color:#7a766c}' +
    '@media(max-width:600px){.navbar{padding:0 4px}.navbar a{padding:14px 9px}}';
  document.head.appendChild(st);

  var groups = [];
  function group(top, kids, label){
    kids = kids.filter(Boolean); if(!kids.length) return null;
    var g = document.createElement('div'); g.className = 'nd';
    var anchor = top;
    if(!anchor){ anchor = document.createElement('a'); anchor.textContent = label; anchor.setAttribute('role','button'); anchor.tabIndex = 0; }
    var caret = document.createElement('span'); caret.className = 'nd-caret'; caret.textContent = '▾'; caret.setAttribute('aria-hidden','true');
    var panel = document.createElement('div'); panel.className = 'nd-panel';
    kids.forEach(function(k){ panel.appendChild(k); });
    if(top) top.before(g); else nav.insertBefore(g, ana || nav.firstChild);
    g.appendChild(anchor); g.appendChild(caret); g.appendChild(panel);
    var timer;
    function place(){ var r = g.getBoundingClientRect(); panel.style.top = (r.bottom + 2) + 'px'; panel.style.left = Math.max(6, Math.min(r.left, innerWidth - 196)) + 'px'; }
    function open(){ clearTimeout(timer); groups.forEach(function(o){ if(o !== g) o.classList.remove('open','on'); }); place(); g.classList.add('open','on'); }
    function shut(){ g.classList.remove('open','on'); }
    var fine = window.matchMedia && matchMedia('(hover:hover)').matches;
    if(fine){ g.addEventListener('mouseenter', open); g.addEventListener('mouseleave', function(){ timer = setTimeout(shut, 180); }); }
    function tog(e){ e.stopPropagation(); (!fine && g.classList.contains('open')) ? shut() : open(); }
    caret.addEventListener('click', tog);
    if(!top){ anchor.addEventListener('click', tog);
      anchor.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); anchor.click(); } else if(e.key === 'Escape') shut(); }); }
    panel.addEventListener('click', shut);
    g._kids = kids; groups.push(g); return g;
  }
  var gp = group(play, [bot, mini]);
  var improve = document.createElement('a');
  improve.href = '/improve/';
  improve.dataset.nav = 'improve';
  improve.textContent = 'Improve (Beta)';
  improve.onclick = function(e){
    if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    var game = document.getElementById('screen-game');
    if(game && game.style.display === 'block' && typeof gameState !== 'undefined' && gameState && gameState.status === 'active' &&
       !confirm('Your clock keeps running while you are away. Leave the game view?')) return;
    window.renderImprove();
  };
  var gl = group(null, [improve, puz, quiz, art], 'Learn');
  if(art) art.textContent = 'Articles';
  document.addEventListener('click', function(e){ if(!e.target.closest('.nd')) groups.forEach(function(g){ g.classList.remove('open','on'); }); });
  window.addEventListener('scroll', function(){ groups.forEach(function(g){ g.classList.remove('open','on'); }); }, {passive:true});

  // light up the group whose page is showing
  function sync(){ groups.forEach(function(g){
    var on = g._kids.some(function(k){ return k.classList.contains('active'); }) || (g.firstChild.classList && g.firstChild.classList.contains('active'));
    g.classList.toggle('act', !!on); }); }
  new MutationObserver(sync).observe(nav, {subtree:true, attributes:true, attributeFilter:['class']});
  sync();
})();
