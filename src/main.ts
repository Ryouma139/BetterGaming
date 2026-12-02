// 公開先のサーバーが /admin をサイト本体で返した場合も、管理画面へ移す
if (location.pathname === "/admin") location.replace("/admin/" + location.hash);

import "./style.css";
import { initCommunity, isAppRoute, renderApp } from "./community";
import { creatorRankingHtml, creatorRankingNote } from "./creator-rank";
import { renderLeague } from "./league";
import { isLegalRoute, renderLegal } from "./legal";
import { COLLECTIONS, GATE_COLORS } from "./data";
import { fetchArticleBySlug, recordClick, type Attribution, type Placement } from "./db";
import { icon } from "./icons";
import { SCORE_ISSUES } from "./scoring";
import { loadSite, maxScore, site } from "./site";
import { TERMS } from "./terms";
import { type Article, type CollectionKey, type Genre, type Product, type SortKey, type State } from "./types";
import { $, articleCard, esc, formatDate, isNew, prefersReducedMotion, yen } from "./util";

/* ---------- helpers ---------- */
const stars = (r: number): string => {
  const n = Math.round(r);
  return "★".repeat(n) + "☆".repeat(5 - n);
};
/** "2026-12-01T…" → "12/1" */
const shortDate = (iso: string): string => {
  const m = iso.match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${Number(m[1])}/${Number(m[2])}` : "";
};
/** data-code はクリック計測に使う */
const linkAttrs = (p: Product): string => `href="${esc(p.url)}" target="_blank" rel="sponsored noopener" data-code="${esc(p.id)}"`;

const collOf = (key: CollectionKey) => {
  const c = COLLECTIONS.find(c => c.key === key);
  if (!c) throw new Error(`未定義のコレクション: ${key}`);
  return c;
};

const SORTERS: Record<SortKey, (a: Product, b: Product) => number> = {
  score: (a, b) => b.score - a.score,
  "price-asc": (a, b) => a.price - b.price,
  "price-desc": (a, b) => b.price - a.price,
  rating: (a, b) => b.rating - a.rating,
};

/* ---------- state ---------- */
const state: State = { genre: "all", coll: null, sort: "score" };

/* ---------- render ---------- */
function renderRacecard(): void {
  const top = [...site.products].sort(SORTERS.score).slice(0, 5);
  $("racecard").innerHTML = top.map((p, i) => {
    const [bg, fg] = GATE_COLORS[i] ?? ["#ffffff", "#111"];
    return `<li><span class="gate" style="background:${bg};color:${fg};border:1px solid #c5cdbf">${i + 1}</span>
      <span class="nm">${esc(p.name)}<small>${collOf(p.coll).jp} ・ ${yen(p.price)}</small></span>
      <span class="pts">${p.score}</span></li>`;
  }).join("");
}

function renderGenreChips(): void {
  const options: (Genre | "all")[] = ["all", ...site.genres];
  const host = $("genre-chips");
  host.querySelectorAll(".chip").forEach(b => b.remove());
  host.insertAdjacentHTML("beforeend", options.map(g =>
    `<button class="chip" data-genre="${esc(g)}" aria-pressed="${state.genre === g}">${g === "all" ? "すべて" : esc(g)}</button>`
  ).join(""));
}

function syncGenreChips(): void {
  document.querySelectorAll<HTMLButtonElement>(".chip").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.genre === state.genre)));
}

function renderCollections(): void {
  $("collections-list").innerHTML = COLLECTIONS.map(c => {
    const n = site.products.filter(p => p.coll === c.key).length;
    return `<button class="coll" data-coll="${c.key}" aria-pressed="${state.coll === c.key}">
      <span class="art">${icon(c.key)}</span>
      <span class="txt"><b>${c.en.replace(" & ", "<br>&amp; ")}</b><small>${c.jp} ・ ${n}点</small></span></button>`;
  }).join("");
}

function filtered(): Product[] {
  return site.products
    .filter(p => (state.genre === "all" || p.genres.includes(state.genre)) && (!state.coll || p.coll === state.coll))
    .sort(SORTERS[state.sort]);
}

function renderGrid(): void {
  const list = filtered();
  const parts: string[] = [];
  if (state.genre !== "all") parts.push(state.genre);
  if (state.coll) parts.push(collOf(state.coll).jp);
  $("count").textContent = (parts.length ? parts.join(" × ") + " : " : "") + list.length + "件";

  $("grid").innerHTML = list.length
    ? list.map(p => productCard(p)).join("")
    : `<div class="empty">この組み合わせのアイテムはまだありません。ジャンルかコレクションを変えてみてください。</div>`;
}

/** 画像 URL があれば <img>、なければカテゴリアイコン。読み込み失敗時は onImageError でアイコンに戻す */
const isImageUrl = (u: string | undefined): u is string => !!u && /^https:\/\//.test(u);
function thumbArt(p: Product): string {
  return isImageUrl(p.image)
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" decoding="async" data-coll="${p.coll}">`
    : icon(p.coll);
}

