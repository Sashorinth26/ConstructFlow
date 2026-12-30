// The stock of the warehouse for each line of an open request, and reserving free stock for
// what nothing claims yet (D159). The server decides how much; this only shows it. It reads
// and calls the reservation addresses of M2. Owner: M3.
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '../../../shared/api/apiClient.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, secondaryButton } from '../../../shared/ui/styles.js';

export function StockForRequest({ requestId, roles }) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState({});
  // A new key after each success: pressing twice sends the same key.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const stock = useQuery({
    queryKey: ['reservations', requestId],
    queryFn: () => api('GET', `/reservations/requests/${requestId}`),
  });
  const reload = () =>
    Promise.all(['reservations', 'site-requests'].map((name) => queryClient.invalidateQueries({ queryKey: [name] })));
  const reserve = useMutation({
    mutationFn: ({ line, quantity }) =>
      api(
        'POST',
        '/reservations',
        { siteRequestLineId: line.siteRequestLineId, quantity, version: stock.data.version },
        { 'idempotency-key': key },
      ),
    onSuccess: async () => {
      setKey(crypto.randomUUID());
      setTyped({});
      await reload();
    },
    // What the page shows may be old: read it again.
    onError: reload,
  });

  if (stock.isPending) return <LoadingState />;
  if (stock.error) return <ErrorState error={stock.error} onRetry={stock.refetch} />;
  const may = can(roles, 'inventory.stock.reserve');
  const amount = (name) => (line) => `${line[name]} ${line.material.unit}`;
  const open = stock.data.lines.filter((line) => Number(line.canReserve) > 0);
  return (
    <section className={`${card} space-y-3`} aria-label="Stock for this request">
      <h2 className="text-lg font-semibold">Stock for this request</h2>
      <DataTable
        caption="Stock for each line"
        rows={stock.data.lines.map((line) => ({ ...line, id: line.siteRequestLineId }))}
        columns={[
          { key: 'material', label: 'Material', render: (line) => line.material.name },
          { key: 'free', label: 'Free stock', numeric: true, render: amount('free') },
          { key: 'reserved', label: 'Reserved', numeric: true, render: amount('reserved') },
          { key: 'buying', label: 'Being bought', numeric: true, render: amount('buying') },
          { key: 'unclaimed', label: 'Short, not being bought', numeric: true, render: amount('unclaimed') },
          { key: 'sent', label: 'Sent', numeric: true, render: amount('sent') },
        ]}
      />
      <p className="text-sm text-muted">A reservation ends only when the goods are sent or the request is closed.</p>
      {reserve.isSuccess && <Alert tone="positive">Reserved.</Alert>}
      {reserve.error && <ErrorState error={reserve.error} />}
      {may &&
        open.map((line) => (
          <form
            key={line.siteRequestLineId}
            noValidate
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const quantity = (typed[line.siteRequestLineId] ?? '').trim();
              if (quantity && !reserve.isPending) reserve.mutate({ line, quantity });
            }}
          >
            <FormField
              label={`Reserve (${line.material.name})`}
              hint={`At most ${line.canReserve} ${line.material.unit}`}
              inputMode="decimal"
              value={typed[line.siteRequestLineId] ?? ''}
              onChange={(event) => setTyped({ ...typed, [line.siteRequestLineId]: event.target.value })}
            />
            <button type="submit" className={secondaryButton} disabled={reserve.isPending}>
              Reserve free stock
            </button>
          </form>
        ))}
    </section>
  );
}
