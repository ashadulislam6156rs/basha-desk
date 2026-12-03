ALTER TABLE platform_users
  ADD COLUMN deleted_at timestamptz(6),
  ADD COLUMN email_verified_at timestamptz(6) DEFAULT now();

CREATE INDEX platform_users_deleted_at_idx
  ON platform_users (deleted_at);
