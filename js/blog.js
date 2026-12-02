// theme button for the blog pages (the app uses the same key)
(function(){
  var b = document.getElementById('themeToggle'); if(!b) return;
  b.onclick = function(){
    var root = document.documentElement, next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try{ localStorage.setItem('pawniac-theme', next); }catch(e){}
  };
})();
