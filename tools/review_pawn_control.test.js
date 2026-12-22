// Run in the Pawniac analysis page console. No engine or account needed.
(function(){
  const before = 'rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10';
  function verify(fen, expected, loss = 7, label = 'good', override){
    const board = new Chess(fen);
    const move = board.move(board.turn() === 'b' ? 'cxb5' : 'cxb4');
    if(!move) throw Error('Invalid fixture');
    const sample = {moves:[move], fens:[fen, override || board.fen()], me:move.color, opp:board.turn(),
      stats:[{loss, label, cpBefore:450, cpAfter:750}], ev:[{cp:450},{cp:750}]};
    const html = window.__c45Html(sample, 1, '');
    const mark = sample.c45[0].pawnControl;
    if((mark && mark.square) !== expected || (mark && !html.includes(mark.note)))
      throw Error('Unexpected pawn control for ' + fen + ' ' + label);
  }
  verify(before, 'd5');
  verify('r3k2r/ppp2ppp/1q6/2b1p3/1n2P1b1/2P2N2/P3QPPP/RN2KB1R w KQkq - 0 10', 'd4');
  verify(before, undefined, 0);
  verify(before, undefined, 7, 'book');
  verify(before, undefined, 7, 'good', before);
  verify(before.replace('2p2n2','2p1pn2'), undefined); // e6 guards d5
  verify(before.replace('2B1P3','4P3'), undefined); // no legal minor piece move
  verify(before.replace('1N2p1B1','1N1Pp1B1'), undefined); // occupied
  console.log('Pawn control checks passed');
})();
