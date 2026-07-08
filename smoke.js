// Headless smoke test for trailer-race.html
const fs = require('fs');

// ---------- stubs ----------
const gradStub = { addColorStop(){} };
function makeCtx(cv){
  return new Proxy({}, {
    get(t, p){
      if (p === 'canvas') return cv;
      if (p === 'measureText') return () => ({ width: 100 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => gradStub;
      if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof p === 'symbol') return undefined;
      return () => undefined;
    },
    set(){ return true; }
  });
}
function makeCanvas(){
  const cv = { width: 300, height: 150 };
  cv.getContext = () => makeCtx(cv);
  return cv;
}
function makeEl(id){
  const el = {
    id, style: {}, _html: '', tagName: 'DIV',
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    addEventListener(){}, appendChild(){}, focus(){},
    onclick: null, onchange: null, value: '0',
  };
  Object.defineProperty(el, 'innerHTML', { get(){ return el._html; }, set(v){ el._html = String(v); } });
  return el;
}
const els = {};
global.document = {
  getElementById(id){ if (id && id.startsWith('cp_')) { if(!els[id]) { els[id]=makeCanvas(); els[id].classList={add(){},remove(){}}; } return els[id]; } return els[id] || (els[id] = makeEl(id)); },
  createElement(tag){ return tag === 'canvas' ? makeCanvas() : makeEl('dyn'); },
  addEventListener(){},
  body: makeEl('body'),
};
// game canvas must exist with getContext
els.game = makeCanvas();
global.window = global;
global.innerWidth = 1280; global.innerHeight = 800;
global.devicePixelRatio = 1;
global.localStorage = { _d:{}, getItem(k){ return this._d[k] ?? null; }, setItem(k,v){ this._d[k]=String(v); }, removeItem(k){ delete this._d[k]; } };
global.requestAnimationFrame = () => 0; // manual stepping
global.addEventListener = () => {};
global.performance = { now: () => Date.now() };
// no AudioContext -> Snd.init() no-ops gracefully

// ---------- load game ----------
const html = fs.readFileSync(process.argv[2] || 'trailer-race.html', 'utf8');
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];
let failures = 0;
function fail(msg){ failures++; console.log('FAIL:', msg); }
function ok(msg){ console.log('ok:', msg); }

try {
  eval(src);
  ok('script evaluated, init ran (menu built, track rendered)');
} catch (e) {
  console.log('FATAL during eval:', e.stack);
  process.exit(1);
}

const T = window.__TR;
if (!T) { console.log('FATAL: no __TR hook'); process.exit(1); }

// ---------- track math sanity ----------
{
  const P = 2*900 + 2*Math.PI*350;
  let maxErr = 0;
  for (let s = 0; s < P; s += 13.7) {
    const p = T.trackPoint(s);
    const info = T.trackInfo(p.x, p.y);
    let ds = Math.abs(info.s - ((s % P + P) % P));
    ds = Math.min(ds, P - ds);
    maxErr = Math.max(maxErr, ds, Math.abs(info.d));
    if (!isFinite(p.x) || !isFinite(p.y)) fail('trackPoint NaN at s=' + s);
  }
  if (maxErr > 1.5) fail('track roundtrip error too big: ' + maxErr); else ok('track math roundtrip (maxErr=' + maxErr.toFixed(4) + ')');
}

// ---------- new career -> race ----------
let ts = 1000;
function step(n, dtms = 16.7){ for (let i = 0; i < n; i++){ ts += dtms; T.frame(ts); } }

try {
  T.pickStartCar('rustang'); // triggers level-1 intro dialogue
  if (T.G.screen !== 'dialogue') fail('expected dialogue screen, got ' + T.G.screen); else ok('level intro dialogue shown');
  // advance through all dialogue
  for (let i = 0; i < 40 && T.G.screen === 'dialogue'; i++) { T.dlgNext(); T.dlgNext(); }
  if (T.G.screen !== 'race') fail('expected race after dialogue, got ' + T.G.screen); else ok('race started after dialogue');
} catch (e) { fail('career start threw: ' + e.stack); }

