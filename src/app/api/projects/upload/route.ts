import { IMAGE_MAX_BYTES, parseStagingKey, validateClaimedImage } from "@/lib/projects-shared";
import { getSessionUser } from "@/lib/session";
import { localStoragePort, storageDriver, verifyLocalUpload } from "@/lib/storage";

async function readBodyWithLimit(request: Request, limitBytes: number): Promise<Uint8Array | null> {
  const body = request.body;
  if (!body) {
    return null;
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > limitBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Local upload target. The browser PUTs the file bytes here instead of to a
 * bucket. The address carries a short lived signature that binds the staging
 * key, the claimed type, and the claimed size, and the signed in sharer must
 * own the staging key. Bytes land on this machine under the local storage
 * folder and the key stays the value saved on the image link row.
 */
export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ formError: "Sign in to upload an image." }, { status: 401 });
  }

  if (storageDriver() !== "local") {
    return Response.json(
      { formError: "Uploads go to cloud storage in this setup." },
      { status: 503 },
    );
  }

  const params = new URL(request.url).searchParams;
  const key = params.get("key") ?? "";
  const contentType = params.get("contentType") ?? "";
  const signature = params.get("signature") ?? "";
  const sizeBytes = Number(params.get("sizeBytes"));
  const expiresAtMs = Number(params.get("expires"));

  if (
    !key ||
    !contentType ||
    !signature ||
    !Number.isInteger(sizeBytes) ||
    !Number.isInteger(expiresAtMs)
  ) {
    return Response.json(
      { formError: "That upload address is not valid. Start again." },
      { status: 400 },
    );
  }

  const parsedKey = parseStagingKey(key);
  if (!parsedKey || parsedKey.ownerId !== user.id) {
    return Response.json(
      { formError: "That upload does not belong to you. Start the upload again." },
      { status: 403 },
    );
  }

  let signatureOk = false;
  try {
    signatureOk = verifyLocalUpload({ key, contentType, sizeBytes, expiresAtMs, signature });
  } catch {
    signatureOk = false;
  }
  if (!signatureOk) {
    return Response.json(
      { formError: "That upload address has expired. Start the upload again." },
      { status: 403 },
    );
  }

  const claimedError = validateClaimedImage({ contentType, sizeBytes });
  if (claimedError) {
    return Response.json({ formError: claimedError }, { status: 400 });
  }

  const sentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (sentType && sentType !== contentType) {
    return Response.json(
      { formError: "That upload type does not match. Start again." },
      { status: 400 },
    );
  }

  const sentLength = request.headers.get("content-length");
  if (sentLength !== null && Number(sentLength) !== sizeBytes) {
    return Response.json(
      { formError: "That upload size does not match. Start again." },
      { status: 400 },
    );
  }

  let bytes: Uint8Array | null;
  try {
    bytes = await readBodyWithLimit(request, Math.min(sizeBytes, IMAGE_MAX_BYTES));
  } catch {
    return Response.json({ formError: "That upload did not finish. Try again." }, { status: 500 });
  }
  if (!bytes || bytes.byteLength !== sizeBytes) {
    return Response.json(
      { formError: "That upload size does not match. Start again." },
      { status: 400 },
    );
  }

  try {
    await localStoragePort.writeObjectBytes(key, bytes);
  } catch {
    return Response.json(
      { formError: "We could not save that upload. Try again." },
      { status: 500 },
    );
  }

  return new Response(null, { status: 200 });
}
