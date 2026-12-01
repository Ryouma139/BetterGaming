import type { CollectionKey } from "./types";

/** カテゴリ別の簡易アイコン(線画) */
export function icon(coll: CollectionKey, color = "currentColor"): string {
  const s = `fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
  const art: Record<CollectionKey, string> = {
    RACE: `<circle cx="22" cy="42" r="14" ${s}/><circle cx="58" cy="42" r="14" ${s}/><path d="M36 38h8M14 30l6-14h10l4 14M66 30l-6-14H50l-4 14" ${s}/>`,
    BOOKS: `<path d="M12 18h22a6 6 0 0 1 6 6v38a5 5 0 0 0-5-5H12zM68 18H46a6 6 0 0 0-6 6v38a5 5 0 0 1 5-5h23z" ${s}/><path d="M48 46l6-8 5 5 6-10" ${s}/>`,
    DESK: `<rect x="10" y="14" width="60" height="38" rx="3" ${s}/><path d="M40 52v10M28 64h24" ${s}/><path d="M18 42l10-12 8 8 10-14 10 10 6-6" ${s}/>`,
    GAME: `<rect x="10" y="22" width="30" height="30" rx="6" ${s}/><circle cx="19" cy="31" r="2" fill="${color}"/><circle cx="31" cy="43" r="2" fill="${color}"/><circle cx="25" cy="37" r="2" fill="${color}"/><circle cx="58" cy="44" r="14" ${s}/><circle cx="58" cy="44" r="7" ${s}/><path d="M58 30v4M58 54v4M44 44h4M68 44h4" ${s}/>`,
    DAILY: `<rect x="14" y="30" width="52" height="34" rx="3" ${s}/><path d="M10 22h60v8H10zM40 22v42" ${s}/><path d="M40 22c-6-10-18-10-16-2 1 4 10 2 16 2 6 0 15 2 16-2 2-8-10-8-16 2z" ${s}/>`,
  };
  return `<svg viewBox="0 0 80 76" aria-hidden="true">${art[coll]}</svg>`;
}
