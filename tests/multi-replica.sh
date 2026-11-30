#!/bin/sh
set -eu
runtime=${1:?runtime image required}
previous=${HUB_PREVIOUS_IMAGE:-$runtime}
: "${HUB_QDRANT_IMAGE:?set a disposable Qdrant image}"
: "${HUB_S3_TEST_IMAGE:?set a disposable RustFS image}"
name=hub-multi-$$
cleanup() { docker rm -f "$name-a" "$name-b" "$name-db" "$name-s3" "$name-qdrant" "$name-embed" >/dev/null 2>&1 || :; docker network rm "$name" >/dev/null 2>&1 || :; }
trap cleanup EXIT INT TERM
docker network create "$name" >/dev/null
docker run -d --name "$name-db" --network "$name" -e POSTGRES_USER=hub -e POSTGRES_PASSWORD=test-password -e POSTGRES_DB=hub postgres:18 >/dev/null
docker run -d --name "$name-s3" --network "$name" -e RUSTFS_ACCESS_KEY=localtestkey -e RUSTFS_SECRET_KEY=localtestsecret123 -e RUSTFS_ADDRESS=:9000 "$HUB_S3_TEST_IMAGE" /data >/dev/null
docker run -d --name "$name-qdrant" --network "$name" "$HUB_QDRANT_IMAGE" >/dev/null
docker run -d --name "$name-embed" --network "$name" --entrypoint node "$runtime" -e 'require("node:http").createServer((req,res)=>{req.resume();req.on("end",()=>{res.setHeader("content-type","application/json");res.end(JSON.stringify({object:"list",data:[{object:"embedding",index:0,embedding:[1,0,0]}],model:"test",usage:{prompt_tokens:1,total_tokens:1}}));});}).listen(8080,"0.0.0.0")' >/dev/null
for i in $(seq 1 60); do docker exec "$name-db" pg_isready -U hub -d hub >/dev/null 2>&1 && break; sleep 1; done
ready=false
for i in $(seq 1 60); do if docker run --rm --network "$name" --entrypoint node -e AWS_ACCESS_KEY_ID=localtestkey -e AWS_SECRET_ACCESS_KEY=localtestsecret123 "$runtime" --input-type=module -e "import {S3Client,CreateBucketCommand} from '@aws-sdk/client-s3'; await new S3Client({region:'us-east-1',endpoint:'http://$name-s3:9000',forcePathStyle:true}).send(new CreateBucketCommand({Bucket:'test-bucket'}))" >/dev/null 2>&1; then ready=true; break; fi; sleep 1; done
[ "$ready" = true ] || { docker logs "$name-s3" >&2; exit 1; }
db="postgres://hub:test-password@$name-db:5432/hub"
docker run --rm --network "$name" -e DATABASE_URL="$db" "$previous" migrate >/dev/null
start_app() { docker run -d --name "$name-$1" --network "$name" -e DATABASE_URL="$db" -e BETTER_AUTH_URL=http://127.0.0.1:3000 -e BETTER_AUTH_SECRET='multi-test-secret-at-least-32-characters' -e HUB_MODE=private -e HUB_STORAGE=s3 -e HUB_S3_BUCKET=test-bucket -e HUB_S3_REGION=us-east-1 -e HUB_S3_ENDPOINT="http://$name-s3:9000" -e HUB_S3_FORCE_PATH_STYLE=true -e AWS_ACCESS_KEY_ID=localtestkey -e AWS_SECRET_ACCESS_KEY=localtestsecret123 -e HUB_VECTOR_PROVIDER=qdrant -e HUB_QDRANT_URL="http://$name-qdrant:6333" -e HUB_EMBEDDING_PROVIDER=openai -e HUB_EMBEDDING_MODEL=test -e HUB_EMBEDDING_DIMENSIONS=3 -e HUB_EMBEDDING_BASE_URL="http://$name-embed:8080/v1" -e OPENAI_API_KEY=test "$2" >/dev/null; }
start_app a "$previous"
ready=false; for i in $(seq 1 60); do if docker exec "$name-a" node -e 'fetch("http://127.0.0.1:3000/api/health/ready").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' >/dev/null 2>&1; then ready=true; break; fi; sleep 1; done; [ "$ready" = true ] || { docker logs "$name-a" >&2; exit 1; };
docker run --rm --network "$name" -e DATABASE_URL="$db" "$runtime" migrate >/dev/null
start_app b "$runtime"
ready=false
for i in $(seq 1 60); do if docker exec "$name-b" node -e 'fetch("http://127.0.0.1:3000/api/health/ready").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' >/dev/null 2>&1; then ready=true; break; fi; sleep 1; done
[ "$ready" = true ] || { docker logs "$name-b" >&2; exit 1; }
docker exec "$name-db" psql -U hub -d hub -c "INSERT INTO prompts(name,description,body,metadata,source,visibility) VALUES('multi','multi','one','{}','test','private')" >/dev/null
wait_index() { ready=false; for i in $(seq 1 120); do if [ "$(docker exec "$name-db" psql -U hub -d hub -Atc "SELECT count(*) FROM search_index_jobs WHERE prompt_name='multi' AND indexed_generation=generation AND last_error IS NULL")" = 1 ]; then ready=true; break; fi; sleep 1; done; [ "$ready" = true ] || { docker logs "$name-a" >&2; docker logs "$name-b" >&2; exit 1; }; }
wait_index
docker kill "$name-a" >/dev/null
docker exec "$name-db" psql -U hub -d hub -c "UPDATE prompts SET body='two' WHERE name='multi'" >/dev/null
wait_index
docker start "$name-a" >/dev/null
for i in $(seq 1 10); do docker exec "$name-db" psql -U hub -d hub -c "UPDATE prompts SET body='update-$i' WHERE name='multi'" >/dev/null; done
wait_index
echo 'Two replicas with S3 and Qdrant: migration while previous app runs, concurrent scheduling, killed replica recovery, restart and repeated updates passed'
