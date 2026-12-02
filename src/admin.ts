/* ============================================================
   管理画面(/admin/)
     #/articles                      記事の一覧(運営・寄稿)。?status= / ?type= / ?q= で絞り込み
     #/articles/new                  運営の記事を新しく書く
     #/articles/<id>                 記事の編集・削除・承認・差し戻し
     #/products                      商品の一覧(候補・80点未満も含む全商品)と、採用・不採用・公開の切り替え
     #/products/<code>               商品の詳細: 推薦している記事・どの記事から何回クリックされたか・推薦の履歴
     #/creators                      寄稿者ごとの記事数・推した商品・クリック・分配額
   - 管理者でログインしたときだけ使える。管理者でないアカウントはその場でログアウトさせる
   - 実際の権限は DB の RLS(admin_all ポリシー = is_admin())で守られている。
     画面の判定は案内のためで、画面を通さずに DB を操作されても管理者以外は何もできない
   ============================================================ */
import "./style.css";
import { ARTICLE_SELECT, STATUS_LABEL, db, toArticle, type ArticleStatus, type DbArticle } from "./db";
import {
  MAX_PRODUCTS, bindProductLimit, bindSections, kindOptions, newSlug, productPickerHtml,
  readPicks, readSections, replaceArticleProducts, sectionsHtml, type PickProduct,
} from "./editor";
import { mountOtpLogin } from "./login";
import { errorMessage, notice, statusBadge } from "./ui";
import { COLLECTIONS, CRITERIA } from "./data";
import { icon } from "./icons";
import type { CollectionKey } from "./types";
import { $, esc, formatDate, yen } from "./util";

const SITE = "/";
const STATUSES = Object.keys(STATUS_LABEL) as ArticleStatus[];

interface Admin {
  id: string;
  email: string;
}

const page = (title: string, body: string, lead = "") => `
  <div class="app-head adm-head"><div class="wrap"><div class="en">Admin</div><h1>${esc(title)}</h1>${lead ? `<p>${esc(lead)}</p>` : ""}</div></div>
  <div class="wrap app-body">${body}</div>`;

/* ---------- ログインと管理者の確認 ---------- */
async function currentAdmin(): Promise<Admin | "not-admin" | null> {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  const u = data.session?.user;
  if (!u) return null;
  const { data: ok, error } = await db.rpc("is_admin");
  if (error || ok !== true) return "not-admin";
  return { id: u.id, email: u.email ?? "" };
}

function renderLogin(message = ""): void {
  $("adm-nav").hidden = true;
  $("adm-user").innerHTML = `<a class="adm-link" href="${SITE}">サイトを見る</a>`;
  $("adm-main").innerHTML = page("管理者ログイン", `
    <div class="app-narrow">
      ${message}
      <div id="login-box"></div>
      <p class="fine">管理者として登録されたアカウントだけがログインできます。</p>
    </div>`, "メールアドレスに届く確認コードでログインします。");
  mountOtpLogin($("login-box"), () => void boot());
}

async function boot(): Promise<void> {
  if (!db) {
    $("adm-main").innerHTML = page("管理画面", notice("データベース(Neon)の接続設定(.env の VITE_NEON_DATABASE_URL)がありません。", "warn"));
    return;
  }
  const admin = await currentAdmin();
  if (admin === null) return renderLogin();
  if (admin === "not-admin") {
    // 管理者でないアカウントでは管理画面に入れない(セッションも終了させる)
    await db.auth.signOut();
    return renderLogin(notice("このアカウントには管理者の権限がありません。管理者のアカウントでログインしてください。", "warn"));
  }

  $("adm-nav").hidden = false;
  $("adm-user").innerHTML = `
    <span class="adm-email">${esc(admin.email)}</span>
    <a class="adm-link" href="${SITE}" target="_blank" rel="noopener">サイトを見る</a>
    <button class="btn-link adm-link" type="button" id="adm-signout">ログアウト</button>`;
  $("adm-signout").addEventListener("click", async () => {
    await db!.auth.signOut();
    renderLogin(notice("ログアウトしました。", "ok"));
  });
  await route();
}

/* ---------- ルーティング ---------- */
let routeSeq = 0;

