import { permanentRedirect } from "next/navigation";

export default function OldNewLinkPage() {
  permanentRedirect("/projects/new");
}
