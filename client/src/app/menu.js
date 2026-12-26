// The items of the menu, only for pages that exist. Owner: M3.
// Each module adds its own menu.js when it has pages (design/10, section 3).
import { can } from '@constructflow/shared/src/roles.js';

import { financeMenu } from '../modules/finance/menu.js';
import { inventoryMenu } from '../modules/inventory/menu.js';
import { procurementMenu } from '../modules/procurement/menu.js';
import { siteMenu } from '../modules/site/menu.js';

// permission: missing means every logged-in user. A name from shared/src/roles.js otherwise.
export const MENU = [
  { to: '/', label: 'Overview' },
  { to: '/profile', label: 'My profile' },
  ...procurementMenu,
  ...inventoryMenu,
  ...siteMenu,
  ...financeMenu,
  { to: '/users', label: 'Users', section: 'Administration', permission: 'shared.user.manage' },
];

export const visibleItems = (roles, items = MENU, permissions = undefined) =>
  items.filter((item) => can(roles, item.permission, permissions));
