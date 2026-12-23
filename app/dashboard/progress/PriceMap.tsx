"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as LibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/geo";

// Free map of OpenStreetMap data. No key; it asks only for the credit line the map shows by itself.
const STYLE = "https://tiles.openfreemap.org/styles/bright";
const WORDS = {
  "Map.Title": "Газрын зураг",
  "NavigationControl.ZoomIn": "Томруулах",
  "NavigationControl.ZoomOut": "Жижигрүүлэх",
  "CooperativeGesturesHandler.WindowsHelpText": "Томруулахдаа Ctrl дараад гүйлгэнэ үү",
  "CooperativeGesturesHandler.MacHelpText": "Томруулахдаа ⌘ дараад гүйлгэнэ үү",
  "CooperativeGesturesHandler.MobileHelpText": "Газрын зургийг хоёр хуруугаар хөдөлгөнө үү",
};

export type Pin = Point & { id: string; label: string; title: string; kind: "own" | "near" | "old" };

// The map is only alive while it is on screen: browsers allow a page about 16 of them.
export default function PriceMap(props: { pins: Pin[]; start: Point; onPick: ((p: Point) => void) | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "300px" });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  return <div ref={box} className={props.onPick ? "pricemap picking" : "pricemap"}>{near && <LiveMap {...props} />}</div>;
}

function LiveMap({ pins, start, onPick }: { pins: Pin[]; start: Point; onPick: ((p: Point) => void) | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LibreMap | null>(null);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; }, [onPick]);
  const first = useRef({ pins, start });

  useEffect(() => {
    let live: LibreMap | null = null;
    let gone = false;
    (async () => {
      try {
        const { default: lib } = await import("maplibre-gl");
        if (gone) return;
        const { start } = first.current;
        const m = new lib.Map({
          container: box.current!, style: STYLE, center: [start.lng, start.lat], zoom: 12, maxZoom: 18,
          locale: WORDS, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
        });
        live = m;
        m.touchZoomRotate.disableRotation();
        m.addControl(new lib.NavigationControl({ showCompass: false }));
        let loaded = false;
        m.once("load", () => { loaded = true; });
        // Before the first load an error means there is no map; later ones are single missing tiles.
        m.on("error", () => { if (!loaded && !m.isStyleLoaded()) setFailed(true); });
        m.on("click", (e) => pick.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
        setMap(m);
      } catch {
        if (!gone) setFailed(true); // no WebGL, or the script did not load
      }
    })();
    return () => { gone = true; live?.remove(); };
  }, []);

  const key = JSON.stringify(pins);
  useEffect(() => {
    if (!map) return;
    const list = JSON.parse(key) as Pin[];
    const markers: Marker[] = [];
    let gone = false;
    (async () => {
      const { default: lib } = await import("maplibre-gl");
      if (gone) return;
      for (const p of list) {
        const el = document.createElement("div");
        el.className = `pricepin ${p.kind}`;
        el.textContent = p.label;
        if (p.kind === "own") {
          const word = document.createElement("span");
          word.className = "pin-word";
          word.textContent = "Таны зар · ";
          el.prepend(word);
        }
        el.title = p.title;
        markers.push(new lib.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(map));
      }
      if (list.length === 1) map.jumpTo({ center: [list[0].lng, list[0].lat], zoom: Math.max(map.getZoom(), 14) });
      else if (list.length > 1) {
        const b = new lib.LngLatBounds();
        for (const p of list) b.extend([p.lng, p.lat]);
        // Room for the labels, which are shorter on a phone (see .pin-word in globals.css).
        const side = map.getContainer().clientWidth < 500 ? 50 : 100;
        map.fitBounds(b, { padding: { top: 70, bottom: 50, left: side, right: side }, maxZoom: 16, animate: false });
      }
    })();
    return () => { gone = true; markers.forEach((m) => m.remove()); };
  }, [map, key]);

  if (failed) return <p className="muted">Газрын зураг ачаалсангүй. Дараа дахин нээнэ үү.</p>;
  return <div ref={box} className="pricemap-canvas" />;
}
