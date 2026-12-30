import { contentTypeForImageExtension } from "@/lib/projects-shared";
import { localStoragePort, storageDriver, verifyLocalRead } from "@/lib/storage";

/**
 * Local read target for preview images. The preview page puts a signed local
 * address in the image tag, like a signed bucket address. Anyone holding the
 * address can read that one file until it expires, and the address never
 * appears in the database, where only the storage key lives.
 */
export async function GET(request: Request) {
  if (storageDriver() !== "local") {
    return new Response("Cloud storage serves files in this setup.", { status: 503 });
  }

  const params = new URL(request.url).searchParams;
  const key = params.get("key") ?? "";
  const signature = params.get("signature") ?? "";
  const expiresAtMs = Number(params.get("expires"));

  if (!key || !signature || !Number.isInteger(expiresAtMs)) {
    return new Response("That file address is not valid.", { status: 400 });
  }

  let signatureOk = false;
  try {
    signatureOk = verifyLocalRead({ key, expiresAtMs, signature });
  } catch {
    signatureOk = false;
  }
  if (!signatureOk) {
    return new Response("That file address has expired.", { status: 403 });
  }

  let bytes: Uint8Array | null;
  try {
    bytes = await localStoragePort.readObjectBytes(key);
  } catch {
    return new Response("That file could not be read.", { status: 500 });
  }
  if (!bytes) {
    return new Response("That file was not found.", { status: 404 });
  }

  const extension = key.split("/").pop()?.split(".").pop() ?? "";
  const contentType = contentTypeForImageExtension(extension) ?? "application/octet-stream";

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
