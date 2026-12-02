/* ============================================================
   商品の同期(src/data.ts → DB)の中身。DB への接続は呼び出し側が渡す
   (npm run db:sync は pg で、テストは PGlite で同じ処理を動かす)

   - data.ts の全商品を src/scoring.ts で自動採点し、DB との違いだけを書き込む
   - 新しい商品        : 「候補」(status = draft)で追加。採用・公開は管理画面で決める
   - 既存の商品        : 名前・説明・画像・URL・コレクション・ジャンルを更新
                         価格・★・件数が変わったら product_snapshots に1行追加(= 価格の確認日)
                         点数か根拠が変わったら score_runs に新しい採点を追加して付け替え(履歴が残る)
   - 状態(採用・公開など)は管理画面の判断なので触らない
   - data.ts にない DB の商品は消さない(一覧で知らせるだけ)
   - 管理画面で削除した商品(deleted_products)は、data.ts に残っていても追加・採点しない
     (ほかの商品の相対評価にも入れない。一覧で知らせるだけ)
   ============================================================ */
import { CRITERIA, PASS_SCORE } from "../src/data";
import { scoreProducts, type ScoreIssue } from "../src/scoring";
import type { Product, ProductInput } from "../src/types";

/** SQL を実行してその行を返す関数(pg の client.query / PGlite の db.query の形) */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

export interface SyncChange {
  code: string;
  name: string;
  kind: "new" | "updated" | "unchanged";
  details: string[];
  oldScore: number | null;
  newScore: number;
  /** 公開中で掲載ライン以上だったのに、今回の採点でライン未満になった(サイトから消える) */
  droppedBelowPass: boolean;
}

export interface SyncResult {
  changes: SyncChange[];
  /** DB にあって data.ts にない商品のコード */
  orphans: string[];
  /** 管理画面で削除済みなのに data.ts に残っている商品のコード(同期の対象外) */
  deleted: string[];
  /** 採点の設定・データの誤り(これがあると何も書き込まない) */
  errors: ScoreIssue[];
}

