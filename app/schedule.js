// The weekly reveal: every Friday at 6:00 PM New York time (America/New_York, daylight saving aware).
// Used by both the browser (countdowns) and the server (deciding what is revealed).
const TZ = "America/New_York";
export const REVEAL_DOW = 5; // Friday (0 = Sunday)
export const REVEAL_HOUR = 18;
export const MATCH_WINDOW_MS = 48 * 60 * 60 * 1000;

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short",
});

// Wall-clock parts in New York for an instant.
function nyParts(ms) {
  const v = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { y: +v.year, m: +v.month, d: +v.day, h: +v.hour, mi: +v.minute, s: +v.second, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(v.weekday) };
}

// Offset (in minutes) of New York from UTC at an instant, e.g. -300 in winter.
function offsetMin(ms) {
  const p = nyParts(ms);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - ms) / 60000);
}

// The instant when it is y-m-d h:mi on a New York wall clock.
function wallToEpoch(y, m, d, h, mi) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const t = guess - offsetMin(guess) * 60000;
  return guess - offsetMin(t) * 60000;
}

function revealOnOrBefore(now) {
  const p = nyParts(now);
  let back = (p.dow - REVEAL_DOW + 7) % 7;
  for (let i = 0; i < 2; i++, back += 7) {
    const day = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
    const t = wallToEpoch(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), REVEAL_HOUR, 0);
    if (t <= now) return { t, y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate() };
  }
}

// The most recent reveal (now or in the past).
export const lastReveal = (now = Date.now()) => revealOnOrBefore(now).t;

// The next reveal after `now`.
export function nextReveal(now = Date.now()) {
  const last = revealOnOrBefore(now);
  const day = new Date(Date.UTC(last.y, last.m - 1, last.d + 7));
  return wallToEpoch(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), REVEAL_HOUR, 0);
}

// ISO-ish week label used to count "joined this week" (weeks start Saturday after the reveal).
export const weekKey = (now = Date.now()) => String(lastReveal(now));
