-- Optional project description shown under the title on the preview page, capped at 500 characters.
ALTER TABLE "Project" ADD COLUMN "description" TEXT;

ALTER TABLE "Project" ADD CONSTRAINT "Project_description_check" CHECK (
    "description" IS NULL
    OR char_length(btrim("description", E' \t\n\r\f\v')) <= 500
);
