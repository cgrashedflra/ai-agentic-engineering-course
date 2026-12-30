import { validateClaimedImage } from "@/lib/projects-shared";
import { getSessionUser } from "@/lib/session";
import { createStagingUploadUrl, isStorageConfigured } from "@/lib/storage";
import { fieldErrorsFromZod, uploadUrlSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ formError: "Sign in to upload an image." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = (await request.json()) as unknown;
  } catch {
    return Response.json(
      { fieldErrors: {}, formError: "That upload request was not readable. Try again." },
      { status: 400 },
    );
  }

  const parsed = uploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ fieldErrors: fieldErrorsFromZod(parsed.error) }, { status: 400 });
  }

  const claimedError = validateClaimedImage({
    contentType: parsed.data.contentType,
    sizeBytes: parsed.data.sizeBytes,
  });
  if (claimedError) {
    return Response.json(
      {
        fieldErrors: { sizeBytes: claimedError, contentType: claimedError },
        formError: claimedError,
      },
      { status: 400 },
    );
  }

  if (!isStorageConfigured()) {
    return Response.json(
      { fieldErrors: {}, formError: "Image uploads are not set up yet." },
      { status: 503 },
    );
  }

  try {
    const { uploadUrl, stagingKey, expiresAt } = await createStagingUploadUrl({
      userId: user.id,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
    });
    return Response.json({ uploadUrl, stagingKey, expiresAt: expiresAt.toISOString() });
  } catch {
    return Response.json(
      { fieldErrors: {}, formError: "We could not start that upload. Try again." },
      { status: 500 },
    );
  }
}