async function route(): Promise<void> {
  if ($("adm-nav").hidden) return; // ログイン前
  const seq = ++routeSeq;
  const [path, query = ""] = (location.hash.replace(/^#/, "") || "/articles").split("?");
  const params = new URLSearchParams(query);
  void refreshPendingCount();

  document.querySelectorAll<HTMLAnchorElement>("[data-nav]").forEach(a => {
    const nav = a.dataset.nav;
    const active = path!.startsWith("/products") ? nav === "products"
      : path!.startsWith("/creators") ? nav === "creators"
      : path === "/articles/new" ? nav === "new"
      : path === "/articles" ? (params.get("status") === "pending_review" ? nav === "review" : nav === "articles")
      : false;
    a.classList.toggle("active", active);
  });

  if (path === "/articles") return renderList(params, seq);
  if (path === "/products") return renderProducts(params, seq);
  const pm = path!.match(/^\/products\/([\w-]+)$/);
  if (pm) return renderProductDetail(decodeURIComponent(pm[1]!), seq);
  if (path === "/creators") return renderCreators(seq);
  if (path === "/articles/new") return renderEditor(null, seq);
  const m = path!.match(/^\/articles\/([0-9a-f-]{36})$/);
  if (m) return renderEditor(m[1]!, seq);
  location.hash = "#/articles";
}

async function refreshPendingCount(): Promise<void> {
  const { data } = await db!.from("articles").select("id").eq("status", "pending_review");
  const n = (data ?? []).length;
  $("pending-count").textContent = n ? String(n) : "";
}

/* ---------- 記事の一覧 ---------- */
interface ListRow {
  id: string;
  slug: string;
  title: string;
  kind: string;
  status: ArticleStatus;
  updated_at: string;
  published_at: string | null;
  author_id: string | null;
  profiles: { display_name: string } | null;
}

async function renderList(params: URLSearchParams, seq: number): Promise<void> {
  const status = params.get("status") ?? "";
  const type = params.get("type") ?? "";
  const q = params.get("q") ?? "";
  $("adm-main").innerHTML = page("記事", `<div class="empty">読み込み中…</div>`);

  const { data, error } = await db!.from("articles")
    .select("id, slug, title, kind, status, updated_at, published_at, author_id, profiles!articles_author_id_fkey(display_name)")
    .order("updated_at", { ascending: false });
  if (seq !== routeSeq) return;
  if (error) { $("adm-main").innerHTML = page("記事", notice(esc(error.message), "warn")); return; }

  const all = (data ?? []) as unknown as ListRow[];
  const rows = all.filter(r =>
    (!status || r.status === status) &&
    (!type || (type === "community" ? r.author_id != null : r.author_id == null)) &&
    (!q || r.title.toLowerCase().includes(q.toLowerCase())));
  const countOf = (s: ArticleStatus) => all.filter(r => r.status === s).length;

  $("adm-main").innerHTML = page(status === "pending_review" ? "審査待ち" : "記事", `
    <form class="adm-filters" id="filters">
      <label>状態<select name="status">
        <option value="">すべて(${all.length})</option>
        ${STATUSES.map(s => `<option value="${s}"${s === status ? " selected" : ""}>${STATUS_LABEL[s]}(${countOf(s)})</option>`).join("")}
      </select></label>
      <label>種類<select name="type">
        <option value="">すべて</option>
        <option value="official"${type === "official" ? " selected" : ""}>運営の記事</option>
        <option value="community"${type === "community" ? " selected" : ""}>寄稿</option>
      </select></label>
      <label class="grow">タイトル<input name="q" value="${esc(q)}" placeholder="キーワード"></label>
      <button class="btn btn-outline" type="submit">絞り込む</button>
      <a class="btn btn-gold" href="#/articles/new">新しい記事</a>
    </form>
    ${rows.length ? `<div class="table-wrap"><table class="table adm-table">
      <thead><tr><th>タイトル</th><th>種類</th><th>状態</th><th>更新日</th><th>操作</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td><a class="adm-title" href="#/articles/${esc(r.id)}">${esc(r.title)}</a><div class="fine">${esc(r.kind)} ・ /${esc(r.slug)}</div></td>
        <td>${r.author_id ? `寄稿<div class="fine">${esc(r.profiles?.display_name ?? "")}</div>` : "運営"}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${formatDate(r.updated_at)}</td>
        <td class="row-actions">
          <a href="#/articles/${esc(r.id)}">編集</a>
          <a href="${SITE}#/article/${esc(r.slug)}" target="_blank" rel="noopener">${r.status === "published" ? "表示" : "プレビュー"}</a>
          ${r.status === "pending_review" ? `<button class="btn-link" data-approve="${esc(r.id)}">承認して公開</button><button class="btn-link danger" data-reject="${esc(r.id)}">差し戻す</button>` : ""}
          <button class="btn-link danger" data-delete="${esc(r.id)}" data-title="${esc(r.title)}">削除</button>
        </td></tr>`).join("")}</tbody></table></div>`
    : `<div class="empty">該当する記事はありません。</div>`}
    <div id="list-msg" role="status"></div>`);

  const filters = $<HTMLFormElement>("filters");
  filters.addEventListener("submit", e => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(filters)) if (String(v).trim()) p.set(k, String(v).trim());
    const qs = p.toString();
    location.hash = `#/articles${qs ? "?" + qs : ""}`;
  });
  filters.addEventListener("change", () => filters.requestSubmit());

  $("adm-main").querySelector(".app-body")!.addEventListener("click", async e => {
    const t = e.target as HTMLElement;
    const id = t.dataset.approve ?? t.dataset.reject ?? t.dataset.delete;
    if (!id) return;
    const msg = $("list-msg");
    try {
      if (t.dataset.approve) await approve(id);
      else if (t.dataset.reject) { if (!(await reject(id))) return; }
      else if (!(await removeArticle(id, t.dataset.title ?? ""))) return;
      await route();
    } catch (err) {
      msg.innerHTML = notice(esc(errorMessage(err)), "warn");
    }
  });
}

/* ---------- 審査・削除 ---------- */
async function approve(id: string): Promise<void> {
  const now = new Date().toISOString();
  const { data: cur } = await db!.from("articles").select("published_at").eq("id", id).single();
  const { error } = await db!.from("articles").update({
    status: "published",
    published_at: (cur as { published_at: string | null } | null)?.published_at ?? now,
    reviewed_at: now,
    review_note: null,
  }).eq("id", id);
  if (error) throw error;
}

async function reject(id: string): Promise<boolean> {
  const note = prompt("差し戻しの理由(寄稿者に表示されます)");
  if (!note) return false;
  const { error } = await db!.from("articles").update({ status: "rejected", reviewed_at: new Date().toISOString(), review_note: note }).eq("id", id);
  if (error) throw error;
  return true;
}

async function removeArticle(id: string, title: string): Promise<boolean> {
  if (!confirm(`「${title}」を削除します。\n紹介商品の設定も消えます。元には戻せません。よろしいですか?`)) return false;
  const { error } = await db!.from("articles").delete().eq("id", id);
  if (error) throw error;
  return true;
}

