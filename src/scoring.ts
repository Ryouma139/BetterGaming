/* ============================================================
   自動採点と掲載判定
   - 6項目すべてを、商品データ(名前・説明・ジャンル・コレクション・価格・★・レビュー件数)
     だけから計算する。人の判断は入らない
   - 各項目は 0〜配点 の整数。理由の文章も一緒に返す
   - 合計が PASS_SCORE 未満の商品は掲載しない
   - 点数の付き方を変えたいときは SCORING_RULES の数字を調整する
   ============================================================ */
import { CRITERIA, PASS_SCORE, PRODUCT_INPUTS } from "./data";
import type { CollectionKey, CriterionKey, Product, ProductInput, ScoreBreakdown, ScoreReasons } from "./types";

/* ---------- 調整用の定数 ---------- */
export const SCORING_RULES = {
  relevance: {
    /** コレクションごとの基礎点(遊びの場面にどれだけ直結するか) */
    collectionBase: { RACE: 10, BOOKS: 10, GAME: 9, DESK: 7, DAILY: 6 } satisfies Record<CollectionKey, number>,
    /** 商品名・説明に含まれていれば「遊びの場面で使う」根拠になる語 */
    keywords: [
      // 競技名
      "競馬", "競艇", "競輪", "麻雀", "ポーカー",
      // 観戦・予想
      "観戦", "予想", "レース", "オッズ", "出走表", "実況", "中継", "ナイター", "パドック", "投票",
      // 予想の考え方
      "回収率", "期待値", "統計", "展開", "脚質", "ライン", "進入", "スタート",
      // 対局・テーブルゲーム
      "対局", "牌", "洗牌", "卓", "チップ", "トランプ", "カードゲーム", "ボードゲーム", "トーナメント",
    ],
    perKeyword: 3,
    keywordCap: 9,
    /** 対象ジャンル数 → 点数(1つ, 2つ, 3つ以上) */
    genrePoints: [2, 4, 6],
  },
  quality: {
    /** ★を件数で補正する(件数が少ないほど priorRating に寄せる) */
    priorRating: 4.0,
    priorWeight: 50,
    /** 補正後の★がこの範囲で 0〜20 点に対応 */
    zeroAt: 3.5,
    fullAt: 4.5,
  },
  review: {
    /** この件数で満点(対数スケール) */
    fullAtCount: 3000,
    /** ★がこれ未満なら半分にする */
    lowRating: 4.0,
  },
  price: {
    /** 同じコレクションの中央値と同じ価格のときの点数 */
    atMedian: 12,
    /** 価格が2倍になるごとに引く点数(半額なら同じだけ足す) */
    perDoubling: 4,
  },
  unique: {
    /** その商品のジャンルのうち、サイト内で最も商品が少ないジャンルの商品数 → 点数 */
    genreGap: [{ upTo: 2, points: 9 }, { upTo: 4, points: 7 }, { upTo: 6, points: 5 }, { upTo: Infinity, points: 3 }],
    /** 同じコレクションの商品数 → 点数 */
    collectionGap: [{ upTo: 2, points: 6 }, { upTo: 3, points: 4 }, { upTo: 4, points: 3 }, { upTo: Infinity, points: 2 }],
  },
  brand: {
    base: 6,
    /** 遊ぶ時間を快適・健全にすることを示す語 */
    positive: [
      // 快適さ
      "快適", "疲れにく", "蒸れにく", "長時間", "集中", "静音", "見やすい", "持ち運び", "軽量",
      // 健全さ・学び
      "振り返", "収支", "管理", "予算", "解説", "やさしく", "図解", "入門", "初心者",
    ],
    perPositive: 2,
    positiveCap: 4,
    /** 1つでも含めば 0 点(賭けを煽る表現) */
    ng: ["必勝", "必ず勝", "稼げる", "儲か", "的中保証", "回収率保証", "爆益", "一攫千金"],
  },
} as const;

/* ---------- 計算 ---------- */
interface Scored { points: number; reason: string }

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const capOf = (key: CriterionKey) => CRITERIA.find(c => c.key === key)?.max ?? 0;
const fit = (key: CriterionKey, n: number) => clamp(Math.round(n), 0, capOf(key));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const yen = (n: number) => `${Math.round(n).toLocaleString("ja-JP")}円`;
const pick = (table: readonly { upTo: number; points: number }[], n: number) => table.find(t => n <= t.upTo)!.points;