function onImageError(e: Event): void {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.coll) return;
  const holder = img.parentElement;
  holder?.classList.remove("has-img");
  img.outerHTML = icon(img.dataset.coll as CollectionKey);
}

/** 寄稿者による推薦(スコアとは別。表示だけ)。thisArticle を渡すと、その記事での推しコメントを先頭に出す */
function endorsementBlock(p: Product, thisArticle?: { slug: string; comment?: string }): string {
  const list = p.endorsements ?? [];
  const own = thisArticle?.comment ? `<p class="own-pick">この記事の推しコメント:「${esc(thisArticle.comment)}」</p>` : "";
  if (!list.length) return own;
  const people = [...new Set(list.map(e => e.author))];
  const quote = list.find(e => e.comment && e.articleSlug !== thisArticle?.slug);
  return `${own}
    <details class="endorse">
      <summary><span class="endorse-star">★</span> ${people.length}人が推薦<span class="endorse-names">${esc(people.slice(0, 2).join("・"))}${people.length > 2 ? " ほか" : ""}</span></summary>
      ${quote ? `<p class="endorse-quote">「${esc(quote.comment)}」<span>— ${esc(quote.author)}</span></p>` : ""}
      <ul>${list.map(e => `<li><a href="#/article/${esc(e.articleSlug)}">${esc(e.articleTitle)}</a><span class="fine">${esc(e.author)} ・ ${formatDate(e.date)}</span>${e.comment ? `<span class="endorse-c">「${esc(e.comment)}」</span>` : ""}</li>`).join("")}</ul>
    </details>`;
}

function productCard(p: Product, thisArticle?: { slug: string; comment?: string }): string {
  return `
    <article class="card">
      <div class="thumb${isImageUrl(p.image) ? " has-img" : ""}">
        <span class="tag-pr">PR</span>
        <span class="score"><b>${p.score}</b><small>SCORE</small></span>
        ${thumbArt(p)}
      </div>
      <div class="body">
        <div class="meta"><span>${collOf(p.coll).en}</span><span>${p.genres.join("・")}</span></div>
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.desc)}</p>
        <div class="stars">${stars(p.rating)} <span>${p.rating.toFixed(1)}(${p.reviews.toLocaleString("ja-JP")}件)</span></div>
        ${endorsementBlock(p, thisArticle)}
        <details class="breakdown">
          <summary>スコア内訳 <b>${p.score}</b>/${maxScore()}</summary>
          <ul>${site.criteria.map(c => {
            const v = p.scores[c.key];
            return `<li><a href="#/criteria/${c.key}">${esc(c.label)}</a><span class="track"><span class="fill" style="width:${(v / c.max) * 100}%"></span></span><span class="n">${v}<small>/${c.max}</small></span><span class="why">${esc(p.reasons[c.key])}</span></li>`;
          }).join("")}</ul>
          <a class="rubric-link" href="#/criteria">選定基準と採点の方法を見る →</a>
        </details>
        <div class="foot">
          <span class="price">${yen(p.price)}<small>税込・参考${p.checkedAt ? `<br>${shortDate(p.checkedAt)}時点` : ""}</small></span>
          <a class="room-btn" ${linkAttrs(p)}>楽天で見る</a>
        </div>
      </div>
    </article>`;
}

function renderRanking(): void {
  const ranked = site.products.filter((p): p is Product & { rank: number } => p.rank != null)
    .sort((a, b) => a.rank - b.rank);
  $("ranking-list").innerHTML = ranked.map(p => `
    <div class="rank-row">
      <div class="rank-no">${p.rank}</div>
      <div class="mini${isImageUrl(p.image) ? " has-img" : ""}">${thumbArt(p)}</div>
      <div><h3>${esc(p.name)}</h3><p>${yen(p.price)} ・ ${stars(p.rating)} ${p.rating.toFixed(1)} ・ スコア ${p.score}</p></div>
      <a class="room-btn" ${linkAttrs(p)}>楽天で見る</a>
    </div>`).join("") || `<div class="empty">ランキングを集計中です。</div>`;
  $("ranking-note").textContent = site.rankingBasis === "clicks"
    ? "先月の「楽天で見る」のクリック数をもとに、毎月更新します。"
    : "クリック数が集まるまでは、編集部のおすすめ順で表示しています。毎月、前月のクリック数をもとに更新します。";
}

