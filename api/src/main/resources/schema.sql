CREATE TABLE IF NOT EXISTS checks (
    url text NOT NULL,
    checked_at timestamptz NOT NULL DEFAULT now(),
    status integer NOT NULL,
    latency_ms bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_history ON checks (url, checked_at DESC);

CREATE TABLE IF NOT EXISTS incidents (
    id bigserial PRIMARY KEY,
    url text NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    initial_status integer NOT NULL,
    failures integer NOT NULL DEFAULT 1,
    acknowledged_at timestamptz,
    resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_incident ON incidents (url) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS incident_history ON incidents (url, started_at DESC);
