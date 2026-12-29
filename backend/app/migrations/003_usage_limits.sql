CREATE TABLE usage_limits (
    key TEXT PRIMARY KEY,
    hour BIGINT NOT NULL,
    count INTEGER NOT NULL
);
