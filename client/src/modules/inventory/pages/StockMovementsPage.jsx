// Every change of a warehouse quantity (M2.2). Owner: M2.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { dateTime } from '../../../shared/format/dates.js';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { Pagination } from '../../../shared/ui/Pagination.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card } from '../../../shared/ui/styles.js';
import { stockApi } from '../api/stockApi.js';

const TYPES = {
  OPENING: 'Opening stock',
  OPENING_REVERSAL: 'Opening reversed',
  GOODS_RECEIPT: 'Goods receipt',
  GOODS_RECEIPT_REVERSAL: 'Goods receipt reversed',
  ISSUE: 'Sent to site',
  ISSUE_REVERSAL: 'Dispatch reversed',
  TRANSIT_RETURN: 'Found goods returned',
};
const columns = [
  { key: 'material', label: 'Material', render: (m) => m.material.name },
  { key: 'time', label: 'Date', render: (m) => dateTime(m.time) },
  { key: 'type', label: 'Type', render: (m) => TYPES[m.type] ?? m.type },
  { key: 'warehouse', label: 'Warehouse', render: (m) => m.warehouse.name },
  {
    key: 'quantity',
    label: 'In or out',
    numeric: true,
    render: (m) => `${m.quantity.startsWith('-') ? '' : '+'}${m.quantity} ${m.material.unit}`,
  },
  { key: 'quantityAfter', label: 'Afterwards', numeric: true, render: (m) => `${m.quantityAfter} ${m.material.unit}` },
];
const PAGE_SIZE = 25;

export function StockMovementsPage() {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const list = useQuery({
    queryKey: ['stock', 'movements', page],
    queryFn: () => stockApi.movements({ page, pageSize: PAGE_SIZE }),
  });
  return (
    <>
      <p className="mb-2">
        <Link to="/stock" className="font-semibold text-positive underline">
          Back to stock
        </Link>
      </p>
      <PageHeader title="Stock movements" description="Nothing here is edited or deleted." />
      <section className={card} aria-label="Stock movements">
        {list.isPending && <LoadingState />}
        {list.error && <ErrorState error={list.error} onRetry={list.refetch} />}
        {list.data?.total === 0 && <EmptyState message="There is no movement yet." />}
        {list.data?.total > 0 && (
          <>
            <DataTable
              caption="Stock movements"
              columns={columns}
              rows={list.data.items}
              onOpen={(row) => navigate(`/stock?id=${row.stockBalanceId}`)}
            />
            <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={setPage} />
          </>
        )}
      </section>
    </>
  );
}
