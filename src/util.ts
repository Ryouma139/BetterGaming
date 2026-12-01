/* 画面全体で使う小さな関数 */
import type { Article } from "./types";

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

/** 公開からこの日数以内の記事に NEW を付ける */
export const NEW_DAYS = 7;

/** "2026-12-01"(公開日)が NEW_DAYS 日以内か。日付は日本時間の0時として扱う */
export const isNew = (date: string, now = Date.now()): boolean => {
  const t = Date.parse(`${date.slice(0, 10)}T00:00:00+09:00`);
  return Number.isFinite(t) && now - t < NEW_DAYS * 86_400_000 && t <= now;
};

/** 記事カード(トップの読みもの・ほかの読みもの・集まるの一覧で共通) */
export function articleCard(a: Article): string {
  const fresh = isNew(a.date);
  const community = a.author != null;
  return `
    <article class="article${fresh ? " is-new" : ""}">
      <div class="article-top">
        <span class="kind">${esc(a.kind)}${community ? " ・ 寄稿" : ""}</span>
        ${fresh ? `<span class="badge-new">NEW</span>` : ""}
      </div>
      <h3>${esc(a.title)}</h3>
      <p>${esc(a.summary)}</p>
      <span class="byline">${community ? `${esc(a.author)} ・ ` : ""}${formatDate(a.date)}</span>
      <a class="more" href="#/article/${esc(a.slug)}">記事を読む →</a>
    </article>`;
}
