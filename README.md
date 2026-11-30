# Agent Prompts Hub

A web catalog for [Agent Prompts](https://github.com/biwsantang/agent-prompts-spec), with public and private deployment modes. This project is under active development and is not ready for production use.

## Local development

Requirements: Node.js 26, pnpm 11 and PostgreSQL 18. Install dependencies with `pnpm install --frozen-lockfile`. Copy `.env.example` to `.env.local` and set your PostgreSQL connection, application origin, a random `BETTER_AUTH_SECRET` and `HUB_MODE` (`public` or `private`). Load the environment into your shell for the commands below; Next.js loads `.env.local` itself.

```sh
pnpm db:migrate
HUB_ADMIN_EMAIL=you@example.org HUB_ADMIN_PASSWORD='a-long-password' pnpm exec tsx scripts/bootstrap.ts
pnpm exec tsx scripts/import-prompt.ts /absolute/path/to/package 'source URL or description' private
pnpm dev
```

Bootstrap is a local administrative command that only works before any users exist. The web API does not permit registration. Public mode shows only explicitly public records. Private mode requires authentication and shows both visibility classes. Authenticated users can upload a package folder or import a pinned GitHub commit at `/manage`, or use the trusted local administrative importer. Packages are validated before their complete contents are stored; downloads include supporting files. Each import creates an immutable revision. Archiving hides a package; an administrator can restore a previous revision from `/manage`. Re-import older entries created before file storage was added.

`pnpm check` runs lint, types, unit tests, the upstream conformance suite and the production build. The validator is vendored at a pinned upstream revision; see `vendor/agent-prompts/UPSTREAM.md`.

## Deployment and operations

See [self-hosting](docs/self-hosting.md) for configuration, administrator bootstrap, recovery, and backups. The service is still under active development; review the documented limits before exposing it publicly. Run the integration journey only against a disposable instance, setting `HUB_TEST_ORIGIN`, `HUB_TEST_EMAIL`, and `HUB_TEST_PASSWORD`, then `pnpm test:integration`. It creates and removes a uniquely named test package.

The public, read-only `/api/v1/prompts` and `/api/mcp` interfaces support clients; the latter uses the official MCP SDK. Private API access uses the signed-in browser session. Private MCP is disabled pending standards-compatible client authorization.

For private-mode integration checks against a separate disposable instance, use the same `HUB_TEST_*` variables with `pnpm test:private`. These checks require an existing test administrator and never provision credentials.
