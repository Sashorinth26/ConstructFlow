// The lines of a purchase order. A price column is shown only when the server sent prices
// (D121): the website never decides who may see them. Owner: M1.
import { DataTable } from '../../../shared/ui/DataTable.jsx';

const amount = (key) => (line) => (line[key] === null ? '–' : `${line[key]} ${line.material.unit}`);

export function OrderLines({ order }) {
  const columns = [
    { key: 'material', label: 'Material', render: (line) => line.material.name },
    { key: 'ordered', label: 'Ordered', numeric: true, render: amount('ordered') },
    { key: 'accepted', label: 'Accepted', numeric: true, render: amount('accepted') },
    { key: 'outstanding', label: 'Outstanding', numeric: true, render: amount('outstanding') },
    order.lines.some((line) => line.forRequest !== null) && {
      key: 'forRequest',
      label: 'For the site request',
      numeric: true,
      render: amount('forRequest'),
    },
    { key: 'closed', label: 'Closed short', numeric: true, render: amount('closed') },
    { key: 'billed', label: 'Billed', numeric: true, render: amount('billed') },
    order.pricesShown && { key: 'netUnitPrice', label: 'Net price (LKR)', numeric: true },
    order.pricesShown && { key: 'lineTotal', label: 'Amount (LKR)', numeric: true },
  ].filter(Boolean);
  return <DataTable caption="Order lines" rows={order.lines} columns={columns} />;
}
