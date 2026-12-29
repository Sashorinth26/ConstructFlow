// The purchase orders of one requisition, on its page (design/06). Owner: M1.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card } from '../../../shared/ui/styles.js';
import { ordersOfRequisition } from '../api/orderApi.js';
import { OrderStatus } from './badges.jsx';

export function RequisitionOrders({ requisition }) {
  const found = useQuery({
    queryKey: ['purchaseOrders', 'list', 'requisition', requisition.id],
    queryFn: () => ordersOfRequisition(requisition.id),
  });
  return (
    <section className={card} aria-label="Purchase orders">
      <h2 className="mb-2 font-bold">Purchase orders</h2>
      {found.isPending && <LoadingState />}
      {found.error && <ErrorState error={found.error} onRetry={found.refetch} />}
      {found.data?.items.length === 0 && <p className="text-muted">Nothing was ordered yet.</p>}
      <ul className="space-y-2">
        {found.data?.items.map((order) => (
          <li key={order.id} className="flex flex-wrap items-center gap-2">
            <Link to={`/purchase-orders/${order.id}`} className="font-semibold text-positive underline">
              {order.number}
            </Link>
            <OrderStatus status={order.status} />
            <span className="break-words text-sm text-muted">{order.supplier.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
