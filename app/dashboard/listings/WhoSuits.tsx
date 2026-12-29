"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../Icon";

// How many clients may want this home and were not told about it yet. Extra help: a failure is not shown.
export function WhoSuits({ id }: { id: string }) {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let stale = false;
    setWaiting(0);
    fetch(`/api/listings/${id}/clients`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => !stale && setWaiting(d.clients?.filter((c: { offered: boolean }) => !c.offered).length ?? 0))
      .catch(() => undefined);
    return () => { stale = true; };
  }, [id]);
  if (!waiting) return null;
  return (
    <p className="saved-match">
      <Icon name="users" /> <span>Энэ байр таны <strong>{waiting} үйлчлүүлэгчид</strong> тохирч магадгүй.</span>
      <Link href={`/dashboard/listings/${id}/clients`} className="btn soft">Хэнд тохирохыг харах</Link>
    </p>
  );
}
