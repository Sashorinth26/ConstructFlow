// The addresses of the website's pages, for docs:check. A test compares them with
// client/src/app/router.jsx. Owner: M1.
export const routes = ['/', '/login', '/change-password', '/profile', '/users', '/materials', '/warehouses', '/projects', '/projects/:id', '/suppliers', '/suppliers/:id', '/stock', '/stock/movements', '/stock-value', '/budgets', '/budgets/:id'].map((path) => ({ method: 'GET', path }));
