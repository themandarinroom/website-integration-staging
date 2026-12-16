// Recording tasks for Pinyin Management: pure functions, no DOM, no audio, no Firebase.
// Content comes only from the accepted student content registry (pinyin/initials-content.mjs): there is no second
// list of initials or words. Each chart (Initials now; Finals and Tones later) registers how its slots are described.
import {CHART_ID as INITIALS_CHART_ID, INITIALS, RECORDING_SLOTS as INITIALS_SLOTS} from '../pinyin/initials-content.mjs';

export const ROLE_LABELS = Object.freeze({initial: 'Initial sound', example: 'Example word'});

// Charts shown as tabs. Only Initials has a registry in v0.1; Finals and Tones stay Coming soon.
export const CHARTS = Object.freeze([
  Object.freeze({id: 'initials', title: 'Initials', chinese: '声母', available: true}),
  Object.freeze({id: 'finals', title: 'Finals', chinese: '韵母', available: false}),
  Object.freeze({id: 'tones', title: 'Tones', chinese: '声调', available: false})
]);

// Chart registry: a future chart adds {slots, describe} here; the recorder, store and session stay unchanged.
const REGISTRY = Object.freeze({
  [INITIALS_CHART_ID]: Object.freeze({
    slots: INITIALS_SLOTS,
    describe(slot) {
      const entry = INITIALS.find(item => item.initial === slot.initial);
      return {
        symbol: entry.initial, emoji: entry.emoji, hanzi: entry.hanzi, pinyin: entry.pinyin, colour: entry.colour,
        prompt: slot.role === 'initial' ? entry.initial : entry.pinyin
      };
    }
  })
});

export function tasksFor(chartId) {
  const chart = REGISTRY[chartId];
  if (!chart) return [];
  return chart.slots.map((slot, index) => Object.freeze({
    id: slot.id, chartId: slot.chartId, initial: slot.initial, role: slot.role, roleLabel: ROLE_LABELS[slot.role],
    position: index + 1, total: chart.slots.length, ...chart.describe(slot)
  }));
}

export const FILTERS = Object.freeze([
  Object.freeze({id: 'all', label: 'All recordings'}),
  Object.freeze({id: 'initial', label: 'Initial sounds only'}),
  Object.freeze({id: 'example', label: 'Example words only'}),
  Object.freeze({id: 'missing', label: 'Missing recordings only'})
]);

// `hasDraft(id)` says whether a slot has a saved (local) draft.
export function filterTasks(tasks, filterId, hasDraft = () => false) {
  if (filterId === 'initial' || filterId === 'example') return tasks.filter(task => task.role === filterId);
  if (filterId === 'missing') return tasks.filter(task => !hasDraft(task.id));
  return tasks.slice();
}

export function progress(tasks, hasDraft = () => false) {
  const total = tasks.length, saved = tasks.filter(task => hasDraft(task.id)).length;
  return {total, saved, remaining: total - saved, percent: total ? Math.round(saved / total * 100) : 0};
}

// Adjacent slot in the visible list. Returns null at either end (no wrap-around).
export function adjacentId(list, currentId, step) {
  const index = list.findIndex(task => task.id === currentId);
  if (index < 0) return list[0]?.id ?? null;
  return list[index + step]?.id ?? null;
}

// Next slot after `currentId` (in recording order) that still has no draft; wraps to the start once.
export function nextMissingId(tasks, currentId, hasDraft = () => false) {
  const start = Math.max(0, tasks.findIndex(task => task.id === currentId));
  for (let offset = 1; offset <= tasks.length; offset++) {
    const task = tasks[(start + offset) % tasks.length];
    if (task.id !== currentId && !hasDraft(task.id)) return task.id;
  }
  return null;
}
