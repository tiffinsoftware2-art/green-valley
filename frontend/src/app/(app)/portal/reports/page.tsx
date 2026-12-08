import { redirect } from "next/navigation";

/** Reports now live on the Documents tab (old links keep working). */
export default function Page() {
  redirect("/portal/documents");
}
