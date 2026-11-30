# Self-hosting

This service is private by default and currently supports a single trusted human administrator plus scoped machine tokens. It has not received an independent security assessment. Put it behind a TLS reverse proxy with request, connection and IP rate limits before remote access. The API does not execute imported content.

## Compose

Set `POSTGRES_PASSWORD`, `DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` in a protected environment file or your shell. The Compose database URL must point to host `database`, database `hub`, user `hub` and the same password as `POSTGRES_PASSWORD`; URL-encode special characters. `BETTER_AUTH_URL` must be the actual external origin. `BETTER_AUTH_SECRET` must contain at least 32 random characters.

`docker compose up --build -d` starts PostgreSQL, applies migrations and starts the application. Package files are stored on the `package-data` volume; database contents are stored on the separate `postgres-data` volume. To use an existing bind-mounted directory, ensure UID/GID 1000 can write it. The app binds to loopback by default.

Bootstrap the single administrator using a protected shell and unset the password afterward:

```sh
export HUB_ADMIN_EMAIL=you@example.org
read -rs HUB_ADMIN_PASSWORD; export HUB_ADMIN_PASSWORD
docker compose run --rm --no-deps -e HUB_ADMIN_EMAIL -e HUB_ADMIN_PASSWORD \
  -e BETTER_AUTH_URL -e BETTER_AUTH_SECRET migrate \
  bootstrap
unset HUB_ADMIN_PASSWORD
```

The same command using `scripts/reset-password.ts` resets the administrator password and revokes existing sessions. To import a private GitHub repository, save a fine-grained read-only token in the website under Manage → Import from GitHub. Replacing or removing the saved token does not revoke it on GitHub. The old `HUB_GITHUB_TOKEN` environment variable is no longer read.

## Machine clients

At `/manage`, create a named token with a finite expiry and the minimum required scopes. The token value is shown once; keep it in the CI secret store. Revoke it from the same page. `packages:import` can upload but cannot read, archive, restore, create tokens, or use the GitHub pull importer. An optional import name prefix restricts which package names that token may write; a read scope still grants access to the whole private catalog. `packages:read` can read packages and call MCP.

For CI, POST multipart fields `name`, `source`, `visibility=private`, repeated `paths` and `files` to `/api/v1/imports` with `Authorization: Bearer <token>` and an `Idempotency-Key` (1–128 letters, numbers, `_`, `.`, `:`, or `-`). The first successful import returns 201; an identical retry returns 200 and the same revision; a conflicting reuse returns 409. Use a fresh key for each logical import.

## S3-compatible storage

Set `HUB_STORAGE=s3`, `HUB_S3_BUCKET`, `HUB_S3_REGION`, optional `HUB_S3_ENDPOINT`, and `HUB_S3_FORCE_PATH_STYLE=true` for providers that require it. Use the standard AWS SDK credential chain or injected `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Give the service only the permissions needed for its private bucket, including HeadBucket for readiness. Conditional writes and object retrieval must be tested with the chosen provider. Do not publish the bucket.

New objects are immutable and SHA-256 verified. A failed transaction may leave an unreferenced object; automated garbage collection is deliberately not enabled because deleting shared objects needs a reference-safe design. Existing PostgreSQL-held file bytes are read in place until migrated.

To migrate existing file references, stop application writers and take and verify a database and object-store backup first. Configure both the old backend credentials/location and the intended destination; set `HUB_STORAGE` to the destination. Run `pnpm exec tsx scripts/migrate-storage.ts` for a dry run, then add `--apply`. Each object is written and read back before its database reference changes. If interrupted, review and rerun. Previous storage objects are not deleted. The script does not migrate between two S3 buckets or endpoints: both use the same `s3:` reference. For that change, stop writers, copy the complete object set with your provider tooling, verify checksums in the destination, and only then switch configuration; retain the original for rollback.

## Kubernetes

`deploy/helm/prompts-hub-for-web` requires an existing Secret containing `DATABASE_URL` and `BETTER_AUTH_SECRET` and a reachable external PostgreSQL database. The same production image runs the web server, Workflow SDK indexing, migrations and maintenance commands; set its image name and immutable digest in chart values. The migration Job runs before install and upgrade, before chart-created resources exist. The database and authentication secret references must exist before Helm starts. The current chart uses `app.secrets.databaseUrl` and `app.secrets.authSecret` with explicit secret names and keys; `existingSecret`, `baseUrl`, and `migrationImage` from the earlier uncommitted chart are replaced by `app.secrets`, `app.publicUrl`, and the shared `image`. Supply a new values file during upgrade rather than relying on `--reuse-values`. The volume mode uses a PVC and one replica; S3 mode supports configurable replicas but multi-instance rate limiting and cache behavior require separate validation. Configure ingress TLS, resource requests and limits, backups, and Secret access for your environment. S3 credentials can be supplied through the existing Secret; workload identity integration has not been tested.

## Backup and recovery

Back up PostgreSQL and package storage together; both contain sensitive data. Keep both snapshots consistent by stopping writers or using a coordinated backup procedure. PostgreSQL archive example:

```sh
docker compose exec -T database pg_dump -U hub -d hub -Fc > hub-backup.dump
```

Restore into a **new empty database** and separate storage location, run migrations, verify package checksums and sample downloads, and switch only after verification. Never restore over the sole copy. Do not delete old storage during migration or upgrade until rollback and recovery have been verified.

For disposable integration tests, set `HUB_TEST_ORIGIN`, `HUB_TEST_EMAIL`, `HUB_TEST_PASSWORD`, `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, and a test storage location. Run `pnpm test:integration`, `pnpm test:private`, `pnpm test:machine`, `pnpm test:oauth`, and `pnpm test:settings`. They create test packages and revoke or delete test credentials.

