#!/bin/sh
# Runs only against disposable Docker resources; accepts image names or digests.
set -eu
runtime=${1:?runtime image required}
ops=$runtime
name="hub-release-$$"
cleanup() {
  docker rm -f "$name-app" "$name-app-bad" "$name-app-readonly" "$name-db" "$name-embed" >/dev/null 2>&1 || true
  docker volume rm "$name-data" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
docker run --rm "$runtime" --help >/dev/null
docker run --rm "$runtime" --version >/dev/null
if docker run --rm "$runtime" unknown-command >/dev/null 2>&1; then echo 'Unknown command accepted' >&2; exit 1; fi
docker network create "$name" >/dev/null
docker run -d --name "$name-db" --network "$name" -e POSTGRES_USER=hub -e POSTGRES_PASSWORD=release-test-only -e POSTGRES_DB=hub postgres:18 >/dev/null
ready=false
for _ in $(seq 1 60); do
  if docker exec "$name-db" pg_isready -U hub -d hub >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[ "$ready" = true ] || { echo 'PostgreSQL did not start' >&2; exit 1; }
database="postgres://hub:release-test-only@$name-db:5432/hub"
docker run --rm --network "$name" -e DATABASE_URL="$database" "$ops" migrate
docker run --rm --network "$name" -e DATABASE_URL="$database" "$ops" migrate &
first=$!
docker run --rm --network "$name" -e DATABASE_URL="$database" "$ops" migrate &
second=$!
wait "$first"
wait "$second"
docker run --rm --entrypoint node "$runtime" --input-type=module -e '
const modules = ["@mastra/pg", "@mastra/qdrant", "@mastra/lance", "@mastra/chroma", "@mastra/mongodb", "@mastra/weaviate", "@mastra/opensearch", "@mastra/pinecone"];
await Promise.all(modules.map(x => import(x)));
const {connect} = await import("@lancedb/lancedb");
const db = await connect("/tmp/lance-smoke");
const table = await db.createTable("test", [{id: "one", vector: [1, 0, 0]}]);
if ((await table.query().toArray()).length !== 1) throw Error("LanceDB query failed");
db.close();'
docker volume create "$name-data" >/dev/null
docker run -d --name "$name-embed" --network "$name" --entrypoint node "$runtime" -e 'require("node:http").createServer((req,res)=>{let body="";req.on("data",c=>body+=c);req.on("end",()=>{res.setHeader("content-type","application/json");res.end(JSON.stringify({object:"list",data:[{object:"embedding",index:0,embedding:[1,0,0]}],model:"test",usage:{prompt_tokens:1,total_tokens:1}}));});}).listen(8080,"0.0.0.0")' >/dev/null
secret=release-test-secret-at-least-32-characters
docker run --rm --network "$name" -e DATABASE_URL="$database" -e BETTER_AUTH_URL=http://127.0.0.1:3000 -e BETTER_AUTH_SECRET="$secret" -e HUB_ADMIN_EMAIL=release@example.test -e HUB_ADMIN_PASSWORD=release-test-password "$ops" bootstrap
docker run --rm --network "$name" -e DATABASE_URL="$database" -e HUB_ADMIN_EMAIL=release@example.test -e HUB_ADMIN_PASSWORD=release-test-password "$runtime" reset-password
docker run --rm --network "$name" -e DATABASE_URL="$database" -e HUB_STORAGE=volume -e HUB_STORAGE_ROOT=/data "$runtime" migrate-storage
search_env="http://$name-embed:8080/v1"
docker run -d --name "$name-app" --network "$name" -v "$name-data":/data -e DATABASE_URL="$database" -e BETTER_AUTH_URL=http://127.0.0.1:3000 -e BETTER_AUTH_SECRET="$secret" -e HUB_MODE=private -e HUB_STORAGE=volume -e HUB_STORAGE_ROOT=/data -e HUB_VECTOR_PROVIDER=lancedb -e HUB_LANCEDB_PATH=/data/search-index -e HUB_EMBEDDING_PROVIDER=openai -e HUB_EMBEDDING_MODEL=test -e HUB_EMBEDDING_DIMENSIONS=3 -e HUB_EMBEDDING_BASE_URL="$search_env" -e OPENAI_API_KEY=test "$runtime" >/dev/null
ready=false
for _ in $(seq 1 60); do
  if docker exec "$name-app" node -e 'fetch("http://127.0.0.1:3000/api/health/ready").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[ "$ready" = true ] || { docker logs "$name-app" >&2; exit 1; }
docker exec "$name-app" node -e 'fetch("http://127.0.0.1:3000/.well-known/workflow/v1/flow", {method:"POST"}).then(r=>process.exit(r.status===404?0:1)).catch(()=>process.exit(1))'
docker cp tests/release-search-client.mjs "$name-app":/tmp/release-search-client.mjs
if ! docker exec "$name-app" node /tmp/release-search-client.mjs; then
  exit 1
fi
docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM workflow.workflow_runs WHERE name LIKE '%search-index%indexPrompt' AND status='completed'" | grep -Eq '^[1-9][0-9]*$'
# A catalog change committed while the application is down must be scheduled on restart.
docker stop --time 40 "$name-app" >/dev/null
[ "$(docker inspect --format '{{.State.ExitCode}}' "$name-app")" = 0 ] || { echo 'Application did not shut down cleanly' >&2; exit 1; }
docker exec "$name-db" psql -U hub -d hub -c "UPDATE prompts SET archived_at=NULL,body='restart recovery' WHERE name='release-fixture'" >/dev/null
docker start "$name-app" >/dev/null
recovered=false
for _ in $(seq 1 90); do
  if [ "$(docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='release-fixture' AND indexed_generation=generation")" = 1 ]; then recovered=true; break; fi
  sleep 1
done
[ "$recovered" = true ] || { docker logs "$name-app" >&2; echo 'Workflow did not recover committed work after restart' >&2; exit 1; }
# Embedding outage is recorded and retried by Workflow SDK and the outbox reconciler.
docker stop "$name-embed" >/dev/null
docker exec "$name-db" psql -U hub -d hub -c "UPDATE prompts SET body='provider outage recovery' WHERE name='release-fixture'" >/dev/null
failed=false
for _ in $(seq 1 45); do
  if [ "$(docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='release-fixture' AND last_error IS NOT NULL")" = 1 ]; then failed=true; break; fi
  sleep 1
done
[ "$failed" = true ] || { docker logs "$name-app" >&2; echo 'Expected indexing failure was not recorded' >&2; exit 1; }
docker start "$name-embed" >/dev/null
recovered=false
for _ in $(seq 1 120); do
  if [ "$(docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='release-fixture' AND indexed_generation=generation AND last_error IS NULL")" = 1 ]; then recovered=true; break; fi
  sleep 1
done
[ "$recovered" = true ] || { docker logs "$name-app" >&2; echo 'Workflow did not recover after provider outage' >&2; exit 1; }
# Provider initialization can fail before indexing starts; record that failure too.
docker stop --time 40 "$name-app" >/dev/null
docker run -d --name "$name-app-bad" --network "$name" -e DATABASE_URL="$database" -e BETTER_AUTH_URL=http://127.0.0.1:3000 -e BETTER_AUTH_SECRET="$secret" -e HUB_MODE=private -e HUB_VECTOR_PROVIDER=qdrant -e HUB_QDRANT_URL=http://127.0.0.1:1 -e HUB_EMBEDDING_PROVIDER=openai -e HUB_EMBEDDING_MODEL=test -e HUB_EMBEDDING_DIMENSIONS=3 -e HUB_EMBEDDING_BASE_URL="$search_env" -e OPENAI_API_KEY=test "$runtime" >/dev/null
docker exec "$name-db" psql -U hub -d hub -c "UPDATE prompts SET body='provider initialization failure' WHERE name='release-fixture'" >/dev/null
failed=false
for _ in $(seq 1 60); do
  if [ "$(docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='release-fixture' AND last_error IS NOT NULL")" = 1 ]; then failed=true; break; fi
  sleep 1
done
[ "$failed" = true ] || { docker logs "$name-app-bad" >&2; echo 'Provider initialization failure was not recorded' >&2; exit 1; }
# Probe whether the actual runtime can start with a read-only root and explicit writable paths.
docker stop --time 40 "$name-app-bad" >/dev/null
docker run -d --name "$name-app-readonly" --network "$name" --read-only --tmpfs /tmp --tmpfs /app/.next/cache -v "$name-data":/data -e DATABASE_URL="$database" -e BETTER_AUTH_URL=http://127.0.0.1:3000 -e BETTER_AUTH_SECRET="$secret" -e HUB_MODE=private -e HUB_STORAGE=volume -e HUB_STORAGE_ROOT=/data "$runtime" >/dev/null
readonly_ready=false
for _ in $(seq 1 60); do
  if docker exec "$name-app-readonly" node -e 'fetch("http://127.0.0.1:3000/api/health/ready").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' >/dev/null 2>&1; then readonly_ready=true; break; fi
  sleep 1
done
[ "$readonly_ready" = true ] || { docker logs "$name-app-readonly" >&2; echo 'Read-only runtime did not become ready' >&2; exit 1; }
echo 'Read-only runtime readiness passed with writable /tmp and Next.js cache'
echo 'Release image migration, workflow indexing, adapter, security and readiness tests passed'
