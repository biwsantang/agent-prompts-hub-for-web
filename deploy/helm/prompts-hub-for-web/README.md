# Prompts Hub for Web chart

This chart deploys the private application, a Service, and a pre-install/pre-upgrade migration Job. PostgreSQL and Kubernetes Secrets are external; optional package storage is a PVC or S3. Workflow indexing runs in the application Pod. The published chart pins `image.digest`: set `image.digest: ""` when deliberately overriding `image.tag`.

See the [generated values reference](VALUES.md) for the complete defaults. Regenerate it from the repository root with `node scripts/generate-chart-values.cjs` after changing values; schema constraints are in `values.schema.json`.

## Examples

- [PostgreSQL password and PVC](examples/postgres-pvc.yaml).
- [Aurora IAM and S3 with EKS IRSA](examples/aurora-s3-irsa.yaml); layer [Atlas MONGODB-AWS](examples/atlas-aws.yaml) on top for vector search.
- [Atlas OIDC](examples/atlas-oidc.yaml) is a separate overlay; token projection, issuer, audience, and Atlas identity provider must be configured externally. The Node driver uses the projected identity token paths described in [MongoDB OIDC documentation](https://www.mongodb.com/docs/drivers/node/current/security/authentication/oidc/). Do not assume an EKS IRSA token is accepted by Atlas without matching its issuer, audience, and principal.

Examples contain placeholders. The migration Job is a pre-install hook: database/auth Secrets and any migration ServiceAccount must exist before Helm runs. Aurora IAM requires an existing CA Secret and an existing migration ServiceAccount. For IRSA, create and annotate the ServiceAccount before install; EKS Pod Identity requires an existing ServiceAccount and a separately created EKS Pod Identity association. Both identity mechanisms need real-environment verification, including the migration Job. For password databases, `migration.serviceAccount.name` can select an existing identity; otherwise the Job uses the namespace default. `migration.extraEnv` adds Job-only environment variables and cannot override chart-owned database variables; `extraEnv` is app-only.

```sh
helm upgrade --install hub ./deploy/helm/prompts-hub-for-web \
  -n prompts-hub --create-namespace --timeout 15m \
  -f values.yaml
```

The migration Job has a default 600-second deadline; set the Helm timeout high enough for it. Argo CD maps Helm hooks to its own sync phases; validate ordering, resource existence and retry behavior in the actual GitOps configuration.

The published OCI chart `0.1.2` predates the structured MongoDB, migration identity and probe settings documented here. Use the source chart until a newer version is published; select the matching OCI version after publication.

## Configuration ownership

| Owner | Examples |
| --- | --- |
| Helm / environment | public URL, storage backend, database auth, provider, deployment limits, probe timings |
| Existing Kubernetes Secrets | database URL, auth secret, CA, embedding key, Atlas URI, TLS keypair |
| PostgreSQL / UI | packages, settings, client tokens, and encrypted GitHub token; explicit environment overrides take precedence |

`search.mongodb` supplies a Secret reference, database, and optional AWS/OIDC auth settings. Existing MongoDB settings passed using `extraEnv` remain supported; do not configure both. Embeddings and the assistant share `OPENAI_API_KEY` and must use the same Secret when both are enabled. Provider-specific settings for other vector backends use `extraEnv`. See [search operations](../../../docs/search.md) and [self-hosting](../../../docs/self-hosting.md).

For Secret rotation, update the Secret and restart the Deployment, for example `kubectl rollout restart deployment/<release>-prompts-hub-for-web`. Alternatively change `podAnnotations` through GitOps. Environment variables do not change in running Pods. TLS Secret reload depends on the ingress controller. Changing `BETTER_AUTH_SECRET` invalidates the key used to encrypt the saved GitHub token; after rotation remove and re-add that token. Test the rotation in a disposable environment and keep recoverable backups.

Before upgrading, verify coordinated database and package-storage backups. Schema migrations run while old Pods may still be active. Changes must document compatibility with the old version and use expand/deploy/contract for incompatible changes. Helm rollback does not reverse SQL. On failure, stop writers as needed, diagnose the Job and old/new compatibility, and restore a coordinated backup into a separate environment if required. Do not assume a rollback recovers the database. Verify package reads, authentication and indexing after recovery. On uninstall, chart-created PVCs have a keep policy and remain until explicitly removed.

The readiness endpoint checks PostgreSQL, settings and storage; brief dependency failures can remove a Pod from service. Database query and S3 request timeouts are bounded, though waiting for a pool connection can take longer. Probe objects and `terminationGracePeriodSeconds` are configurable. A startup probe is opt-in. The default seccomp profile is RuntimeDefault; a read-only root filesystem is not enabled by default. Multi-replica, mixed-version workflow recovery, IAM token rotation, and OIDC authentication require target-environment validation; no autoscaler or PDB is enabled by default.

For a disposable local multi-replica check, set `HUB_QDRANT_IMAGE` and `HUB_S3_TEST_IMAGE` to trusted Qdrant and RustFS images, then run `tests/multi-replica.sh <runtime-image>` against the intended Docker context. Set `HUB_PREVIOUS_IMAGE` to exercise a specific old/new pair: the test starts the old instance, applies the new migrations while it is running, starts the new instance, and exercises indexing, termination and restart. This does not establish compatibility for other version pairs or cloud identity.
