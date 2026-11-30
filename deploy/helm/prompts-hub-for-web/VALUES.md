# Chart values reference

Generated from `values.yaml`. Details, constraints and deployment examples are in [README.md](README.md). Empty maps accept Kubernetes API objects where applicable.

| Value | Default | Accepted values / constraints |
| --- | --- | --- |
| `replicaCount` | `1` | integer; min 1 |
| `image.repository` | `"ghcr.io/biwsantang/prompts-hub-for-web"` | string |
| `image.tag` | `"0.1.3"` | string |
| `image.digest` | `""` | string; pattern: ^(\|sha256:[a-f0-9]{64})$ |
| `image.pullPolicy` | `"IfNotPresent"` | "Always", "IfNotPresent", "Never" |
| `image.pullSecrets` | `[]` | array |
| `migration.enabled` | `true` | boolean |
| `migration.backoffLimit` | `2` | integer; min 0 |
| `migration.activeDeadlineSeconds` | `600` | integer; min 1 |
| `migration.resources` | `{}` | object |
| `migration.serviceAccount.name` | `""` | string |
| `migration.extraEnv` | `[]` | array |
| `app.publicUrl` | `"http://localhost:3000"` | string; pattern: ^https?:// |
| `app.maxPackageBytes` | `5242880` | integer; min 1; max 5242880 |
| `app.maxTokenTtlSeconds` | `31536000` | integer; min 1; max 31536000 |
| `app.secrets.databaseUrl.name` | `"hub-secrets"` | string |
| `app.secrets.databaseUrl.key` | `"database-url"` | string |
| `app.secrets.authSecret.name` | `"hub-secrets"` | string |
| `app.secrets.authSecret.key` | `"auth-secret"` | string |
| `database.auth` | `"password"` | "password", "aws-iam" |
| `database.awsRegion` | `""` | string |
| `database.caSecret.name` | `""` | string |
| `database.caSecret.key` | `"ca.pem"` | string |
| `storage.backend` | `"volume"` | "volume", "s3" |
| `storage.volume.existingClaim` | `""` | string |
| `storage.volume.size` | `"5Gi"` | string |
| `storage.volume.storageClassName` | `null` | string or null |
| `storage.volume.accessMode` | `"ReadWriteOnce"` | "ReadWriteOnce", "ReadWriteOncePod" |
| `storage.volume.mountPath` | `"/data"` | string; pattern: ^/ |
| `storage.s3.bucket` | `""` | string |
| `storage.s3.region` | `"us-east-1"` | string |
| `storage.s3.endpoint` | `""` | string |
| `storage.s3.forcePathStyle` | `false` | boolean |
| `storage.s3.credentialsSecret.name` | `""` | string |
| `storage.s3.credentialsSecret.accessKeyIdKey` | `"access-key-id"` | string |
| `storage.s3.credentialsSecret.secretAccessKeyKey` | `"secret-access-key"` | string |
| `storage.s3.credentialsSecret.sessionTokenKey` | `""` | string |
| `features.assistant.enabled` | `false` | boolean or null |
| `features.assistant.model` | `""` | string |
| `features.assistant.apiKeySecret.name` | `""` | string |
| `features.assistant.apiKeySecret.key` | `"api-key"` | string |
| `features.githubImport.enabled` | `null` | boolean or null |
| `search.enabled` | `false` | boolean |
| `search.provider` | `"pgvector"` | "pgvector", "mongodb", "lancedb", "qdrant", "weaviate", "opensearch", "chroma", "pinecone" |
| `search.embedding.model` | `""` | string |
| `search.embedding.dimensions` | `1536` | integer; min 1; max 2000 |
| `search.embedding.baseUrl` | `""` | string |
| `search.embedding.apiKeySecret.name` | `""` | string |
| `search.embedding.apiKeySecret.key` | `"api-key"` | string |
| `search.lancePath` | `"/data/search-index"` | string; pattern: ^/ |
| `search.mongodb.uriSecret.name` | `""` | string |
| `search.mongodb.uriSecret.key` | `"uri"` | string |
| `search.mongodb.database` | `""` | string |
| `search.mongodb.auth.mechanism` | `""` | "", "MONGODB-AWS", "MONGODB-OIDC", "SCRAM-SHA-256" |
| `search.mongodb.auth.oidcEnvironment` | `""` | "", "k8s", "azure", "gcp" |
| `search.mongodb.auth.oidcTokenResource` | `""` | string |
| `serviceAccount.create` | `true` | boolean |
| `serviceAccount.name` | `""` | string |
| `serviceAccount.annotations` | `{}` | object |
| `serviceAccount.automountServiceAccountToken` | `false` | boolean |
| `service.type` | `"ClusterIP"` | "ClusterIP", "NodePort", "LoadBalancer" |
| `service.port` | `3000` | integer; min 1; max 65535 |
| `service.annotations` | `{}` | object |
| `ingress.enabled` | `false` | boolean |
| `ingress.className` | `""` | string |
| `ingress.host` | `""` | string |
| `ingress.annotations` | `{}` | object |
| `ingress.tls.enabled` | `false` | boolean |
| `ingress.tls.existingSecret` | `""` | string |
| `resources` | `{}` | object |
| `podAnnotations` | `{}` | object |
| `terminationGracePeriodSeconds` | `60` | integer; min 0 |
| `startupProbe` | `{}` | object |
| `readinessProbe.httpGet.path` | `"/api/health/ready"` | See Kubernetes API |
| `readinessProbe.httpGet.port` | `"http"` | See Kubernetes API |
| `readinessProbe.initialDelaySeconds` | `3` | See Kubernetes API |
| `readinessProbe.periodSeconds` | `10` | See Kubernetes API |
| `readinessProbe.timeoutSeconds` | `6` | See Kubernetes API |
| `livenessProbe.httpGet.path` | `"/api/health/live"` | See Kubernetes API |
| `livenessProbe.httpGet.port` | `"http"` | See Kubernetes API |
| `livenessProbe.initialDelaySeconds` | `15` | See Kubernetes API |
| `livenessProbe.periodSeconds` | `20` | See Kubernetes API |
| `podSecurityContext.runAsNonRoot` | `true` | See Kubernetes API |
| `podSecurityContext.runAsUser` | `1000` | See Kubernetes API |
| `podSecurityContext.runAsGroup` | `1000` | See Kubernetes API |
| `podSecurityContext.fsGroup` | `1000` | See Kubernetes API |
| `podSecurityContext.seccompProfile.type` | `"RuntimeDefault"` | See Kubernetes API |
| `containerSecurityContext.allowPrivilegeEscalation` | `false` | See Kubernetes API |
| `containerSecurityContext.capabilities.drop` | `["ALL"]` | See Kubernetes API |
| `nodeSelector` | `{}` | object |
| `tolerations` | `[]` | array |
| `affinity` | `{}` | object |
| `extraEnv` | `[]` | array |
