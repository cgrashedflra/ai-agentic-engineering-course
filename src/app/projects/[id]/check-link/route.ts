import { checkLegacyProjectByOwnerId } from "@/lib/preview";
import { getSessionUser } from "@/lib/session";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ mode: "notFound" }, { status: 404 });
  }
  const result = await checkLegacyProjectByOwnerId(user.id, id);
  if (result.mode === "notFound") {
    return Response.json({ mode: "notFound" }, { status: 404 });
  }
  return Response.json({ mode: result.mode });
}
