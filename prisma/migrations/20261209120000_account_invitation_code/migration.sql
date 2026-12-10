ALTER TABLE "account_invitations"
  ADD COLUMN "code_hash" VARCHAR(200),
  ADD COLUMN "code_expires_at" TIMESTAMPTZ(6),
  ADD COLUMN "code_attempts" INTEGER NOT NULL DEFAULT 0;
