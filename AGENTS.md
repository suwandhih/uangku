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
- The imported frontend retains its existing live Cloudflare Worker destination. The separate local Worker runs under Wrangler; do not deploy it or point the frontend at live data as part of routine Preview setup.
- Run the frontend checks with `npm run cek && npm run uji-uang && npm run uji-periode && npm run uji-bunga`.

## Maintenance checklist for the agent
- The runtime auto-injects a fresh `<workspace_map>` every turn — do NOT hand-maintain a file tree here.
- When adding a new framework or runtime dependency, append it to **Stack**.
- Keep instructions concise — link to deeper docs rather than duplicating them.
