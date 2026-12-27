import { createServer } from "node:http";

const bucket = process.env.R2_BUCKET_NAME || "test-bucket";
const objects = new Map();

function keyFromPath(pathname) {
  const decoded = decodeURIComponent(pathname);
  const prefix = `/${bucket}/`;
  return decoded.startsWith(prefix) ? decoded.slice(prefix.length) : null;
}

function cors(res, req) {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, DELETE, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, content-length, x-amz-copy-source");
  res.setHeader("Access-Control-Expose-Headers", "ETag");
}

const server = createServer((req, res) => {
  cors(res, req);
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const key = keyFromPath(url.pathname);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (!key) {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("fake s3 ok");
    return;
  }

  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const copySource = req.headers["x-amz-copy-source"];
      if (copySource) {
        const sourceKey = decodeURIComponent(String(copySource)).replace(/^\//, "");
        const source = sourceKey.startsWith(`${bucket}/`)
          ? sourceKey.slice(bucket.length + 1)
          : sourceKey;
        const bytes = objects.get(source);
        if (!bytes) {
          res.writeHead(404, { "Content-Type": "application/xml" });
          res.end("<Error><Code>NoSuchKey</Code><Message>missing</Message></Error>");
          return;
        }
        objects.set(key, bytes);
        res.writeHead(200, { "Content-Type": "application/xml", ETag: '"fake-etag"' });
        res.end(
          `<CopyObjectResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><ETag>"fake-etag"</ETag><LastModified>2026-01-01T00:00:00.000Z</LastModified></CopyObjectResult>`,
        );
        return;
      }
      objects.set(key, Buffer.concat(chunks));
      res.writeHead(200, { ETag: '"fake-etag"' });
      res.end();
    });
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const bytes = objects.get(key);
    if (!bytes) {
      res.writeHead(404, { "Content-Type": "application/xml" });
      res.end("<Error><Code>NoSuchKey</Code><Message>missing</Message></Error>");
      return;
    }
    res.writeHead(200, {
      "Content-Type": key.endsWith(".png")
        ? "image/png"
        : key.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg",
      "Content-Length": bytes.length,
      ETag: '"fake-etag"',
    });
    res.end(req.method === "HEAD" ? undefined : bytes);
    return;
  }

  if (req.method === "DELETE") {
    objects.delete(key);
    res.writeHead(204);
    res.end();
    return;
  }

  res.writeHead(405);
  res.end();
});

const port = Number(process.env.FAKE_S3_PORT || 9999);
server.listen(port, "127.0.0.1", () => {
  console.log(`fake s3 listening on ${port}`);
});
