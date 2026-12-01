/** ジャンルの初期値(DB の genres テーブルの初期データにもなる)。画面は DB のジャンル一覧を使う */
export const GENRES = ["競馬", "競艇", "競輪", "麻雀", "ポーカー", "ゲーム"] as const;
/** ジャンル名。DB で追加できるように文字列で扱う */
export type Genre = string;

export const COLLECTION_KEYS = ["RACE", "BOOKS", "DESK", "GAME", "DAILY"] as const;
export type CollectionKey = (typeof COLLECTION_KEYS)[number];

export interface Collection {
  key: CollectionKey;
  en: string;
  jp: string;
}

export const CRITERION_KEYS = ["relevance", "quality", "review", "price", "unique", "brand"] as const;
export type CriterionKey = (typeof CRITERION_KEYS)[number];

/** 6項目それぞれの採点。キーの過不足は型エラーになる */
export type ScoreBreakdown = Record<CriterionKey, number>;
/** 6項目それぞれの「なぜこの点数か」 */
export type ScoreReasons = Record<CriterionKey, string>;

/** 採点の目安の1段階(min〜max 点ならこの状態) */
export interface RubricLevel {
  min: number;
  max: number;
  text: string;
}

export interface Criterion {
  key: CriterionKey;
  label: string;
  /** 配点 */
  max: number;
  /** 何を見る項目か */
  desc: string;
  /** 採点の目安。高い段階から順に、0〜配点を隙間なく埋める */
  rubric: RubricLevel[];
}

/** data.ts に書く商品データ(採点は書かない。scoring.ts が自動で付ける) */
export interface ProductInput {
  id: string;
  name: string;
  coll: CollectionKey;
  genres: Genre[];
  /** 税込・参考価格(円) */
  price: number;
  /** レビュー平均(0〜5) */
  rating: number;
  reviews: number;
  /** ランキング順位(1〜5)。ランキング外なら省略 */
  rank?: number;
  /** 価格・レビューを確認した日(DB の product_snapshots.fetched_at) */
  checkedAt?: string;
  /** 商品画像の URL(https)。空ならカテゴリのアイコンを表示 */
  image?: string;
  desc: string;
  /** 楽天ROOMの商品ページ、またはアフィリエイトリンク */
  url: string;
}

/** 画面で使う商品データ。採点はすべて scoring.ts が自動で付ける */
export interface Product extends ProductInput {
  /** 項目ごとの点数 */
  scores: ScoreBreakdown;
  /** 項目ごとの理由 */
  reasons: ScoreReasons;
  /** 合計 */
  score: number;
}

export interface ArticleSection {
  heading: string;
  /** 段落ごとの本文 */
  body: string[];
  /** 箇条書き(任意) */
  points?: string[];
  /** ワンポイント枠(任意) */
  tip?: string;
}

export interface Article {
  /** URL に使う識別子: #/article/<slug> */
  slug: string;
  kind: string;
  title: string;
  /** 一覧カードに出す短い説明 */
  summary: string;
  /** 記事冒頭のリード文 */
  lead: string;
  /** 公開日(YYYY-MM-DD) */
  date: string;
  sections: ArticleSection[];
  /** 記事末尾に並べる商品 ID */
  related: string[];
  /** 「このコレクションをすべて見る」の絞り込み先 */
  jump?: CollectionKey;
  /** 寄稿者の表示名(運営の記事は省略) */
  author?: string;
  /** DB の公開状態(公開中以外ならプレビュー表示) */
  status?: string;
}

export interface SnsLink {
  name: string;
  handle: string;
  note: string;
  url: string;
}

export type SortKey = "score" | "price-asc" | "price-desc" | "rating";

export interface State {
  genre: Genre | "all";
  coll: CollectionKey | null;
  sort: SortKey;
}
