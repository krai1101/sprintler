import { redirect } from "next/navigation";

export default function RetiredTemplatesPage() {
  redirect("/settings/issue-labels");
}
