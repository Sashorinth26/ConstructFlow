// Times are saved in UTC and shown in Sri Lanka time. Owner: M3.
const format = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Colombo',
});

export const dateTime = (value) => format.format(new Date(value));
