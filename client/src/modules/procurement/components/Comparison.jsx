// The comparison of the quotations of one request (design/06): total, price for each
// material, score parts, weights and rank, with the choice of the officer. The server
// calculates everything and ranks again when an offer is chosen. Owner: M1.
import { can } from '@constructflow/shared/src/roles.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { comparisonOf, quotationApi } from '../api/quotationApi.js';
import { QuotationMarks, QuotationStatus } from './badges.jsx';

const points = (value) => value.toFixed(1);

const selectStep = (offer) => {
  const base = { title: `Select ${offer.supplier.name}?`, label: 'Select', done: 'Selected.' };
  const closes = 'The request is closed and the other offers end. This cannot be undone.';
  return offer.scoring.rank === 1
    ? { ...base, message: closes }
    : { ...base, message: `This offer is ranked ${offer.scoring.rank}, not first: give a reason. ${closes}`, reason: true };
};

export function Comparison({ rfqId, user }) {
  const queryClient = useQueryClient();
  const found = useQuery({ queryKey: ['quotations', 'comparison', rfqId], queryFn: () => comparisonOf(rfqId) });
  const offers = found.data?.offers ?? [];
  const steps = useSteps({
    steps: Object.fromEntries(offers.filter((o) => o.scoring).map((offer) => [offer.id, selectStep(offer)])),
    send: (id, reason) =>
      quotationApi.step(id, 'select', { version: offers.find((o) => o.id === id).version, reason }),
    queryKey: 'quotations',
    // The request is closed by a selection.
    onSaved: () => queryClient.invalidateQueries({ queryKey: ['rfqs'] }),
  });

  if (found.isPending) return <LoadingState />;
  if (found.error) return <ErrorState error={found.error} onRetry={found.refetch} />;
  const data = found.data;
  const { weights, selectedId } = data;
  const mayChoose =
    can(user.roles, 'procurement.quotation.select') && !selectedId && ['SENT', 'CLOSED'].includes(data.rfqStatus);
  const chosen = offers.find((offer) => offer.id === selectedId);
  const price = (offer, rfqLineId) => offer.lines.find((line) => line.rfqLineId === rfqLineId)?.netUnitPrice;

  return (
    <section className={card} aria-label="Comparison">
      <h2 className="mb-1 font-bold">Comparison of quotations</h2>
      {offers.length > 0 && (
        <p className="mb-3 text-sm text-muted">
          Weights: price {weights.price}, delivery {weights.delivery}, quality {weights.quality}. Prices in LKR, after
          discount.
        </p>
      )}
      <div className="mb-3 space-y-2 empty:hidden">
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && <ErrorState error={steps.error} />}
        {chosen && (
          <Alert tone="positive">
            {chosen.supplier.name} was selected by {chosen.selection.by}: score {points(chosen.selection.score)}, rank{' '}
            {chosen.selection.rank} of {chosen.selection.compared}.
            {chosen.selection.reason && ` Reason: ${chosen.selection.reason}`}
          </Alert>
        )}
      </div>
      {offers.length === 0 ? (
        <p className="text-muted">No quotation is recorded yet.</p>
      ) : (
        <DataTable
          caption="Offers, best first"
          rows={offers}
          columns={[
            {
              key: 'supplier',
              label: 'Supplier',
              render: (offer) => (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <Link to={`/quotations/${offer.id}`} className="font-semibold text-positive underline">
                    {offer.supplier.name}
                  </Link>
                  <QuotationMarks quotation={offer} />
                  {!offer.supplier.active && <span className="text-sm text-muted">(inactive)</span>}
                </span>
              ),
            },
            { key: 'rank', label: 'Rank', render: (o) => o.scoring?.rank ?? '—' },
            { key: 'score', label: 'Score', numeric: true, render: (o) => (o.scoring ? points(o.scoring.score) : '—') },
            {
              key: 'parts',
              label: 'Price + delivery + quality',
              render: (o) =>
                o.scoring
                  ? `${points(o.scoring.price)} + ${points(o.scoring.delivery)} + ${points(o.scoring.quality)}`
                  : '—',
            },
            ...data.lines.map((line) => ({
              key: line.id,
              label: `${line.material.name} per ${line.material.unit}`,
              numeric: true,
              render: (offer) => price(offer, line.id),
            })),
            { key: 'deliveryCharge', label: 'Delivery charge', numeric: true },
            { key: 'total', label: 'Total', numeric: true },
            { key: 'deliveryDays', label: 'Days', numeric: true },
            { key: 'rating', label: 'Rating', render: (o) => (o.rating === null ? 'New, counted as 3.0' : `${o.rating} of 5`) },
            { key: 'status', label: 'Status', render: (o) => <QuotationStatus status={o.status} /> },
            ...(mayChoose
              ? [
                  {
                    key: 'choose',
                    label: 'Choice',
                    render: (offer) =>
                      offer.scoring && offer.supplier.active ? (
                        <button
                          type="button"
                          className={primaryButton}
                          disabled={steps.busy}
                          onClick={() => steps.ask(offer.id)}
                          aria-label={`Select ${offer.supplier.name}`}
                        >
                          Select
                        </button>
                      ) : (
                        '—'
                      ),
                  },
                ]
              : []),
          ]}
        />
      )}
      {steps.dialog}
    </section>
  );
}
