// Dynamic stroke order for one character. Strokes are drawn one by one along their centre lines, inside their real
// outlines. States: idle (pale character) → playing → done (whole character stays). It never repeats by itself.
const NS = 'http://www.w3.org/2000/svg';
const GAP_MS = 260, STEP_MS = 650;
const el = (name, attributes, parent) => { const node = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v); parent?.append(node); return node; };
const length = points => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);
export const strokeMs = points => Math.round(280 + length(points) * .62);
let serial = 0;

export function createStrokePlayer(container, {outlines, medians}, {onState = () => {}, reducedMotion = () => false} = {}) {
  const uid = `hc-stroke-${++serial}`;
  const svg = el('svg', {viewBox: '0 0 1024 1024', class: 'hc-strokes', 'aria-hidden': 'true'}, container);
  const defs = el('defs', {}, svg), flip = el('g', {transform: 'translate(0 900) scale(1 -1)'}, svg);
  for (const d of outlines) el('path', {d, class: 'hc-stroke-ghost'}, flip);
  const strokes = outlines.map((d, i) => {
    el('path', {d}, el('clipPath', {id: `${uid}-${i}`}, defs));
    // Start a little before the first point so the brush end covers the whole beginning of the stroke.
    const line = el('polyline', {points: medians[i].map(p => p.join(',')).join(' '), 'clip-path': `url(#${uid}-${i})`, class: 'hc-stroke-line'}, flip);
    const total = length(medians[i]) + 1;
    line.setAttribute('stroke-dasharray', `${total} ${total + 400}`);
    return {line, total, ms: strokeMs(medians[i])};
  });
  let state = 'idle', frame = 0, index = 0, elapsed = 0, last = 0;
  const show = (stroke, part) => { stroke.line.style.visibility = part > 0 ? 'visible' : 'hidden'; stroke.line.setAttribute('stroke-dashoffset', String(stroke.total * (1 - Math.min(1, part)))); };
  const setState = next => { state = next; svg.dataset.state = next; onState(next); };
  const paint = () => strokes.forEach((s, i) => { show(s, state === 'done' || i < index ? 1 : state === 'playing' && i === index ? elapsed / s.ms : 0); s.line.classList.toggle('is-current', state === 'playing' && i === index); });
  function step(now) {
    elapsed += Math.min(50, now - last); last = now; // a hidden tab pauses instead of jumping to the end
    const reduced = reducedMotion(), stroke = strokes[index];
    if (elapsed >= (reduced ? STEP_MS : stroke.ms + GAP_MS)) { index += 1; elapsed = 0; if (index === strokes.length) { setState('done'); paint(); frame = 0; return; } }
    paint();
    if (reduced) show(strokes[index], 1); // no moving line: each stroke appears whole, in order
    frame = requestAnimationFrame(step);
  }
  const halt = () => { cancelAnimationFrame(frame); frame = 0; index = 0; elapsed = 0; };
  setState('idle'); paint();
  return {
    get state() { return state; }, get strokeIndex() { return index; }, get strokeCount() { return strokes.length; },
    play() { halt(); setState('playing'); paint(); last = performance.now(); frame = requestAnimationFrame(step); },
    stop() { if (state === 'idle') return; halt(); setState('idle'); paint(); }
  };
}
