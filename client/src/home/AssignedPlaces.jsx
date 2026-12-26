// The projects, sites and warehouses on the user's record (D33). Owner: M3.
// Shown by their IDs for now; the names are on the Projects and Warehouses pages.
import { card } from '../shared/ui/styles.js';

const KINDS = [
  ['Projects', 'projectIds'],
  ['Sites', 'siteIds'],
  ['Warehouses', 'warehouseIds'],
];

export function AssignedPlaces({ user }) {
  const any = KINDS.some(([, field]) => user[field].length > 0);
  return (
    <section className={card} aria-labelledby="places">
      <h2 id="places" className="mb-3 text-lg font-bold">
        Assigned places
      </h2>
      <dl className="space-y-3">
        {KINDS.map(([label, field]) => (
          <div key={field}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="break-all">
              {user[field].length === 0 ? 'None assigned' : user[field].join(', ')}
            </dd>
          </div>
        ))}
      </dl>
      {any && (
        <p className="mt-3 text-sm text-muted">
          They are shown by their record IDs for now.
        </p>
      )}
    </section>
  );
}