/* ---------- 編集 ---------- */
async function renderEditor(id: string | null, seq: number): Promise<void> {
  $("adm-main").innerHTML = page(id ? "記事の編集" : "新しい記事", `<div class="empty">読み込み中…</div>`);
  const [existing, prods] = await Promise.all([
    id ? db!.from("articles").select(ARTICLE_SELECT).eq("id", id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    db!.from("published_products").select("code, name, total_score").order("total_score", { ascending: false }),
  ]);
  if (seq !== routeSeq) return;
  const row = existing.data as unknown as DbArticle | null;
  if (id && !row) { $("adm-main").innerHTML = page("記事の編集", notice("記事が見つかりませんでした。", "warn")); return; }

  const a = row ? toArticle(row) : null;
  const products: PickProduct[] = ((prods.data ?? []) as { code: string; name: string; total_score: number }[])
    .map(p => ({ code: p.code, name: p.name, score: p.total_score }));
  // 選択済みの商品 → 推しコメント
  const chosen = new Map((a?.related ?? []).map(code => [code, a?.relatedComments?.[code] ?? ""]));
  const isCommunity = row?.author_id != null;
  const status: ArticleStatus = row?.status ?? "draft";

  $("adm-main").innerHTML = page(id ? "記事の編集" : "新しい記事(運営)", `
    <div class="adm-editor">
      <form class="form" id="editor" novalidate>
        <div class="adm-meta">
          <span>${isCommunity ? `寄稿: <b>${esc(row?.profiles?.display_name ?? "")}</b>` : "運営の記事"}</span>
          ${row ? `<span>現在: ${statusBadge(row.status)}</span><span>更新: ${formatDate(row.updated_at)}</span>` : ""}
          ${row?.published_at ? `<span>公開日: ${formatDate(row.published_at)}</span>` : ""}
          ${row ? `<a href="${SITE}#/article/${esc(row.slug)}" target="_blank" rel="noopener">${row.status === "published" ? "サイトで表示" : "プレビュー"}</a>` : ""}
        </div>

        <div class="adm-grid2">
          <label>状態<select name="status">${STATUSES.map(s => `<option value="${s}"${s === status ? " selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select></label>
          <label>種類<select name="kind">${kindOptions(a?.kind)}</select></label>
        </div>
        <label>タイトル(80文字まで)<input name="title" required maxlength="80" value="${esc(a?.title ?? "")}"></label>
        <label>URL の識別子(英小文字・数字・ハイフン)<input name="slug" required pattern="[a-z0-9-]+" value="${esc(row?.slug ?? newSlug("a"))}">
          ${row?.status === "published" ? `<span class="fine">公開中の記事の識別子を変えると、共有されたリンクが切れます。</span>` : ""}</label>
        <label>一覧に出す説明(160文字まで)<input name="summary" required maxlength="160" value="${esc(a?.summary ?? "")}"></label>
        <label>リード文(600文字まで)<textarea name="lead" required maxlength="600" rows="3">${esc(a?.lead ?? "")}</textarea></label>

        ${sectionsHtml(a?.sections ?? [])}

        ${productPickerHtml(products, chosen, `紹介する商品(${MAX_PRODUCTS}つまで・掲載中の商品のみ)`)}

        <label>審査メモ・差し戻し理由(寄稿者に表示されます)<textarea name="review_note" rows="2">${esc(row?.review_note ?? "")}</textarea></label>

        <div id="editor-msg" role="status"></div>
        <div class="app-actions adm-actions">
          <button class="btn btn-gold" type="submit">保存</button>
          ${row?.status === "pending_review" ? `<button class="btn btn-outline" type="button" id="btn-approve">承認して公開</button><button class="btn btn-outline danger" type="button" id="btn-reject">差し戻す</button>` : ""}
          <a class="btn btn-outline" href="#/articles">一覧に戻る</a>
          ${row ? `<button class="btn btn-outline danger adm-delete" type="button" id="btn-delete">この記事を削除</button>` : ""}
        </div>
      </form>
    </div>`);

  const form = $<HTMLFormElement>("editor");
  const msg = $("editor-msg");
  bindSections(form);
  bindProductLimit(form, msg);

  const fail = (err: unknown) => { msg.innerHTML = notice(`保存できませんでした: ${esc(errorMessage(err))}`, "warn"); };
  document.getElementById("btn-approve")?.addEventListener("click", () => approve(id!).then(() => route(), fail));
  document.getElementById("btn-reject")?.addEventListener("click", () => reject(id!).then(ok => { if (ok) void route(); }, fail));
  document.getElementById("btn-delete")?.addEventListener("click", () =>
    removeArticle(id!, a?.title ?? "").then(ok => { if (ok) location.hash = "#/articles"; }, fail));

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const text = (k: string) => String(fd.get(k) ?? "").trim();
    const sections = readSections(form);
    const picks = readPicks(form);
    const codes = picks.map(p => p.code);
    const nextStatus = text("status") as ArticleStatus;

    const errors: string[] = [];
    if (!text("title")) errors.push("タイトルを入力してください");
    if (!/^[a-z0-9-]+$/.test(text("slug"))) errors.push("URL の識別子は英小文字・数字・ハイフンで入力してください");
    if (!text("summary")) errors.push("一覧に出す説明を入力してください");
    if (!text("lead")) errors.push("リード文を入力してください");
    if (nextStatus === "published" && (sections.length === 0 || sections.some(s => !s.heading || s.body.length === 0))) {
      errors.push("公開するには、見出しと本文のあるセクションが1つ以上必要です");
    }
    if (errors.length) { msg.innerHTML = notice(errors.map(esc).join("<br>"), "warn"); return; }

    const now = new Date().toISOString();
    const firstColl = codes.length ? (await db!.from("products").select("collection_key").eq("code", codes[0]!).maybeSingle()).data : null;
    const payload: Record<string, unknown> = {
      kind: text("kind"), title: text("title"), slug: text("slug"), summary: text("summary"), lead: text("lead"),
      sections,
      jump_collection_key: (firstColl as { collection_key: string } | null)?.collection_key ?? null,
      status: nextStatus,
      review_note: text("review_note") || null,
    };
    // 初めて公開するときは公開日を入れる。審査待ちから状態を変えたときは審査日時を入れる
    if (nextStatus === "published" && !row?.published_at) payload.published_at = now;
    if (row?.status === "pending_review" && nextStatus !== "pending_review") payload.reviewed_at = now;

    form.querySelectorAll("button").forEach(b => (b.disabled = true));
    try {
      const saved = id
        ? await db!.from("articles").update(payload).eq("id", id).select("id").single()
        : await db!.from("articles").insert(payload).select("id").single();   // author_id なし = 運営の記事
      if (saved.error) {
        if (saved.error.code === "23505") throw new Error("この URL の識別子はすでに使われています");
        throw saved.error;
      }
      const articleId = (saved.data as { id: string }).id;
      await replaceArticleProducts(articleId, picks);
      if (!id) location.hash = `#/articles/${articleId}`;
      else {
        await route(); // 保存後の内容で描き直す
        document.getElementById("editor-msg")!.innerHTML = notice("保存しました。", "ok");
      }
    } catch (err) {
      fail(err);
      form.querySelectorAll("button").forEach(b => (b.disabled = false));
    }
  });
}

