/* 「集まる」と管理画面で共通の小さな表示部品 */
import { STATUS_LABEL, type ArticleStatus } from "./db";

export const notice = (html: string, kind: "info" | "warn" | "ok" = "info"): string =>
  `<div class="notice notice-${kind}">${html}</div>`;

export const statusBadge = (s: ArticleStatus): string =>
  `<span class="status status-${s}">${STATUS_LABEL[s] ?? s}</span>`;

/** エラーオブジェクトから表示用のメッセージを取り出す */
export const errorMessage = (e: unknown): string =>
  (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));
