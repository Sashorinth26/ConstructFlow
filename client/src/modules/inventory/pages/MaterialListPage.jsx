// Materials (M2.1). Owner: M2.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useOutletContext } from 'react-router';

import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { materialApi } from '../api/inventoryApi.js';
import { MaterialForm } from '../components/MaterialForm.jsx';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'code', label: 'Code' },
  { key: 'category', label: 'Category', render: (m) => MATERIAL_CATEGORIES[m.category] },
  { key: 'unit', label: 'Unit' },
  { key: 'decimals', label: 'Decimals', numeric: true },
  { key: 'active', label: 'Status', render: (m) => <StatusBadge active={m.active} /> },
];

const filters = [
  { name: 'category', label: 'Category', options: Object.entries(MATERIAL_CATEGORIES) },
  { name: 'active', label: 'Status', options: [['true', 'Active'], ['false', 'Inactive']] },
];

export function MaterialListPage() {
  const user = useOutletContext();
  return (
    <RecordListPage
      title="Materials"
      description="Every material the company buys, stores and uses."
      noun="material"
      queryKey="materials"
      api={materialApi}
      columns={columns}
      filters={filters}
      canManage={can(user.roles, 'inventory.material.manage')}
      Form={MaterialForm}
    />
  );
}
