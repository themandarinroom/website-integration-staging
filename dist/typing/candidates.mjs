// Pinyin → Chinese candidates for the on-screen keyboard. Pure; the word list is passed in.
// It never sees the exercise: ranking depends only on the pinyin and general word frequency, so the right answer is
// first only when it is also the most common choice. It knows nothing about points or bonus units.

const BEAM = 8;             // conversions kept per position
const SENTENCES = 5;        // whole-input conversions offered…
const SENTENCE_SPREAD = 45; // …unless they are far less likely than the best one
const MAX_CANDIDATES = 120;
const WORD_COST = 12;       // small cost per word: prefer fewer, longer words
const PARTIAL_COST = 25;    // the last syllable is not finished yet
export const MAX_LETTERS = 60;

export function parseLexicon(text) {
  const words = new Map(); // 'xi huan' → [[word, cost], …], most common first
  const syllables = new Set();
  let longest = 1;
  for (const line of text.split('\n')) {
    const bar = line.indexOf('|');
    if (bar < 0) continue;
    const key = line.slice(0, bar);
    const parts = key.split(' ');
    parts.forEach(s => syllables.add(s));
    longest = Math.max(longest, parts.length);
    words.set(key, line.slice(bar + 1).split(' ').map(item => { const [, word, cost] = /^(\D+)(\d+)$/.exec(item); return [word, Number(cost)]; }));
  }
  // Interjections that are single consonants would split real syllables (n + a…).
  for (const s of ['m', 'n', 'ng', 'hm', 'hng']) syllables.delete(s);
  return {words, syllables: [...syllables].sort(), valid: syllables, longest};
}

/** Letters as typed → letters used for look-up (ü and v are the same key; jü/qü/xü/yü are written with u). */
export const normalise = letters => letters.toLowerCase().replace(/ü/g, 'v').replace(/([jqxy])v/g, '$1u').replace(/([ln])ue/g, '$1ve');

export function createCandidateEngine(lexicon) {
  // The source list spells lüe/nüe as "lue/nue"; accept both spellings.
  const valid = s => lexicon.valid.has(s) || ((s === 'lve' || s === 'nve') && lexicon.valid.has(s[0] + 'ue'));
  const spell = s => s === 'lve' ? 'lue' : s === 'nve' ? 'nue' : s;

  // Syllables that may start at each position: {end, options, partial}.
  function lattice(input) {
    const edges = [];
    for (let i = 0; i < input.length; i++) {
      edges[i] = [];
      if (input[i] === "'") continue;
      for (let end = i + 1; end <= Math.min(input.length, i + 6); end++) {
        const part = input.slice(i, end);
        if (part.includes("'")) break;
        let next = end;
        while (input[next] === "'") next++;
        if (valid(part)) edges[i].push({end: next, options: [spell(part)], partial: false});
        else if (end === input.length) {
          const options = lexicon.syllables.filter(s => s.startsWith(part));
          if (options.length) edges[i].push({end, options, partial: true});
        }
      }
    }
    return edges;
  }

  // Every word that starts at position i: {end, word, cost, count (syllables), key}.
  function wordsFrom(edges, start) {
    const found = [];
    const walk = (at, keys, partial) => {
      if (keys.length) for (const key of keys) for (const [word, cost] of lexicon.words.get(key) || [])
        found.push({end: at, word, cost: cost + (partial ? PARTIAL_COST : 0), count: key.split(' ').length, key, partial});
      if (partial || (keys.length && keys[0].split(' ').length >= lexicon.longest)) return;
      for (const edge of edges[at] || []) walk(edge.end, edge.options.flatMap(s => keys.length ? keys.map(k => `${k} ${s}`) : [s]), edge.partial);
    };
    walk(start, [], false);
    return found.sort((a, b) => a.cost - b.cost);
  }

  function convert(letters) {
    const input = normalise(letters);
    let first = 0;
    while (input[first] === "'") first++;
    const edges = lattice(input);
    const from = [];
    const at = i => from[i] ||= wordsFrom(edges, i);
    const best = Array.from({length: input.length + 1}, () => []);
    best[first] = [{text: '', cost: 0, keys: [], words: 0}];
    for (let i = first; i < input.length; i++) {
      if (!best[i].length) continue;
      for (const w of at(i)) for (const path of best[i]) {
        const slot = best[w.end];
        const cost = path.cost + w.cost + WORD_COST;
        if (slot.length >= BEAM && slot[slot.length - 1].cost <= cost) break;
        const text = path.text + w.word;
        const old = slot.findIndex(p => p.text === text);
        if (old >= 0) { if (slot[old].cost <= cost) continue; slot.splice(old, 1); }
        slot.push({text, cost, keys: [...path.keys, w.key], words: path.words + 1, partial: w.partial});
        slot.sort((a, b) => a.cost - b.cost);
        if (slot.length > BEAM) slot.length = BEAM;
      }
    }
    return {input, first, at, best};
  }

  /** Candidates for the letters typed so far: [{text, letters}], letters = how much of the input it uses. */
  function candidates(letters) {
    if (!letters) return [];
    const {input, first, at, best} = convert(letters);
    if (first >= input.length) return [];
    const out = new Map();
    const add = (text, end) => { if (out.size < MAX_CANDIDATES && !out.has(text)) out.set(text, {text, letters: end}); };
    // 1. The whole input: dictionary words and the best multi-word conversions, by cost.
    const whole = [
      ...at(first).filter(w => w.end === input.length).slice(0, 40).map(w => ({text: w.word, cost: w.cost + WORD_COST, single: w.count === 1})),
      ...best[input.length].slice(0, SENTENCES).filter(p => p.words > 1 && p.cost <= best[input.length][0].cost + SENTENCE_SPREAD)
    ].sort((a, b) => a.cost - b.cost);
    whole.forEach(c => add(c.text, input.length));
    // 2. Words, then characters, for the beginning of the input: longest first, most common first.
    at(first).filter(w => w.end < input.length).sort((a, b) => b.count - a.count || a.cost - b.cost).forEach(w => add(w.word, w.end));
    return [...out.values()];
  }

  /** How the letters read as syllables, for display: "woxih" → "wo xi h". */
  function segment(letters) {
    const {input, first, best} = convert(letters);
    for (let end = input.length; end > first; end--) {
      const path = best[end][0];
      if (!path) continue;
      const parts = [];
      let at = first;
      for (const syllable of path.keys.join(' ').split(' ')) {
        while (input[at] === "'") at++;
        const length = Math.min(syllable.length, input.length - at);
        parts.push(input.slice(at, at + length)); at += length;
      }
      const rest = input.slice(end);
      if (rest) parts.push(rest);
      return parts.join(' ').replace(/v/g, 'ü');
    }
    return letters.replace(/v/g, 'ü');
  }

  return {candidates, segment};
}
