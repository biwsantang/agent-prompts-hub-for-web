#!/bin/sh
set -eu
chart=deploy/helm/prompts-hub-for-web
helm lint "$chart"
rendered=$(helm template hub "$chart")
printf '%s\n' "$rendered" | grep -q 'name: HUB_MAX_PACKAGE_BYTES, value: "5242880"'
printf '%s\n' "$rendered" | grep -q 'name: HUB_MAX_TOKEN_TTL_SECONDS, value: "31536000"'
unset_feature=$(helm template hub "$chart" --set-json features.githubImport.enabled=null)
if printf '%s\n' "$unset_feature" | grep -q "name: HUB_GITHUB_IMPORT_ENABLED"; then echo "null feature must permit database control" >&2; exit 1; fi
helm template hub "$chart" --set storage.backend=s3 --set storage.s3.bucket=test --set replicaCount=2 >/dev/null
if helm template hub "$chart" --set replicaCount=2 >/dev/null 2>&1; then echo 'volume replicas must be rejected' >&2; exit 1; fi
if helm template hub "$chart" --set app.maxPackageBytes=0 >/dev/null 2>&1; then echo 'invalid limit must be rejected' >&2; exit 1; fi
if helm template hub "$chart" --set 'extraEnv[0].name=HUB_STORAGE' --set 'extraEnv[0].value=s3' >/dev/null 2>&1; then echo 'duplicate environment variable must be rejected' >&2; exit 1; fi
echo 'Helm values and render checks passed'
search=$(helm template hub "$chart" --set storage.backend=s3 --set storage.s3.bucket=test --set search.enabled=true --set search.provider=qdrant --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding)
if printf '%s\n' "$search" | grep -q 'name: search-worker'; then echo "SDK execution must not deploy the legacy sidecar" >&2; exit 1; fi
if helm template hub "$chart" --set search.enabled=true --set search.provider=lancedb --set search.lancePath=/tmp/index --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding >/dev/null 2>&1; then echo 'LanceDB outside persistent volume must be rejected' >&2; exit 1; fi
if helm template hub "$chart" --set database.auth=aws-iam --set database.awsRegion=us-east-1 --set database.caSecret.name=ca >/dev/null 2>&1; then echo 'IAM migration requires preexisting service account' >&2; exit 1; fi
iam=$(helm template hub "$chart" --set database.auth=aws-iam --set database.awsRegion=us-east-1 --set database.caSecret.name=ca --set serviceAccount.create=false --set serviceAccount.name=existing)
printf '%s\n' "$iam" | grep -q 'name: HUB_DATABASE_CA_FILE'
unified=$(helm template hub "$chart" --set search.enabled=true --set search.provider=lancedb --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding --set image.digest=sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)
count=$(printf '%s\n' "$unified" | grep -c 'image: "ghcr.io/biwsantang/prompts-hub-for-web@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"')
[ "$count" -ge 2 ] || { echo 'web and migration must share one digest' >&2; exit 1; }
# Invalid operator input must fail before Kubernetes sees it.
for args in '--set search.provder=mongodb' '--set service.type=ClustrIP' '--set storage.backend=s3' '--set search.enabled=true --set search.provider=mongodb --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding' '--set extraEnv[0].name=EXAMPLE --set extraEnv[0].value=x --set extraEnv[0].valueFrom.secretKeyRef.name=secret' '--set migration.extraEnv[0].name=DATABASE_URL --set migration.extraEnv[0].value=bad'; do
  # Intentional word splitting: each static test case is a list of Helm arguments.
  # shellcheck disable=SC2086
  if helm template hub "$chart" $args >/dev/null 2>&1; then echo "invalid values accepted: $args" >&2; exit 1; fi
done
mongo=$(helm template hub "$chart" --set search.enabled=true --set search.provider=mongodb --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding --set search.mongodb.uriSecret.name=atlas --set search.mongodb.database=hub --set search.mongodb.auth.mechanism=MONGODB-AWS --set migration.serviceAccount.name=migration-existing --set migration.extraEnv[0].name=HTTPS_PROXY --set migration.extraEnv[0].value=http://proxy --set podAnnotations.rollout=one)
printf '%s\n' "$mongo" | grep -q 'name: HUB_MONGODB_URI'
printf '%s\n' "$mongo" | grep -q 'name: MONGODB_AUTH_MECHANISM'
printf '%s\n' "$mongo" | grep -q 'serviceAccountName: "migration-existing"'
printf '%s\n' "$mongo" | grep -q 'name: HTTPS_PROXY'
printf '%s\n' "$mongo" | grep -q 'rollout: one'
legacy=$(helm template hub "$chart" --set search.enabled=true --set search.provider=mongodb --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding --set extraEnv[0].name=HUB_MONGODB_URI --set extraEnv[0].value=uri --set extraEnv[1].name=HUB_MONGODB_DATABASE --set extraEnv[1].value=hub)
printf '%s\n' "$legacy" | grep -q 'name: HUB_MONGODB_URI'
echo 'Schema, structured and legacy MongoDB, migration identity and rollout checks passed'
helm template hub "$chart" -f "$chart/examples/postgres-pvc.yaml" >/dev/null
helm template hub "$chart" -f "$chart/examples/aurora-s3-irsa.yaml" -f "$chart/examples/atlas-aws.yaml" >/dev/null
helm template hub "$chart" -f "$chart/examples/aurora-s3-irsa.yaml" -f "$chart/examples/atlas-oidc.yaml" >/dev/null
if helm template hub "$chart" --set search.enabled=true --set search.provider=mongodb --set search.embedding.model=test --set search.embedding.apiKeySecret.name=embedding --set search.mongodb.uriSecret.name=atlas --set search.mongodb.database=hub --set search.mongodb.auth.mechanism=MONGODB-OIDC --set search.mongodb.auth.oidcEnvironment=azure >/dev/null 2>&1; then echo 'Azure OIDC without a token resource must be rejected' >&2; exit 1; fi
echo 'Documented examples and OIDC conditions passed'
