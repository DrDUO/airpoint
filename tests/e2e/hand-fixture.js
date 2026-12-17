// synthetic hand landmarks fed into the REAL pipeline (analyze → engine → actions)
window.__cv = document.createElement('canvas');
window.fakeHand = mode => {
  const P = (x, y) => ({ x, y, z: 0 });
  const lm = Array.from({ length: 21 }, () => P(0.5, 0.5));
  lm[0] = P(0.5, 0.85);                                                       // wrist
  lm[5] = P(0.45, 0.6); lm[9] = P(0.5, 0.58); lm[13] = P(0.55, 0.6); lm[17] = P(0.6, 0.63); // knuckles
  lm[6] = P(0.44, 0.5); lm[8] = P(0.43, 0.38);                                // index straight, pointing
  lm[10] = P(0.5, 0.52); lm[12] = P(0.5, 0.64);                               // middle curled
  lm[14] = P(0.55, 0.54); lm[16] = P(0.55, 0.66);                             // ring curled
  lm[18] = P(0.6, 0.57); lm[20] = P(0.6, 0.68);                               // pinky curled
  lm[4] = mode === 'pinch' ? P(0.46, 0.38) : mode === 'mid' ? P(0.5, 0.65) : P(0.33, 0.55);   // thumb
  AP.hand._feed({ image: window.__cv, multiHandLandmarks: [lm] });
};
window.runFrames = async (mode, ms, each) => {
  const end = performance.now() + ms;
  while (performance.now() < end) { fakeHand(mode); if (each) each(); await new Promise(r => setTimeout(r, 16)); }
};
window.aim = sel => {   // put the cursor on the centre of an element
  const r = document.querySelector(sel).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  Object.assign(AP.state.tgt, { x, y }); Object.assign(AP.state.pos, { x, y });
};
window.pinchClick = async () => { await runFrames('pinch', 130); await runFrames('open', 220); };
