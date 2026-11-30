# Agent Prompts Hub for Web

This chart runs a private self-hosted Agent Prompts Hub. It requires a reachable PostgreSQL database, an existing Kubernetes Secret for `DATABASE_URL` and `BETTER_AUTH_SECRET`, and persistent package storage or an S3-compatible bucket. The migration hook runs before install and upgrade; required Secrets and, for AWS IAM, its service account must already exist.

```sh
helm install hub oci://ghcr.io/biwsantang/charts/prompts-hub-for-web --version 0.1.0 -f values.yaml
```

Create `values.yaml` with `app.publicUrl` set to the external HTTPS origin and `app.secrets.databaseUrl` and `app.secrets.authSecret` referencing existing Secrets. Configure persistent storage, resource limits, ingress TLS, backups and optional search for the deployment. See the repository's `docs/self-hosting.md` and `docs/search.md` for configuration and recovery. Database migrations are not reversed by a Helm rollback; verify backups before upgrades. Workflow SDK indexing runs in the application process when search is enabled. The default version is a candidate until published and verified.
