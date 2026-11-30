{{- define "hub.name" -}}
{{- printf "%s-%s" .Release.Name "prompts-hub-for-web" | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- define "hub.labels" -}}
app.kubernetes.io/instance: {{ .Release.Name | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service | quote }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | quote }}
{{- end -}}
{{- define "hub.serviceAccount" -}}
{{- if .Values.serviceAccount.name }}{{ .Values.serviceAccount.name }}{{ else }}{{ include "hub.name" . }}{{ end -}}
{{- end -}}
{{- define "hub.image" -}}
{{- if .digest }}{{ printf "%s@%s" .repository .digest }}{{ else }}{{ printf "%s:%s" .repository .tag }}{{ end -}}
{{- end -}}
{{- define "hub.env" -}}
{{- $reserved := list "DATABASE_URL" "BETTER_AUTH_SECRET" "BETTER_AUTH_URL" "HUB_MODE" "HUB_STORAGE" "HUB_STORAGE_ROOT" "HUB_S3_BUCKET" "HUB_S3_REGION" "HUB_S3_ENDPOINT" "HUB_S3_FORCE_PATH_STYLE" "AWS_ACCESS_KEY_ID" "AWS_SECRET_ACCESS_KEY" "AWS_SESSION_TOKEN" "HUB_ASSISTANT_ENABLED" "HUB_GITHUB_IMPORT_ENABLED" "OPENAI_API_KEY" "HUB_AI_MODEL" "HUB_GITHUB_TOKEN" "HUB_MAX_PACKAGE_BYTES" "HUB_MAX_TOKEN_TTL_SECONDS" "HUB_DATABASE_AUTH" "HUB_DATABASE_CA_FILE" "AWS_REGION" "HUB_VECTOR_PROVIDER" "HUB_EMBEDDING_PROVIDER" "HUB_EMBEDDING_MODEL" "HUB_EMBEDDING_DIMENSIONS" "HUB_EMBEDDING_BASE_URL" "HUB_LANCEDB_PATH" -}}
{{- $names := dict -}}
{{- range .Values.extraEnv }}{{- if or (has .name $reserved) (hasKey $names .name) }}{{ fail (printf "extraEnv duplicates variable %s" .name) }}{{ end }}{{- $_ := set $names .name true }}{{- end }}
{{- $mongo := .Values.search.mongodb -}}
{{- if and .Values.search.enabled (eq .Values.search.provider "mongodb") (not $mongo.uriSecret.name) (not (and (hasKey $names "HUB_MONGODB_URI") (hasKey $names "HUB_MONGODB_DATABASE"))) }}{{ fail "MongoDB requires search.mongodb URI and database or both legacy extraEnv settings" }}{{ end }}
{{- if and $mongo.auth.oidcEnvironment (ne $mongo.auth.mechanism "MONGODB-OIDC") }}{{ fail "MongoDB OIDC environment requires MONGODB-OIDC mechanism" }}{{ end }}
{{- if and $mongo.auth.oidcTokenResource (not $mongo.auth.oidcEnvironment) }}{{ fail "MongoDB OIDC token resource requires an OIDC environment" }}{{ end }}
{{- if and (has $mongo.auth.oidcEnvironment (list "azure" "gcp")) (not $mongo.auth.oidcTokenResource) }}{{ fail "MongoDB Azure or GCP OIDC requires a token resource" }}{{ end }}
{{- if and .Values.search.enabled (eq .Values.search.provider "mongodb") (or $mongo.uriSecret.name $mongo.database $mongo.auth.mechanism $mongo.auth.oidcEnvironment $mongo.auth.oidcTokenResource) }}
{{- if or (not $mongo.uriSecret.name) (not $mongo.database) }}{{ fail "search.mongodb.uriSecret.name and database must be set together" }}{{ end }}
{{- range (list "HUB_MONGODB_URI" "HUB_MONGODB_DATABASE" "MONGODB_AUTH_MECHANISM" "MONGODB_OIDC_ENVIRONMENT" "MONGODB_OIDC_TOKEN_RESOURCE") }}{{- if hasKey $names . }}{{ fail (printf "search.mongodb conflicts with extraEnv %s" .) }}{{ end }}{{- end }}
{{- end }}
- {name: HUB_DATABASE_AUTH, value: {{ .Values.database.auth | quote }}}
{{- if eq .Values.database.auth "aws-iam" }}
- {name: AWS_REGION, value: {{ required "database.awsRegion is required" .Values.database.awsRegion | quote }}}
- {name: HUB_DATABASE_CA_FILE, value: /etc/hub-rds-ca/ca.pem}
{{- end }}
- name: HUB_MODE
  value: private
- name: HUB_STORAGE
  value: {{ .Values.storage.backend | quote }}
- name: HUB_STORAGE_ROOT
  value: {{ .Values.storage.volume.mountPath | quote }}
- name: DATABASE_URL
  valueFrom: {secretKeyRef: {name: {{ required "database secret name required" .Values.app.secrets.databaseUrl.name | quote }}, key: {{ .Values.app.secrets.databaseUrl.key | quote }}}}
