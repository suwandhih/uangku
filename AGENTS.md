# AGENTS.md — uangku pindah 20261122

This file is the primary instruction document the AI agent reads on every turn. Keep it up to date as the project evolves: when files move, dependencies change, or new conventions are introduced, update the relevant section below.

## Stack
- TypeScript

## Reuse and modularity rules
- Before adding UI or feature code, search for existing pages, components, layouts, modules, hooks, services, utilities, and types.
- Pages should compose layouts, modules, and shared components; they should not own major reusable functionality.
- When a feature is used twice, extract it to a shared component, layout, hook, service, or module before adding the second usage.
- Treat requests to copy, mirror, or replicate as refactor requests: extract the source implementation, update the original call site, then add the new call site.
- Put customer-deployable product capabilities in `src/modules/<feature>/` with a public `index.ts`; add `manifest.ts` when routes, permissions, navigation, dependencies, or feature flags matter.
- For intranet/digital-workplace apps, headers/navigation belong in layouts or shared components; people search, information concierge, global search, document libraries, policies, news, events, approvals, and dashboard widgets belong in modules.

## Conventions
- Foundry Preview serves only `index.html` and `uangku-cloud.html` through `node tools/pratinjau-web.cjs`; do not expose the repository root or the `RAHASIA-JANGAN-DIUNGGAH/` folder through a static file server.
- `node tools/bangun-cloud.cjs` can rebuild the marked Rutin blocks from the checked-in public cloud page when the private `uangku.html` template is absent. The Rutin overlay is maintained in `tools/sisip-rutin.cjs`.
- Use Foundry `/uangku-cloud` for testing only: it uses `/api/uangku` and a local Wrangler Worker with a loopback-only Layerbase host and no production credentials. The owner-approved `/uangku-asli` route uses the existing production Cloudflare Worker and real data; do not use this route for testing changes. The published frontend keeps its existing Worker destination.
- Run `npm run cek && npm run uji` for local checks. `npm run uji-saldo` is a separate read-only comparison that requires the owner's private SQLite copy.
- Apply the Rutin name-link schema manually before publishing the Worker: `node tools/migrasi-rutin-nama.cjs` prints SQL for the existing Layerbase working schema; it never connects to a database.

## Maintenance checklist for the agent
- The runtime auto-injects a fresh `<workspace_map>` every turn — do NOT hand-maintain a file tree here.
- When adding a new framework or runtime dependency, append it to **Stack**.
- Keep instructions concise — link to deeper docs rather than duplicating them.
