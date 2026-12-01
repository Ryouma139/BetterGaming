/* ============================================================
   サイトに表示するデータ(商品・記事・選定基準・ジャンル・SNS・ランキング)
   - DB(Neon)につながるときは DB から読む。これが正
   - つながらない・読めないときは src/data.ts の内容で表示する(予備)
   - 画面のコードは必ず site.* を参照する(data.ts を直接読まない)
   ============================================================ */
import { ARTICLE_SELECT, db, toArticle, type DbArticle } from "./db";
import { ARTICLES, CRITERIA, PASS_SCORE, SNS } from "./data";
import { PRODUCTS as STATIC_PRODUCTS } from "./scoring";
import {
  COLLECTION_KEYS, CRITERION_KEYS, GENRES,
  type Article, type CollectionKey, type CreatorRank, type Criterion, type CriterionKey, type Product,
  type ScoreBreakdown, type ScoreReasons, type SnsLink,
} from "./types";

export interface SiteData {
  products: Product[];
  /** 公開中の記事(運営・寄稿をまとめて新しい順) */
  articles: Article[];
  genres: string[];
  criteria: readonly Criterion[];
  passScore: number;
  sns: SnsLink[];
  /** 寄稿者の影響力ランキング(直近 CREATOR_RANK_DAYS 日) */
  creatorRanking: CreatorRank[];
  /** ランキングの根拠 */
  rankingBasis: "clicks" | "manual";
  /** どこから読んだか */
  source: "db" | "static";
}

const RANK_SIZE = 5;
/** 寄稿者の影響力ランキングの集計期間(日) */
export const CREATOR_RANK_DAYS = 30;

function staticSite(): SiteData {
  return {
    products: STATIC_PRODUCTS,
    articles: ARTICLES,
    genres: [...GENRES],
    criteria: CRITERIA,
    passScore: PASS_SCORE,
    sns: SNS,
    creatorRanking: [],
    rankingBasis: "manual",
    source: "static",
  };
}

/** 画面が参照するデータ。loadSite() が成功すると DB の内容に置き換わる */
export const site: SiteData = staticSite();

export const maxScore = (): number => site.criteria.reduce((s, c) => s + c.max, 0);

/* ---------- DB の行 → 画面の型 ---------- */
interface ProductRow {
  id: string;
  code: string;
  name: string;
  collection_key: string;
  description: string;
  image_url: string | null;
  affiliate_url: string;
  genres: string[];
  total_score: number;
  scores: Record<string, number>;
  reasons: Record<string, string> | null;
  price: number | null;
  review_average: number | string | null;
  review_count: number | null;
  price_checked_at: string | null;
}

const isCollection = (k: string): k is CollectionKey => (COLLECTION_KEYS as readonly string[]).includes(k);
const isCriterion = (k: string): k is CriterionKey => (CRITERION_KEYS as readonly string[]).includes(k);

function toProduct(r: ProductRow): Product | null {
  if (!isCollection(r.collection_key)) return null; // アイコンのないコレクションは表示しない
  const scores = Object.fromEntries(CRITERION_KEYS.map(k => [k, Number(r.scores?.[k] ?? 0)])) as ScoreBreakdown;
  const reasons = Object.fromEntries(CRITERION_KEYS.map(k => [k, r.reasons?.[k] ?? ""])) as ScoreReasons;
  return {
    id: r.code,
    name: r.name,
    coll: r.collection_key,
    genres: r.genres ?? [],
    price: Number(r.price ?? 0),
    rating: Number(r.review_average ?? 0),
    reviews: Number(r.review_count ?? 0),
    ...(r.image_url ? { image: r.image_url } : {}),
    ...(r.price_checked_at ? { checkedAt: r.price_checked_at } : {}),
    desc: r.description,
    url: r.affiliate_url,
    scores,
    reasons,
    score: Number(r.total_score),
  };
}

