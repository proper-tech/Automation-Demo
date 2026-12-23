import Link from "next/link";
import { getListing } from "@/lib/listings";
import { buildPostText } from "@/lib/postText";
import { currentAgent } from "@/lib/session";
import { shareable } from "@/lib/sharing";
import ShareScreen from "./ShareScreen";

export default async function ShareListing({ params }: { params: Promise<{ id: string }> }) {
  const [listing, agent] = await Promise.all([getListing((await params).id), currentAgent()]);
  if (!listing || !agent || listing.ownerId !== agent.id) {
    return (
      <div className="page">
        <p>Зар олдсонгүй.</p>
        <Link href="/dashboard/listings">← Миний зарууд</Link>
      </div>
    );
  }
  // Contact details always come from the agent's current profile, same as the Page post.
  const text = buildPostText({ ...listing, agentName: agent.name || listing.agentName, agentPhone: agent.phone || listing.agentPhone });
  return (
    <ShareScreen
      listing={{ id: listing.id, title: listing.title, images: listing.images, active: shareable(listing), status: listing.status, pagePostUrl: listing.pagePostUrl ?? "" }}
      text={text}
    />
  );
}
