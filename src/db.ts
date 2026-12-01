/* ============================================================
   Neon(Data API + Neon Auth)との接続
   .env に次の1つを書くと有効になる(.env.example を参照)
     VITE_NEON_DATABASE_URL=https://ep-xxxx.c-2.ap-southeast-1.aws.neon.tech/neondb
   ここから Auth と Data API の URL が自動で決まる。
   未設定のときは db = null で、「集まる」は準備中の表示になる

   @neon/neon-js/supabase は Supabase と同じ書き方(from / rpc / auth.onAuthStateChange …)
   ができる互換クライアント。ログインはメールに届く確認コード(OTP)方式
   ============================================================ */
import { createClient } from "@neon/neon-js/supabase";
import type { Article, ArticleSection, CollectionKey } from "./types";
import { COLLECTION_KEYS } from "./types";

const baseUrl = import.meta.env.VITE_NEON_DATABASE_URL as string | undefined;

/** 未ログインでも公開データを読めるよう、ログインしていないときは匿名のトークンを使う */
export const db = baseUrl ? createClient(baseUrl, { auth: { allowAnonymous: true } }) : null;
export type Db = NonNullable<typeof db>;

export type ArticleStatus = "draft" | "pending_review" | "published" | "archived" | "rejected";

export const STATUS_LABEL: Record<ArticleStatus, string> = {
  draft: "下書き",
  pending_review: "審査中",
  published: "公開中",
  archived: "非公開",
  rejected: "差し戻し",
};

/** 寄稿者が編集できる状態 */
export const EDITABLE: ArticleStatus[] = ["draft", "pending_review", "rejected"];

export interface DbArticle {
  id: string;
  slug: string;
  kind: string;
  title: string;
  summary: string;
  lead: string;
  sections: unknown;
  jump_collection_key: string | null;
  status: ArticleStatus;
  published_at: string | null;
  updated_at: string;
  review_note: string | null;
  author_id: string | null;
  profiles: { display_name: string } | null;
  article_products: { position: number; comment?: string; products: { code: string } | null }[];
}

/** profiles は「記事の寄稿者」の外部キーで結ぶ(集計ビューも記事と寄稿者を結ぶので、名前で指定しないと曖昧になる) */
export const ARTICLE_SELECT =
  "id, slug, kind, title, summary, lead, sections, jump_collection_key, status, published_at, updated_at, review_note, author_id, " +
  "profiles!articles_author_id_fkey(display_name), article_products(position, comment, products(code))";

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);

/** DB の sections(利用者が API 経由で好きな JSON を入れられる)を、表示できる形に整える */
export function normalizeSections(v: unknown): ArticleSection[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((s): ArticleSection[] => {
    if (!s || typeof s !== "object") return [];
    const o = s as Record<string, unknown>;
    const heading = str(o.heading).trim();
    const body = strList(o.body);
    if (!heading && body.length === 0) return [];
    const points = strList(o.points);
    const tip = str(o.tip).trim();
    return [{ heading: heading || "(見出しなし)", body, ...(points.length ? { points } : {}), ...(tip ? { tip } : {}) }];
  });
}

export function toArticle(r: DbArticle): Article {
  const jump = COLLECTION_KEYS.find(k => k === r.jump_collection_key);
  return {
    slug: r.slug,
    kind: r.kind,
    title: r.title,
    summary: r.summary,
    lead: r.lead,
    date: (r.published_at ?? r.updated_at).slice(0, 10),
    sections: normalizeSections(r.sections),
    related: [...r.article_products]
      .sort((a, b) => a.position - b.position)
      .map(x => x.products?.code)
      .filter((c): c is string => !!c),
    relatedComments: Object.fromEntries(r.article_products.filter(x => x.products?.code && x.comment).map(x => [x.products!.code, x.comment!])),
    ...(jump ? { jump: jump as CollectionKey } : {}),
    ...(r.profiles ? { author: r.profiles.display_name } : {}),
    status: r.status,
  };
}

/** slug で記事を1件取る。未公開の記事は、本人と管理者にだけ返る(RLS) */
export async function fetchArticleBySlug(slug: string): Promise<Article | null> {
  if (!db) return null;
  const { data, error } = await db.from("articles").select(ARTICLE_SELECT).eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return toArticle(data as unknown as DbArticle);
}

/** 公開中の寄稿記事(新しい順) */
export async function fetchCommunityArticles(limit = 30): Promise<Article[]> {
  if (!db) return [];
  const { data, error } = await db
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .not("author_id", "is", null)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as unknown as DbArticle[]).map(toArticle);
}

export type Attribution = "none" | "direct" | "assisted";
export type Placement = "card" | "ranking" | "article";

/** 「楽天で見る」のクリックを記録する。失敗しても画面の動作は止めない */
export function recordClick(productCode: string, placement: Placement, articleSlug: string | null, attribution: Attribution): void {
  if (!db) return;
  void db
    .rpc("record_click", {
      p_product_code: productCode,
      p_placement: placement,
      p_article_slug: articleSlug,
      p_attribution: attribution,
    })
    .then(({ error }) => { if (error) console.warn("[click]", error.message); });
}
