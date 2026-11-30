# Self-hosting

The Compose setup runs one application and PostgreSQL on a single host. It binds the app to loopback; put a TLS reverse proxy with request limits in front of it for remote access. This is a single-operator deployment, not a multi-tenant service. Disable public registration and do not share the administrator account.

1. Install Docker and Compose. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, `HUB_MODE`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` in your shell or an access-restricted Compose `.env` file. Use a random secret of at least 32 characters. For the bundled database, `DATABASE_URL` must use host `database`, user `hub`, database `hub`, and the same password as `POSTGRES_PASSWORD`; URL-encode special characters in the password. `BETTER_AUTH_URL` must be the external HTTPS origin for remote access.
2. Run `docker compose up --build -d`. The migration container applies database migrations before the app starts. Inspect `docker compose logs migrate app`.
3. Bootstrap the single administrator on the host, passing credentials through the environment. Do not check them into a file or repository:

   ```sh
   export HUB_ADMIN_EMAIL=you@example.org
   read -rs HUB_ADMIN_PASSWORD; export HUB_ADMIN_PASSWORD
   docker compose run --rm --no-deps \
     -e HUB_ADMIN_EMAIL -e HUB_ADMIN_PASSWORD -e BETTER_AUTH_URL -e BETTER_AUTH_SECRET \
     migrate node node_modules/tsx/dist/cli.mjs scripts/bootstrap.ts
   unset HUB_ADMIN_PASSWORD
   ```

4. Sign in at `/login`, then use `/manage` to import a package. GitHub imports require an owner, repository, package path and full commit SHA. For approved private repositories, set `HUB_GITHUB_TOKEN` on the server with read-only access to the selected repositories; the token is never entered into the browser. Imports use GitHub API only, reject symlinks and unsupported files, and verify blob hashes. Each upload creates a revision. Archive removes the package from the catalog without deleting history; restore from `/manage` explicitly reinstates the selected revision and its visibility. Older entries without revisions must be re-imported. Choose public visibility deliberately: a public-mode instance serves public packages to anonymous users. In private mode all browser and API catalog access requires a session.

To recover an administrator password without email, run the same Compose command replacing `scripts/bootstrap.ts` with `scripts/reset-password.ts`. This revokes the account's existing sessions. Rotating `BETTER_AUTH_SECRET` also invalidates existing sessions; keep the replacement stable across app instances.

## Backup and restore

Backups contain private packages and authentication data. Protect the backup file and encryption keys. To create a consistent PostgreSQL archive:

```sh
docker compose exec -T database pg_dump -U hub -d hub -Fc > hub-backup.dump
```

Restore into a **new empty database** using `pg_restore --no-owner`, verify its contents, and only then change `DATABASE_URL` to the restored database. Do not restore over the sole copy. Run migrations on the restored database before starting the app. Test the backup and recovery procedure for your environment regularly.

`/api/mcp` is read-only and public-mode only. Private MCP access is disabled until standards-compatible client authorization is implemented. The optional assistant requires `OPENAI_API_KEY` and `HUB_AI_MODEL` and sends only text entered into its form to that provider. Public deployments need rate limiting at the reverse proxy, monitoring and a current dependency review; this repository has not had an independent security assessment.
