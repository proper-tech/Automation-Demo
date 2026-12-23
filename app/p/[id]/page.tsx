import type { Metadata } from "next";
import { getListing } from "@/lib/listings";
import { DEAL_LABEL, formatPrice, PROPERTY_LABEL } from "@/lib/postText";
import { getAgent } from "@/lib/session";
import { Icon } from "@/app/dashboard/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { CountOpen } from "./CountOpen";

// Public page an agent sends to clients (Messenger, Viber, SMS). Drafts are not shown.
async function load(id: string) {
  const listing = await getListing(id);
  if (!listing || listing.status === "draft") return null;
  return { listing, agent: await getAgent(listing.ownerId) };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const data = await load((await params).id);
  if (!data) return { title: "Зар олдсонгүй" };
  const { listing } = data;
  return {
    title: listing.title,
    description: `${DEAL_LABEL[listing.dealType]} · ${formatPrice(listing.price, listing.currency)} · ${listing.district}`,
    openGraph: listing.images[0] ? { images: [`/api/uploads/${listing.images[0]}`] } : undefined,
  };
}

export default async function PublicListing({ params }: { params: Promise<{ id: string }> }) {
  const data = await load((await params).id);
  if (!data) {
    return (
      <main className="public">
      <div className="pub-top"><ThemeToggle compact /></div>
        <div className="pub-card"><h1>Зар олдсонгүй</h1><p className="muted">Энэ зар устсан эсвэл нийтлэгдээгүй байна.</p></div>
      </main>
    );
  }
  const { listing: l, agent } = data;
  const name = agent?.name || l.agentName;
  const phone = agent?.phone || l.agentPhone;
  const facts = [
    l.areaSqm !== null && ["Талбай", `${l.areaSqm} м²`],
    l.rooms !== null && ["Өрөө", String(l.rooms)],
    l.bathrooms !== null && ["Угаалгын өрөө", String(l.bathrooms)],
    l.floor && ["Давхар", l.floor],
    l.yearBuilt !== null && ["Ашиглалтад орсон", `${l.yearBuilt} он`],
    ["Төрөл", PROPERTY_LABEL[l.propertyType]],
  ].filter(Boolean) as [string, string][];

  return (
    <main className="public">
      <CountOpen id={l.id} />
      <div className="pub-top"><ThemeToggle compact /></div>
      <article className="pub-card">
        {l.status === "sold" && <div className="pub-sold">{l.dealType === "rent" ? "Түрээслэгдсэн" : "Зарагдсан"}</div>}
        {l.images.length > 0 && (
          <div className="gallery">
            {l.images.map((img, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={img} src={`/api/uploads/${img}`} alt={i === 0 ? l.title : ""} className={i === 0 ? "hero" : ""} />
            ))}
          </div>
        )}
        <div className="pub-body">
          <span className="eyebrow">{DEAL_LABEL[l.dealType]} · {[l.district, l.address].filter(Boolean).join(", ")}</span>
          <h1>{l.title}</h1>
          {l.price !== null && (
            <p className="pub-price">
              {formatPrice(l.price, l.currency)}
              {l.dealType === "rent" && <span> / сар</span>}
            </p>
          )}
          <dl className="pub-facts">
            {facts.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {l.description && <p className="pub-desc">{l.description}</p>}
          {l.features.length > 0 && (
            <ul className="pub-features">
              {l.features.map((f) => <li key={f}>✓ {f}</li>)}
            </ul>
          )}
        </div>
        {(name || phone) && (
          <footer className="pub-agent">
            <div>
              <span className="muted small">Холбоо барих агент</span>
              <strong>{name}</strong>
              {agent?.agency && <span className="muted small">{agent.agency}</span>}
            </div>
            {phone && <a className="btn primary big-call" href={`tel:${phone}`}><Icon name="phone" /> {phone}</a>}
          </footer>
        )}
      </article>
    </main>
  );
}
