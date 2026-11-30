#!/bin/sh
# Only runs on the explicitly named disposable kind cluster.
set -eu
: "${KUBECONFIG:?Set KUBECONFIG to the disposable kind cluster}"
[ "$(kubectl config current-context)" = kind-hub-release ] || { echo 'Refusing to use a non-test cluster' >&2; exit 1; }
namespace=hub-chart-rehearsal
cleanup() {
  helm uninstall restricted -n hub-chart-restricted >/dev/null 2>&1 || true
  kubectl delete namespace hub-chart-restricted --wait=false >/dev/null 2>&1 || true
  helm uninstall hub -n "$namespace" >/dev/null 2>&1 || true
  kubectl delete namespace "$namespace" --wait=false >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
kubectl create namespace "$namespace" >/dev/null
kubectl -n "$namespace" create secret generic hub-secrets --from-literal=database-url='postgres://hub:release-test-only@hub-db:5432/hub' --from-literal=auth-secret='release-test-secret-at-least-32-characters' >/dev/null
kubectl -n "$namespace" create secret generic hub-embedding --from-literal=api-key=test >/dev/null
cat <<YAML | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: {name: hub-db, namespace: $namespace}
spec:
  replicas: 1
  selector: {matchLabels: {app: hub-db}}
  template:
    metadata: {labels: {app: hub-db}}
    spec:
      containers:
        - name: postgres
          image: postgres:18
          imagePullPolicy: Never
          env:
            - {name: POSTGRES_DB, value: hub}
            - {name: POSTGRES_USER, value: hub}
            - {name: POSTGRES_PASSWORD, value: release-test-only}
          readinessProbe:
            exec: {command: [pg_isready, -U, hub, -d, hub]}
---
apiVersion: v1
kind: Service
metadata: {name: hub-db, namespace: $namespace}
spec:
  selector: {app: hub-db}
  ports: [{port: 5432}]
---
apiVersion: apps/v1
kind: Deployment
metadata: {name: hub-embedding, namespace: $namespace}
spec:
  replicas: 1
  selector: {matchLabels: {app: hub-embedding}}
  template:
    metadata: {labels: {app: hub-embedding}}
    spec:
      containers:
        - name: embedding
          image: hub-test-runtime
          imagePullPolicy: Never
          command: ["node", "-e"]
          args:
            - >-
              require('node:http').createServer((req,res)=>{req.resume();req.on('end',()=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({object:'list',data:[{object:'embedding',index:0,embedding:[1,0,0]}],model:'test',usage:{prompt_tokens:1,total_tokens:1}}))})}).listen(8080,'0.0.0.0');
---
apiVersion: v1
kind: Service
metadata: {name: hub-embedding, namespace: $namespace}
spec:
  selector: {app: hub-embedding}
  ports: [{port: 8080}]
YAML
kubectl -n "$namespace" rollout status deployment/hub-db --timeout=120s
output=$(mktemp -d)
trap 'rm -rf "$output"; cleanup' EXIT INT TERM
helm package deploy/helm/prompts-hub-for-web --destination "$output"
chart=$(find "$output" -name '*.tgz' -print -quit)
helm install hub "$chart" -n "$namespace" --set image.repository=hub-test-runtime --set image.tag=latest --set image.pullPolicy=Never --set search.enabled=true --set search.provider=lancedb --set search.embedding.model=test --set search.embedding.dimensions=3 --set search.embedding.baseUrl=http://hub-embedding:8080/v1 --set search.embedding.apiKeySecret.name=hub-embedding --wait --timeout 180s
helm test hub -n "$namespace" --timeout 120s
kubectl -n "$namespace" exec deployment/hub-db -- psql -U hub -d hub -c "INSERT INTO prompts(name,description,body,metadata,source,visibility) VALUES('chart-fixture','space','stars','{}','fixture','private')" >/dev/null
indexed=false
for _ in $(seq 1 90); do
  if [ "$(kubectl -n "$namespace" exec deployment/hub-db -- psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='chart-fixture' AND indexed_generation=generation")" = 1 ]; then indexed=true; break; fi
  sleep 1
done
[ "$indexed" = true ] || { kubectl -n "$namespace" logs deployment/hub-prompts-hub-for-web >&2; echo 'Workflow did not index the chart fixture' >&2; exit 1; }
helm upgrade hub "$chart" -n "$namespace" --reuse-values --wait --timeout 180s
helm test hub -n "$namespace" --timeout 120s
kubectl -n "$namespace" create secret generic hub-secrets --from-literal=database-url='postgres://hub:wrong@hub-db:5432/hub' --from-literal=auth-secret='release-test-secret-at-least-32-characters' --dry-run=client -o yaml | kubectl apply -f - >/dev/null
if helm upgrade hub "$chart" -n "$namespace" --reuse-values --set migration.backoffLimit=0 --set migration.activeDeadlineSeconds=20 --wait --timeout 45s; then
  echo 'Expected migration failure did not occur' >&2; exit 1
fi
kubectl -n "$namespace" create secret generic hub-secrets --from-literal=database-url='postgres://hub:release-test-only@hub-db:5432/hub' --from-literal=auth-secret='release-test-secret-at-least-32-characters' --dry-run=client -o yaml | kubectl apply -f - >/dev/null
helm upgrade hub "$chart" -n "$namespace" --reuse-values --set migration.backoffLimit=2 --set migration.activeDeadlineSeconds=600 --wait --timeout 180s
helm test hub -n "$namespace" --timeout 120s
kubectl create namespace hub-chart-restricted >/dev/null
kubectl label namespace hub-chart-restricted pod-security.kubernetes.io/enforce=restricted >/dev/null
kubectl -n hub-chart-restricted create secret generic hub-secrets --from-literal=database-url='postgres://hub:release-test-only@hub-db.hub-chart-rehearsal:5432/hub' --from-literal=auth-secret='release-test-secret-at-least-32-characters' >/dev/null
helm install restricted "$chart" -n hub-chart-restricted --set image.repository=hub-test-runtime --set image.tag=latest --set image.pullPolicy=Never --wait --timeout 180s
helm test restricted -n hub-chart-restricted --timeout 120s
echo 'Restricted Pod Security installation and smoke test passed'
echo 'Packaged chart installation, upgrade, failed migration and recovery passed'
