// A status as a word on a colour, never a colour alone (design/06, rule 9). Owner: M3.
export function StatusBadge({ active }) {
  return (
    <span
      className={`inline-block rounded-md px-2.5 py-0.5 text-sm font-semibold ${active ? 'bg-positive-soft text-positive' : 'bg-page text-muted'}`}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}
