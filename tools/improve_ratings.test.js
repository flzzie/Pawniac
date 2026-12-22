// Run with node tools/improve_ratings.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(__dirname + '/../js/' + file, 'utf8');
const storage = new Map();
const writes = [];
let legacy = false, offline = false;
const context = vm.createContext({
  window: {}, ME: {username: 'test'},
  document: {createElement: () => ({}), head: {appendChild(){}}},
  localStorage: {setItem: (k,v) => storage.set(k,v), getItem: k => storage.get(k)},
  db: {ref: () => ({async update(data){
    if(offline) throw Error("offline");
    if(legacy && data.skills) throw {code: 'PERMISSION_DENIED'};
    writes.push(data);
  }})}
});
vm.runInContext(read('checkup_bank.js'), context);
vm.runInContext(read('script_69.js').replace('window.ImproveLab =', `
  board = function(el, p, callback){ callback(true); };
  window.api = {skillState, scorePosition, training, retest, ckRange, saveSkills, saveResult, clean};
  window.ImproveLab =`), context);
const api = context.window.api;
const rec = {est:{Tactics:1300, Endgame:1300}, ans:{Tactics:3},
  sprint:{area:'Tactics', startEst:900}};
for(const [r, win, loss] of [[900,2,-18],[1100,5,-15],[1300,10,-10],[1500,15,-5],[1700,18,-2]]){
  for(const ok of [true,false]){
    const state = api.skillState(rec);
    api.scorePosition(state, {a:'Tactics',i:'example',r}, ok);
    assert.equal(state.est.Tactics,1300 + (ok ? win : loss));
  }
}
const state = api.skillState(rec);
const puzzle = {a:'Tactics', i:'one', r:1300};
api.scorePosition(state,puzzle,true);
api.scorePosition(state,puzzle,true);
assert.equal(state.evidence.Tactics,4);
assert.equal(state.est.Tactics,1312);
assert.ok(api.ckRange(1300,20)[0] > api.ckRange(1300,3)[0]);
const review = context.window.PAWNIAC_CHECKUP.find(p => p.a === 'Endgame' && Math.abs(p.r-1300)<100);
rec.miss = [{a:review.a,i:review.i}];
api.training({},rec,result => {
  assert.equal(result.rn,1);
  assert.equal(result.total,5);
  assert.ok(result.state.est.Endgame > 1300 && result.state.est.Endgame <= 1304);
  assert.ok(result.state.est.Tactics > 1300);
});
api.retest({},rec,result => assert.ok(result.state.est.Tactics > 1300));
assert.equal(rec.est.Tactics,1300);
(async function(){
  const patch = {est:state.est};
  await api.saveSkills(patch,state);
  assert.equal(writes.at(-1).skills.seen.one,1);
  legacy = true;
  await api.saveSkills(patch,state);
  assert.equal(writes.at(-1),patch);
  assert.equal(api.clean({}).skills.evidence.Tactics,4);
  offline = true;
  const button = {}, el = {querySelector: () => button};
  const before = writes.length;
  const saving = api.saveResult(el,patch,state);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(el.innerHTML,/Retry save/);
  assert.equal(writes.length,before);
  offline = false;
  button.onclick();
  assert.equal(await saving,true);
  assert.equal(writes.length,before+1);
  console.log('Improve rating checks passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
