// Listening Break for the Hanzi pages with sound (owner, 31 Dec 2026): the 5th tap on speaker buttons within 2 seconds, on one
// character or several, starts a 30-second break. Only the sound rests: everything else keeps working.
// The logic is the Listen Guard of the Vocabulary Library (tools/bingo-board/listen-guard.mjs), copied unchanged because
// this site loads no code from another site. One break for all these pages, with its own storage key: only the time at
// which the break ends is stored, so a refresh or another page cannot end it early.
import {createListenGuard} from './listen-guard.mjs?v=radicals-i-3';
export const SIGHT_LISTEN_GUARD = Object.freeze({TAP_LIMIT: 5, WINDOW_MS: 2000, COOLDOWN_MS: 30000, STORAGE_KEY: 'tmr-sight-characters-listen-break-until'});

export function createListeningBreak({now, storage} = {}) {
  const make = () => createListenGuard({config: SIGHT_LISTEN_GUARD, now, storage});
  let guard = make();
  // Pick up a break that was started in another tab.
  const active = () => { if (!guard.active()) { const stored = make(); if (stored.active()) guard = stored; } return guard.active(); };
  return {
    /** One tap on a speaker button: true when the sound may play. */
    request: () => !active() && guard.tap() === 'allowed',
    /** Whole seconds left, 0 when there is no break. */
    secondsLeft: () => active() ? Math.ceil(guard.remainingMs() / 1000) : 0
  };
}
/** The one break of this visit: it goes on when the learner opens another page. */
export const listeningBreak = createListeningBreak();
