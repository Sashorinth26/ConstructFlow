// An edit may hold only what was really sent. Owner: M3.
// Zod fills a ".default()" in for a field that is missing, also after ".partial()", so
// saving its result would silently change fields the user never touched.

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// checked: the result of the schema. sent: what the browser sent.
export function onlySent(checked, sent) {
  if (Array.isArray(checked) && Array.isArray(sent)) {
    return checked.map((item, index) => onlySent(item, sent[index]));
  }
  if (!isObject(checked) || !isObject(sent)) return checked;
  return Object.fromEntries(
    Object.entries(checked)
      .filter(([name]) => Object.hasOwn(sent, name))
      .map(([name, value]) => [name, onlySent(value, sent[name])]),
  );
}