interface DbProduct {
  id: string;
  code: string;
  name: string;
  collection_key: string;
  description: string;
  image_url: string | null;
  affiliate_url: string;
  status: string;
  genres: string[];
  snap: { price: number; rating: number; reviews: number } | null;
  items: Record<string, { points: number; reason: string | null }> | null;
  total: number | null;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");

export async function syncProducts(q: Query, allInputs: readonly ProductInput[], opts: { dryRun: boolean }): Promise<SyncResult> {
  const deletedCodes = new Set(((await q("select code from deleted_products")).rows as { code: string }[]).map(r => r.code));
  const deleted = allInputs.filter(p => deletedCodes.has(p.id)).map(p => p.id);
  const inputs = allInputs.filter(p => !deletedCodes.has(p.id));

  const { scored, issues } = scoreProducts(inputs);
  const errors = issues.filter(i => i.kind === "error");
  if (errors.length) return { changes: [], orphans: [], deleted, errors };

  const dbRows = (await q(`
    select p.id, p.code, p.name, p.collection_key, p.description, p.image_url, p.affiliate_url, p.status::text as status,
      coalesce((select array_agg(g.name) from product_genres pg join genres g on g.id = pg.genre_id
                where pg.product_id = p.id), '{}') as genres,
      (select json_build_object('price', s.price, 'rating', s.review_average, 'reviews', s.review_count)
         from product_snapshots s where s.product_id = p.id order by s.fetched_at desc, s.id desc limit 1) as snap,
      (select json_object_agg(i.criterion_key, json_build_object('points', i.points, 'reason', i.reason))
         from score_items i where i.run_id = p.current_score_run_id) as items,
      (select sum(i.points)::int from score_items i where i.run_id = p.current_score_run_id) as total
    from products p`)).rows as unknown as DbProduct[];
  const byCode = new Map(dbRows.map(r => [r.code, r]));

  const changes: SyncChange[] = [];
  const write = async (sql: string, params: unknown[] = []) => (opts.dryRun ? { rows: [] } : q(sql, params));

  // data.ts に新しいジャンルがあれば追加する
  const genreNames = [...new Set(inputs.flatMap(p => p.genres))];
  const known = new Set(((await q("select name from genres")).rows as { name: string }[]).map(r => r.name));
  for (const g of genreNames.filter(g => !known.has(g))) {
    await write("insert into genres (name, sort_order) select $1, coalesce(max(sort_order), 0) + 1 from genres on conflict (name) do nothing", [g]);
  }

  for (const p of scored) {
    const cur = byCode.get(p.id);
    const details: string[] = [];
    let productId = cur?.id ?? null;
    const image = p.image && /^https:\/\//.test(p.image) ? p.image : null;

    // ---- 商品本体 ----
    if (!cur) {
      details.push("新規追加(状態: 候補)");
      const r = await write(
        `insert into products (code, name, collection_key, description, image_url, affiliate_url, status)
         values ($1, $2, $3, $4, $5, $6, 'draft') returning id`,
        [p.id, p.name, p.coll, p.desc, image, p.url]);
      productId = (r.rows[0]?.id as string | undefined) ?? null;
    } else {
      const fields: [string, unknown, unknown][] = [
        ["name", cur.name, p.name], ["collection_key", cur.collection_key, p.coll], ["description", cur.description, p.desc],
        ["image_url", cur.image_url, image], ["affiliate_url", cur.affiliate_url, p.url],
      ];
      const changed = fields.filter(([, a, b]) => (a ?? null) !== (b ?? null));
      if (changed.length) {
        details.push(`更新: ${changed.map(([k]) => k).join(", ")}`);
        await write(
          `update products set ${changed.map(([k], i) => `${k} = $${i + 2}`).join(", ")} where id = $1`,
          [cur.id, ...changed.map(([, , b]) => b)]);
      }
    }

    // ---- ジャンル ----
    if (!cur || !sameSet(cur.genres ?? [], p.genres)) {
      if (cur) details.push(`ジャンル: ${(cur.genres ?? []).join("・") || "なし"} → ${p.genres.join("・")}`);
      if (productId) {
        await write("delete from product_genres where product_id = $1", [productId]);
        await write("insert into product_genres (product_id, genre_id) select $1, id from genres where name = any($2)", [productId, p.genres]);
      }
    }

    // ---- 価格・★・件数 ----
    const snap = cur?.snap;
    if (!snap || Number(snap.price) !== p.price || Number(snap.rating) !== p.rating || Number(snap.reviews) !== p.reviews) {
      if (snap) details.push(`価格・評価: ¥${Number(snap.price).toLocaleString("ja-JP")} ★${Number(snap.rating)} ${snap.reviews}件 → ¥${p.price.toLocaleString("ja-JP")} ★${p.rating} ${p.reviews}件`);
      if (productId) {
        await write("insert into product_snapshots (product_id, price, review_average, review_count) values ($1, $2, $3, $4)",
          [productId, p.price, p.rating, p.reviews]);
      }
    }

    // ---- 採点 ----
    const sameScore = cur?.items != null && CRITERIA.every(c =>
      Number(cur.items![c.key]?.points) === p.scores[c.key] && (cur.items![c.key]?.reason ?? "") === p.reasons[c.key]);
    if (!sameScore) {
      if (cur) details.push(`再採点: ${cur.total ?? "—"} → ${p.score}点`);
      if (productId) await insertScoreRun(write, productId, p);
    }

    changes.push({
      code: p.id, name: p.name,
      kind: !cur ? "new" : details.length ? "updated" : "unchanged",
      details, oldScore: cur?.total ?? null, newScore: p.score,
      droppedBelowPass: cur?.status === "published" && (cur.total ?? 0) >= PASS_SCORE && p.score < PASS_SCORE,
    });
  }

  const codes = new Set(scored.map(p => p.id));
  return { changes, orphans: dbRows.filter(r => !codes.has(r.code)).map(r => r.code), deleted, errors: [] };
}

/** 自動採点の結果を、承認済みの採点1回分として追加し、その商品の「現在の採点」にする */
async function insertScoreRun(write: Query, productId: string, p: Product): Promise<void> {
  const run = await write(
    "insert into score_runs (product_id, note, approved_at) values ($1, '自動採点(npm run db:sync)', now()) returning id",
    [productId]);
  const runId = run.rows[0]?.id as string | undefined;
  if (!runId) return;
  await write(
    `insert into score_items (run_id, criterion_key, points, source, reason)
     select $1, k, pt, 'auto', rs from unnest($2::text[], $3::int[], $4::text[]) as t(k, pt, rs)`,
    [runId, CRITERIA.map(c => c.key), CRITERIA.map(c => p.scores[c.key]), CRITERIA.map(c => p.reasons[c.key])]);
  await write("update products set current_score_run_id = $1 where id = $2", [runId, productId]);
}
