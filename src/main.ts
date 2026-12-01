import "./style.css";
import { ARTICLES, COLLECTIONS, CRITERIA, GATE_COLORS, PASS_SCORE, SNS } from "./data";
import { icon } from "./icons";
import { MAX_SCORE, PRODUCTS, SCORE_ISSUES } from "./scoring";
import { GENRES, type Article, type CollectionKey, type Genre, type Product, type SortKey, type State } from "./types";

/* ---------- helpers ---------- */
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} が見つかりません`);
  return el as T;
};

const yen = (n: number): string => "¥" + n.toLocaleString("ja-JP");
const stars = (r: number): string => {
  const n = Math.round(r);
  return "★".repeat(n) + "☆".repeat(5 - n);
};
const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, c => ESC[c] ?? c);
const linkAttrs = (p: Product): string => `href="${esc(p.url)}" target="_blank" rel="sponsored noopener"`;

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

const prefersReducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- state ---------- */
const state: State = { genre: "all", coll: null, sort: "score" };

/* ---------- render ---------- */
function renderRacecard(): void {
  const top = [...PRODUCTS].sort(SORTERS.score).slice(0, 5);
  $("racecard").innerHTML = top.map((p, i) => {
    const [bg, fg] = GATE_COLORS[i] ?? ["#ffffff", "#111"];
    return `<li><span class="gate" style="background:${bg};color:${fg};border:1px solid #c5cdbf">${i + 1}</span>
      <span class="nm">${esc(p.name)}<small>${collOf(p.coll).jp} ・ ${yen(p.price)}</small></span>
      <span class="pts">${p.score}</span></li>`;
  }).join("");
}

function renderGenreChips(): void {
  const options: (Genre | "all")[] = ["all", ...GENRES];
  const host = $("genre-chips");
  host.insertAdjacentHTML("beforeend", options.map(g =>
    `<button class="chip" data-genre="${g}" aria-pressed="${state.genre === g}">${g === "all" ? "すべて" : g}</button>`
  ).join(""));
}

function syncGenreChips(): void {
  document.querySelectorAll<HTMLButtonElement>(".chip").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.genre === state.genre)));
}

function renderCollections(): void {
  $("collections-list").innerHTML = COLLECTIONS.map(c => {
    const n = PRODUCTS.filter(p => p.coll === c.key).length;
    return `<button class="coll" data-coll="${c.key}" aria-pressed="${state.coll === c.key}">
      <span class="art">${icon(c.key)}</span>
      <span class="txt"><b>${c.en.replace(" & ", "<br>&amp; ")}</b><small>${c.jp} ・ ${n}点</small></span></button>`;
  }).join("");
}

function filtered(): Product[] {
  return PRODUCTS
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
    ? list.map(productCard).join("")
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

function productCard(p: Product): string {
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
        <details class="breakdown">
          <summary>スコア内訳 <b>${p.score}</b>/${MAX_SCORE}</summary>
          <ul>${CRITERIA.map(c => {
            const v = p.scores[c.key];
            return `<li><a href="#crit-${c.key}">${esc(c.label)}</a><span class="track"><span class="fill" style="width:${(v / c.max) * 100}%"></span></span><span class="n">${v}<small>/${c.max}</small></span><span class="why">${esc(p.reasons[c.key])}</span></li>`;
          }).join("")}</ul>
          <a class="rubric-link" href="#criteria">採点基準を見る →</a>
        </details>
        <div class="foot">
          <span class="price">${yen(p.price)}<small>税込・参考</small></span>
          <a class="room-btn" ${linkAttrs(p)}>楽天で見る</a>
        </div>
      </div>
    </article>`;
}

function renderRanking(): void {
  const ranked = PRODUCTS.filter((p): p is Product & { rank: number } => p.rank != null)
    .sort((a, b) => a.rank - b.rank);
  $("ranking-list").innerHTML = ranked.map(p => `
    <div class="rank-row">
      <div class="rank-no">${p.rank}</div>
      <div class="mini${isImageUrl(p.image) ? " has-img" : ""}">${thumbArt(p)}</div>
      <div><h3>${esc(p.name)}</h3><p>${yen(p.price)} ・ ${stars(p.rating)} ${p.rating.toFixed(1)} ・ スコア ${p.score}</p></div>
      <a class="room-btn" ${linkAttrs(p)}>楽天で見る</a>
    </div>`).join("");
}

const articleHref = (a: Article): string => `#/article/${a.slug}`;
const formatDate = (iso: string): string => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y: string, m: string, d: string) => `${y}年${Number(m)}月${Number(d)}日`);
/** 日本語は約500字/分で計算 */
const readMinutes = (a: Article): number => {
  const chars = [a.lead, ...a.sections.flatMap(s => [s.heading, ...s.body, ...(s.points ?? []), s.tip ?? ""])].join("").length;
  return Math.max(1, Math.round(chars / 500));
};

function renderArticles(): void {
  $("articles").innerHTML = ARTICLES.map(a => `
    <article class="article">
      <span class="kind">${esc(a.kind)}</span>
      <h3>${esc(a.title)}</h3>
      <p>${esc(a.summary)}</p>
      <a class="more" href="${articleHref(a)}">記事を読む →</a>
    </article>`).join("");
}