/** 日本語は約500字/分で計算 */
const readMinutes = (a: Article): number => {
  const chars = [a.lead, ...a.sections.flatMap(s => [s.heading, ...s.body, ...(s.points ?? []), s.tip ?? ""])].join("").length;
  return Math.max(1, Math.round(chars / 500));
};

function renderCreatorRanking(): void {
  $("creator-ranking").innerHTML = creatorRankingHtml();
  $("creator-ranking-note").textContent = creatorRankingNote();
}

/** トップの「読みもの」に並べる数(運営・寄稿を合わせて新しい順) */
const GUIDE_LIMIT = 8;

function renderArticles(): void {
  $("articles").innerHTML = site.articles.slice(0, GUIDE_LIMIT).map(articleCard).join("");
}

function renderArticleView(a: Article): void {
  const related = a.related
    .map(id => site.products.find(p => p.id === id))
    .filter((p): p is Product => p != null);
  const others = site.articles.filter(o => o.slug !== a.slug);
  const isCommunity = a.author != null;
  const isPreview = a.status != null && a.status !== "published";

  $("article-view").innerHTML = `
    ${isPreview ? `<div class="preview-bar">プレビュー表示です(まだ公開されていません)</div>` : ""}
    <div class="post-head">
      <div class="wrap post-narrow">
        <nav class="crumbs" aria-label="パンくず"><a href="#top">ホーム</a><span aria-hidden="true">/</span>${isCommunity ? `<a href="#/community">集まる</a>` : `<a href="#guide">読みもの</a>`}</nav>
        <span class="kind">${esc(a.kind)}${isCommunity ? " ・ 寄稿" : ""}</span>
        <h1>${esc(a.title)}${isNew(a.date) && !isPreview ? ` <span class="badge-new">NEW</span>` : ""}</h1>
        <div class="post-meta">${isCommunity ? `<span class="author">${esc(a.author)}</span>` : ""}<time datetime="${esc(a.date)}">${formatDate(a.date)}</time><span>約${readMinutes(a)}分で読めます</span><span class="pr-mini">PR</span></div>
      </div>
    </div>
    <div class="wrap post-narrow post-body">
      <p class="post-lead">${esc(a.lead)}</p>
      <nav class="toc" aria-label="目次">
        <b>目次</b>
        <ol>${a.sections.map((s, i) => `<li><a href="#/article/${esc(a.slug)}/s${i + 1}">${esc(s.heading)}</a></li>`).join("")}</ol>
      </nav>
      ${a.sections.map((s, i) => `
        <section class="post-sec" id="s${i + 1}">
          <h2><span class="no">${String(i + 1).padStart(2, "0")}</span>${esc(s.heading)}</h2>
          ${s.body.map(t => `<p>${esc(t)}</p>`).join("")}
          ${s.points ? `<ul class="points">${s.points.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
          ${s.tip ? `<div class="tip"><b>POINT</b><p>${esc(s.tip)}</p></div>` : ""}
        </section>`).join("")}
    </div>
    ${related.length ? `
    <section class="wrap post-related">
      <div class="sec-head">
        <div><div class="en">Items in this article</div><h2>この記事で紹介したアイテム</h2></div>
        ${a.jump ? `<a class="btn btn-outline" href="#items" data-jump="${a.jump}">${esc(collOf(a.jump).jp)}をすべて見る →</a>` : ""}
      </div>
      <div class="grid">${related.map(p => productCard(p, { slug: a.slug, comment: a.relatedComments?.[p.id] })).join("")}</div>
    </section>` : ""}
    <section class="wrap post-more">
      <div class="sec-head"><div><div class="en">More Guides</div><h2>ほかの読みもの</h2></div></div>
      <div class="articles articles-3">${others.slice(0, 3).map(articleCard).join("")}</div>
    </section>`;
}

/* ---------- router ----------
   #/article/<slug>[/<section>]  記事ページ(data.ts の記事、なければ DB の寄稿記事)
   #/community… #/terms/…        集まる(community.ts)
   #/criteria[/<項目>]            選定基準(項目を指定するとその計算方法へ移動)
   #/follow                      フォロー(楽天ROOM・SNS)
   #/league[/YYYY-MM]            オッズリーグ(月ごとのランキング)
   #/about #/privacy #/contact   運営者情報・プライバシーポリシー・お問い合わせ(legal.ts)
   それ以外                       トップ                                              */
const SITE_TITLE = document.title;
type View = "home" | "article" | "app" | "criteria" | "follow" | "league";
const VIEW_IDS: Record<View, string> = {
  home: "home", article: "article-view", app: "app-view", criteria: "criteria-view", follow: "follow-view", league: "league-view",
};
/** 以前のアンカー(トップ内のセクション)→ 独立したページ */
const MOVED: Record<string, string> = { "#criteria": "#/criteria", "#follow": "#/follow" };
let routeSeq = 0;

function show(view: View): View {
  const views = Object.keys(VIEW_IDS) as View[];
  const before = views.find(v => !$(VIEW_IDS[v]).hidden) ?? "home";
  for (const v of views) $(VIEW_IDS[v]).hidden = v !== view;
  return before;
}

async function route(): Promise<void> {
  const seq = ++routeSeq;
  const hash = location.hash;

  if (MOVED[hash]) { location.replace(MOVED[hash]); return; }

  // オッズリーグ(月ごとのランキング)
  const lg = hash.match(/^#\/league(?:\/(\d{4}-\d{2}))?$/);
  if (lg) {
    show("league");
    window.scrollTo(0, 0);
    const title = await renderLeague($("league-view"), lg[1]);
    if (seq === routeSeq) document.title = `${title} | ${SITE_TITLE}`;
    return;
  }

  // 選定基準・フォロー(静的なページ)
  const page = hash.match(/^#\/(criteria|follow)(?:\/([\w-]+))?$/);
  if (page) {
    const view = page[1] as "criteria" | "follow";
    show(view);
    document.title = `${view === "criteria" ? "商品の選定基準" : "フォロー"} | ${SITE_TITLE}`;
    const target = page[2] ? document.getElementById(`crit-${page[2]}`) : null;
    document.querySelectorAll(".rubric-item.is-target").forEach(el => el.classList.remove("is-target"));
    if (target) {
      target.classList.add("is-target");
      target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    } else window.scrollTo(0, 0);
    return;
  }

  // 運営者情報・プライバシーポリシー・お問い合わせ
  if (isLegalRoute(hash)) {
    show("app");
    window.scrollTo(0, 0);
    document.title = `${renderLegal(hash, $("app-view"))} | ${SITE_TITLE}`;
    return;
  }

  if (isAppRoute(hash)) {
    const el = $("app-view");
    show("app");
    window.scrollTo(0, 0);
    const title = await renderApp(hash, el);
    if (seq === routeSeq) document.title = `${title} | ${SITE_TITLE}`;
    return;
  }

  const m = hash.match(/^#\/article\/([\w-]+)(?:\/([\w-]+))?$/);
  if (m) {
    const view = $("article-view");
    const slug = m[1]!;
    if (view.dataset.slug !== slug) {
      const article = site.articles.find(a => a.slug === slug) ?? (await fetchArticleBySlug(slug));
      if (seq !== routeSeq) return; // 読み込み中に別のページへ移った
      if (!article) {
        view.innerHTML = `<div class="wrap app-body"><div class="empty">記事が見つかりませんでした。<a href="#guide">読みもの一覧へ</a></div></div>`;
        delete view.dataset.slug;
        document.title = `記事が見つかりません | ${SITE_TITLE}`;
        show("article");
        return;
      }
      renderArticleView(article);
      view.dataset.slug = slug;
      document.title = `${article.title} | ${SITE_TITLE}`;
      if (article.author != null && article.status === "published") rememberArticle(slug);
    }
    show("article");
    const target = m[2] ? document.getElementById(m[2]) : null;
    if (target) target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    else window.scrollTo(0, 0);
    return;
  }

  const before = show("home");
  delete $("article-view").dataset.slug;
  document.title = SITE_TITLE;
  // トップに戻ったときは、非表示中に失敗したアンカーへのスクロールをやり直す
  if (before !== "home") {
    const id = hash.slice(1);
    const target = id && id !== "top" ? document.getElementById(id) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }
}

/* ---------- クリック計測(寄稿者への収益分配用) ----------
   記事ページ内のクリック → direct
   寄稿記事を読んでから一定時間内の、別ページでのクリック → assisted
   閲覧者を特定する情報は送らない。最後に読んだ寄稿記事だけをこのタブに一時保存する */
const LAST_ARTICLE_KEY = "bg:last-article";

function rememberArticle(slug: string): void {
  sessionStorage.setItem(LAST_ARTICLE_KEY, JSON.stringify({ slug, at: Date.now() }));
}

function recentArticle(): string | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_ARTICLE_KEY) ?? "null") as { slug: string; at: number } | null;
    return v && Date.now() - v.at <= TERMS.assistedWindowMin * 60_000 ? v.slug : null;
  } catch {
    return null;
  }
}

function onAffiliateClick(e: Event): void {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a.room-btn[data-code]");
  if (!a) return;
  const inArticle = a.closest("#article-view");
  const placement: Placement = inArticle ? "article" : a.closest("#ranking-list") ? "ranking" : "card";
  let slug: string | null = null;
  let attribution: Attribution = "none";
  if (inArticle) {
    slug = $("article-view").dataset.slug ?? null;
    attribution = "direct";
  } else {
    slug = recentArticle();
    if (slug) attribution = "assisted";
  }
  // 運営の記事でも記録はする(分配の対象外かどうかは DB が判定する)
  recordClick(a.dataset.code!, placement, slug, attribution);
}

function renderBars(): void {
  const max = Math.max(...site.criteria.map(c => c.max));
  $("bars").innerHTML = site.criteria.map(c => `
    <div class="bar"><span>${esc(c.label)}</span><span class="track"><span class="fill" style="display:block;width:${(c.max / max) * 100}%"></span></span><span class="n">${c.max}点</span></div>`).join("")
    + `<div class="total"><span>満点 ${maxScore()}点 のうち</span><span><b>${site.passScore}点以上</b> で掲載</span></div>`;

  $("rubric").innerHTML = site.criteria.map((c, i) => `
    <section class="rubric-item" id="crit-${c.key}">
      <div class="rubric-head"><span class="no">${String(i + 1).padStart(2, "0")}</span><h4>${esc(c.label)}</h4><span class="max">${c.max}<small>点</small></span></div>
      <p>${esc(c.desc)}</p>
      <dl>${c.rubric.map(r => `<div><dt>${r.min}〜${r.max}点</dt><dd>${esc(r.text)}</dd></div>`).join("")}</dl>
    </section>`).join("");
}

function renderSns(): void {
  $("sns").innerHTML = site.sns.map(s =>
    `<a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b><span class="handle">${esc(s.handle)}</span><small>${esc(s.note)}</small></a>`
  ).join("");
}

function sync(): void {
  syncGenreChips();
  renderCollections();
  renderGrid();
}

/* ---------- events ---------- */
function bindEvents(): void {
  $("genre-chips").addEventListener("click", e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".chip");
    if (!btn?.dataset.genre) return;
    state.genre = btn.dataset.genre as State["genre"];
    sync();
  });

  $("collections-list").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".coll");
    if (!b) return;
    const key = b.dataset.coll as CollectionKey;
    state.coll = state.coll === key ? null : key;
    sync();
    $("items").scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  });

  // 記事ページの「◯◯をすべて見る」: コレクションで絞り込んでから一覧へ
  document.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("[data-jump]");
    if (!a) return;
    state.coll = a.dataset.jump as CollectionKey;
    sync();
  });

  window.addEventListener("hashchange", () => void route());
  document.addEventListener("click", onAffiliateClick);
  // error はバブリングしないのでキャプチャで拾う
  document.addEventListener("error", onImageError, true);

  $<HTMLSelectElement>("sort").addEventListener("change", e => {
    state.sort = (e.target as HTMLSelectElement).value as SortKey;
    renderGrid();
  });
}

/* ---------- init ---------- */
function renderAll(): void {
  renderGenreChips();
  renderRacecard();
  renderCollections();
  renderGrid();
  renderRanking();
  renderCreatorRanking();
  renderArticles();
  renderBars();
  renderSns();
}

async function init(): Promise<void> {
  bindEvents();
  initCommunity(() => { delete $("article-view").dataset.slug; void route(); });
  // DB から読む間は、一覧に「読み込み中」を出す(DB につながらなければ data.ts の内容で表示)
  $("grid").innerHTML = `<div class="empty">読み込み中…</div>`;
  await loadSite();
  if (site.source === "static" && SCORE_ISSUES.length) {
    const errors = SCORE_ISSUES.filter(i => i.kind === "error").length;
    console[errors ? "warn" : "info"](`[スコア] エラー ${errors}件 / 基準未満で非掲載 ${SCORE_ISSUES.length - errors}件`);
  }
  renderAll();
  await route();
}

void init();