/* ---------- 商品 ----------
   products.status の意味(記事と共通の値を使う。詳しくは db/migrations/20261203000200_admin_products.sql)
     draft = 候補 / pending_review = 採用 / published = 公開 / archived = 公開停止 / rejected = 不採用
   サイトに出るのは「公開」かつ掲載ライン以上の商品だけ */
const PRODUCT_LABEL: Record<ArticleStatus, string> = {
  draft: "候補",
  pending_review: "採用",
  published: "公開",
  archived: "公開停止",
  rejected: "不採用",
};
const PRODUCT_STATUSES: ArticleStatus[] = ["draft", "pending_review", "published", "archived", "rejected"];
const productBadge = (s: ArticleStatus) => `<span class="status status-${s}">${PRODUCT_LABEL[s] ?? s}</span>`;

/** 状態ごとに出す操作ボタン: [変更先の状態, ボタンの文言] */
const PRODUCT_ACTIONS: Record<ArticleStatus, [ArticleStatus, string][]> = {
  draft: [["pending_review", "採用"], ["rejected", "不採用"]],
  pending_review: [["published", "公開"], ["rejected", "不採用"], ["draft", "候補に戻す"]],
  published: [["archived", "公開停止"]],
  archived: [["published", "再公開"], ["rejected", "不採用"]],
  rejected: [["pending_review", "採用"], ["draft", "候補に戻す"]],
};

interface ProductRow {
  id: string;
  code: string;
  name: string;
  collection_key: string;
  status: ArticleStatus;
  description: string;
  image_url: string | null;
  affiliate_url: string;
  published_at: string | null;
  genres: string[];
  total_score: number | null;
  scores: Record<string, number> | null;
  reasons: Record<string, string> | null;
  score_approved: boolean;
  meets_pass: boolean;
  price: number | null;
  review_average: number | string | null;
  review_count: number | null;
  price_checked_at: string | null;
  article_count: number;
  clicks_30d: number;
}

const collLabel = (k: string) => COLLECTIONS.find(c => c.key === k)?.jp ?? k;

