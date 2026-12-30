// IME Diagnostics: what the keyboard and browser really did, and why points and bonus changed. For testers only.
// Hidden unless the address has &log=1, and only on previews and on this computer: never on the public website.
// It only listens. Records stay in this page's memory until they are exported, cleared or the page is closed; nothing
// is stored in the browser or sent anywhere, and no name or account is asked for.
export const FORMAT = 'tmr-typing-diagnostics';
export const VERSION = 1;
const LIMIT = 5000;

/** Preview channels (site--channel-id.web.app), this computer, and nothing else. */
export const diagnosticsAllowed = hostname => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) || /^[a-z0-9-]+--[a-z0-9-]+\.web\.app$/.test(hostname);

export const REASONS = Object.freeze({
  awarded: 'One submission is exactly one approved word or phrase at this place.',
  'single-character': 'One character earns a Character Point only.',
  'no-hanzi': 'Punctuation, a space or a line break.',
  'complete-sentence': 'A complete sentence in one submission earns no bonus.',
  'not-approved': 'These characters are correct but are not one approved word or phrase here.',
  'after-mistake': 'The text does not match up to the end of this submission.',
  changed: 'Part of this submission was deleted or split afterwards.',
  unclear: 'The browser did not confirm where this submission starts and ends.',
  blocked: 'Not typed (for example pasted).'
});

export function createDiagnostics({now = () => 0, limit = LIMIT} = {}) {
  let events = [], dropped = 0, seq = 0;
  return {
    /** Never throws: a diagnostics problem must not disturb the exercise. */
    record(type, detail = {}) {
      try {
        events.push({n: ++seq, ms: Math.round(now()), type, ...detail});
        if (events.length > limit) { events.shift(); dropped++; }
      } catch { /* ignored on purpose */ }
    },
    clear() { events = []; dropped = 0; },
    get size() { return events.length; },
    report: (context = {}) => ({format: FORMAT, version: VERSION, ...context, reasons: REASONS, dropped, events: events.slice()})
  };
}

/** Browser and device facts that explain keyboard behaviour. */
export function deviceInfo(win) {
  const n = win.navigator, v = win.visualViewport;
  return {
    userAgent: n.userAgent, platform: n.platform || '', language: n.language || '', touchPoints: n.maxTouchPoints || 0,
    screen: [win.screen?.width, win.screen?.height], pixelRatio: win.devicePixelRatio, window: [win.innerWidth, win.innerHeight],
    visualViewport: v ? viewportInfo(win) : null,
    supports: {visualViewport: !!v, beforeinput: typeof win.InputEvent === 'function' && 'getTargetRanges' in win.InputEvent.prototype}
  };
}
export function viewportInfo(win) {
  const v = win.visualViewport, r = x => Math.round(x * 10) / 10;
  return {width: r(v.width), height: r(v.height), top: r(v.offsetTop), scale: r(v.scale), windowHeight: win.innerHeight};
}

/** Points and bonus before → after one change, with the decision for every submission now in the text. */
export function scoreChange(before, after) {
  return {
    text: after.value, position: after.progress, total: after.total,
    points: after.points, pointsChange: after.points - before.points, bonus: after.bonus, bonusChange: after.bonus - before.bonus,
    submissions: after.submissions.map(s => ({text: s.text, at: s.start, bonus: s.reason === 'awarded', reason: s.reason}))
  };
}
