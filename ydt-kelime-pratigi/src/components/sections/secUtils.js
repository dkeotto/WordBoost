import { useState } from "react";

/**
 * Uzun listeleri parça parça gösterir. resetKey (ör. filtre+arama) değişince
 * baştan başlar; bunu render sırasında yapar, efekt gerekmez.
 */
export function useShowMore(list, resetKey, step = 60) {
  const [state, setState] = useState({ key: resetKey, limit: step });
  let limit = state.limit;
  if (state.key !== resetKey) {
    limit = step;
    setState({ key: resetKey, limit: step });
  }
  const visible = list.slice(0, limit);
  return {
    visible,
    hasMore: list.length > limit,
    remaining: Math.max(0, list.length - limit),
    more: () => setState((s) => ({ ...s, limit: s.limit + step })),
  };
}

export const LEVEL_OPTIONS = [
  { value: "ALL", label: "Tümü" },
  { value: "A1", label: "A1" },
  { value: "A2", label: "A2" },
  { value: "B1", label: "B1" },
  { value: "B2", label: "B2" },
  { value: "C1", label: "C1" },
  { value: "C2", label: "C2" },
];

export const nf = new Intl.NumberFormat("tr-TR");