/** 他の商品と比べる項目(価格・独自性)のための、サイト全体の集計 */
interface Context {
  medianPriceByColl: Map<CollectionKey, number>;
  countByColl: Map<CollectionKey, number>;
  countByGenre: Map<string, number>;
}

function buildContext(all: readonly ProductInput[]): Context {
  const byColl = new Map<CollectionKey, number[]>();
  const countByGenre = new Map<string, number>();
  for (const p of all) {
    byColl.set(p.coll, [...(byColl.get(p.coll) ?? []), p.price]);
    for (const g of p.genres) countByGenre.set(g, (countByGenre.get(g) ?? 0) + 1);
  }
  return {
    medianPriceByColl: new Map([...byColl].map(([k, v]) => [k, median(v)])),
    countByColl: new Map([...byColl].map(([k, v]) => [k, v.length])),
    countByGenre,
  };
}

const scorers: Record<CriterionKey, (p: ProductInput, ctx: Context) => Scored> = {
  relevance(p) {
    const r = SCORING_RULES.relevance;
    const text = p.name + p.desc;
    const hits = r.keywords.filter(k => text.includes(k));
    const base = r.collectionBase[p.coll];
    const kw = Math.min(hits.length * r.perKeyword, r.keywordCap);
    const gp = r.genrePoints[Math.min(p.genres.length, r.genrePoints.length) - 1] ?? 0;
    return {
      points: fit("relevance", base + kw + gp),
      reason: `コレクション基礎点 ${base} + 関連語 ${hits.length}個(${hits.join("・") || "なし"})${kw} + 対象ジャンル ${p.genres.length}つ ${gp}`,
    };
  },

  quality(p) {
    const r = SCORING_RULES.quality;
    const adjusted = (r.priorRating * r.priorWeight + p.rating * p.reviews) / (r.priorWeight + p.reviews);
    const points = fit("quality", ((adjusted - r.zeroAt) / (r.fullAt - r.zeroAt)) * capOf("quality"));
    return { points, reason: `★${p.rating.toFixed(1)}(${p.reviews}件)を件数で補正すると ★${adjusted.toFixed(2)}` };
  },

  review(p) {
    const r = SCORING_RULES.review;
    const volume = (Math.log10(Math.max(p.reviews, 1)) / Math.log10(r.fullAtCount)) * capOf("review");
    const low = p.rating < r.lowRating;
    return {
      points: fit("review", low ? volume / 2 : volume),
      reason: `レビュー ${p.reviews.toLocaleString("ja-JP")}件(${r.fullAtCount.toLocaleString("ja-JP")}件で満点)${low ? `。★${r.lowRating}未満のため半分` : ""}`,
    };
  },

  price(p, ctx) {
    const r = SCORING_RULES.price;
    const med = ctx.medianPriceByColl.get(p.coll) ?? p.price;
    const ratio = p.price / med;
    return {
      points: fit("price", r.atMedian - r.perDoubling * Math.log2(ratio)),
      reason: `同じコレクションの中央値 ${yen(med)} に対して ${ratio >= 1 ? `${ratio.toFixed(1)}倍` : `${Math.round(ratio * 100)}%`}`,
    };
  },

  unique(p, ctx) {
    const r = SCORING_RULES.unique;
    const rarest = Math.min(...p.genres.map(g => ctx.countByGenre.get(g) ?? 0));
    const inColl = ctx.countByColl.get(p.coll) ?? 0;
    const gp = pick(r.genreGap, rarest);
    const cp = pick(r.collectionGap, inColl);
    return {
      points: fit("unique", gp + cp),
      reason: `いちばん商品の少ないジャンルが ${rarest}件 → ${gp} + 同じコレクションが ${inColl}件 → ${cp}`,
    };
  },

  brand(p) {
    const r = SCORING_RULES.brand;
    const text = p.name + p.desc;
    const ng = r.ng.filter(w => text.includes(w));
    if (ng.length) return { points: 0, reason: `賭けを煽る表現(${ng.join("・")})を含むため 0点` };
    const pos = r.positive.filter(w => text.includes(w));
    const bonus = Math.min(pos.length * r.perPositive, r.positiveCap);
    return {
      points: fit("brand", r.base + bonus),
      reason: `基礎点 ${r.base} + 快適・健全を示す語 ${pos.length}個(${pos.join("・") || "なし"})${bonus}`,
    };
  },
};

