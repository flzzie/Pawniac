// Practice bank maker (node tools/practice_filter.js cand <practice_candidates.json> <out.json>)
// cand: keeps positions the engine rates within half a pawn of equal. Then run tools/practice_build.py-style merge: write the kept
// positions to js/practice_bank.js as window.PAWNIAC_PRACTICE = [{i,f,a,r,t}].
// seed <lines.json>: builds positions from move lists ({n, m:'e2e4 e7e5 ...'}).
// node mk.js seed|cand <in.json> <out.json>
const {spawn}=require('child_process');const fs=require('fs');
const [,,mode,inp,out]=process.argv;
const p=spawn('node',[require('path').join(__dirname,'..','engine','stockfish-19-lite-single.js')]);let buf='';const waiters=[];
p.stdout.on('data',d=>{buf+=d;let L=buf.split('\n');buf=L.pop();for(const l of L){for(const w of waiters.slice())w(l)}});
function send(c){p.stdin.write(c+'\n')}
function until(test,cmd){return new Promise(r=>{const w=l=>{const v=test(l);if(v!==undefined){waiters.splice(waiters.indexOf(w),1);r(v)}};waiters.push(w);send(cmd)})}
const fenOf=moves=>until(l=>l.startsWith('Fen: ')?l.slice(5).trim():undefined,'position startpos moves '+moves+'\nd');
async function evalFen(f,depth){let s=null;return until(l=>{const m=l.match(/^info depth \d+ .*score (cp|mate) (-?\d+)/);if(m)s=[m[1],+m[2]];if(l.startsWith('bestmove')){let cp=s[0]=='mate'?(s[1]>0?1e4:-1e4):s[1];if(f.split(' ')[1]=='b')cp=-cp;return cp}},'position fen '+f+'\ngo depth '+depth)}
(async()=>{send('uci');send('isready');await new Promise(r=>setTimeout(r,500));
const items=JSON.parse(fs.readFileSync(inp));const res=[];
if(mode==='seed'){for(const it of items){const f=await fenOf(it.m);const plies=it.m.split(' ').length;const fm=+f.split(' ')[5],stm=f.split(' ')[1];
 const expect=Math.floor(plies/2)+1;if(fm!==expect){console.error('illegal line',it.n,f);continue}
 const cp=await evalFen(f,14);if(Math.abs(cp)<=45)res.push({i:'op_'+it.n,f,a:'Opening',r:it.r||1200,t:'opening '+it.n,cp});else console.error('not equal',it.n,cp)}}
else{let k=0;for(const it of items){const cp=await evalFen(it.f,14);if(Math.abs(cp)<=50&&!/Check|\+/.test(''))res.push(Object.assign({cp},it));if(++k%50==0)console.error(k)}}
fs.writeFileSync(out,JSON.stringify(res));p.stdin.write('quit\n');console.log('kept',res.length,'of',items.length)})();
