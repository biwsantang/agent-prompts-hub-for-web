# Agent Prompts Hub for Web

A private self-hosted workspace for Agent Prompts packages. Humans use browser sessions; CI and agents use scoped client tokens. The service requires PostgreSQL and stores new package files in a persistent volume or an S3-compatible bucket. Legacy PostgreSQL-held package files remain readable.

## Develop

Requirements: Node 26, pnpm 11 and PostgreSQL 18. Install with `pnpm install --frozen-lockfile`. Set `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` (32+ characters), and `HUB_STORAGE_ROOT` to a writable directory. `HUB_MODE` defaults to `private`; `public` is rejected. Load environment variables into the shell for administrative scripts.

```sh
pnpm db:migrate
HUB_ADMIN_EMAIL=you@example.org HUB_ADMIN_PASSWORD='a-long-password' pnpm exec tsx scripts/bootstrap.ts
pnpm dev
```

Sign in at `/login`, then manage packages and client tokens at `/manage`. Package uploads are bounded and validated before a revision is created. Import tokens can upload packages with an `Idempotency-Key`; read tokens can access the API and MCP. MCP clients can use OAuth discovery and consent with PKCE, or a manually configured read-only bearer token.

See [self-hosting](docs/self-hosting.md) for Compose, Helm, storage, token, migration and recovery instructions. Run `pnpm check` for lint, types, unit tests, spec conformance and build. Against a disposable running instance, `pnpm test:integration`, `pnpm test:private`, `pnpm test:machine`, and `pnpm test:oauth` exercise separate workflows; set the `HUB_TEST_*` environment variables described in the guide.

Optional semantic search and vector provider configuration are documented in [docs/search.md](docs/search.md).

The [release guide](docs/releasing.md) describes the candidate images, Helm OCI chart, installation, and publication checks. Published artifacts are not available until a release is explicitly approved and the publishing workflow succeeds.
