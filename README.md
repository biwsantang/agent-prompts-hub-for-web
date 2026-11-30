# Agent Prompts Hub

A web catalog for [Agent Prompts](https://github.com/biwsantang/agent-prompts-spec), with public and private deployment modes. This project is under active development and is not ready for production use.

## Local development

Requirements: Node.js 26, pnpm 11 and PostgreSQL 18. Install dependencies with `pnpm install --frozen-lockfile`. Copy `.env.example` to `.env.local` and set your PostgreSQL connection, application origin, a random `BETTER_AUTH_SECRET` and `HUB_MODE` (`public` or `private`). Load the environment into your shell for the commands below; Next.js loads `.env.local` itself.

```sh
pnpm db:migrate
HUB_ADMIN_EMAIL=you@example.org HUB_ADMIN_PASSWORD='a-long-password' pnpm exec tsx scripts/bootstrap.ts
node scripts/import-prompt.mjs /absolute/path/to/package 'source URL or description' private
pnpm dev
```

Bootstrap is a local administrative command that only works before any users exist. The web API does not permit registration. Public mode shows only explicitly public records. Private mode requires authentication and shows both visibility classes. Import is currently a trusted local administrative operation; do not provide untrusted directories. Supporting files are checked by the pinned validator but are not yet preserved or served by the catalog.

`pnpm check` runs lint, types, unit tests, the upstream conformance suite and the production build. The validator is vendored at a pinned upstream revision; see `vendor/agent-prompts/UPSTREAM.md`.

## Deployment status

`Dockerfile` and `compose.yaml` are an initial deployment pilot. Compose initializes the database schema. User bootstrap still needs to be run separately against the deployment database. Set all required values explicitly; do not use the example credentials. The optional assistant requires a signed-in account plus `OPENAI_API_KEY` and `HUB_AI_MODEL` on the application. It sends the text entered in its form to the provider; it does not automatically read the catalog. Public hosting, recovery, automated ingestion, AI abuse controls and production hardening are not yet complete.