/** DB から読み込んで site を置き換える。失敗したら data.ts の内容のまま */
export async function loadSite(): Promise<void> {
  if (!db) return;
  try {
    const [prods, arts, genres, crit, levels, settings, ranking, creators, endorse] = await Promise.all([
      db.from("published_products")
        .select("id, code, name, collection_key, description, image_url, affiliate_url, genres, total_score, scores, reasons, price, review_average, review_count, price_checked_at")
        .order("total_score", { ascending: false }),
      // 運営の記事と寄稿記事をまとめて新しい順に(寄稿記事は author に署名が入る)
      db.from("articles").select(ARTICLE_SELECT).eq("status", "published").order("published_at", { ascending: false }),
      db.from("genres").select("name").order("sort_order"),
      db.from("criteria").select("key, label, max_points, description").order("sort_order"),
      db.from("criterion_levels").select("criterion_key, min_points, max_points, text").order("max_points", { ascending: false }),
      db.from("site_settings").select("key, value").in("key", ["pass_score", "sns", "manual_ranking"]),
      db.rpc("public_ranking", { top_n: RANK_SIZE }),
      // 公開中の寄稿記事による推薦(スコアには影響しない。表示だけ)
      db.rpc("public_creator_ranking", { top_n: RANK_SIZE, p_days: CREATOR_RANK_DAYS }),
      db.from("product_endorsements").select("product_code, article_slug, article_title, author_name, comment, endorsed_at, published_at").order("published_at", { ascending: false }),
    ]);
    const failed = [prods, arts, genres, crit, levels, settings, ranking].find(r => r.error);
    // 推薦が読めなくても(ビュー未反映など)サイトは表示する
    if (endorse.error) console.warn("[site] 推薦を読み込めませんでした:", endorse.error.message);
    if (creators.error) console.warn("[site] 寄稿者ランキングを読み込めませんでした:", creators.error.message);
    type CreatorRow = { rank: number; display_name: string; points: number | string; direct_clicks: number | string; assisted_clicks: number | string; articles: number; boosted: { code: string; name: string; points: number | string; share: number | string }[] | null };
    const creatorRanking: CreatorRank[] = ((creators.data ?? []) as CreatorRow[]).map(r => ({
      rank: r.rank, name: r.display_name, points: Number(r.points), direct: Number(r.direct_clicks), assisted: Number(r.assisted_clicks), articles: r.articles,
      boosted: (r.boosted ?? []).map(b => ({ code: b.code, name: b.name, points: Number(b.points), share: Number(b.share) })),
    }));
    if (failed?.error) throw new Error(failed.error.message);

    const productRows = (prods.data ?? []) as ProductRow[];
    const products = productRows.map(toProduct).filter((p): p is Product => p != null);
    const codeById = new Map(productRows.map(r => [r.id, r.code]));

    type EndorseRow = { product_code: string; article_slug: string; article_title: string; author_name: string; comment: string; endorsed_at: string; published_at: string | null };
    for (const e of (endorse.data ?? []) as EndorseRow[]) {
      const p = products.find(x => x.id === e.product_code);
      if (!p) continue;
      (p.endorsements ??= []).push({
        articleSlug: e.article_slug, articleTitle: e.article_title, author: e.author_name,
        comment: e.comment ?? "", date: (e.published_at ?? e.endorsed_at).slice(0, 10),
      });
    }

    // 選定基準(採点の目安つき)
    const levelRows = (levels.data ?? []) as { criterion_key: string; min_points: number; max_points: number; text: string }[];
    const criteria: Criterion[] = ((crit.data ?? []) as { key: string; label: string; max_points: number; description: string }[])
      .filter(c => isCriterion(c.key))
      .map(c => ({
        key: c.key as CriterionKey,
        label: c.label,
        max: c.max_points,
        desc: c.description,
        rubric: levelRows.filter(l => l.criterion_key === c.key).map(l => ({ min: l.min_points, max: l.max_points, text: l.text })),
      }));

    const setting = new Map(((settings.data ?? []) as { key: string; value: unknown }[]).map(s => [s.key, s.value]));

    // ランキング: 先月のクリック数。まだクリックがなければ編集部の手動順
    const clickRank = ((ranking.data ?? []) as { product_id: string }[])
      .map(r => codeById.get(r.product_id))
      .filter((c): c is string => !!c);
    const manual = Array.isArray(setting.get("manual_ranking")) ? (setting.get("manual_ranking") as string[]) : [];
    const rankingBasis: SiteData["rankingBasis"] = clickRank.length ? "clicks" : "manual";
    const order = (clickRank.length ? clickRank : manual).filter(code => products.some(p => p.id === code)).slice(0, RANK_SIZE);
    products.forEach(p => {
      const i = order.indexOf(p.id);
      if (i >= 0) p.rank = i + 1;
      else delete p.rank;
    });

    Object.assign(site, {
      products,
      articles: ((arts.data ?? []) as unknown as DbArticle[]).map(toArticle),
      genres: ((genres.data ?? []) as { name: string }[]).map(g => g.name),
      criteria: criteria.length ? criteria : CRITERIA,
      passScore: Number(setting.get("pass_score") ?? PASS_SCORE),
      sns: Array.isArray(setting.get("sns")) ? (setting.get("sns") as SnsLink[]) : SNS,
      creatorRanking,
      rankingBasis,
      source: "db",
    } satisfies SiteData);
  } catch (e) {
    console.warn("[site] DB から読み込めなかったため、data.ts の内容で表示します:", (e as Error).message);
  }
}
