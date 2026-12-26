// Times are saved in UTC and shown in Sri Lanka time. Owner: M3.
const format = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Colombo',
});

export const dateTime = (value) => format.format(new Date(value));

const dayFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

// A day without a time, saved as "2026-12-31".
export const day = (value) => (value ? dayFormat.format(new Date(`${value}T00:00:00Z`)) : 'Not set');
