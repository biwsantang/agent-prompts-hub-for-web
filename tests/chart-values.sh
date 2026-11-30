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
