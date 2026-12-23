"use client";

import { useCallback, useEffect, useState } from "react";

// Loads one API address for a page. tz lets the server work out "today" and "this month" for this agent.
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch(`${path}?tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setData(d);
      setErr("");
    } catch (e) {
      setErr(e instanceof TypeError || !(e as Error).message ? "Ачаалж чадсангүй. Интернэтээ шалгаад хуудсаа дахин нээнэ үү." : (e as Error).message);
    }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { data, setData, err, reload: load };
}
