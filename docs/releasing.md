# Release candidate and publishing

Publish one unified image, `ghcr.io/biwsantang/prompts-hub-for-web`, and one OCI chart, `oci://ghcr.io/biwsantang/charts/prompts-hub-for-web`. The same image runs the web server with Workflow SDK execution, and the migration and maintenance commands.

The manual GitHub Actions release workflow defaults to verification only; publishing requires an explicit release decision and selecting `publish`. Merge reviewed changes, choose a previously unused version, update package.json, Chart.yaml, image tags and installation examples, then run the workflow without publication on the release tag. Publication requires a tag reachable from main. Native amd64 and arm64 jobs build and verify the candidate, check the chart in Kind and scan the image; publication builds and tests each platform digest, attaches provenance and SBOMs, combines and signs the index, packages the chart with that digest, signs and verifies it, and creates release notes. The remote workflow, GHCR permissions, signing, and native AMD64 remain unverified locally.

GHCR publication is not transactional. Candidate tags or a promoted image can remain if a later step fails. Inspect the registry and release state before retrying; do not automatically overwrite an existing version. GHCR package visibility must be configured separately. The 0.1.2 versions are placeholders until a release is chosen.

For a source build, use `docker compose up --build`. After publication, use `docker compose -f compose.yaml -f compose.release.yaml up`; set `HUB_IMAGE` to a tested version or digest. For semantic search append `-f compose.search.yaml`. See self-hosting.md for secrets, initialization, migration and recovery.