- name: BETTER_AUTH_SECRET
  valueFrom: {secretKeyRef: {name: {{ required "auth secret name required" .Values.app.secrets.authSecret.name | quote }}, key: {{ .Values.app.secrets.authSecret.key | quote }}}}
- name: BETTER_AUTH_URL
  value: {{ required "app.publicUrl is required" .Values.app.publicUrl | quote }}
- {name: HUB_MAX_PACKAGE_BYTES, value: {{ printf "%d" (int .Values.app.maxPackageBytes) | quote }}}
- {name: HUB_MAX_TOKEN_TTL_SECONDS, value: {{ printf "%d" (int .Values.app.maxTokenTtlSeconds) | quote }}}
{{- if ne .Values.features.assistant.enabled nil }}
- name: HUB_ASSISTANT_ENABLED
  value: {{ .Values.features.assistant.enabled | quote }}
{{- end }}
{{- if ne .Values.features.githubImport.enabled nil }}
- name: HUB_GITHUB_IMPORT_ENABLED
  value: {{ .Values.features.githubImport.enabled | quote }}
{{- end }}
{{- if .Values.features.assistant.model }}
- {name: HUB_AI_MODEL, value: {{ .Values.features.assistant.model | quote }}}
{{- end }}
{{- $assistantKey := .Values.features.assistant.apiKeySecret -}}
{{- $searchKey := .Values.search.embedding.apiKeySecret -}}
{{- if and $assistantKey.name $searchKey.name (or (ne $assistantKey.name $searchKey.name) (ne $assistantKey.key $searchKey.key)) }}
{{- fail "assistant and search must use the same OPENAI_API_KEY secret" }}
{{- end }}
{{- $key := $assistantKey -}}
{{- if $searchKey.name }}{{- $key = $searchKey }}{{- end }}
{{- if $key.name }}
- name: OPENAI_API_KEY
  valueFrom: {secretKeyRef: {name: {{ $key.name | quote }}, key: {{ $key.key | quote }}}}
{{- end }}
{{- if .Values.search.enabled }}
- {name: HUB_VECTOR_PROVIDER, value: {{ .Values.search.provider | quote }}}
- {name: HUB_EMBEDDING_PROVIDER, value: openai}
- {name: HUB_EMBEDDING_MODEL, value: {{ required "search.embedding.model is required" .Values.search.embedding.model | quote }}}
- {name: HUB_EMBEDDING_DIMENSIONS, value: {{ printf "%d" (int .Values.search.embedding.dimensions) | quote }}}
{{- if .Values.search.embedding.baseUrl }}
- {name: HUB_EMBEDDING_BASE_URL, value: {{ .Values.search.embedding.baseUrl | quote }}}
{{- end }}
{{- if eq .Values.search.provider "lancedb" }}
- {name: HUB_LANCEDB_PATH, value: {{ .Values.search.lancePath | quote }}}
{{- end }}
{{- if and (eq .Values.search.provider "mongodb") $mongo.uriSecret.name }}
- name: HUB_MONGODB_URI
  valueFrom: {secretKeyRef: {name: {{ $mongo.uriSecret.name | quote }}, key: {{ $mongo.uriSecret.key | quote }}}}
- {name: HUB_MONGODB_DATABASE, value: {{ $mongo.database | quote }}}
{{- with $mongo.auth.mechanism }}
- {name: MONGODB_AUTH_MECHANISM, value: {{ . | quote }}}
{{- end }}
{{- with $mongo.auth.oidcEnvironment }}
- {name: MONGODB_OIDC_ENVIRONMENT, value: {{ . | quote }}}
{{- end }}
{{- with $mongo.auth.oidcTokenResource }}
- {name: MONGODB_OIDC_TOKEN_RESOURCE, value: {{ . | quote }}}
{{- end }}
{{- end }}
{{- end }}

{{- if eq .Values.storage.backend "s3" }}
- {name: HUB_S3_BUCKET, value: {{ required "storage.s3.bucket is required" .Values.storage.s3.bucket | quote }}}
- {name: HUB_S3_REGION, value: {{ .Values.storage.s3.region | quote }}}
- {name: HUB_S3_ENDPOINT, value: {{ .Values.storage.s3.endpoint | quote }}}
- {name: HUB_S3_FORCE_PATH_STYLE, value: {{ .Values.storage.s3.forcePathStyle | quote }}}
{{- with .Values.storage.s3.credentialsSecret }}
{{- if .name }}
- name: AWS_ACCESS_KEY_ID
  valueFrom: {secretKeyRef: {name: {{ .name | quote }}, key: {{ .accessKeyIdKey | quote }}}}
- name: AWS_SECRET_ACCESS_KEY
  valueFrom: {secretKeyRef: {name: {{ .name | quote }}, key: {{ .secretAccessKeyKey | quote }}}}
{{- if .sessionTokenKey }}
- name: AWS_SESSION_TOKEN
  valueFrom: {secretKeyRef: {name: {{ .name | quote }}, key: {{ .sessionTokenKey | quote }}}}
{{- end }}
{{- end }}
{{- end }}
{{- end }}
{{- with .Values.extraEnv }}
{{ toYaml . }}
{{- end }}
{{- end -}}
