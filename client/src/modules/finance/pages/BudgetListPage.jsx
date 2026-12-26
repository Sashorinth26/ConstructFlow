// Project budgets (M4.1): the list, and starting one. A budget has a page of its own.
// Committed, used and available come from the server for an approved budget, and only for
// users who may see costs (D118).
// Owner: M4.
import { BUDGET_STATUSES } from '@constructflow/shared/src/finance/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useNavigate, useOutletContext } from 'react-router';

import { rupees } from '../../../shared/format/money.js';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { budgetApi } from '../api/budgetApi.js';
import { BudgetStatus } from '../components/badges.jsx';
import { BudgetForm } from '../components/BudgetForm.jsx';

const figure = (key) => (budget) =>
  budget.position ? rupees(budget.position[key]) : <span className="text-muted">Not shown</span>;
const columns = [
  { key: 'project', label: 'Project', render: (b) => `${b.project.name} (${b.project.code})` },
  { key: 'total', label: 'Total', numeric: true, render: (b) => rupees(b.total) },
  { key: 'committed', label: 'Committed', numeric: true, render: figure('committed') },
  { key: 'used', label: 'Used', numeric: true, render: figure('used') },
  { key: 'available', label: 'Available', numeric: true, render: figure('available') },
  { key: 'status', label: 'Status', render: (b) => <BudgetStatus status={b.status} /> },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(BUDGET_STATUSES) }];

export function BudgetListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const open = (budget) => navigate(`/budgets/${budget.id}`);
  return (
    <RecordListPage
      title="Budgets"
      description="What each project may spend on material."
      noun="budget"
      queryKey="budgets"
      api={budgetApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={can(user.roles, 'finance.budget.prepare')}
      Form={BudgetForm}
      onOpenRow={open}
      onCreated={open}
    />
  );
}
