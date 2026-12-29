"use client";

import Link from "next/link";
import type { Comparison } from "@/lib/comparison";
import type { ListingHealth } from "@/lib/insights";
import { moneyShort, toLocalInput } from "@/lib/format";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import { useLoad } from "../useLoad";
import PriceCompare from "./PriceCompare";

export default function ProgressPage() {
  const { data, err } = useLoad<{ rows: ListingHealth[]; countingSince: string | null }>("/api/listing-progress");
  const prices = useLoad<{ rows: Comparison[] }>("/api/comparison");

  if (err) return <div className="page"><p className="note err-note">{err}</p></div>;
  if (!data) return <Loading rows={3} />;

  const attention = data.rows.filter((r) => r.tips.length > 0).length;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Зарын явц</h1>
          <p className="muted">
            {data.rows.length === 0 ? "Зарж байгаа зар бүр хэр явж байгааг энд харуулна."
              : attention === 0 ? "Бүх зар тань сайн байна."
              : `${data.rows.length} зараас ${attention}-д нь зөвлөгөө байна. Дарж дэлгэрэнгүйг харна.`}
          </p>
        </div>
      </header>

      {data.rows.length === 0 && (
        <div className="card empty">
          <span className="empty-icon"><Icon name="building" size={28} /></span>
          <h2>Зарж байгаа зар алга</h2>
          <p className="muted">Зараа «Нийтлэх» дарсны дараа энд гарч ирнэ.</p>
          <Link href="/dashboard/listings/new" className="btn primary"><Icon name="plus" /> Шинэ зар оруулах</Link>
        </div>
      )}

      {data.rows.map((r) => (
        <details key={r.id} className="card health" open={data.rows.length === 1}>
          <summary className="health-head">
            {r.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/uploads/${r.image}`} alt="" />
            ) : (
              <span className="noimg-sm"><Icon name="building" /></span>
            )}
            <span className="health-name">
              <strong>{r.title}</strong>
              <span className="muted">{r.price === null ? "Үнэ тодорхойгүй" : moneyShort(r.price, r.currency)}, {r.days} хоног</span>
            </span>
            {r.tips.length ? <span className="health-mark tips">{r.tips.length} зөвлөгөө</span> : <span className="health-mark good"><Icon name="check" size={18} /> Сайн</span>}
            <Icon name="chevron" size={22} />
          </summary>
          <dl className="health-nums">
            <div>
              <dt>Зарласан</dt>
              <dd>{r.days} <small>хоног</small></dd>
            </div>
            <div>
              <dt>Холбоос нээсэн</dt>
              <dd>{r.opens} <small>удаа</small></dd>
              {r.opensWeek > 0 && r.opensWeek < r.opens && <span className="muted small">7 хоногт {r.opensWeek}</span>}
            </div>
            <div>
              <dt>Үзлэг</dt>
              <dd>{r.viewingsDone} <small>болсон</small></dd>
              {r.viewingsPlanned > 0 && <span className="muted small">{r.viewingsPlanned} товлосон</span>}
            </div>
          </dl>
          {r.tips.length === 0 ? (
            <p className="health-good"><Icon name="check" /> Сайн байна, нэмж хийх зүйл алга.</p>
          ) : (
            <ul className="health-tips">
              {r.tips.map((t) => (
                <li key={t.text}>
                  <Icon name="alert" /> <span>{t.text}</span>
                  <Link href={t.href} className="btn-sm">{t.action}</Link>
                </li>
              ))}
            </ul>
          )}
          <Prices id={r.id} rows={prices.data?.rows} failed={Boolean(prices.err)} />
          <Link href={`/dashboard/listings/${r.id}`} className="btn ghost health-edit"><Icon name="edit" /> Зараа нээх</Link>
        </details>
      ))}

      {data.rows.length > 0 && data.countingSince && (
        <p className="muted small">
          «Холбоос нээсэн» нь үйлчлүүлэгчид илгээсэн зарын холбоосыг нээсэн тоо. {toLocalInput(data.countingSince).slice(0, 10).replaceAll("-", ".")}-ний өдрөөс тоолж эхэлсэн, таны өөрийн нээснийг оруулахгүй.
        </p>
      )}
    </div>
  );
}

// Loaded after the rest of the card: reading new official prices can take a few seconds.
function Prices({ id, rows, failed }: { id: string; rows?: Comparison[]; failed: boolean }) {
  const found = rows?.find((c) => c.listingId === id);
  if (found) return <PriceCompare initial={found} />;
  if (rows) return null;
  return <p className="compare muted">{failed ? "Үнийн харьцуулалтыг ачаалж чадсангүй. Хуудсаа дахин нээнэ үү." : "Үнийг харьцуулж байна…"}</p>;
}
