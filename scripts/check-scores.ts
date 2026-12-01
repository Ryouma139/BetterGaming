/* 自動採点の結果を一覧表示する。
   設定やデータの誤り(kind: "error")があれば終了コード 1 でビルドを止める。
   80点未満による非掲載は正常な結果なので、表示するだけ。                     */
import { PASS_SCORE } from "../src/data";
import { MAX_SCORE, PRODUCTS, SCORED_PRODUCTS, SCORE_ISSUES } from "../src/scoring";

const verbose = process.argv.includes("--why");

console.log(`自動採点: ${SCORED_PRODUCTS.length}件中 ${PRODUCTS.length}件が掲載基準(${PASS_SCORE}/${MAX_SCORE}点以上)を満たしています\n`);
console.table(
  [...SCORED_PRODUCTS].sort((a, b) => b.score - a.score).map(p => ({
    id: p.id,
    掲載: p.score >= PASS_SCORE ? "○" : "×",
    合計: p.score,
    ...p.scores,
    名前: p.name.length > 18 ? p.name.slice(0, 18) + "…" : p.name,
  })),
);

if (verbose) {
  for (const p of SCORED_PRODUCTS) {
    console.log(`\n${p.id} ${p.name}  合計 ${p.score}`);
    for (const [k, reason] of Object.entries(p.reasons)) console.log(`  ${k.padEnd(9)} ${String(p.scores[k as keyof typeof p.scores]).padStart(2)}  ${reason}`);
  }
} else {
  console.log("各項目の理由は npm run check:scores -- --why で表示できます");
}

const excluded = SCORE_ISSUES.filter(i => i.kind === "excluded");
if (excluded.length) {
  console.log(`\n非掲載 ${excluded.length}件:`);
  for (const i of excluded) console.log(`  ${i.id} ${i.name}: ${i.message}`);
}

const errors = SCORE_ISSUES.filter(i => i.kind === "error");
if (errors.length) {
  console.error(`\n✖ ${errors.length}件のエラーがあります。src/data.ts を直してください。`);
  for (const i of errors) console.error(`  ${i.id} ${i.name}: ${i.message}`);
  process.exit(1);
}
console.log("\n✔ エラーはありません");
