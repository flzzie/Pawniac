#!/usr/bin/env node
// Automatic scorer for the Predict game. Run by .github/workflows/predict-auto.yml every few minutes.
//
// While a match has started but is not finished, this polls its Lichess broadcast. When the game is over it saves the result,
// scores every prediction, updates the leaderboard and so opens the next queued match. It uses the same rules as the site
// (js/predict_core.js), so a result saved here is identical to one staff would have saved by hand.
//
// Needs:  FIREBASE_SERVICE_ACCOUNT  the service account JSON (a GitHub secret)
//         chess.js 0.10.3           (npm install chess.js@0.10.3, the same version the site uses)
// Optional env: DB_URL, POLL_SECONDS (default 30), MAX_HOURS (default 5.5), DRY_RUN=1 (read and report, write nothing)
// For tests only: NO_AUTH=1, TOKEN_URL, LICHESS_URL, CHESS_PATH
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

const DB_URL = (process.env.DB_URL || 'https://anythingchess-46f24-default-rtdb.firebaseio.com').replace(/\/+$/, '');
const LICHESS = (process.env.LICHESS_URL || 'https://lichess.org').replace(/\/+$/, '');
const POLL = Math.max(1, +process.env.POLL_SECONDS || 30) * 1000;
const MAX_MS = (+process.env.MAX_HOURS || 5.5) * 3600 * 1000;
const STALE_MS = 14 * 3600 * 1000;          // a match whose start is older than this is left for staff
const DRY = process.env.DRY_RUN === '1';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- the shared rules ----------
const Chess = require(process.env.CHESS_PATH || 'chess.js').Chess;
const OPS = (function(){ const sb = {window:{}}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'openings.js'), 'utf8'), sb); return sb.window.PAWNIAC_OPENINGS || []; })();
const core = require(path.join(__dirname, '..', 'js', 'predict_core.js'))(OPS);

// ---------- Google sign-in for the service account (no extra packages) ----------
let tok = null, tokExp = 0;
const b64 = x => Buffer.from(x).toString('base64url');
async function token(){
  if(process.env.NO_AUTH === '1') return null;
  if(tok && Date.now() < tokExp - 60000) return tok;
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
  if(!sa.private_key || !sa.client_email) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing or not the service account JSON');
  const now = Math.floor(Date.now() / 1000), url = process.env.TOKEN_URL || sa.token_uri || 'https://oauth2.googleapis.com/token';
  const head = b64(JSON.stringify({alg:'RS256', typ:'JWT'})), body = b64(JSON.stringify({iss:sa.client_email, sub:sa.client_email, aud:url, iat:now, exp:now + 3600,
    scope:'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email'}));
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const r = await fetch(url, {method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'},
    body:'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + body + '.' + sig});
  if(!r.ok) throw new Error('Google sign-in failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json(); tok = j.access_token; tokExp = Date.now() + (j.expires_in || 3600) * 1000; return tok;
}

// ---------- Realtime Database over REST ----------
async function db(method, p, data){
  const t = await token(), u = DB_URL + '/' + p + '.json' + (t ? '?access_token=' + encodeURIComponent(t) : '');
  const r = await fetch(u, {method, headers:{'content-type':'application/json'}, body:data === undefined ? undefined : JSON.stringify(data)});
  if(!r.ok) throw new Error(method + ' ' + p + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
const get = p => db('GET', p), put = (p, d) => db('PUT', p, d), patch = (p, d) => db('PATCH', p, d);

// ---------- one match ----------
async function pgnFor(m){
  let round = m.round;
  if(!round){
    const tr = await fetch(LICHESS + '/api/broadcast/' + m.tour); if(!tr.ok) throw new Error('tournament ' + tr.status);
    const rounds = ((await tr.json()).rounds || []).filter(x => x.id);
    if(!rounds.length) throw new Error('the tournament has no rounds');
    rounds.sort((a, b) => Math.abs((a.startsAt || 0) - m.start) - Math.abs((b.startsAt || 0) - m.start)); round = rounds[0].id;
  }
  const r = await fetch(LICHESS + '/api/broadcast/round/' + round + '.pgn'); if(!r.ok) throw new Error('round ' + r.status);
  return r.text();
}

async function finish(id, m, d){
  const cur = await get('hb/pred/matches/' + id);                    // staff may have finished it while we were reading
  if(!cur || cur.status === 'done'){ log(id, 'already finished, skipping'); return false; }
  const result = {result:d.data.result, opening:d.data.opening, moves:d.data.moves, capture:d.data.capture, end:d.data.end};
  log(id, m.white, 'vs', m.black, '->', JSON.stringify(result));
  if(DRY){ log('dry run, nothing written'); return true; }
  await patch('hb/pred/matches/' + id, Object.assign({status:'done', auto:true}, result));
  const entries = (await get('hb/pred/entries/' + id)) || {}, sc = core.scoreAll(entries, result);
  await put('hb/pred/results/' + id, Object.keys(sc.res).length ? sc.res : null);
  await patch('hb/pred/matches/' + id, {crowd:sc.crowd, scored:{'.sv':'timestamp'}});
  const matches = (await get('hb/pred/matches')) || {}, all = (await get('hb/pred/results')) || {}, tot = core.computeTotals(all, matches);
  const old = (await get('hb/predScore')) || {}, upd = {};
  Object.keys(old).forEach(u => { if(!tot[u]) upd[u] = null; });
  Object.keys(tot).forEach(u => { upd[u] = tot[u]; });
  if(Object.keys(upd).length) await patch('hb/predScore', upd);
  log(id, 'scored', Object.keys(sc.res).length, 'predictions');
  return true;
}

async function sweep(){
  const matches = (await get('hb/pred/matches')) || {};
  for(const id of pendingIds(matches, Date.now())){
    const m = matches[id];
    try{
      const d = core.deriveFromPgn(await pgnFor(m), m, Chess);
      if(!d.ok){ log(id, 'not ready:', d.why); continue; }
      await finish(id, m, d);
    }catch(e){ log(id, 'error:', e.message); }
  }
}

// started, broadcast known, not finished, not stale: the matches worth polling
function pendingIds(ms, now){
  return Object.keys(ms).filter(id => ms[id].status !== 'done' && (ms[id].round || ms[id].tour) && ms[id].start <= now && now - ms[id].start <= STALE_MS);
}

(async function main(){
  const t0 = Date.now();
  for(;;){
    let ms;
    try{ await sweep(); ms = (await get('hb/pred/matches')) || {}; }
    catch(e){ log('error:', e.message); process.exitCode = 1; return; }
    if(!pendingIds(ms, Date.now()).length){ log('nothing to wait for, done'); return; }
    if(Date.now() - t0 + POLL > MAX_MS){ log('time limit reached, the next run takes over'); return; }
    await sleep(POLL);
  }
})();
