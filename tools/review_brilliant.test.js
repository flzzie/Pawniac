// Run after chess.js and scripts 17 and 44. Engine scores are fixtures.
(function(){
  const gift = 'r1bq1rk1/ppp2ppp/2n1p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 10';
  function check(name, expected, {fen=gift, san='Bxh7+', pv=['g8h8','h7d3'],
      before=30, after=30, loss=0, label='best', recapture=false}={}){
    const board = new Chess(fen), m = board.move(san);
    if(!m) throw Error('Invalid fixture '+name);
    const uci = m.from + m.to, sign = m.color === 'w' ? 1 : -1;
    const A = {moves:[m], fens:[fen,board.fen()], me:m.color, opp:board.turn(),
      stats:[{uci,loss,label,cpBefore:before,cpAfter:after}],
      ev:[{best:label==='best'?uci:null,cp:sign*before},{cp:sign*after,pv}]};
    for(const u of pv) if(!board.move({from:u.slice(0,2),to:u.slice(2)})) throw Error(name+' illegal '+u);
    if(recapture){
      const setup = fen.replace('2ppr/2n1p3','2ppN/2n1p2r').replace(' w ', ' b ');
      const prior = new Chess(setup);
      const capture = prior.move('Rxh7');
      if(!capture) throw Error('Invalid recapture setup');
      A.moves.unshift(capture);
      A.fens.unshift(setup);
      A.stats.unshift({label:'best'});
      A.ev.unshift({cp:0});
    }
    const html = window.__c45Html(A,A.moves.length,'');
    const o=A.c45[A.moves.length-1];
    if(!!o.f.brill !== expected || (expected && (o.chip.t!=='Brilliant' || !html.includes(m.to))))
      throw Error('Unexpected Brilliant result for '+name);
  }
  check('declined bishop',true);
  check('accepted without quick material return',true,{pv:['g8h7','f3g5'],loss:2.7,label:'good',after:0});
  check('black bishop',true,{fen:'rnbqk2r/ppp2ppp/3b1n2/3p4/3Pp3/2N1P3/PPP2PPP/R1BQ1RK1 b kq - 0 10',san:'Bxh2+',pv:['g1h1','h2d6']});
  check('Opera Game finale',true,{fen:'4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',san:'Qb8+',pv:['d7b8','d1d8'],before:9970,after:9980});
  check('ordinary trade',false,{fen:gift.replace('ppp2ppp','ppp2ppb'),san:'Bxh7+',pv:['g8h7']});
  check('book',false,{label:'book'});
  check('recapture',false,{recapture:true,fen:gift.replace('2ppp/','2ppr/')});
  check('old cutoff',true,{before:350,after:350});
  check('just below cutoff',true,{before:499,after:499});
  check('already winning',false,{before:500,after:500});
  check('too costly',false,{loss:4,label:'good'});
  check('losing',false,{before:-200,after:-200});
  check('no continuation',false,{pv:[]});
  console.log('Brilliant checks passed');
})();
