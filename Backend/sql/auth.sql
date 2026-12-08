-- Run this ONCE on the hms database. Adds the sign-in tables. Safe to run again.
--   users      : administrator accounts (doctors and staff sign in with the email + password set on their own profile)
--   sessions   : who is signed in right now (only a hash of the session token is stored)
--   audit_log  : who did what and when (sign-ins for now; the Audit Logs page will read this)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(60)  NOT NULL,
  email         VARCHAR(120),
  name          VARCHAR(100) NOT NULL,
  password_hash TEXT         NOT NULL,
  created_at    TIMESTAMP    DEFAULT NOW(),
  last_login    TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash   CHAR(64)    PRIMARY KEY,
  account_kind VARCHAR(10) NOT NULL,
  account_id   INT         NOT NULL,
  name         VARCHAR(100) NOT NULL,
  role         VARCHAR(20) NOT NULL,
  email        VARCHAR(120),
  created_at   TIMESTAMP   NOT NULL DEFAULT NOW(),
  expires_at   TIMESTAMP   NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  at         TIMESTAMP   NOT NULL DEFAULT NOW(),
  actor_kind VARCHAR(10),
  actor_id   INT,
  actor_name VARCHAR(100),
  action     VARCHAR(40) NOT NULL,
  detail     TEXT,
  ip         VARCHAR(64)
);
CREATE INDEX IF NOT EXISTS audit_log_at_idx ON audit_log (at DESC);
