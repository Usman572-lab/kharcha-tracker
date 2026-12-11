CREATE TABLE tracker_accounts (
  owner_id TEXT PRIMARY KEY NOT NULL,
  state_json TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1)
);
