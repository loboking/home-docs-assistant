function escapeText(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;');
}
function makeCalendar(tasks) {
  const events = tasks.filter(task => task.status !== 'review' && task.date_verified && /^\d{4}-\d{2}-\d{2}$/.test(task.date));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//doubledsoft//Household Assistant//KO',
    ...events.flatMap(task => [
      'BEGIN:VEVENT', 'UID:' + task.id + '@household.local',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'),
      'DTSTART;VALUE=DATE:' + task.date.replace(/-/g, ''),
      'SUMMARY:' + escapeText(task.title), 'DESCRIPTION:' + escapeText(task.date_evidence), 'END:VEVENT',
    ]), 'END:VCALENDAR', ''].join('\r\n');
}
module.exports = { makeCalendar };
