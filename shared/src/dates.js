// Business dates are Sri Lanka dates (D37). Owner: M1.
const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// The day in Sri Lanka at this moment, as "2026-12-31".
export const businessDay = (date = new Date()) => format.format(date);
