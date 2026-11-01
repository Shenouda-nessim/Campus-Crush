// The "date with Dev" event. Everything for it lives in: app/event/, app/api/event/, app/admin/event/, plus one line each
// in app/pick/page.js (EventBanner), app/page.js (landing note), the Terms/Privacy sections, app/api/cleanup and
// app/api/delete-account (the eventEntries lines), and next.config.mjs (the /dev link).
//
// To switch it off right away: set `on` to false and deploy. To remove it for good: delete those files and lines, and
// delete the `eventEntries` collection in the database (the daily cleanup also deletes it a week after the event).
export const EVENT = {
  on: false,
  id: "dev",
  person: "Dev R. Gupta",
  closesAt: Date.parse("2026-10-30T22:00:00Z"), // Friday, October 30, 6 PM Eastern
  keepDays: 7,                                    // entries are deleted this long after the event closes
};

export const eventOpen = (now = Date.now()) => EVENT.on && now < EVENT.closesAt;
