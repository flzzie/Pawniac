(function(){
  // dropdown order: My profile, Recent games, Achievements, Settings
  function add(){
    var menu = document.getElementById('userMenu');
    if(!menu || menu.querySelector('[data-go="achievements"]')) return;
    var it = document.createElement('div');
    it.className = 'um-item';
    it.dataset.go = 'achievements';
    it.textContent = 'Achievements';
    it.onclick = function(e){
      e.stopPropagation();
      menu.style.display = 'none';
      var a = document.querySelector('#navbar [data-nav="achievements"]');
      if(a) a.click();                 // same code path the nav tab used (asks before leaving a live game)
    };
    var prof = menu.querySelector('[data-go="profile"]');
    if(prof) prof.after(it); else menu.insertBefore(it, menu.firstChild);
    addRecent(menu, prof);
  }
  // "Recent games": opens your profile at the games list (All / Players / Bot)
  function addRecent(menu, prof){
    if(menu.querySelector('[data-go="recent"]')) return;
    var r = document.createElement('div');
    r.className = 'um-item';
    r.dataset.go = 'recent';
    r.textContent = 'Recent games';
    r.onclick = async function(e){
      e.stopPropagation();
      menu.style.display = 'none';
      try{ await openProfile(ME.username); }catch(x){ return; }
      var c = document.getElementById('pfHist');
      if(c && c.scrollIntoView) c.scrollIntoView({behavior:'smooth', block:'start'});
    };
    if(prof) prof.after(r); else menu.insertBefore(r, menu.firstChild);
  }
  var prev = window.renderUserbox;
  window.renderUserbox = function(){
    var r = prev.apply(this, arguments);
    try{ add(); }catch(e){ console.error('achievements menu item failed', e); }
    return r;
  };
  try{ add(); }catch(e){}
})();
