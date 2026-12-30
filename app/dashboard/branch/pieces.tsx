import Link from "next/link";
import type { BranchAgent, branchReport } from "@/lib/branches";
import type { Numbers } from "@/lib/branchScore";
import { moneyShort } from "@/lib/format";
import { DEAL_LABEL, formatPrice } from "@/lib/postText";

export type Branch = Awaited<ReturnType<typeof branchReport>>;
export type { BranchAgent };

export const monthName = (m: string) => `${Number(m.slice(5))}-р сар`;

// "21,5 сая ₮ + 3 мянга $"; an amount never breaks across lines
export const commission = (n: Pick<Numbers, "commission" | "commissionUsd">) =>
  [n.commission || !n.commissionUsd ? moneyShort(Math.round(n.commission)) : "", n.commissionUsd ? moneyShort(n.commissionUsd, "USD") : ""]
    .filter(Boolean).map((x) => x.replaceAll(" ", "\u00a0")).join(" + ");

export function Listings({ listings, withAgent }: { listings: Branch["listings"]; withAgent?: boolean }) {
  return (
    <ul className="agent-rows">
      {listings.map((l) => (
        <li key={l.id}>
          <div>
            <strong>{l.title}</strong>
            <span className="muted">
              {[DEAL_LABEL[l.dealType], formatPrice(l.price, l.currency), l.rooms !== null && `${l.rooms} өрөө`, l.areaSqm !== null && `${l.areaSqm} м²`, l.district, l.address].filter(Boolean).join(" · ")}
            </span>
            {withAgent && <span className="muted small">{l.agentName}</span>}
          </div>
          {/* The sample branch's listings (lib/sampleBranch.ts) have no page. */}
          {!l.id.startsWith("demo-") && <Link href={`/p/${l.id}`} target="_blank" className="btn-sm">Зар үзэх</Link>}
        </li>
      ))}
    </ul>
  );
}
