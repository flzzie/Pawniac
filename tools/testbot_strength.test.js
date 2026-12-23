// Run with node --test tools/testbot_strength.test.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/script_77.js', 'utf8');
const helpers = source.slice(source.indexOf('  function choose('),source.indexOf('  function thinkMs('));
const ctx = {setTimeout,clearTimeout, get:(key,d)=>d, ELO:'elo'};
vm.runInNewContext(helpers,ctx);
test('1600 allows close alternatives and avoids large score drops',()=>{
  const lines = [{move:'e2e4',score:40},{move:'d2d4',score:27},{move:'g2g4',score:-120}];
  assert.equal(ctx.choose(lines,1600,()=>0),'e2e4');
  assert.equal(ctx.choose(lines,1600,()=>0.999),'d2d4');
  lines[0].score = 9999;
  assert.equal(ctx.choose(lines,1600,()=>0.999),'e2e4');
});
test('partial iterations cannot override the last complete ranking',async()=>{
  let handler;
  const worker = {
    addEventListener:(_,f)=>{handler=f;}, removeEventListener(){},
    postMessage(s){
      if(!s.startsWith('go '))return;
      assert.match(s,/depth 7 movetime 100 searchmoves e2e4 d2d4/);
      for(const data of [
        'info depth 6 seldepth 8 multipv 1 score cp 0 nodes 500 pv e2e4',
        'info depth 6 seldepth 8 multipv 2 score cp -350 nodes 500 pv d2d4',
        'info depth 7 seldepth 9 multipv 1 score cp 50 nodes 600 pv d2d4',
        'bestmove d2d4'
      ]) handler({data});
    }
  };
  ctx.window={PawniacSF:{get:async()=>worker, queue:f=>f()}};
  assert.equal(await ctx.best('test',['e2e4','d2d4'],100),'e2e4');
});
