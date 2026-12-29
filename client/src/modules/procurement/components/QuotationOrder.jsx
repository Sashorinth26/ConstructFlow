// The order of a selected quotation, or the way to make one (M1.5). Owner: M1.
import { can } from '@constructflow/shared/src/roles.js';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { ordersOfQuotation } from '../api/orderApi.js';

export function QuotationOrder({ quotation, user }) {
  const found = useQuery({
    queryKey: ['purchaseOrders', 'list', 'quotation', quotation.id],
    queryFn: () => ordersOfQuotation(quotation.id),
  });
  if (!found.data) return null;
  // At most one order that is not cancelled.
  const order = found.data.items.find((entry) => entry.status !== 'CANCELLED');
  if (order) {
    return (
      <p>
        Ordered with{' '}
        <Link to={`/purchase-orders/${order.id}`} className="font-semibold text-positive underline">
          {order.number}
        </Link>
      </p>
    );
  }
  if (quotation.requisitionCancelled || quotation.released || !can(user.roles, 'procurement.order.prepare')) return null;
  return (
    <p>
      <Link to={`/purchase-orders/new?quotation=${quotation.id}`} className="font-semibold text-positive underline">
        Create purchase order
      </Link>
    </p>
  );
}
