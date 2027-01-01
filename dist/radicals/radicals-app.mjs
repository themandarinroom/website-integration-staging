// Radical Explorer: strokes, AI Voice and Listening Break for one radical. The stroke player, the voice and the break are
// shared modules in dist/sight-characters/, imported and not copied.
import {RADICALS} from './radicals.mjs?v=radicals-i-3';
import {explorerPage, radicalsHomePage} from './radicals-view.mjs?v=radicals-i-3';
import {createStrokePlayer} from '../sight-characters/stroke-player.mjs?v=radicals-i-3';
import {sayHanzi, stopSpeaking} from '../sight-characters/voice.mjs?v=radicals-i-3';
import {listeningBreak} from '../sight-characters/listening-break.mjs?v=radicals-i-3';

// Only the opened group's content is loaded.
const CONTENT = {
  people: () => Promise.all([import('./people.mjs?v=radicals-i-3'), import('./strokes-people.mjs?v=radicals-i-3')]),
  nature: () => Promise.all([import('./nature.mjs?v=radicals-i-3'), import('./strokes-nature.mjs?v=radicals-i-3')]),
  animals: () => Promise.all([import('./animals.mjs?v=radicals-i-3'), import('./strokes-animals.mjs?v=radicals-i-3')]),
  everyday: () => Promise.all([import('./everyday.mjs?v=radicals-i-3'), import('./strokes-everyday.mjs?v=radicals-i-3')]),
  sky: () => Promise.all([import('./sky.mjs?v=radicals-i-3'), import('./strokes-sky.mjs?v=radicals-i-3')]),
  shapes: () => Promise.all([import('./shapes.mjs?v=radicals-i-3'), import('./strokes-shapes.mjs?v=radicals-i-3')])
};
/** slug null = the Radicals home. Returns mount(main) → release(). */
export async function loadRadicals(slug) {
  if (!slug) return main => { main.innerHTML = radicalsHomePage(); return () => {}; };
  const radical = RADICALS.find(r => r.slug === slug && r.open), [{CONTENT: content}, {STROKES: strokes}] = await CONTENT[radical.groupId]();
  return main => mountExplorer(main, radical, content[slug], strokes);
}

function mountExplorer(main, radical, content, strokes) {
  main.innerHTML = explorerPage(radical, content, strokes);
  const page = main.querySelector('.rad-explorer'), status = page.querySelector('[data-rad-status]');
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches, form = page.querySelector('[data-form-strokes]');
  // The second form, such as 亻: written once after the radical itself, then only with its own arrow.
  let formPlayer = null, formWaits = Boolean(form);
  const playForm = () => { formWaits = false; formPlayer.play(); };
  if (form) {
    formPlayer = createStrokePlayer(form, strokes[content.variant.to], {reducedMotion});
    form.firstElementChild.setAttribute('viewBox', strokes[content.variant.to].viewBox);
    page.querySelector('[data-form-replay]').addEventListener('click', playForm);
  }
  const player = createStrokePlayer(page.querySelector('[data-strokes]'), strokes[radical.hanzi], {reducedMotion, onState: state => { if (state === 'done' && formWaits) playForm(); }});
  page.querySelector('[data-replay]').addEventListener('click', () => player.play()); // no sound, so never part of the break
  player.play(); // once, when the page opens; the page is built once per visit, so a repaint cannot start it again

  // Listening Break: only the speaker buttons rest. The time comes from the guard, so a refresh or another radical cannot end it.
  const speakers = [...page.querySelectorAll('[data-say]')], panel = page.querySelector('[data-rad-break]'), left = panel.querySelector('span');
  let timer = 0;
  function showBreak() {
    const seconds = listeningBreak.secondsLeft(), resting = seconds > 0;
    if (resting) left.textContent = `${seconds} s`;
    if (resting === !panel.hidden) return;
    panel.hidden = !resting;
    for (const b of speakers) { if (resting) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }
    status.textContent = resting ? `Listening Break: the sound rests for ${seconds} seconds. You can still explore and replay the strokes.` : 'You can listen again.';
    clearInterval(timer); timer = resting ? setInterval(showBreak, 200) : 0;
  }
  showBreak();
  for (const button of speakers) button.addEventListener('click', () => {
    if (!listeningBreak.request()) { stopSpeaking(); showBreak(); return; }
    status.textContent = ''; button.classList.remove('is-silent');
    let over = false;
    sayHanzi(button.dataset.say, result => { over = true; delete button.dataset.speaking; button.classList.toggle('is-silent', result === 'failed'); if (result === 'failed') status.textContent = 'The sound did not play.'; });
    if (!over) button.dataset.speaking = 'true';
  });
  return () => { clearInterval(timer); stopSpeaking(); player.stop(); formPlayer?.stop(); };
}
