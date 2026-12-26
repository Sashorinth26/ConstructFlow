// Quantity, average price and value of warehouse stock (M4, D105). Owner: M4.
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../shared/api/apiClient.js';
import { rupees } from '../../../shared/format/money.js';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card } from '../../../shared/ui/styles.js';

const columns = [
  { key: 'material', label: 'Material', render: (row) => row.material.name },
  { key: 'warehouse', label: 'Warehouse', render: (row) => row.warehouse.name },
  { key: 'quantity', label: 'Quantity', numeric: true, render: (row) => `${row.quantity} ${row.material.unit}` },
  { key: 'averageCost', label: 'Average cost', numeric: true, render: (row) => rupees(row.averageCost) },
  { key: 'value', label: 'Value', numeric: true, render: (row) => rupees(row.value) },
];
const withId = (row) => ({ ...row, id: `${row.warehouse.warehouseId}-${row.material.materialId}` });

export function StockValuePage() {
  const report = useQuery({ queryKey: ['stockValue'], queryFn: () => api('GET', '/reports/finance/stock-value') });
  return (
    <>
      <PageHeader title="Stock value" description="Warehouse stock and what it cost. It is not yet a project cost." />
      <section className={card} aria-label="Stock value">
        {report.isPending && <LoadingState />}
        {report.error && <ErrorState error={report.error} onRetry={report.refetch} />}
        {report.data?.rows.length === 0 && <EmptyState message="No stock has a value yet." />}
        {report.data?.rows.length > 0 && (
          <>
            <DataTable caption="Stock value" columns={columns} rows={report.data.rows.map(withId)} />
            <p className="mt-3 border-t border-line pt-3 text-right text-lg font-bold">
              Total {rupees(report.data.totalValue)}
            </p>
          </>
        )}
      </section>
    </>
  );
}
