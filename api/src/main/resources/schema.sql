CREATE TABLE IF NOT EXISTS checks (
    url text NOT NULL,
    checked_at timestamptz NOT NULL DEFAULT now(),
    status integer NOT NULL,
    latency_ms bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_history ON checks (url, checked_at DESC);
