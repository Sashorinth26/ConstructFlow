// Projects (M3.1): the list, and adding one. A project has a page of its own. Owner: M3.
import { can } from '@constructflow/shared/src/roles.js';
import { PROJECT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useNavigate, useOutletContext } from 'react-router';

import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { projectApi } from '../api/projectApi.js';
import { ProjectStatus } from '../components/badges.jsx';
import { ProjectForm } from '../components/ProjectForm.jsx';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'code', label: 'Code' },
  { key: 'clientName', label: 'Client' },
  { key: 'sites', label: 'Sites', numeric: true, render: (project) => project.sites.length },
  { key: 'status', label: 'Status', render: (project) => <ProjectStatus status={project.status} /> },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(PROJECT_STATUSES) }];

export function ProjectListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const open = (project) => navigate(`/projects/${project.id}`);
  return (
    <RecordListPage
      title="Projects"
      description="Construction projects and their sites."
      noun="project"
      queryKey="projects"
      api={projectApi}
      columns={columns}
      filters={filters}
      canManage={can(user.roles, 'site.project.create')}
      Form={ProjectForm}
      onOpenRow={open}
      onCreated={open}
    />
  );
}
