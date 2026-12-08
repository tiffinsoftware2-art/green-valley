import { requireUser } from "@/lib/auth";
import DocList from "@/components/DocList";

export default async function Page() {
  await requireUser(["investor"]);
  return <DocList kind="report" title="Reporting center" label="REPORTS" />;
}
