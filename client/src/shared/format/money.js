// "1234567.50" as "LKR 1,234,567.50". The text is only regrouped, never calculated with.
// Owner: M4.
export const rupees = (text) => `LKR ${text.replace(/\B(?=(\d{3})+\.)/g, ',')}`;
