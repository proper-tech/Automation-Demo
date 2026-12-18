import Link from "next/link";
import { getListing } from "@/lib/listings";
import ListingForm from "../ListingForm";

export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const listing = await getListing((await params).id);
  if (!listing) {
    return (
      <main className="wrap">
        <p>Зар олдсонгүй.</p>
        <Link href="/dashboard">← Самбар руу буцах</Link>
      </main>
    );
  }
  return <ListingForm key={listing.id} listing={listing} />;
}
