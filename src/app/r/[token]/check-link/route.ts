import { checkLegacyProjectByToken } from "@/lib/preview";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await checkLegacyProjectByToken(token);
  if (result.mode === "notFound") {
    return Response.json({ mode: "notFound" }, { status: 404 });
  }
  return Response.json({ mode: result.mode });
}
