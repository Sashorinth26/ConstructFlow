// Suppliers (M1.1): the list, and adding one. A supplier has a page of its own. Owner: M1.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useNavigate, useOutletContext } from 'react-router';

import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { supplierApi } from '../api/supplierApi.js';
import { SupplierForm } from '../components/SupplierForm.jsx';
import { categoryNames, ratingText } from '../components/text.js';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'code', label: 'Code' },
  { key: 'categories', label: 'Categories', render: (s) => categoryNames(s.categories) },
  { key: 'rating', label: 'Rating', render: (s) => ratingText(s.rating) },
  { key: 'active', label: 'Status', render: (s) => <StatusBadge active={s.active} /> },
];
const filters = [
  { name: 'categories', label: 'Category', options: Object.entries(MATERIAL_CATEGORIES) },
  { name: 'active', label: 'Status', options: [['true', 'Active'], ['false', 'Inactive']] },
];

export function SupplierListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const open = (supplier) => navigate(`/suppliers/${supplier.id}`);
  return (
    <RecordListPage
      title="Suppliers"
      description="Who the company buys material from."
      noun="supplier"
      queryKey="suppliers"
      api={supplierApi}
      columns={columns}
      filters={filters}
      canManage={can(user.roles, 'procurement.supplier.manage')}
      Form={SupplierForm}
      onOpenRow={open}
      onCreated={open}
    />
  );
}
