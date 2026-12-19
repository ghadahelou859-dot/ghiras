const id = 48291;
const body = "لحظة هادئة لوردك اليومي";

export function parseTime(value) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
    throw new RangeError("Invalid reminder time");
  const [hour, minute] = value.split(":").map(Number);
  return { hour, minute };
}

// A single device slot, serialized so logging out while a permission prompt
// is visible cannot leave the previous account's alarm behind.
export function scheduler(plugin) {
  let pending = Promise.resolve();
  return function update(enabled, time, interactive = false) {
    const job = async () => {
      const on = enabled ? parseTime(time) : null;
      await plugin.cancel({ notifications: [{ id }] });
      if (!enabled) return true;
      let { display } = await plugin.checkPermissions();
      if (display !== "granted" && interactive)
        ({ display } = await plugin.requestPermissions());
      if (display !== "granted") return false;
      await plugin.schedule({
        notifications: [
          { id, title: "غِراس", body, schedule: { on, repeats: true } },
        ],
      });
      return true;
    };
    pending = pending.then(job, job);
    return pending;
  };
}

// Floating local time follows the user's timezone. No identifiers or counts.
export function calendar(time, now = new Date()) {
  const { hour, minute } = parseTime(time);
  const start = new Date(now);
  start.setHours(hour, minute, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 1);
  const pad = (n) => String(n).padStart(2, "0");
  const date =
    start.getFullYear() + pad(start.getMonth() + 1) + pad(start.getDate());
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ghiras//Daily Reminder//AR",
    "BEGIN:VEVENT",
    "UID:daily-reminder@ghiras.app",
    "DTSTAMP:" +
      now
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, ""),
    "DTSTART:" + date + "T" + pad(hour) + pad(minute) + "00",
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:غِراس",
    "CLASS:PRIVATE",
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + body,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
