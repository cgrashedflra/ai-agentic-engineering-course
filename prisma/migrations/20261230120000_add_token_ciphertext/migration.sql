-- Encrypted copy of the public token so the owner can retrieve the public link server side.
-- Verification still uses tokenHash only; rows published before this column keep NULL here
-- until the owner share action rotates their token once and stores a ciphertext.
ALTER TABLE "Project" ADD COLUMN "tokenCiphertext" TEXT;

ALTER TABLE "Project" ADD CONSTRAINT "Project_status_token_ciphertext_check" CHECK (
    "status" = 'PUBLISHED'
    OR "tokenCiphertext" IS NULL
);
