const seoulDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function getSeoulDate(now = new Date()) {
  const parts = Object.fromEntries(seoulDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getAvailableMeetings(events, today = getSeoulDate()) {
  return events.filter((event) => {
    if (!event.id || !/^\d{4}-\d{2}-\d{2}$/.test(event.date || '')) return false;
    const date = new Date(`${event.date}T00:00:00Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== event.date) return false;
    return event.date >= today && ['scheduled', 'open', undefined, null, ''].includes(event.status);
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '') || String(a.id).localeCompare(String(b.id)));
}

export function resolveMeetingId(events, preferredId) {
  return events.find((event) => String(event.id) === String(preferredId))?.id ?? events[0]?.id ?? '';
}

export function formatMeetingOption(event) {
  const weekday = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', weekday: 'short',
  }).format(new Date(`${event.date}T00:00:00Z`));
  return `${event.date} (${weekday})${event.title ? ` · ${event.title}` : ''}`;
}
