// The addresses of the website's pages, for docs:check. A test compares them with
// client/src/app/router.jsx. Owner: M1.
export const routes = ['/', '/login', '/change-password', '/profile', '/users', '/materials', '/warehouses', '/projects', '/projects/:id', '/suppliers', '/suppliers/:id', '/requisitions', '/requisitions/new', '/requisitions/:id', '/material-plans', '/material-plans/new', '/material-plans/:id', '/site-requests', '/site-requests/new', '/site-requests/:id', '/stock', '/stock/movements', '/stock-value', '/budgets', '/budgets/:id'].map((path) => ({ method: 'GET', path }));
