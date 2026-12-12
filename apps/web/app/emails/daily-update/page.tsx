import { redirect } from "next/navigation";

export default function LegacyEmailPreview() {
  redirect("/emails/previews?template=weekly");
}
