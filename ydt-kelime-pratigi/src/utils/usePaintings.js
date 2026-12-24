import { useEffect, useState } from "react";
import { PAINTINGS, applyPaintingEdits } from "../constants/paintings";
import { apiUrl } from "./apiUrl";

let current = PAINTINGS;
let request = null;

/** Hazır tablolar + yöneticinin değişiklikleri. Ulaşılamazsa eldeki liste kullanılır. */
export function loadPaintings({ fresh = false } = {}) {
  if (!request || fresh) {
    request = fetch(apiUrl("/api/collection/paintings"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => { current = applyPaintingEdits(d.edits); return current; })
      .catch(() => { request = null; return current; });
  }
  return request;
}

export function usePaintings() {
  const [paintings, setPaintings] = useState(current);
  useEffect(() => {
    let live = true;
    loadPaintings().then((list) => { if (live) setPaintings(list); });
    return () => { live = false; };
  }, []);
  return paintings;
}
