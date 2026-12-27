-- Per-release host IDs as a JSON array. NULL means the publisher made no declaration.
ALTER TABLE market_versions ADD COLUMN supported_platforms TEXT;
