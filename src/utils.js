/** Small pure helpers — unit-tested in tests/utils.test.js. */

/** 187 -> "3:07", 3725 -> "1:02:05", null/0 -> "LIVE" */
export function formatDuration(totalSeconds) {
  if (!totalSeconds || !Number.isFinite(totalSeconds) || totalSeconds <= 0) return 'LIVE';
  const s = Math.floor(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Clamp a user volume percentage to 0–150 (Hade-style boost allowed). */
export function clampVolume(percent) {
  if (!Number.isFinite(percent)) return 100;
  return Math.min(150, Math.max(0, Math.round(percent)));
}

/** Text progress bar, e.g. progressBar(30, 120) -> "▬▬▬🔘▬▬▬▬▬▬▬▬" */
export function progressBar(elapsedSec, durationSec, size = 12) {
  if (!durationSec || durationSec <= 0) return '🔘' + '▬'.repeat(size - 1);
  const ratio = Math.min(1, Math.max(0, elapsedSec / durationSec));
  const pos = Math.min(size - 1, Math.floor(ratio * size));
  return '▬'.repeat(pos) + '🔘' + '▬'.repeat(size - pos - 1);
}

/** Fisher–Yates shuffle. `rng` is injectable so tests are deterministic. */
export function shuffleArray(arr, rng = Math.random) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function truncate(text, max = 60) {
  if (!text) return 'Unknown title';
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
