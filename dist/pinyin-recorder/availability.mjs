// Release gate for the teacher Pinyin recorder (/pinyin-recorder.html) and its Admin Dashboard link.
// The production build (scripts/build-production.mjs) rewrites the next line to false: the live site keeps
// `Permissions-Policy: microphone=()` until the reviewed Hosting header change (Option A) is approved and deployed.
export const PINYIN_RECORDER_AVAILABLE = true; // Staging preview build only (recorder).
