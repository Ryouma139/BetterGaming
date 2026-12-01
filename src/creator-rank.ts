/* 寄稿者の影響力ランキングの表示(トップの「ランキング」と「集まる」で共通) */
import { CREATOR_RANK_DAYS, site } from "./site";
import { esc } from "./util";

/** 1人あたりに出す「押し上げた商品」の数 */
const BOOSTED_SHOWN = 3;

export function creatorRankingHtml(): string {
  const list = site.creatorRanking;
  if (!list.length) {
    return `<div class="empty">直近${CREATOR_RANK_DAYS}日に、寄稿記事から生まれたクリックはまだありません。
      <a href="#/community">記事を書いて商品を推してみませんか?</a></div>`;
  }
  const rankOf = new Map(site.products.filter(p => p.rank != null).map(p => [p.id, p.rank!]));
  return `<ol class="crank">${list.map(c => `
    <li class="crank-row">
      <div class="rank-no">${c.rank}</div>
      <div class="crank-main">
        <h3>${esc(c.name)}</h3>
        <p class="fine">公開中の記事 ${c.articles}本 ・ 記事内のクリック ${c.direct}回 / 記事を読んだあとのクリック ${c.assisted}回</p>
        <ul class="boosted">${c.boosted.slice(0, BOOSTED_SHOWN).map(b => `
          <li><span class="boosted-name">${esc(b.name)}</span>
            <span class="boosted-share" title="この商品のクリック全体に占める割合">クリックの${b.share}%に寄与</span>
            ${rankOf.has(b.code) ? `<span class="rank-tag">商品ランキング${rankOf.get(b.code)}位</span>` : ""}</li>`).join("")}
          ${c.boosted.length > BOOSTED_SHOWN ? `<li class="fine">ほか${c.boosted.length - BOOSTED_SHOWN}商品</li>` : ""}
        </ul>
      </div>
      <div class="crank-pts"><b>${c.points.toFixed(1)}</b><small>pt</small></div>
    </li>`).join("")}</ol>`;
}

export const creatorRankingNote = (): string =>
  `直近${CREATOR_RANK_DAYS}日に、寄稿記事から生まれた「楽天で見る」のクリックで集計しています。記事の中で押されると1ポイント、記事を読んだあと30分以内に別のページで押されると0.5ポイント。本人のクリックは数えません。`;
