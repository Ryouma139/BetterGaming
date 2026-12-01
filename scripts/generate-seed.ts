/* src/data.ts の内容から supabase/seed.sql を生成する
   使い方: npm run db:seed
   - ID は商品コードや slug から決まる固定の UUID なので、何度生成しても同じ結果になる
   - 掲載基準を満たさない商品は draft(非公開)で入る                                    */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ARTICLES, COLLECTIONS, CRITERIA, PASS_SCORE, PRODUCT_INPUTS, SNS } from "../src/data";
import { PRODUCTS, SCORED_PRODUCTS } from "../src/scoring";
import { GENRES } from "../src/types";

const OUT = resolve(import.meta.dirname, "../supabase/seed.sql");

/** 名前から決まる UUID(v5 形式) */
const uuid = (name: string): string => {
  const h = createHash("sha1").update(`better-gaming:${name}`).digest("hex");
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (s: string | null | undefined): string => (s == null || s === "" ? "null" : `'${s.replaceAll("'", "''")}'`);
const json = (v: unknown): string => `${q(JSON.stringify(v))}::jsonb`;
const rows = (list: string[]): string => list.map(r => `  (${r})`).join(",\n");

const productId = (code: string) => uuid(`product:${code}`);
const runId = (code: string) => uuid(`score_run:${code}:seed`);
const articleId = (slug: string) => uuid(`article:${slug}`);

const out: string[] = [];
const emit = (s: string) => out.push(s);

emit(`-- このファイルは scripts/generate-seed.ts が src/data.ts から生成しています。直接編集しないでください。
-- 生成: npm run db:seed
begin;
`);

/* ---------- マスタ ---------- */
emit(`insert into genres (name, sort_order) values\n${rows(GENRES.map((g, i) => `${q(g)}, ${i}`))};\n`);
emit(`insert into collections (key, name_en, name_ja, sort_order) values\n${rows(COLLECTIONS.map((c, i) => `${q(c.key)}, ${q(c.en)}, ${q(c.jp)}, ${i}`))};\n`);
emit(`insert into criteria (key, label, max_points, description, sort_order) values\n${rows(CRITERIA.map((c, i) => `${q(c.key)}, ${q(c.label)}, ${c.max}, ${q(c.desc)}, ${i}`))};\n`);
emit(`insert into criterion_levels (criterion_key, min_points, max_points, text) values\n${rows(CRITERIA.flatMap(c => c.rubric.map(r => `${q(c.key)}, ${r.min}, ${r.max}, ${q(r.text)}`)))};\n`);

const manualRanking = PRODUCT_INPUTS.filter(p => p.rank != null).sort((a, b) => a.rank! - b.rank!).map(p => p.id);
emit(`insert into site_settings (key, value) values
  ('pass_score', ${json(PASS_SCORE)}),
  ('manual_ranking', ${json(manualRanking)}),  -- クリックが貯まるまでの手動ランキング(商品コード順)
  ('sns', ${json(SNS)});
`);

/* ---------- 商品 ---------- */
const publishable = new Set(PRODUCTS.map(p => p.id));
const scoredById = new Map(SCORED_PRODUCTS.map(p => [p.id, p]));

emit(`insert into products (id, code, name, collection_key, description, image_url, affiliate_url, status, published_at) values\n${rows(
  PRODUCT_INPUTS.map(p => [
    q(productId(p.id)), q(p.id), q(p.name), q(p.coll), q(p.desc), q(p.image), q(p.url),
    publishable.has(p.id) ? "'published'" : "'draft'",
    publishable.has(p.id) ? "now()" : "null",
  ].join(", ")),
)};\n`);

emit(`insert into product_genres (product_id, genre_id)
select v.product_id::uuid, g.id from (values\n${rows(PRODUCT_INPUTS.flatMap(p => p.genres.map(g => `${q(productId(p.id))}, ${q(g)}`)))}
) as v(product_id, genre_name) join genres g on g.name = v.genre_name;\n`);

emit(`insert into product_snapshots (product_id, price, review_average, review_count) values\n${rows(
  PRODUCT_INPUTS.map(p => `${q(productId(p.id))}, ${p.price}, ${p.rating}, ${p.reviews}`),
)};\n`);

/* ---------- 採点(src/scoring.ts の自動採点結果を、承認済みの採点1回分として登録) ---------- */
const scored = PRODUCT_INPUTS.map(p => scoredById.get(p.id)).filter(p => p != null);

emit(`insert into score_runs (id, product_id, note, approved_at) values\n${rows(
  scored.map(p => `${q(runId(p.id))}, ${q(productId(p.id))}, '自動採点(src/scoring.ts)', now()`),
)};\n`);

emit(`insert into score_items (run_id, criterion_key, points, source, reason) values\n${rows(
  scored.flatMap(p => CRITERIA.map(c => `${q(runId(p.id))}, ${q(c.key)}, ${p.scores[c.key]}, 'auto', ${q(p.reasons[c.key])}`)),
)};\n`);

emit(`update products p set current_score_run_id = v.run_id::uuid from (values\n${rows(
  scored.map(p => `${q(productId(p.id))}, ${q(runId(p.id))}`),
)}\n) as v(product_id, run_id) where p.id = v.product_id::uuid;\n`);

/* ---------- 記事 ---------- */
emit(`insert into articles (id, slug, kind, title, summary, lead, sections, jump_collection_key, status, published_at) values\n${rows(
  ARTICLES.map(a => [
    q(articleId(a.slug)), q(a.slug), q(a.kind), q(a.title), q(a.summary), q(a.lead),
    json(a.sections), q(a.jump), "'published'", `${q(a.date)}::timestamptz`,
  ].join(", ")),
)};\n`);

const knownCodes = new Set(PRODUCT_INPUTS.map(p => p.id));
emit(`insert into article_products (article_id, product_id, position) values\n${rows(
  ARTICLES.flatMap(a => a.related.filter(code => knownCodes.has(code)).map((code, i) => `${q(articleId(a.slug))}, ${q(productId(code))}, ${i}`)),
)};\n`);

emit("commit;\n");

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out.join("\n"), "utf8");

const drafts = PRODUCT_INPUTS.length - publishable.size;
console.log(`✔ ${OUT} を生成しました(商品 ${PRODUCT_INPUTS.length}件 / 公開 ${publishable.size}件${drafts ? ` / 下書き ${drafts}件` : ""}、記事 ${ARTICLES.length}件)`);
