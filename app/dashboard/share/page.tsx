import Link from "next/link";
import { redirect } from "next/navigation";
import { listListings } from "@/lib/listings";
import { currentAgent } from "@/lib/session";
import { dailyTask, listGroups, listShares } from "@/lib/sharing";

// "Share now": straight to the listing most worth sharing. The reminder notification opens this.
export default async function ShareNext() {
  const agent = await currentAgent();
  if (!agent) redirect("/login");
  const [listings, groups, shares] = await Promise.all([listListings({ ownerId: agent.id }), listGroups(agent.id), listShares(agent.id)]);
  const next = dailyTask(listings, groups, shares, Date.now()).next[0];
  if (next) redirect(`/dashboard/listings/${next.id}/share`);
  return (
    <div className="page simple">
      <h1>Хуваалцах зар алга</h1>
      <p className="muted">
        {groups.length === 0
          ? "Эхлээд зар тавьдаг Facebook группуудаа нэмнэ үү."
          : "Идэвхтэй бүх зараа сүүлийн 7 хоногт бүх группт хуваалцсан байна."}
      </p>
      <Link href={groups.length === 0 ? "/dashboard/groups" : "/dashboard"} className="btn primary">
        {groups.length === 0 ? "Групп нэмэх" : "Нүүр хуудас"}
      </Link>
    </div>
  );
}
