// Quantity, average price and value of warehouse stock (M4, D105). Owner: M4.
import { useQuery } from '@tanstack/react-query';

import { api } from '../../../shared/api/apiClient.js';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card } from '../../../shared/ui/styles.js';

// "1234567.50" as "LKR 1,234,567.50". The text is only regrouped, never calculated with.
const rupees = (text) => `LKR ${text.replace(/\B(?=(\d{3})+\.)/g, ',')}`;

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
            <ul className="divide-y divide-line">
              {report.data.rows.map((row) => (
                <li
                  key={`${row.warehouse.warehouseId}-${row.material.materialId}`}
                  className="grid gap-1 py-3 sm:grid-cols-5 sm:items-center sm:gap-3"
                >
                  <span className="font-semibold break-words">{row.material.name}</span>
                  <span className="break-words">{row.warehouse.name}</span>
                  <span>
                    {row.quantity} {row.material.unit}
                  </span>
                  <span>
                    <span className="text-sm text-muted">Average </span>
                    {rupees(row.averageCost)}
                  </span>
                  <span className="font-semibold sm:text-right">{rupees(row.value)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-right text-lg font-bold">
              Total {rupees(report.data.totalValue)}
            </p>
          </>
        )}
      </section>
    </>
  );
}