/** 1商品を採点する。all は比較対象(サイト内の全商品) */
export function autoScore(p: ProductInput, all: readonly ProductInput[] = PRODUCT_INPUTS): { scores: ScoreBreakdown; reasons: ScoreReasons } {
  return autoScoreWith(p, buildContext(all));
}

function autoScoreWith(p: ProductInput, ctx: Context) {
  const scores = {} as ScoreBreakdown;
  const reasons = {} as ScoreReasons;
  for (const c of CRITERIA) {
    const { points, reason } = scorers[c.key](p, ctx);
    scores[c.key] = points;
    reasons[c.key] = reason;
  }
  return { scores, reasons };
}

/* ---------- 掲載判定 ---------- */
/** 満点(配点の合計) */
export const MAX_SCORE = CRITERIA.reduce((s, c) => s + c.max, 0);

export const totalScore = (scores: ScoreBreakdown): number =>
  CRITERIA.reduce((s, c) => s + scores[c.key], 0);

export interface ScoreIssue {
  /** error: 設定やデータの誤り(ビルドを止める) / excluded: 基準未満で非掲載(正常な結果) */
  kind: "error" | "excluded";
  id: string;
  name: string;
  message: string;
}

/** 計算結果が配点の範囲に収まっているか(計算式の不具合の検出用) */
export function checkScores(scores: ScoreBreakdown): string[] {
  return CRITERIA.flatMap(c => {
    const v = scores[c.key];
    return Number.isInteger(v) && v >= 0 && v <= c.max ? [] : [`「${c.label}」が ${v} 点です(0〜${c.max} の整数になるはずです)`];
  });
}

/** 全商品を採点し、掲載できるものと、できない理由に分ける */
export function scoreProducts(inputs: readonly ProductInput[]): { scored: Product[]; products: Product[]; issues: ScoreIssue[] } {
  const ctx = buildContext(inputs);
  const scored: Product[] = [];
  const products: Product[] = [];
  const issues: ScoreIssue[] = [];
  const seen = new Set<string>();

  const error = (id: string, name: string, message: string) => issues.push({ kind: "error", id, name, message });

  if (MAX_SCORE !== 100) error("-", "CRITERIA", `配点の合計が ${MAX_SCORE} 点です(100 点にしてください)`);
  // 採点の目安が 配点〜0 点を隙間・重なりなく埋めているか
  for (const c of CRITERIA) {
    let expectTop = c.max;
    for (const r of c.rubric) {
      if (r.max !== expectTop || r.min > r.max) {
        error("-", c.label, `採点の目安 ${r.min}〜${r.max} 点が ${expectTop} 点から続いていません`);
        break;
      }
      expectTop = r.min - 1;
    }
    if (expectTop !== -1) error("-", c.label, "採点の目安が 0 点まで届いていません");
  }

  for (const p of inputs) {
    if (seen.has(p.id)) error(p.id, p.name, "ID が重複しています");
    seen.add(p.id);
    if (p.genres.length === 0) error(p.id, p.name, "ジャンルが1つもありません");
    if (!(p.price > 0) || !(p.rating >= 0 && p.rating <= 5) || !(p.reviews >= 0)) {
      error(p.id, p.name, "price・rating・reviews の値が不正です");
      continue;
    }

    const { scores, reasons } = autoScoreWith(p, ctx);
    const product: Product = { ...p, scores, reasons, score: totalScore(scores) };
    scored.push(product);

    const errors = checkScores(scores);
    if (errors.length) {
      errors.forEach(m => error(p.id, p.name, m));
      continue;
    }
    if (product.score < PASS_SCORE) {
      issues.push({ kind: "excluded", id: p.id, name: p.name, message: `合計 ${product.score} 点で、掲載ライン ${PASS_SCORE} 点に届かないため非掲載` });
      continue;
    }
    products.push(product);
  }
  return { scored, products, issues };
}

const result = scoreProducts(PRODUCT_INPUTS);

/** 採点済みの全商品(掲載できないものも含む) */
export const SCORED_PRODUCTS: Product[] = result.scored;
/** 掲載基準を満たした商品だけ */
export const PRODUCTS: Product[] = result.products;
/** 掲載から外れた理由 */
export const SCORE_ISSUES: ScoreIssue[] = result.issues;
