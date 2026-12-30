import { z } from "zod";
import { IMAGE_MAX_BYTES, TITLE_MAX_LENGTH, normalizeWebUrl } from "./projects-shared";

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

const requiredTitleSchema = z
  .string()
  .trim()
  .min(1, "Give your project a title.")
  .max(TITLE_MAX_LENGTH, "Keep the title to 120 characters.");

const requiredWebAddressSchema = z
  .string()
  .trim()
  .min(1, "Paste a web address first.")
  .refine((value) => !/\s/.test(value), "The address cannot contain spaces.")
  .refine((value) => normalizeWebUrl(value) !== null, "Enter a valid web address.");

const optionalWebAddressSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || !/\s/.test(value), "The address cannot contain spaces.")
  .refine((value) => value === "" || normalizeWebUrl(value) !== null, "Enter a valid web address.")
  .optional();

const optionalProjectIdSchema = z.string().trim().min(1).optional();

const optionalDescriptionSchema = z
  .string()
  .trim()
  .max(500, "Keep the description to 500 characters.")
  .optional();

export const publishLiveProjectSchema = z.object({
  title: requiredTitleSchema,
  description: optionalDescriptionSchema,
  targetUrl: requiredWebAddressSchema,
  clientRequestId: clientRequestIdSchema,
  projectId: optionalProjectIdSchema,
});

export const saveLiveDraftSchema = z.object({
  title: requiredTitleSchema,
  description: optionalDescriptionSchema,
  targetUrl: optionalWebAddressSchema,
  clientRequestId: clientRequestIdSchema,
  projectId: optionalProjectIdSchema,
});

const imageProjectBase = {
  title: requiredTitleSchema,
  description: optionalDescriptionSchema,
  targetUrl: optionalWebAddressSchema,
  clientRequestId: clientRequestIdSchema,
  projectId: optionalProjectIdSchema,
  stagingKey: z.string().trim().min(1).optional(),
  expectedImageKey: z.string().trim().min(1).nullable().optional(),
  fileName: z.string().trim().max(255).optional(),
};

const imageChoiceRefinement = (value: { stagingKey?: string; expectedImageKey?: string | null }) =>
  Boolean(value.stagingKey || value.expectedImageKey);

const imageChoiceMessage = {
  message: "Choose an image file first.",
  path: ["stagingKey"],
};

export const publishImageProjectSchema = z
  .object(imageProjectBase)
  .refine(imageChoiceRefinement, imageChoiceMessage);

export const saveImageDraftSchema = z.object(imageProjectBase);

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

export const projectCursorSchema = z.object({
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

export type PublishLiveProjectInput = z.infer<typeof publishLiveProjectSchema>;
export type SaveLiveDraftInput = z.infer<typeof saveLiveDraftSchema>;
export type PublishImageProjectInput = z.infer<typeof publishImageProjectSchema>;
export type SaveImageDraftInput = z.infer<typeof saveImageDraftSchema>;
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;