function productThumb(p: ProductRow): string {
  if (p.image_url && /^https:\/\//.test(p.image_url)) return `<img src="${esc(p.image_url)}" alt="" loading="lazy">`;
  const key = COLLECTIONS.find(c => c.key === p.collection_key)?.key as CollectionKey | undefined;
  return key ? icon(key) : "";
}

async function renderProducts(params: URLSearchParams, seq: number): Promise<void> {
  const status = params.get("status") ?? "";
  const coll = params.get("coll") ?? "";
  const pass = params.get("pass") ?? "";
  const q = params.get("q") ?? "";
  $("adm-main").innerHTML = page("商品", `<div class="empty">読み込み中…</div>`);

  const { data, error } = await db!.from("admin_products").select("*").order("total_score", { ascending: false, nullsFirst: false });
  if (seq !== routeSeq) return;
  if (error) { $("adm-main").innerHTML = page("商品", notice(esc(error.message), "warn")); return; }

  const all = (data ?? []) as ProductRow[];
  const rows = all.filter(p =>
    (!status || p.status === status) &&
    (!coll || p.collection_key === coll) &&
    (!pass || (pass === "ok" ? p.meets_pass : !p.meets_pass)) &&
    (!q || `${p.code} ${p.name}`.toLowerCase().includes(q.toLowerCase())));
  const countOf = (s: ArticleStatus) => all.filter(p => p.status === s).length;
  const onSite = all.filter(p => p.status === "published" && p.meets_pass).length;

  $("adm-main").innerHTML = page("商品", `
    <p class="fine adm-summary">全 ${all.length}件 ・ サイトに表示中 <b>${onSite}</b>件(「公開」かつ掲載ライン以上)</p>
    <form class="adm-filters" id="filters">
      <label>状態<select name="status">
        <option value="">すべて(${all.length})</option>
        ${PRODUCT_STATUSES.map(s => `<option value="${s}"${s === status ? " selected" : ""}>${PRODUCT_LABEL[s]}(${countOf(s)})</option>`).join("")}
      </select></label>
      <label>コレクション<select name="coll">
        <option value="">すべて</option>
        ${COLLECTIONS.map(c => `<option value="${c.key}"${c.key === coll ? " selected" : ""}>${esc(c.jp)}</option>`).join("")}
      </select></label>
      <label>スコア<select name="pass">
        <option value="">すべて</option>
        <option value="ok"${pass === "ok" ? " selected" : ""}>掲載ライン以上</option>
        <option value="ng"${pass === "ng" ? " selected" : ""}>掲載ライン未満</option>
      </select></label>
      <label class="grow">商品名・コード<input name="q" value="${esc(q)}" placeholder="キーワード"></label>
      <button class="btn btn-outline" type="submit">絞り込む</button>
    </form>
    ${rows.length ? `<div class="table-wrap"><table class="table adm-table adm-products">
      <thead><tr><th></th><th>商品</th><th>スコア</th><th>価格・評価</th><th>利用状況</th><th>状態</th><th>操作</th></tr></thead>
      <tbody>${rows.map(p => {
        const rating = Number(p.review_average ?? 0);
        const actions = PRODUCT_ACTIONS[p.status] ?? [];
        return `<tr>
        <td class="adm-thumb">${productThumb(p)}</td>
        <td>
          <a class="adm-title" href="#/products/${encodeURIComponent(p.code)}">${esc(p.name)}</a>
          <div class="fine">${esc(p.code)} ・ ${esc(collLabel(p.collection_key))} ・ ${p.genres.map(esc).join("・")}</div>
          <details class="breakdown adm-breakdown"><summary>スコア内訳と根拠</summary>
            <ul>${CRITERIA.map(c => {
              const v = Number(p.scores?.[c.key] ?? 0);
              return `<li><span>${esc(c.label)}</span><span class="track"><span class="fill" style="width:${(v / c.max) * 100}%"></span></span><span class="n">${v}<small>/${c.max}</small></span><span class="why">${esc(p.reasons?.[c.key] ?? "")}</span></li>`;
            }).join("")}</ul>
            <p class="fine">${esc(p.description)}</p>
            <a href="${esc(p.affiliate_url)}" target="_blank" rel="noopener sponsored">楽天の商品ページ →</a>
          </details>
        </td>
        <td class="num"><b class="adm-score${p.meets_pass ? "" : " ng"}">${p.total_score ?? "—"}</b>${p.meets_pass ? "" : `<div class="fine">掲載ライン未満</div>`}${p.score_approved ? "" : `<div class="fine">採点が未承認</div>`}</td>
        <td>${p.price != null ? yen(Number(p.price)) : "—"}<div class="fine">★${rating.toFixed(1)}(${Number(p.review_count ?? 0).toLocaleString("ja-JP")}件)${p.price_checked_at ? ` ・ ${formatDate(p.price_checked_at)}時点` : ""}</div></td>
        <td class="fine">記事 ${p.article_count}本<br>クリック ${p.clicks_30d}回/30日</td>
        <td>${productBadge(p.status)}${p.status === "published" && !p.meets_pass ? `<div class="fine danger-text">掲載ライン未満のためサイトに出ていません</div>` : ""}</td>
        <td class="row-actions adm-pactions">${actions.map(([to, label]) => {
          const blocked = to === "published" && !p.meets_pass;
          return `<button class="btn-link${to === "rejected" || to === "archived" ? " danger" : ""}" data-pstatus="${to}" data-pid="${esc(p.id)}" data-pname="${esc(p.name)}"${blocked ? ` disabled title="掲載ライン未満のため公開できません"` : ""}>${label}</button>`;
        }).join("")}${p.status === "rejected" ? `<button class="btn-link danger" data-pdelete="${esc(p.id)}" data-pname="${esc(p.name)}" data-particles="${p.article_count}">削除</button>` : ""}</td>
      </tr>`;
      }).join("")}</tbody></table></div>`
    : `<div class="empty">該当する商品はありません。</div>`}
    <div id="list-msg" role="status"></div>
    <p class="fine">商品の追加や、名前・説明・価格の変更(と自動採点のやり直し)は、まだ管理画面からはできません。</p>`);
  if (listFlash) { $("list-msg").innerHTML = notice(listFlash, "ok"); listFlash = null; }

  const filters = $<HTMLFormElement>("filters");
  filters.addEventListener("submit", e => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(filters)) if (String(v).trim()) p.set(k, String(v).trim());
    const qs = p.toString();
    location.hash = `#/products${qs ? "?" + qs : ""}`;
  });
  filters.addEventListener("change", () => filters.requestSubmit());

  $("adm-main").querySelector(".app-body")!.addEventListener("click", async e => {
    const del = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pdelete]");
    if (del) {
      try {
        const done = await deleteProduct(del.dataset.pdelete!, del.dataset.pname ?? "", Number(del.dataset.particles ?? 0), "すべての期間");
        if (!done) return;
        await route();
        document.getElementById("list-msg")!.innerHTML = notice(done, "ok");
      } catch (err) {
        document.getElementById("list-msg")!.innerHTML = notice(esc(errorMessage(err)), "warn");
      }
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pstatus]");
    if (!b || b.disabled) return;
    const to = b.dataset.pstatus as ArticleStatus;
    const name = b.dataset.pname ?? "";
    if ((to === "rejected" || to === "archived") && !confirm(`「${name}」を「${PRODUCT_LABEL[to]}」にします。サイトには表示されなくなります。よろしいですか?`)) return;
    try {
      const update: Record<string, unknown> = { status: to };
      if (to === "published") {
        const { data: cur } = await db!.from("products").select("published_at").eq("id", b.dataset.pid!).single();
        if (!(cur as { published_at: string | null } | null)?.published_at) update.published_at = new Date().toISOString();
      }
      const { error } = await db!.from("products").update(update).eq("id", b.dataset.pid!);
      if (error) throw error;
      await route();
      document.getElementById("list-msg")!.innerHTML = notice(`「${esc(name)}」を「${PRODUCT_LABEL[to]}」にしました。`, "ok");
    } catch (err) {
      document.getElementById("list-msg")!.innerHTML = notice(esc(errorMessage(err)), "warn");
    }
  });
}

