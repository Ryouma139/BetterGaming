/* Neon にマイグレーション(db/migrations/*.sql)を順に適用する
   使い方:
     npm run db:migrate            未適用のマイグレーションだけ流す
     npm run db:migrate -- --seed  さらに db/seed.sql を流す(商品が1件もないときだけ)
     npm run db:migrate -- --status 適用状況を表示するだけ
   接続先は .env の DATABASE_URL(Neon Console の Connection string。パスワードを含むので Git に入れない)
   適用済みのファイルは bg_meta.schema_migrations に記録する(Data API には公開されないスキーマ) */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const root = resolve(import.meta.dirname, "..");
if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ .env に DATABASE_URL がありません(.env.example を参照)");
  process.exit(1);
}

const args = new Set(process.argv.slice(2));
const dir = resolve(root, "db/migrations");
const files = readdirSync(dir).filter(f => f.endsWith(".sql")).sort();

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  await client.query(`
    create schema if not exists bg_meta;
    create table if not exists bg_meta.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );`);
  const done = new Set((await client.query<{ name: string }>("select name from bg_meta.schema_migrations")).rows.map(r => r.name));

  if (args.has("--status")) {
    for (const f of files) console.log(`${done.has(f) ? "✔ 適用済み" : "・ 未適用  "} ${f}`);
    process.exit(0);
  }

  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(resolve(dir, f), "utf8");
    process.stdout.write(`→ ${f} … `);
    // 1ファイル = 1トランザクション(enum の値追加は別ファイルに分けてあるので問題ない)
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into bg_meta.schema_migrations (name) values ($1)", [f]);
      await client.query("commit");
      console.log("OK");
      applied++;
    } catch (e) {
      await client.query("rollback");
      console.log("失敗");
      throw e;
    }
  }
  console.log(applied ? `✔ ${applied}件のマイグレーションを適用しました` : "✔ 未適用のマイグレーションはありません");
  if (applied) {
    // Data API(PostgREST)にテーブル・関数の変更を知らせる。各ファイルに書き忘れても反映されるよう、ここで必ず送る
    // (それでも「schema cache」のエラーが出るときは Neon Console の Data API で「Refresh schema cache」を押す)
    await client.query("notify pgrst, 'reload schema'");
    console.log("  Data API にスキーマの再読み込みを通知しました");
  }

  if (args.has("--seed")) {
    const { rows } = await client.query<{ n: number }>("select count(*)::int as n from products");
    if (rows[0]!.n > 0) {
      console.log(`・ products に ${rows[0]!.n}件あるため seed は流しません`);
    } else {
      await client.query(readFileSync(resolve(root, "db/seed.sql"), "utf8"));
      console.log("✔ db/seed.sql を投入しました");
    }
  }
} catch (e) {
  console.error(`\n✖ ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