## Private MCP authorization

The MCP endpoint is `/api/mcp`. Compatible clients can discover the OAuth authorization server and request `mcp:read` using authorization code and PKCE; the administrator signs in and approves the displayed client and redirect destination. Client ID Metadata Documents use Better Auth's SSRF-protected Node transport. The app does not enable open dynamic client registration; older clients without client metadata discovery can use a separately issued `packages:read` bearer token. Treat client names as self-reported.

OAuth access tokens are audience-bound and verified locally. Revoking a consent or refresh token prevents future authorization or refresh; an already issued access token can remain usable until it expires. Use a reverse proxy with TLS and rate limits, restrict network access where practical, and keep signing keys and database backups protected. The issuer and resource URLs depend on `BETTER_AUTH_URL`: set it to the externally accessible HTTPS origin before clients connect and keep it stable.

## Configuration ownership

Deployment configuration and secrets are supplied by the environment or Helm secret references. Integration preferences are stored in PostgreSQL; an explicitly set environment variable overrides and locks its corresponding database setting. An unset variable falls back to the stored setting and then the application default. `/manage` shows the effective value, its source, and whether it is locked. Setting a database value to null restores the default. The supported settings are `HUB_ASSISTANT_ENABLED` (default false), `HUB_AI_MODEL` (default empty), and `HUB_GITHUB_IMPORT_ENABLED` (default true). Boolean overrides must be exactly `true` or `false`. `HUB_MAX_PACKAGE_BYTES` (default 5 MiB) and `HUB_MAX_TOKEN_TTL_SECONDS` (default one year) set deployment ceilings; administrators can select lower values. Existing tokens are not retroactively revoked. The Helm assistant switch defaults to false as a deployment lock. GitHub import defaults to database control, allowing public imports without a token; set `features.githubImport.enabled` to false to disable it deployment-wide. Set either switch to YAML `null` to permit administrator control through the database. The assistant additionally requires an API key and a model. GitHub imports of private repositories additionally require a token. The GitHub token is encrypted with a key derived from `BETTER_AUTH_SECRET` and stored separately in PostgreSQL. Keep the authentication secret with the database backup; changing it makes the saved token unreadable, so remove and re-add the token when rotating the secret. Other provider credentials are not stored in the settings table.

Secret references can point to separately managed Kubernetes Secrets. The chart deliberately rejects `extraEnv` entries that duplicate chart-managed environment variables. To use AWS workload identity, configure an appropriate service account and its annotations; this integration must be tested on the target cluster. Changing an environment variable or a Secret injected as an environment variable requires restarting the Pod. The migration Job may be disabled only when an operator applies migrations separately before starting the new application.

Before upgrading, take and verify a coordinated PostgreSQL and package-storage backup. Database migrations add application state; rolling the chart back does not roll database migrations back. If database restoration is required, stop writers, restore both stores to a consistent point in a separate environment, verify sample package downloads and authentication, and only then switch traffic. Keep the previous deployment and backups until recovery is verified.

## Semantic search

See [Semantic search and indexing](search.md) for supported vector stores, embeddings, operational limitations, recovery, and Aurora IAM configuration. This is an optional derived index; PostgreSQL and package storage remain the authoritative data to back up.

For released images, see [release instructions](releasing.md). The release Compose override replaces source builds with a prebuilt shared image; the default version is a placeholder until publication.
