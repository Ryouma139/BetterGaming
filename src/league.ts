/* ============================================================
   オッズリーグ(#/league、#/league/2026-11)
   月ごとの3つのランキング。前月分は月が替わると確定し、今月分は「集計中(速報)」
     1. 商品の総合ランキング   … その月のクリック数順。前月からの順位の変化つき
     2. 商品の伸び率ランキング … 前月比の伸び率順(その月に GROWTH_MIN_CLICKS 回以上の商品だけ)
     3. 寄稿者の影響力ランキング … その月に寄稿記事から生まれたクリックのポイント順
   集計は DB の league_* 関数(db/migrations/20261205000000_odds_league.sql)。月の区切りは日本時間
   ============================================================ */
import { COLLECTIONS } from "./data";
import { db } from "./db";
import { notice } from "./ui";
import { esc } from "./util";

/** 伸び率ランキングの対象にする最低クリック数(少ない回数での偶然の上下を除く) */
export const GROWTH_MIN_CLICKS = 3;
const SHOW = 10;

interface ProductRow {
  rank: number;
  prev_rank: number | null;
  code: string;
  name: string;
  collection_key: string;
  clicks: number | string;
  prev_clicks: number | string;
  share: number | string | null;
  odds: number | string | null;
  total_score: number | null;
}
interface CreatorRow {
  rank: number;
  prev_rank: number | null;
  display_name: string;
  points: number | string;
  direct_clicks: number | string;
  assisted_clicks: number | string;
  products: number;
  top_products: string[] | null;
}

