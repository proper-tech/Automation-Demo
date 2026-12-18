import { redirect } from "next/navigation";
import { currentAgent } from "@/lib/session";

export default async function Home() {
  redirect((await currentAgent()) ? "/dashboard" : "/login");
}
