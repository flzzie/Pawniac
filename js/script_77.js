// TEMPORARY test bot, for testing the cheat detection with ONE game. Delete this file and its <script> tag in index.html after the test.
// Open the site with  ?testbot=1  (for example https://pawniac.fun/?testbot=1), log in as the test account, type the usernames that may
// challenge it, press Start. It then accepts a challenge from one of those usernames and plays that standard game with Stockfish.
// It never joins the random queue and never challenges anyone. The tab has to stay open (the site shows the account as online while it is).
(function(){
  var KEY = 'pawniac-testbot-allow', LIM = 'pawniac-testbot-limit', AUTO = 'pawniac-testbot-auto';
  // Open the site once with ?testbot=1 in the browser that stays open. After that the panel comes back by itself
  // (and restarts the bot) every time this browser opens the site, no link needed. Stop turns it off again.
  try{ if(/[?&]testbot=1(&|$)/.test(location.search)) localStorage.setItem(AUTO, '1'); }catch(e){}
  try{ if(localStorage.getItem(AUTO) !== '1') return; }catch(e){ return; }
  var on = false, busy = false, wasInGame = false, games = 0, timer = null, lock = null;
  function $(id){ return document.getElementById(id); }
  function get(k, d){ try{ return localStorage.getItem(k) || d; }catch(e){ return d; } }
  function put(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }

  var box = document.createElement('div');
  box.id = 'tbPanel';
  box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:6000;width:270px;background:#fffdf8;color:#2a2823;border:1.5px solid #cfc7b5;border-radius:12px;padding:12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
  box.innerHTML = '<b>Test bot (temporary)</b>' +
    '<div style="margin:8px 0 4px">Only these usernames (comma separated, leave empty = anyone who challenges it):</div>' +
    '<input id="tbAllow" style="width:100%;box-sizing:border-box;padding:6px" placeholder="for example MyMainAccount">' +
    '<div style="margin:8px 0 4px">Games to play, then stop: <input id="tbLimit" type="number" min="1" max="20" style="width:52px;padding:4px"></div>' +
    '<button id="tbGo" style="padding:7px 14px;cursor:pointer">Start</button> <span id="tbStatus" style="display:block;margin-top:8px;opacity:.85">Stopped.</span>';
  document.addEventListener('DOMContentLoaded', function(){ document.body.appendChild(box); init(); });
  if(document.readyState !== 'loading'){ document.body.appendChild(box); init(); }

  function status(t){ var e = $('tbStatus'); if(e) e.textContent = t; }
  function allowed(){ return String($('tbAllow').value || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean); }
  function init(){
    $('tbAllow').value = get(KEY, ''); $('tbLimit').value = get(LIM, '10');
    $('tbGo').onclick = function(){ on ? stop('Stopped.') : start(); };
    if(get(KEY, '') && get('pawniac-testbot-run', '') === '1') start();
  }
  async function start(){
    var a = allowed();
    put(KEY, $('tbAllow').value); put(LIM, $('tbLimit').value); put('pawniac-testbot-run', '1');
    on = true; games = 0; wasInGame = false;
    $('tbGo').textContent = 'Stop';
    try{ if(navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); }catch(e){}
    status('Waiting for a challenge' + (a.length ? ' from: ' + a.join(', ') : ' from anyone'));
    timer = setInterval(tick, 800);
  }
  function stop(msg){
    put('pawniac-testbot-run', '0'); on = false; clearInterval(timer); try{ if(lock) lock.release(); }catch(e){}
    $('tbGo').textContent = 'Start'; status(msg);
  }

  // best move from the site's own Stockfish, at 0.5 s, one line
  async function best(fen){
    var SF = window.PawniacSF; if(!SF) return null;
    var w = await SF.get();
    return SF.queue(function(){
      return new Promise(function(res){
        var h = function(e){
          var s = String(e.data);
          if(s.indexOf('bestmove') === 0){ w.removeEventListener('message', h); res(s.split(' ')[1]); }
        };
        w.addEventListener('message', h);
        w.postMessage('setoption name MultiPV value 1');
        w.postMessage('position fen ' + fen);
        w.postMessage('go movetime 500');
      });
    });
  }
  function click(sq){ var c = document.querySelector('#screen-game .sq[data-sq="' + sq + '"]'); if(c) c.click(); }

  async function tick(){
    if(!on || busy) return;
    try{
      if(typeof ME === 'undefined' || !ME){ status('Log in as the test account first.'); return; }
      var g = (typeof gameState !== 'undefined') ? gameState : null, sc = $('screen-game');
      var inGame = !!(g && g.status === 'active' && sc && sc.style.display === 'block' && myRole(g));
      if(inGame){
        wasInGame = true;
        if(g.variant && g.variant !== 'standard'){ status('This is not a standard game, so I am not playing it.'); return; }
        var r = myRole(g);
        if(g.turn !== r.side){ status('In a game: waiting for the opponent.'); return; }
        busy = true; status('In a game: thinking...');
        var fen = g.fen, uci = await best(fen);
        await new Promise(function(res){ setTimeout(res, 300 + Math.random() * 700); });
        if(on && uci && uci !== '(none)' && gameState && gameState.fen === fen){
          click(uci.slice(0, 2)); click(uci.slice(2, 4));
          setTimeout(function(){ var p = document.querySelector('#screen-game [data-promo="' + (uci[4] || 'q') + '"]'); if(p) p.click(); }, 200);
          status('In a game: played ' + uci);
        }
        busy = false; return;
      }
      if(wasInGame){
        wasInGame = false; games++;
        if(games >= (parseInt(get(LIM, '10'), 10) || 1)){ stop('Test finished after ' + games + ' game(s). The bot has stopped.'); return; }
      }
      var a = allowed(), btns = document.querySelectorAll('[data-iacc]:not([disabled])');
      for(var i = 0; i < btns.length; i++){
        if(!a.length || a.indexOf(String(btns[i].dataset.iacc).toLowerCase()) > -1){ status('Accepting a challenge from ' + btns[i].dataset.iacc); btns[i].click(); return; }
      }
      status('Waiting for a challenge' + (a.length ? ' from: ' + a.join(', ') : ' from anyone'));
    }catch(e){ busy = false; console.error(e); status('Error: ' + e.message); }
  }
})();