/** 日本時間の今月("YYYY-MM") */
const thisMonth = (): string => {
  const d = new Date(Date.now() + 9 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const label = (ym: string) => `${ym.slice(0, 4)}年${Number(ym.slice(5, 7))}月`;
const collJp = (k: string) => COLLECTIONS.find(c => c.key === k)?.jp ?? k;

/** 順位の変化: ↑2 / ↓1 / → / NEW */
function move(rank: number, prev: number | null): string {
  if (prev == null) return `<span class="mv mv-new">NEW</span>`;
  if (prev > rank) return `<span class="mv mv-up">↑${prev - rank}</span>`;
  if (prev < rank) return `<span class="mv mv-down">↓${rank - prev}</span>`;
  return `<span class="mv mv-same">→</span>`;
}

export async function renderLeague(el: HTMLElement, monthParam: string | undefined): Promise<string> {
  const head = (lead: string) => `
    <div class="app-head league-head">
      <div class="wrap">
        <nav class="crumbs" aria-label="パンくず"><a href="#top">ホーム</a><span aria-hidden="true">/</span><span>オッズリーグ</span></nav>
        <div class="en">Odds League</div>
        <h1>オッズリーグ</h1>
        <p>${esc(lead)}</p>
      </div>
    </div>`;
  const lead = "月ごとの成績で決まる3つのランキング。前月の結果は毎月1日に確定し、今月の分は速報で見られます。";

  if (!db) {
    el.innerHTML = head(lead) + `<div class="wrap app-body">${notice("データベースに接続できないため、表示できません。", "warn")}</div>`;
    return "オッズリーグ";
  }
  el.innerHTML = head(lead) + `<div class="wrap app-body"><div class="empty">集計中…</div></div>`;

  // 選べる月: クリックのある月 + 今月(速報)
  const { data: monthRows, error: mErr } = await db.rpc("league_months");
  const now = thisMonth();
  const months = [...new Set([now, ...((monthRows ?? []) as { month: string }[]).map(r => r.month.slice(0, 7))])].sort().reverse();
  // 指定がなければ、確定した直近の月(前月)。前月のデータがなければ今月の速報
  const lastDone = months.find(m => m < now);
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : lastDone ?? now;
  const live = month === now;

  const [prods, creators] = await Promise.all([
    db.rpc("league_products", { p_month: `${month}-01` }),
    db.rpc("league_creators", { p_month: `${month}-01` }),
  ]);
  const err = mErr ?? prods.error ?? creators.error;

  const products = (prods.data ?? []) as ProductRow[];
  const people = (creators.data ?? []) as CreatorRow[];
  const n = (v: number | string | null | undefined) => Number(v ?? 0);

  // 伸び率: 今月のクリック ÷ 前月のクリック − 1(前月0回は「初登場」)
  const growth = products
    .filter(p => n(p.clicks) >= GROWTH_MIN_CLICKS)
    .map(p => ({ ...p, rate: n(p.prev_clicks) > 0 ? n(p.clicks) / n(p.prev_clicks) - 1 : Infinity }))
    .filter(p => p.rate > 0)
    .sort((a, b) => b.rate - a.rate || n(b.clicks) - n(a.clicks));

  const total = products.reduce((s, p) => s + n(p.clicks), 0);

  el.innerHTML = head(lead) + `
  <div class="wrap app-body league">
    ${err ? notice(`集計を読み込めませんでした: ${esc(err.message)}`, "warn") : ""}
    <nav class="league-months" aria-label="月を選ぶ">
      ${months.map(m => `<a href="#/league/${m}" class="${m === month ? "active" : ""}">${label(m)}${m === now ? "(速報)" : ""}</a>`).join("")}
    </nav>
    <p class="league-status">${label(month)}の結果 ・ ${live ? `<b>集計中(速報)</b>。月末まで順位が変わります` : "<b>確定</b>"} ・ 対象のクリック ${total.toLocaleString("ja-JP")}回</p>

    <section class="league-sec">
      <div class="sec-head"><div><div class="en">Overall</div><h2>商品の総合ランキング</h2></div>
        <p>その月に「楽天で見る」が押された回数の順。オッズは人気の目安(その月の全クリック ÷ その商品のクリック)で、低いほど人気です。</p></div>
      ${products.length ? `<div class="table-wrap"><table class="table league-table">
        <thead><tr><th class="num">順位</th><th>前月比</th><th>商品</th><th class="num">クリック</th><th class="num">オッズ</th><th class="num">選定スコア</th></tr></thead>
        <tbody>${products.slice(0, SHOW).map(p => `<tr>
          <td class="num"><span class="league-rank r${p.rank}">${p.rank}</span></td>
          <td>${move(p.rank, p.prev_rank)}</td>
          <td><b>${esc(p.name)}</b><div class="fine">${esc(collJp(p.collection_key))}</div></td>
          <td class="num">${n(p.clicks)}<div class="fine">${n(p.share)}%</div></td>
          <td class="num league-odds">${n(p.odds).toFixed(1)}<small>倍</small></td>
          <td class="num">${p.total_score ?? "—"}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">${label(month)}のクリックはまだありません。</div>`}
    </section>

    <section class="league-sec">
      <div class="sec-head"><div><div class="en">Rising</div><h2>商品の伸び率ランキング</h2></div>
        <p>前月と比べたクリック数の伸び率の順。その月に${GROWTH_MIN_CLICKS}回以上押された商品が対象です。</p></div>
      ${growth.length ? `<div class="table-wrap"><table class="table league-table">
        <thead><tr><th class="num">順位</th><th>商品</th><th class="num">前月</th><th class="num">${live ? "今月" : "当月"}</th><th class="num">伸び率</th></tr></thead>
        <tbody>${growth.slice(0, SHOW).map((p, i) => `<tr>
          <td class="num"><span class="league-rank r${i + 1}">${i + 1}</span></td>
          <td><b>${esc(p.name)}</b><div class="fine">総合${p.rank}位</div></td>
          <td class="num">${n(p.prev_clicks)}</td>
          <td class="num">${n(p.clicks)}</td>
          <td class="num"><b class="league-growth">${p.rate === Infinity ? "初登場" : `+${Math.round(p.rate * 100)}%`}</b></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">前月より伸びた商品はまだありません(${GROWTH_MIN_CLICKS}回以上の商品が対象)。</div>`}
    </section>

    <section class="league-sec">
      <div class="sec-head"><div><div class="en">Creator Influence</div><h2>寄稿者の影響力ランキング</h2></div>
        <p>その月に寄稿記事から生まれたクリックのポイント順。記事の中で押されると1、記事を読んだあと30分以内に別のページで押されると0.5ポイント。本人のクリックは数えません。</p></div>
      ${people.length ? `<div class="table-wrap"><table class="table league-table">
        <thead><tr><th class="num">順位</th><th>前月比</th><th>寄稿者</th><th class="num">ポイント</th><th>押し上げた商品</th></tr></thead>
        <tbody>${people.slice(0, SHOW).map(c => `<tr>
          <td class="num"><span class="league-rank r${c.rank}">${c.rank}</span></td>
          <td>${move(c.rank, c.prev_rank)}</td>
          <td><b>${esc(c.display_name)}</b><div class="fine">記事内 ${n(c.direct_clicks)}回 / 記事を読んだあと ${n(c.assisted_clicks)}回</div></td>
          <td class="num"><b class="league-pts">${n(c.points).toFixed(1)}</b></td>
          <td class="fine">${(c.top_products ?? []).map(esc).join(" / ")}${c.products > 3 ? ` ほか${c.products - 3}商品` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">${label(month)}に寄稿記事から生まれたクリックはまだありません。<a href="#/community">記事を書いて商品を推してみませんか?</a></div>`}
    </section>

    <p class="fine league-note">オッズリーグは、商品と記事の人気を楽しく見るためのランキングです。賭けや予想の対象ではありません。順位は「楽天で見る」のクリック数で決まり、選定スコア(掲載の基準)とは別のものです。</p>
  </div>`;
  return `オッズリーグ ${label(month)}`;
}
