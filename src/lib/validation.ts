import { z } from "zod";
import { IMAGE_MAX_BYTES, TITLE_MAX_LENGTH, normalizeWebUrl } from "./links-shared";

export const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use at most 128 characters.");

const clientRequestIdSchema = z.uuid("Something went wrong. Refresh and try again.");

export const createWebLinkSchema = z.object({
  title: z.string().trim().max(TITLE_MAX_LENGTH, "Keep the title to 120 characters.").optional(),
  targetUrl: z
    .string()
    .trim()
    .min(1, "Paste a web address first.")
    .refine((value) => !/\s/.test(value), "The address cannot contain spaces.")
    .refine((value) => normalizeWebUrl(value) !== null, "Enter a valid web address."),
  clientRequestId: clientRequestIdSchema,
});

export const uploadUrlSchema = z.object({
  fileName: z.string().trim().min(1, "Choose an image file first.").max(255),
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"], {
    message: "Choose a PNG, JPEG, or WebP image.",
  }),
  sizeBytes: z
    .number()
    .int("The file size looks wrong. Choose the file again.")
    .positive("Choose an image file first.")
    .max(IMAGE_MAX_BYTES, "That image is too large. Choose a file up to 10 MB."),
  clientRequestId: clientRequestIdSchema,
});

export const confirmImageLinkSchema = z.object({
  stagingKey: z.string().trim().min(1, "The upload slot is missing. Start again."),
  clientRequestId: clientRequestIdSchema,
  title: z.string().trim().max(TITLE_MAX_LENGTH, "Keep the title to 120 characters.").optional(),
  fileName: z.string().trim().max(255).optional(),
});

export const linkCursorSchema = z.object({
  createdAt: z.string().min(1),
  id: z.string().min(1),
});

export type FieldErrors = Record<string, string>;

export function fieldErrorsFromZod(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

export type CreateWebLinkInput = z.infer<typeof createWebLinkSchema>;
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;
export type ConfirmImageLinkInput = z.infer<typeof confirmImageLinkSchema>;
