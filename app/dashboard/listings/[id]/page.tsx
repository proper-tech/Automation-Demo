import Link from "next/link";
import { getListing } from "@/lib/listings";
import { currentAgent } from "@/lib/session";
import ListingForm from "../ListingForm";

export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const [listing, agent] = await Promise.all([getListing((await params).id), currentAgent()]);
  if (!listing || !agent || listing.ownerId !== agent.id) {
    return (
      <div className="page">
        <p>Зар олдсонгүй.</p>
        <Link href="/dashboard/listings">← Миний зарууд</Link>
      </div>
    );
  }
  return <ListingForm key={listing.id} listing={listing} />;
}
