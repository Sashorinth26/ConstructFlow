// Warehouses (M2.2). Owner: M2.
import { can } from '@constructflow/shared/src/roles.js';
import { useOutletContext } from 'react-router';

import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { warehouseApi } from '../api/inventoryApi.js';
import { WarehouseForm } from '../components/WarehouseForm.jsx';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'code', label: 'Code' },
  { key: 'address', label: 'Address' },
  { key: 'active', label: 'Status', render: (w) => <StatusBadge active={w.active} /> },
];

const filters = [{ name: 'active', label: 'Status', options: [['true', 'Active'], ['false', 'Inactive']] }];

export function WarehouseListPage() {
  const user = useOutletContext();
  return (
    <RecordListPage
      title="Warehouses"
      description="Where the company keeps its material."
      noun="warehouse"
      queryKey="warehouses"
      api={warehouseApi}
      columns={columns}
      filters={filters}
      canManage={can(user.roles, 'inventory.warehouse.manage')}
      Form={WarehouseForm}
    />
  );
}
