import { permanentRedirect } from "next/navigation";

export default function OldLinksPage() {
  permanentRedirect("/projects");
}
