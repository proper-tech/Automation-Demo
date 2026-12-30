import type { Metadata } from "next";
import { getListing } from "@/lib/listings";
import { DEAL_LABEL, formatPrice, PROPERTY_LABEL } from "@/lib/postText";
import { isSample } from "@/lib/samples";
import { currentAgent, getAgent } from "@/lib/session";
import { Icon } from "@/app/dashboard/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { CountOpen } from "./CountOpen";

// Public page an agent sends to clients (Messenger, Viber, SMS). Drafts are not shown.
async function load(id: string) {
  const listing = await getListing(id);
  if (!listing || listing.status === "draft") return null;
  // Only the agent who loaded the samples can see them.
  if (isSample(id) && (await currentAgent())?.id !== listing.ownerId) return null;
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
        <div className="pub-card pub-missing">
          <h1>Зар олдсонгүй</h1>
          <p className="muted">Энэ зар устсан эсвэл нийтлэгдээгүй байна. Холбоос илгээсэн агентаасаа асуугаарай.</p>
        </div>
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
    l.price === null && ["Зар", DEAL_LABEL[l.dealType]],
  ].filter(Boolean) as [string, string][];

  const place = [l.district, l.address].filter(Boolean).join(", ");
  const [hero, ...rest] = l.images;
  // Small photos per row, picked so the last row is as full as the others (wide screen: up to 5, phone: up to 3).
  const perRow = (max: number) => Math.ceil(rest.length / Math.ceil(rest.length / max)) || 1;

  return (
    <main className="public">
      <CountOpen id={l.id} />
      <div className="pub-top">
        <strong>{agent?.agency || name}</strong>
        <ThemeToggle compact />
      </div>
      <article className="pub-card pub-listing">
        {l.status === "sold" && <div className="pub-sold">{l.dealType === "rent" ? "Түрээслэгдсэн" : "Зарагдсан"}</div>}
        {hero && (
          <div className="gallery" style={{ "--per": perRow(5), "--per-sm": perRow(3) } as React.CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/uploads/${hero}`} alt={l.title} className="hero" />
            {rest.map((img) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={img} src={`/api/uploads/${img}`} alt="" loading="lazy" />
            ))}
          </div>
        )}
        <div className="pub-cols">
          <div className="pub-body">
            {l.price !== null && (
              <p className="pub-price">
                {formatPrice(l.price, l.currency)}
                {l.dealType === "rent" && <span> / сар</span>}
              </p>
            )}
            <h1>{l.title}</h1>
            {place && <p className="pub-place"><Icon name="map" /> {place}</p>}
            <dl className="pub-facts">
              {facts.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            {l.description && <p className="pub-desc">{l.description}</p>}
            {l.features.length > 0 && (
              <ul className="pub-features">
                {l.features.map((f) => <li key={f}><Icon name="check" /> {f}</li>)}
              </ul>
            )}
          </div>
          {(name || phone) && (
            <aside className="pub-agent">
              <div>
                <strong>{name}</strong>
                <span>{agent?.agency || "Үл хөдлөх хөрөнгийн агент"}</span>
              </div>
              {phone && <a className="btn next-call" href={`tel:${phone}`}><Icon name="phone" /> {phone}</a>}
            </aside>
          )}
        </div>
      </article>
    </main>
  );
}
