/* src/data.ts の商品を自動採点して Neon に反映する
   使い方:
     npm run db:sync               反映する(1つのトランザクション。失敗したら何も変わらない)
     npm run db:sync -- --dry-run  書き込まずに、変わる内容だけ表示する
   接続先は .env の DATABASE_URL                                                     */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { PASS_SCORE, PRODUCT_INPUTS } from "../src/data";
import { syncProducts, type Query } from "./sync-products";

const root = resolve(import.meta.dirname, "..");
if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));
if (!process.env.DATABASE_URL) {
  console.error("✖ .env に DATABASE_URL がありません");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const q: Query = (sql, params) => client.query(sql, params as unknown[]);

try {
  await client.query("begin");
  const { changes, orphans, deleted, errors } = await syncProducts(q, PRODUCT_INPUTS, { dryRun });

  if (errors.length) {
    await client.query("rollback");
    console.error(`✖ data.ts に誤りがあるため、何も反映していません(${errors.length}件)`);
    for (const e of errors) console.error(`  ${e.id} ${e.name}: ${e.message}`);
    process.exitCode = 1;
  } else {
    if (dryRun) await client.query("rollback");
    else await client.query("commit");

    const label = { new: "新規", updated: "更新", unchanged: "変更なし" } as const;
    for (const c of changes.filter(c => c.kind !== "unchanged")) {
      console.log(`${label[c.kind]}  ${c.code} ${c.name}  (${c.newScore}点)`);
      for (const d of c.details) console.log(`        ・${d}`);
    }
    const n = (k: keyof typeof label) => changes.filter(c => c.kind === k).length;
    console.log(`\n${dryRun ? "【確認のみ・未反映】" : "✔ 反映しました"} 新規 ${n("new")}件 / 更新 ${n("updated")}件 / 変更なし ${n("unchanged")}件`);
    if (n("new")) console.log("  新しい商品は「候補」です。管理画面(/admin/#/products)で採用・公開してください。");
    const dropped = changes.filter(c => c.droppedBelowPass);
    if (dropped.length) {
      console.log(`
⚠ 公開中だった次の商品が掲載ライン(${PASS_SCORE}点)を下回り、サイトに表示されなくなります:`);
      for (const c of dropped) console.log(`    ${c.code} ${c.name}: ${c.oldScore} → ${c.newScore}点`);
      console.log("  価格・独自性は他の商品との比較で決まるため、同じコレクション・ジャンルの商品を増やすと点数が下がることがあります。");
    }
    if (orphans.length) console.log(`  data.ts にない DB の商品(削除はしていません): ${orphans.join(", ")}`);
    if (deleted.length) console.log(`  管理画面で削除済みのため同期しなかった商品(data.ts からも消してください): ${deleted.join(", ")}`);
  }
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error(`✖ 反映に失敗しました(何も変わっていません): ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