/* ---------- 商品の詳細: 推薦・影響した記事・推薦の履歴 ---------- */
const ACTION_LABEL: Record<string, string> = { added: "推薦を追加", removed: "推薦を取り下げ", comment_changed: "推しコメントを変更" };
const ym = (d: string) => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月`;

interface EndorseRow {
  comment: string;
  created_at: string;
  articles: { id: string; slug: string; title: string; status: ArticleStatus; author_id: string | null; profiles: { display_name: string } | null } | null;
}
interface InfluenceRow {
  month: string;
  article_id: string;
  article_title: string | null;
  article_slug: string | null;
  author_name: string | null;
  direct_clicks: number;
  assisted_clicks: number;
  self_clicks: number;
}
interface EventRow {
  id: number;
  article_id: string | null;
  article_title: string;
  author_id: string | null;
  action: string;
  comment: string | null;
  actor_id: string | null;
  at: string;
}

async function changeProductStatus(id: string, name: string, to: ArticleStatus): Promise<boolean> {
  if ((to === "rejected" || to === "archived") && !confirm(`「${name}」を「${PRODUCT_LABEL[to]}」にします。サイトには表示されなくなります。よろしいですか?`)) return false;
  const update: Record<string, unknown> = { status: to };
  if (to === "published") {
    const { data: cur } = await db!.from("products").select("published_at").eq("id", id).single();
    if (!(cur as { published_at: string | null } | null)?.published_at) update.published_at = new Date().toISOString();
  }
  const { error } = await db!.from("products").update(update).eq("id", id);
  if (error) throw error;
  return true;
}

/** 商品の一覧に移ったあとで出すメッセージ */
let listFlash: string | null = null;

/** 不採用の商品を、紐づくデータ(ジャンル・価格の履歴・採点・記事での紹介・クリック・推薦の履歴)ごと削除する */
async function deleteProduct(id: string, name: string, articleCount: number, clicks: string): Promise<string | null> {
  const msg = `「${name}」を削除します。元に戻せません。

` +
    `一緒に消えるもの: ジャンル・価格の履歴・採点の履歴・推薦の履歴、` +
    `この商品を紹介している記事${articleCount}本からの紹介、クリックの記録(${clicks})。

