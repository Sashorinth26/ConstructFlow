// The goods receipts of one purchase order, on its details page (design/06). Read only:
// receipts belong to M2. Owner: M1.
import { RECEIPT_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { day } from '../../../shared/format/dates.js';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, secondaryButton } from '../../../shared/ui/styles.js';
import { receiptsOfOrder } from '../api/orderApi.js';

export function OrderReceipts({ orderId, canReceive }) {
  const list = useQuery({ queryKey: ['goodsReceipts', 'ofOrder', orderId], queryFn: () => receiptsOfOrder(orderId) });
  return (
    <section className={card} aria-label="Goods receipts">
      <h2 className="mb-2 font-bold">Goods receipts</h2>
      {list.isPending && <LoadingState />}
      {list.error && <ErrorState error={list.error} onRetry={list.refetch} />}
      {list.data?.items.length === 0 && <p className="text-sm text-muted">Nothing has been received yet.</p>}
      <ul className="space-y-1">
        {list.data?.items.map((receipt) => (
          <li key={receipt.id}>
            <Link to={`/goods-receipts/${receipt.id}`} className="font-semibold text-positive underline">
              {receipt.number}
            </Link>{' '}
            {day(receipt.receivedDate)}, {RECEIPT_STATUSES[receipt.status]}
          </li>
        ))}
      </ul>
      {canReceive && (
        <p className="mt-3">
          <Link to={`/goods-receipts/new?order=${orderId}`} className={`${secondaryButton} inline-block`}>
            Receive goods
          </Link>
        </p>
      )}
    </section>
  );
}
