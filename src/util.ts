/* 画面全体で使う小さな関数 */

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} が見つかりません`);
  return el as T;
};

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** HTML に埋め込む文字列は必ずこれを通す(利用者が書いた記事も表示するため) */
export const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, c => ESC[c] ?? c);

export const yen = (n: number): string => "¥" + n.toLocaleString("ja-JP");

/** "2026-12-01" や ISO 日時 → "2026年12月1日" */
export const formatDate = (iso: string): string => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : iso;
};

export const prefersReducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