function renderArticleView(a: Article): void {
  const related = a.related
    .map(id => PRODUCTS.find(p => p.id === id))
    .filter((p): p is Product => p != null);
  const others = ARTICLES.filter(o => o.slug !== a.slug);

  $("article-view").innerHTML = `
    <div class="post-head">
      <div class="wrap post-narrow">
        <nav class="crumbs" aria-label="パンくず"><a href="#top">ホーム</a><span aria-hidden="true">/</span><a href="#guide">読みもの</a></nav>
        <span class="kind">${esc(a.kind)}</span>
        <h1>${esc(a.title)}</h1>
        <div class="post-meta"><time datetime="${a.date}">${formatDate(a.date)}</time><span>約${readMinutes(a)}分で読めます</span><span class="pr-mini">PR</span></div>
      </div>
    </div>
    <div class="wrap post-narrow post-body">
      <p class="post-lead">${esc(a.lead)}</p>
      <nav class="toc" aria-label="目次">
        <b>目次</b>
        <ol>${a.sections.map((s, i) => `<li><a href="#/article/${a.slug}/s${i + 1}">${esc(s.heading)}</a></li>`).join("")}</ol>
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
      <div class="grid">${related.map(productCard).join("")}</div>
    </section>` : ""}
    <section class="wrap post-more">
      <div class="sec-head"><div><div class="en">More Guides</div><h2>ほかの読みもの</h2></div></div>
      <div class="articles articles-3">${others.map(o => `
        <article class="article">
          <span class="kind">${esc(o.kind)}</span>
          <h3>${esc(o.title)}</h3>
          <p>${esc(o.summary)}</p>
          <a class="more" href="${articleHref(o)}">記事を読む →</a>
        </article>`).join("")}</div>
    </section>`;
}

/* ---------- router: #/article/<slug>[/<section>] は記事ページ、それ以外はトップ ---------- */
const SITE_TITLE = document.title;

function route(): void {
  const m = location.hash.match(/^#\/article\/([\w-]+)(?:\/([\w-]+))?$/);
  const article = m ? ARTICLES.find(a => a.slug === m[1]) : undefined;
  const home = $("home");
  const view = $("article-view");

  if (article) {
    const sectionId = m?.[2];
    if (view.dataset.slug !== article.slug) {
      renderArticleView(article);
      view.dataset.slug = article.slug;
      document.title = `${article.title} | ${SITE_TITLE}`;
    }
    home.hidden = true;
    view.hidden = false;
    const target = sectionId ? document.getElementById(sectionId) : null;
    if (target) target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    else window.scrollTo(0, 0);
    return;
  }

  const wasArticle = !view.hidden;
  view.hidden = true;
  home.hidden = false;
  delete view.dataset.slug;
  document.title = SITE_TITLE;
  // トップに戻ったときは、非表示中に失敗したアンカーへのスクロールをやり直す
  if (wasArticle) {
    const id = location.hash.slice(1);
    const target = id && id !== "top" ? document.getElementById(id) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }
}

function renderBars(): void {
  const max = Math.max(...CRITERIA.map(c => c.max));
  $("bars").innerHTML = CRITERIA.map(c => `
    <div class="bar"><span>${esc(c.label)}</span><span class="track"><span class="fill" style="display:block;width:${(c.max / max) * 100}%"></span></span><span class="n">${c.max}点</span></div>`).join("")
    + `<div class="total"><span>満点 ${MAX_SCORE}点 のうち</span><span><b>${PASS_SCORE}点以上</b> で掲載</span></div>`;

  $("rubric").innerHTML = CRITERIA.map((c, i) => `
    <section class="rubric-item" id="crit-${c.key}">
      <div class="rubric-head"><span class="no">${String(i + 1).padStart(2, "0")}</span><h4>${esc(c.label)}</h4><span class="max">${c.max}<small>点</small></span></div>
      <p>${esc(c.desc)}</p>
      <dl>${c.rubric.map(r => `<div><dt>${r.min}〜${r.max}点</dt><dd>${esc(r.text)}</dd></div>`).join("")}</dl>
    </section>`).join("");
}

function renderSns(): void {
  $("sns").innerHTML = SNS.map(s =>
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

  window.addEventListener("hashchange", route);
  // error はバブリングしないのでキャプチャで拾う
  document.addEventListener("error", onImageError, true);

  $<HTMLSelectElement>("sort").addEventListener("change", e => {
    state.sort = (e.target as HTMLSelectElement).value as SortKey;
    renderGrid();
  });
}

/* ---------- init ---------- */
if (SCORE_ISSUES.length) {
  const errors = SCORE_ISSUES.filter(i => i.kind === "error").length;
  console[errors ? "warn" : "info"](`[スコア] エラー ${errors}件 / 基準未満で非掲載 ${SCORE_ISSUES.length - errors}件`);
  console.table(SCORE_ISSUES);
}

renderGenreChips();
renderRacecard();
renderCollections();
renderGrid();
renderRanking();
renderArticles();
renderBars();
renderSns();
bindEvents();
route();
