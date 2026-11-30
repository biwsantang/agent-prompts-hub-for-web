ALTER TABLE admin_settings ADD COLUMN max_package_bytes integer CHECK (max_package_bytes BETWEEN 1 AND 5242880);
ALTER TABLE admin_settings ADD COLUMN max_token_ttl_seconds integer CHECK (max_token_ttl_seconds BETWEEN 1 AND 31536000);
