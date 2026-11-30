# PostgreSQL Workflow compatibility pilot

This isolated experiment is for local development only. Do not deploy it: the PostgreSQL Workflow world exposes an unauthenticated execution route. It is separate from the hub application and is not an ingestion implementation. See https://workflow-sdk.dev/worlds/postgres#security.

Set WORKFLOW_TARGET_WORLD=@workflow/world-postgres and WORKFLOW_POSTGRES_URL to a disposable PostgreSQL database, run `pnpm bootstrap`, then start the pilot on loopback with Portless and `pnpm dev`. POST to `/api/run` to start the sample. Inspect runs with `pnpm exec workflow inspect runs --backend @workflow/world-postgres`.
