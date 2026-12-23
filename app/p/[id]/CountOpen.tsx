"use client";

import { useEffect } from "react";

// Reports that someone opened this listing, once per tab, so a refresh isn't a second client.
export function CountOpen({ id }: { id: string }) {
  useEffect(() => {
    const key = `opened:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage blocked: count it anyway */
    }
    fetch(`/api/open/${id}`, { method: "POST", keepalive: true }).catch(() => undefined);
  }, [id]);
  return null;
}