// ---------- run race frames ----------
try {
  step(300); // ~5s: countdown + start driving (AI drives, player idle)
  const R = T.getR();
  const p = R.cars[0];
  if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.ang)) fail('player pos NaN');
  else ok('player finite after 5s: x=' + p.x.toFixed(1) + ' y=' + p.y.toFixed(1));
  if (!isFinite(R.truck.x) || !isFinite(R.truck.trl.cx)) fail('truck/trailer NaN');
  else ok('truck & trailer finite; truck s=' + R.truck.s.toFixed(0));
  const ai = R.cars[1];
  if (ai.speed < 5) fail('AI rival not moving (speed=' + ai.speed.toFixed(1) + ')');
  else ok('AI rival moving, speed=' + ai.speed.toFixed(0) + ' px/s');
  // wall containment
  for (const c of R.cars) {
    const d = Math.abs(T.trackInfo(c.x, c.y).d);
    if (d > 95 + 5) fail('car escaped track, |d|=' + d.toFixed(1));
  }
  ok('all cars contained within walls');
} catch (e) { fail('race sim threw: ' + e.stack); }

// ---------- let the race resolve naturally (AI should board eventually) ----------
try {
  let R = T.getR();
  let frames = 0;
  while (T.G.screen === 'race' && frames < 60 * 240) { step(1); frames++; R = T.getR(); if (R.done) break; }
  R = T.getR();
  if (!R.over) fail('race never resolved after ' + (frames/60).toFixed(0) + 's');
  else ok('race resolved in ' + R.time.toFixed(1) + 's; winner=' + (R.winner ? (R.winner.isPlayer ? 'player' : R.winner.rival) : 'none(timeout)'));
  step(200); // results screen frames
  if (T.G.screen !== 'results') fail('expected results screen, got ' + T.G.screen); else ok('results screen shown');
} catch (e) { fail('race resolution threw: ' + e.stack); }

// ---------- forced player boarding win ----------
try {
  T.startRace(0);
  step(280); // pass countdown
  const R = T.getR();
  const trl = R.truck.trl, p = R.cars[0];
  // place player on ramp, matched heading, approaching
  const fx = Math.cos(trl.ang), fy = Math.sin(trl.ang);
  p.x = trl.rampTipX - fx * 2; p.y = trl.rampTipY - fy * 2;
  p.ang = trl.ang;
  p.vx = trl.vx + fx * 80; p.vy = trl.vy + fy * 80;
  step(30);
  if (!p.boarding && !p.onTrailer) fail('player did not start boarding from ramp');
  step(120);
  if (!p.onTrailer) fail('player boarding never completed');
  const R2 = T.getR();
  if (!R2.over || R2.winner !== p) fail('player boarding did not win race');
  else ok('player boarded trailer and won');
  step(300);
  if (T.G.screen !== 'results') fail('no results after win, screen=' + T.G.screen);
  else ok('win results shown; money=$' + T.G.money + ' maxLevel=' + T.G.maxLevel);
  if (T.G.maxLevel < 1) fail('level did not unlock after win');
} catch (e) { fail('boarding test threw: ' + e.stack); }

// ---------- garage ----------
try {
  T.showGarage();
  if (T.G.screen !== 'garage') fail('garage screen not shown');
  else ok('garage built without errors');
  // damage the car and repair
  T.G.owned[0].hp = 30; T.G.money = 5000;
  T.showGarage();
  T.doRepair();
  if (T.G.owned[0].hp !== T.CAR_TYPES.rustang.hpMax) fail('repair did not restore hp');
  else ok('repair works (hp -> ' + T.G.owned[0].hp + ')');
  T.buyUpg('eng');
  if (T.G.owned[0].up.eng !== 1) fail('engine upgrade failed'); else ok('upgrade purchase works');
  T.buyCar('damino');
  if (T.G.owned.length !== 2 || T.G.curCar !== 1) fail('car purchase failed'); else ok('car purchase & switch works');
} catch (e) { fail('garage test threw: ' + e.stack); }

// ---------- every level starts clean ----------
try {
  for (let i = 0; i < T.LEVELS.length; i++) {
    T.startRace(i);
    step(400);
    const R = T.getR();
    for (const c of R.cars) if (!isFinite(c.x + c.y + c.ang)) fail('NaN in level ' + (i+1));
  }
  ok('all levels simulate 6.5s without errors/NaN');
} catch (e) { fail('level sweep threw: ' + e.stack); }

// ---------- save/load ----------
try {
  T.save();
  T.buildMenu();
  T.continueCareer();
  if (T.G.screen !== 'garage') fail('continue career failed'); else ok('save/continue career works');
} catch (e) { fail('save/load threw: ' + e.stack); }

console.log(failures ? ('\n' + failures + ' FAILURES') : '\nALL SMOKE TESTS PASSED');
process.exit(failures ? 1 : 0);
