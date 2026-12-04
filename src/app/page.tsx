import { redirect } from "next/navigation";

// Kafé is the side project of the défi: the general-subject app (MUSEUM 2046) lives in its own repo.
export default function Home() {
  redirect("/kafe");
}
