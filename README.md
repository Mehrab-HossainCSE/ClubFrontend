# Club Management – Angular frontend

```bash
npm install
npm start          # http://localhost:4200
npm run build      # output in dist/club-management
```

The API address, club name and default counter ID are read at runtime from `web.settings.js`:

- `public/web.settings.js` is used by `npm start`.
- `settings/production/web.settings.js` is copied to `dist/club-management/browser/` by `npm run build`.
  Set the production API address here, or edit the copy on the server; no rebuild is needed.

The API must also allow the site's address in `Cors:AllowedOrigins` when the two are on different hosts or ports.

## Structure

```text
src/app/
├── core/
│   ├── auth/            AuthService (signals), module list, API models
│   ├── guards/          moduleGuard(module), loginGuard
│   ├── interceptors/    adds the bearer token; signs out on 401
│   └── services/        app config (web.settings.js), dashboard API
├── auth/login/          the single login screen (username, password, module)
├── layout/              front-office (top bar), back-office (sidebar), customer-display (full screen)
├── front-office/        routes + dashboard
├── back-office/         routes + dashboard
└── customer-display/    routes + display screen
```

Add a new screen by creating its component under the module folder, adding a route to that
module's `*.routes.ts`, and adding a menu item in the module's layout component. Route guards only
control navigation; the API enforces module permissions on every request.
