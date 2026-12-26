// A status as a word on a colour, never a colour alone (design/06, rule 9). Owner: M3.
const TONES = {
  positive: 'bg-positive-soft text-positive',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  muted: 'bg-page text-muted',
};

// Either "active" (true or false), or a "label" with its "tone".
export function StatusBadge({ active, label, tone }) {
  const shown = label ?? (active ? 'Active' : 'Inactive');
  const colours = TONES[tone ?? (active ? 'positive' : 'muted')];
  return (
    <span className={`inline-block rounded-md px-2.5 py-0.5 text-sm font-semibold ${colours}`}>{shown}</span>
  );
}