` +
    `削除した商品は npm run db:sync でも再び追加されません。よろしいですか?`;
  if (!confirm(msg)) return null;
  const { data, error } = await db!.rpc("delete_rejected_product", { p_id: id });
  if (error) throw error;
  const r = data as { clicks: number; articles: number };
  return `「${esc(name)}」を削除しました(紹介を外した記事 ${r.articles}本、消えたクリック ${r.clicks}回)。src/data.ts からもこの商品を消してください。`;
}

async function renderProductDetail(code: string, seq: number): Promise<void> {
  $("adm-main").innerHTML = page("商品の詳細", `<div class="empty">読み込み中…</div>`);
  const { data: pd, error } = await db!.from("admin_products").select("*").eq("code", code).maybeSingle();
  if (seq !== routeSeq) return;
  const p = pd as ProductRow | null;
  if (error || !p) { $("adm-main").innerHTML = page("商品の詳細", notice(esc(error?.message ?? "商品が見つかりませんでした。"), "warn")); return; }

  const [endorse, influence, events] = await Promise.all([
    db!.from("article_products").select("comment, created_at, articles(id, slug, title, status, author_id, profiles!articles_author_id_fkey(display_name))").eq("product_id", p.id),
    db!.from("product_article_influence").select("*").eq("product_id", p.id).order("month", { ascending: false }),
    db!.from("endorsement_events").select("*").eq("product_id", p.id).order("at", { ascending: false }).limit(200),
  ]);
  if (seq !== routeSeq) return;

  const endorsements = ((endorse.data ?? []) as unknown as EndorseRow[]).filter(e => e.articles)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const inf = (influence.data ?? []) as InfluenceRow[];
  const evs = (events.data ?? []) as EventRow[];
  // 記事が削除されたあとの履歴にもタイトルを出すため、同じ記事の過去の記録からタイトルを拾う
  const titleOf = new Map<string, string>();
  for (const e of [...evs].reverse()) if (e.article_id && !e.article_title.startsWith("(削除")) titleOf.set(e.article_id, e.article_title);

  // 記事ごとの合計(どの記事が効いたか)
  const byArticle = new Map<string, { title: string; slug: string | null; author: string | null; direct: number; assisted: number; self: number }>();
  for (const r of inf) {
    const cur = byArticle.get(r.article_id) ?? { title: r.article_title ?? titleOf.get(r.article_id) ?? "(削除された記事)", slug: r.article_slug, author: r.author_name, direct: 0, assisted: 0, self: 0 };
    cur.direct += r.direct_clicks; cur.assisted += r.assisted_clicks; cur.self += r.self_clicks;
    byArticle.set(r.article_id, cur);
  }
  const ranked = [...byArticle.entries()].sort((a, b) => (b[1].direct + b[1].assisted * 0.5) - (a[1].direct + a[1].assisted * 0.5));
  const actor = (e: EventRow) => !e.actor_id ? "システム" : e.actor_id === e.author_id ? "寄稿者本人" : "管理者";
  const rating = Number(p.review_average ?? 0);

  $("adm-main").innerHTML = page(p.name, `
    <p class="fine"><a href="#/products">← 商品の一覧</a></p>
    <div class="adm-pd-head">
      <div class="adm-thumb adm-thumb-lg">${productThumb(p)}</div>
      <div>
        <div>${productBadge(p.status)} <b class="adm-score${p.meets_pass ? "" : " ng"}">${p.total_score ?? "—"}点</b>${p.meets_pass ? "" : ` <span class="fine danger-text">掲載ライン未満</span>`}</div>
        <div class="fine">${esc(p.code)} ・ ${esc(collLabel(p.collection_key))} ・ ${p.genres.map(esc).join("・")}</div>
        <div class="fine">${p.price != null ? yen(Number(p.price)) : "—"} ・ ★${rating.toFixed(1)}(${Number(p.review_count ?? 0).toLocaleString("ja-JP")}件)${p.price_checked_at ? ` ・ ${formatDate(p.price_checked_at)}時点` : ""} ・ <a href="${esc(p.affiliate_url)}" target="_blank" rel="noopener sponsored">楽天の商品ページ</a></div>
        <div class="row-actions adm-pactions">${(PRODUCT_ACTIONS[p.status] ?? []).map(([to, label]) =>
          `<button class="btn-link${to === "rejected" || to === "archived" ? " danger" : ""}" data-pstatus="${to}"${to === "published" && !p.meets_pass ? ` disabled title="掲載ライン未満のため公開できません"` : ""}>${label}</button>`).join("")}${p.status === "rejected" ? `<button class="btn-link danger" data-pdelete>削除</button>` : ""}</div>
      </div>
    </div>
    <div id="pd-msg" role="status"></div>

    <section class="app-sec">
      <h2 class="app-h2">推薦している記事(${endorsements.length})</h2>
      ${endorsements.length ? `<div class="table-wrap"><table class="table adm-table">
        <thead><tr><th>記事</th><th>書いた人</th><th>記事の状態</th><th>推しコメント</th><th>推薦した日</th></tr></thead>
        <tbody>${endorsements.map(e => `<tr>
          <td><a class="adm-title" href="#/articles/${esc(e.articles!.id)}">${esc(e.articles!.title)}</a></td>
          <td>${e.articles!.author_id ? esc(e.articles!.profiles?.display_name ?? "") : "運営"}</td>
          <td>${statusBadge(e.articles!.status)}</td>
          <td>${e.comment ? `「${esc(e.comment)}」` : `<span class="fine">なし</span>`}</td>
          <td>${formatDate(e.created_at)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">この商品を紹介している記事はまだありません。</div>`}
      <p class="fine">サイトの商品カードには、公開中の寄稿記事による推薦だけが表示されます(スコアには影響しません)。</p>
    </section>

    <section class="app-sec">
      <h2 class="app-h2">どの記事が効いたか(記事経由のクリック)</h2>
      ${ranked.length ? `<div class="table-wrap"><table class="table adm-table">
        <thead><tr><th>記事</th><th>書いた人</th><th class="num">直接</th><th class="num">間接</th><th class="num">ポイント</th><th class="num">本人クリック(対象外)</th></tr></thead>
        <tbody>${ranked.map(([id, r]) => `<tr>
          <td><a class="adm-title" href="#/articles/${esc(id)}">${esc(r.title)}</a></td>
          <td>${r.author ? esc(r.author) : "運営"}</td>
          <td class="num">${r.direct}</td><td class="num">${r.assisted}</td>
          <td class="num"><b>${(r.direct + r.assisted * 0.5).toFixed(1)}</b></td>
          <td class="num fine">${r.self}</td></tr>`).join("")}</tbody></table></div>
        <details class="adm-monthly"><summary>月ごとの内訳</summary>
          <div class="table-wrap"><table class="table adm-table">
            <thead><tr><th>月</th><th>記事</th><th class="num">直接</th><th class="num">間接</th></tr></thead>
            <tbody>${inf.map(r => `<tr><td>${ym(r.month)}</td><td>${esc(r.article_title ?? titleOf.get(r.article_id) ?? "(削除された記事)")}</td><td class="num">${r.direct_clicks}</td><td class="num">${r.assisted_clicks}</td></tr>`).join("")}</tbody>
          </table></div>
        </details>`
      : `<div class="empty">記事経由のクリックはまだありません。</div>`}
      <p class="fine">直接 = 記事の中の「楽天で見る」 / 間接 = 記事を読んでから30分以内に別のページで押されたもの(0.5ポイント)。</p>
    </section>

    <section class="app-sec">
      <h2 class="app-h2">推薦の履歴</h2>
      ${evs.length ? `<ol class="adm-timeline">${evs.map(e => `<li>
        <time>${formatDate(e.at)} ${e.at.slice(11, 16)}</time>
        <span class="tl-action tl-${esc(e.action)}">${ACTION_LABEL[e.action] ?? esc(e.action)}</span>
        <span>${e.article_id ? `<a href="#/articles/${esc(e.article_id)}">${esc(titleOf.get(e.article_id) ?? e.article_title)}</a>` : esc(e.article_title)}</span>
        ${e.comment ? `<span class="fine">「${esc(e.comment)}」</span>` : ""}
        <span class="fine">操作: ${actor(e)}</span>
      </li>`).join("")}</ol>`
      : `<div class="empty">履歴はまだありません。</div>`}
    </section>

    <section class="app-sec">
      <h2 class="app-h2">スコアの内訳</h2>
      <div class="breakdown adm-breakdown"><ul>${CRITERIA.map(c => {
        const v = Number(p.scores?.[c.key] ?? 0);
        return `<li><span>${esc(c.label)}</span><span class="track"><span class="fill" style="width:${(v / c.max) * 100}%"></span></span><span class="n">${v}<small>/${c.max}</small></span><span class="why">${esc(p.reasons?.[c.key] ?? "")}</span></li>`;
      }).join("")}</ul></div>
    </section>`);

  $("adm-main").querySelector(".adm-pd-head")!.addEventListener("click", async e => {
    if ((e.target as HTMLElement).closest("[data-pdelete]")) {
      const totalClicks = inf.reduce((n, r) => n + r.direct_clicks + r.assisted_clicks + r.self_clicks, 0);
      try {
        const done = await deleteProduct(p.id, p.name, endorsements.length, `記事経由 ${totalClicks}回を含むすべて`);
        if (!done) return;
        listFlash = done;   // 一覧に移ってから表示する(hashchange で描き直されるため)
        location.hash = "#/products?status=rejected";
      } catch (err) {
        document.getElementById("pd-msg")!.innerHTML = notice(esc(errorMessage(err)), "warn");
      }
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pstatus]");
    if (!b || b.disabled) return;
    const to = b.dataset.pstatus as ArticleStatus;
    try {
      if (!(await changeProductStatus(p.id, p.name, to))) return;
      await route();
      document.getElementById("pd-msg")!.innerHTML = notice(`「${PRODUCT_LABEL[to]}」にしました。`, "ok");
    } catch (err) {
      document.getElementById("pd-msg")!.innerHTML = notice(esc(errorMessage(err)), "warn");
    }
  });
}

/* ---------- 寄稿者: 影響力 ---------- */
interface CreatorRow {
  user_id: string;
  display_name: string;
  created_at: string;
  published_articles: number;
  total_articles: number;
  endorsed_products: number;
  direct_clicks: number;
  assisted_clicks: number;
  clicks_30d: number;
  total_points: number | string;
  total_amount_yen: number;
}

async function renderCreators(seq: number): Promise<void> {
  $("adm-main").innerHTML = page("寄稿者", `<div class="empty">読み込み中…</div>`);
  const [stats, picks, earnings] = await Promise.all([
    db!.from("creator_stats").select("*"),
    db!.from("article_products").select("comment, created_at, products(code, name), articles!inner(title, status, author_id)").not("articles.author_id", "is", null),
    db!.from("author_monthly_earnings").select("month, author_id, direct_clicks, assisted_clicks, points, amount_yen").order("month", { ascending: false }),
  ]);
  if (seq !== routeSeq) return;
  if (stats.error) { $("adm-main").innerHTML = page("寄稿者", notice(esc(stats.error.message), "warn")); return; }

  const rows = ((stats.data ?? []) as CreatorRow[]).sort((a, b) => Number(b.total_points) - Number(a.total_points) || b.published_articles - a.published_articles);
  type PickRow = { comment: string; created_at: string; products: { code: string; name: string } | null; articles: { title: string; status: ArticleStatus; author_id: string } };
  const picksBy = new Map<string, PickRow[]>();
  for (const r of (picks.data ?? []) as unknown as PickRow[]) {
    const list = picksBy.get(r.articles.author_id) ?? [];
    list.push(r);
    picksBy.set(r.articles.author_id, list);
  }
  type EarnRow = { month: string; author_id: string; direct_clicks: number; assisted_clicks: number; points: number | string; amount_yen: number | null };
  const earnBy = new Map<string, EarnRow[]>();
  for (const r of (earnings.data ?? []) as EarnRow[]) earnBy.set(r.author_id, [...(earnBy.get(r.author_id) ?? []), r]);

  $("adm-main").innerHTML = page("寄稿者", `
    <p class="fine adm-summary">寄稿者 ${rows.length}人。ポイント = 直接クリック × 1 + 間接クリック × 0.5(本人のクリックは除く)。</p>
    ${rows.length ? `<div class="table-wrap"><table class="table adm-table">
      <thead><tr><th>寄稿者</th><th class="num">記事(公開/全)</th><th class="num">推した商品</th><th class="num">直接</th><th class="num">間接</th><th class="num">30日</th><th class="num">ポイント</th><th class="num">分配額(確定分)</th></tr></thead>
      <tbody>${rows.map(c => {
        const ps = picksBy.get(c.user_id) ?? [];
        const es = earnBy.get(c.user_id) ?? [];
        return `<tr>
        <td><b>${esc(c.display_name)}</b><div class="fine">登録 ${formatDate(c.created_at)}</div>
          <details class="adm-creator"><summary>推している商品・月別</summary>
            ${ps.length ? `<ul class="adm-mini-list">${ps.map(x => `<li>
              ${x.products ? `<a href="#/products/${encodeURIComponent(x.products.code)}">${esc(x.products.name)}</a>` : "(削除された商品)"}
              <span class="fine">${esc(x.articles.title)} ・ ${statusBadge(x.articles.status)}${x.comment ? ` ・「${esc(x.comment)}」` : ""}</span></li>`).join("")}</ul>`
            : `<p class="fine">推している商品はありません。</p>`}
            ${es.length ? `<table class="table adm-table"><thead><tr><th>月</th><th class="num">直接</th><th class="num">間接</th><th class="num">ポイント</th><th class="num">分配額</th></tr></thead>
              <tbody>${es.map(e => `<tr><td>${ym(e.month)}</td><td class="num">${e.direct_clicks}</td><td class="num">${e.assisted_clicks}</td><td class="num">${Number(e.points).toFixed(1)}</td><td class="num">${e.amount_yen == null ? `<span class="fine">確定待ち</span>` : `¥${e.amount_yen.toLocaleString("ja-JP")}`}</td></tr>`).join("")}</tbody></table>` : ""}
          </details></td>
        <td class="num">${c.published_articles} / ${c.total_articles}</td>
        <td class="num">${c.endorsed_products}</td>
        <td class="num">${c.direct_clicks}</td>
        <td class="num">${c.assisted_clicks}</td>
        <td class="num">${c.clicks_30d}</td>
        <td class="num"><b>${Number(c.total_points).toFixed(1)}</b></td>
        <td class="num">¥${c.total_amount_yen.toLocaleString("ja-JP")}</td></tr>`;
      }).join("")}</tbody></table></div>`
    : `<div class="empty">まだ寄稿者がいません。</div>`}`);
}

/* ---------- 起動 ---------- */
window.addEventListener("hashchange", () => void route());
if (!location.hash) history.replaceState(null, "", "#/articles");
void boot();
