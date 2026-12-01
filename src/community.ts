/* ============================================================
   「集まる」: ログインユーザーの記事投稿・審査・収益の確認
     #/community             集まるトップ(しくみ・みんなの記事)
     #/community/login       ログイン(メールに届く確認コード)
     #/community/mine        自分の記事と分配額
     #/community/new         記事を書く
     #/community/edit/<id>   記事を直す
     #/community/review      審査(管理者のみ)
     #/terms/creator         寄稿者規約
   権限の判定はすべて DB(RLS)が行う。この画面の制御は使いやすさのためだけ
   ============================================================ */
import { ARTICLE_SELECT, EDITABLE, STATUS_LABEL, db, fetchCommunityArticles, toArticle, type ArticleStatus, type DbArticle } from "./db";
import { site } from "./site";
import { TERMS, TERMS_ARTICLES } from "./terms";
import type { ArticleSection } from "./types";
import { esc, formatDate } from "./util";

export const isAppRoute = (hash: string): boolean => /^#\/(community|terms)(\/|$)/.test(hash);

const KINDS = ["観戦記", "商品紹介", "比較・選び方", "知識・情報", "ライフスタイル"];
const MAX_PRODUCTS = 6;
const AFTER_LOGIN_KEY = "bg:after-login";
const pct = (n: number) => `${Math.round(n * 100)}%`;

/* ---------- 共通部品 ---------- */
const head = (title: string, lead = "", crumbs = true) => `
  <div class="app-head">
    <div class="wrap">
      ${crumbs ? `<nav class="crumbs" aria-label="パンくず"><a href="#top">ホーム</a><span aria-hidden="true">/</span><a href="#/community">集まる</a></nav>` : ""}
      <div class="en">Community</div>
      <h1>${esc(title)}</h1>
      ${lead ? `<p>${esc(lead)}</p>` : ""}
    </div>
  </div>`;

const notice = (html: string, kind: "info" | "warn" | "ok" = "info") => `<div class="notice notice-${kind}">${html}</div>`;

const notConfigured = () => notice(
  "「集まる」は準備中です。データベース(Neon)の接続設定が済むと、ログインして記事を書けるようになります。",
  "warn");

/** この画面で使うログインユーザーの情報(ID は Neon Auth のユーザーID = DB の auth.user_id()) */
interface User {
  id: string;
  email?: string;
}

async function currentUser(): Promise<User | null> {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, ...(u.email ? { email: u.email } : {}) } : null;
}

const statusBadge = (s: ArticleStatus) => `<span class="status status-${s}">${STATUS_LABEL[s] ?? s}</span>`;

/* ---------- 入口 ---------- */
/** ルートに応じて描画し、ページタイトルを返す */
export async function renderApp(hash: string, el: HTMLElement): Promise<string> {
  const path = hash.replace(/^#/, "");
  if (path === "/terms/creator") return renderTerms(el);
  if (path === "/community") return renderHub(el);
  if (!db) { el.innerHTML = head("集まる") + `<div class="wrap app-body">${notConfigured()}</div>`; return "集まる"; }
  if (path === "/community/login") return renderLogin(el);

  const user = await currentUser();
  if (!user) {
    localStorage.setItem(AFTER_LOGIN_KEY, hash);
    return renderLogin(el, "記事を書くにはログインしてください。");
  }
  if (path === "/community/mine") return renderMine(el, user);
  if (path === "/community/new") return renderEditor(el, user, null);
  const edit = path.match(/^\/community\/edit\/([0-9a-f-]{36})$/);
  if (edit) return renderEditor(el, user, edit[1]!);
  if (path === "/community/review") return renderReview(el, user);

  el.innerHTML = head("ページが見つかりません") + `<div class="wrap app-body"><a href="#/community">集まるトップへ</a></div>`;
  return "集まる";
}

/** ログイン・ログアウトしたら画面を描き直す */
export function initCommunity(rerender: () => void): void {
  if (!db) return;
  db.auth.onAuthStateChange(event => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") rerender();
  });
}

/** ログイン前に開こうとしていた画面へ戻る */
function goAfterLogin(): void {
  const back = localStorage.getItem(AFTER_LOGIN_KEY);
  localStorage.removeItem(AFTER_LOGIN_KEY);
  location.hash = back && back !== "#/community/login" ? back : "#/community/mine";
}

/* ---------- 集まるトップ ---------- */
async function renderHub(el: HTMLElement): Promise<string> {
  const user = await currentUser();
  el.innerHTML = head(
    "集まる",
    "競馬・競艇・競輪・麻雀・ポーカー・ゲームを楽しむ人が、記事を書いて集まる場所です。あなたの記事から商品が見られると、サイトの収益の一部をお分けします。",
    false,
  ) + `
  <div class="wrap app-body">
    <div class="app-actions">
      <a class="btn btn-gold" href="#/community/new">記事を書く</a>
      ${user ? `<a class="btn btn-outline" href="#/community/mine">自分の記事・分配額</a>` : `<a class="btn btn-outline" href="#/community/login">ログイン</a>`}
      <a class="btn btn-outline" href="#/terms/creator">寄稿者規約</a>
    </div>
    ${db ? "" : notConfigured()}

    <section class="app-sec">
      <div class="sec-head"><div><div class="en">Revenue Share</div><h2>収益分配のしくみ</h2></div></div>
      <div class="share-cards">
        <div class="share-card"><b>1.0<small>pt</small></b><h3>直接クリック</h3><p>あなたの記事の中で「楽天で見る」が押されたとき</p></div>
        <div class="share-card"><b>${TERMS.assistedWeight}<small>pt</small></b><h3>間接クリック</h3><p>記事を読んだ人が${TERMS.assistedWindowMin}分以内に、サイト内の別のページで「楽天で見る」を押したとき</p></div>
        <div class="share-card"><b>${pct(TERMS.shareRate)}</b><h3>分配率</h3><p>楽天アフィリエイトで確定した報酬のうち、寄稿者に分配する割合</p></div>
      </div>
      <p class="formula">分配額 = 確定報酬 × ${pct(TERMS.shareRate)} × あなたのポイント ÷ その月のサイト全体のクリック数</p>
      <p class="fine">自分で押したクリックは数えません。累計${TERMS.minPayoutYen.toLocaleString("ja-JP")}円以上で、報酬の確定後に振り込みます。詳しくは<a href="#/terms/creator">寄稿者規約</a>をご覧ください。</p>
    </section>

    <section class="app-sec">
      <div class="sec-head"><div><div class="en">Rules</div><h2>書くときのルール</h2></div></div>
      <ul class="rules">
        <li>紹介できるのは、選定基準で<b>80点以上</b>の掲載商品だけです。</li>
        <li>記事には広告を含むことを示す<b>PR表記</b>が自動で付きます。</li>
        <li>投稿した記事は、運営の<b>審査</b>を経て公開されます。</li>
        <li>「必ず勝てる」「儲かる」など、賭けを煽る表現は書けません。</li>
        <li>寄稿は<b>20歳以上</b>の方に限ります。</li>
      </ul>
    </section>

    <section class="app-sec">
      <div class="sec-head"><div><div class="en">From the Community</div><h2>みんなの記事</h2></div></div>
      <div class="articles" id="community-list"><div class="empty">読み込み中…</div></div>
    </section>
  </div>`;

  const list = el.querySelector<HTMLElement>("#community-list")!;
  const items = await fetchCommunityArticles();
  list.innerHTML = items.length
    ? items.map(a => `
      <article class="article">
        <span class="kind">${esc(a.kind)}</span>
        <h3>${esc(a.title)}</h3>
        <p>${esc(a.summary)}</p>
        <span class="byline">${esc(a.author ?? "")} ・ ${formatDate(a.date)}</span>
        <a class="more" href="#/article/${esc(a.slug)}">記事を読む →</a>
      </article>`).join("")
    : `<div class="empty">まだ記事がありません。最初の一本を書いてみませんか?</div>`;
  return "集まる";
}

/* ---------- ログイン ---------- */
/* 2段階: ① メールアドレスに確認コードを送る → ② 届いたコードを入力してログイン
   はじめての方は、この手順でアカウントも作られる */
function renderLogin(el: HTMLElement, message = ""): string {
  el.innerHTML = head("ログイン", "メールアドレスに届く確認コードでログインします。パスワードは不要です。はじめての方もこのままアカウントが作られます。") + `
  <div class="wrap app-body app-narrow">
    ${message ? notice(esc(message)) : ""}
    <form class="form" id="otp-send">
      <label>メールアドレス<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
      <button class="btn btn-gold" type="submit">確認コードを送る</button>
    </form>
    <form class="form" id="otp-verify" hidden>
      <p class="fine" id="otp-sent-to"></p>
      <label>確認コード<input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
      <div class="app-actions">
        <button class="btn btn-gold" type="submit">ログイン</button>
        <button class="btn btn-outline" type="button" id="otp-back">メールアドレスを入れ直す</button>
      </div>
    </form>
    <div id="login-msg" role="status"></div>
  </div>`;

  const sendForm = el.querySelector<HTMLFormElement>("#otp-send")!;
  const verifyForm = el.querySelector<HTMLFormElement>("#otp-verify")!;
  const msg = el.querySelector<HTMLElement>("#login-msg")!;
  let email = "";

  sendForm.addEventListener("submit", async e => {
    e.preventDefault();
    email = String(new FormData(sendForm).get("email") ?? "").trim();
    const btn = sendForm.querySelector("button")!;
    btn.disabled = true;
    const { error } = await db!.auth.signInWithOtp({ email });
    btn.disabled = false;
    if (error) { msg.innerHTML = notice(`送信できませんでした: ${esc(error.message)}`, "warn"); return; }
    msg.innerHTML = "";
    el.querySelector("#otp-sent-to")!.textContent = `${email} に確認コードを送りました。メールに書かれたコードを入力してください。`;
    sendForm.hidden = true;
    verifyForm.hidden = false;
    verifyForm.querySelector<HTMLInputElement>('[name="code"]')!.focus();
  });

  el.querySelector("#otp-back")!.addEventListener("click", () => {
    verifyForm.hidden = true;
    sendForm.hidden = false;
    msg.innerHTML = "";
  });

  verifyForm.addEventListener("submit", async e => {
    e.preventDefault();
    const token = String(new FormData(verifyForm).get("code") ?? "").replace(/\s/g, "");
    const btn = verifyForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    btn.disabled = true;
    const { error } = await db!.auth.verifyOtp({ email, token, type: "email" });
    btn.disabled = false;
    if (error) { msg.innerHTML = notice(`ログインできませんでした: ${esc(error.message)}`, "warn"); return; }
    goAfterLogin();
  });
  return "ログイン";
}

/* ---------- 自分の記事・分配額 ---------- */
async function renderMine(el: HTMLElement, user: User): Promise<string> {
  const [{ data: profile }, { data: articles }, { data: earnings }, { data: isAdmin }] = await Promise.all([
    db!.from("profiles").select("display_name, bio").eq("user_id", user.id).maybeSingle(),
    db!.from("articles").select("id, slug, title, status, updated_at, review_note").eq("author_id", user.id).order("updated_at", { ascending: false }),
    db!.rpc("my_earnings"),
    db!.rpc("is_admin"),
  ]);

  type Row = { id: string; slug: string; title: string; status: ArticleStatus; updated_at: string; review_note: string | null };
  type Earn = { month: string; direct_clicks: number; assisted_clicks: number; points: number; amount_yen: number | null };
  const rows = (articles ?? []) as Row[];
  const earns = (earnings ?? []) as Earn[];

  el.innerHTML = head("自分の記事・分配額") + `
  <div class="wrap app-body">
    <div class="app-actions">
      <a class="btn btn-gold" href="#/community/new">記事を書く</a>
      ${isAdmin ? `<a class="btn btn-outline" href="#/community/review">審査する(管理者)</a>` : ""}
      <button class="btn btn-outline" type="button" id="signout">ログアウト</button>
    </div>

    <section class="app-sec">
      <h2 class="app-h2">プロフィール</h2>
      ${profile ? "" : notice("記事を書く前に、記事の署名に使う表示名を登録してください。")}
      <form class="form form-inline" id="profile-form">
        <label>表示名(30文字まで)<input name="display_name" required maxlength="30" value="${esc(profile?.display_name ?? "")}"></label>
        <label>ひとこと(200文字まで)<input name="bio" maxlength="200" value="${esc(profile?.bio ?? "")}"></label>
        <button class="btn btn-outline" type="submit">${profile ? "更新" : "登録"}</button>
        <span id="profile-msg" role="status"></span>
      </form>
    </section>

    <section class="app-sec">
      <h2 class="app-h2">自分の記事</h2>
      ${rows.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>タイトル</th><th>状態</th><th>更新日</th><th></th></tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td>${esc(r.title)}${r.status === "rejected" && r.review_note ? `<div class="fine">差し戻し理由: ${esc(r.review_note)}</div>` : ""}</td>
          <td>${statusBadge(r.status)}</td>
          <td>${formatDate(r.updated_at)}</td>
          <td class="row-actions">
            <a href="#/article/${esc(r.slug)}">${r.status === "published" ? "見る" : "プレビュー"}</a>
            ${EDITABLE.includes(r.status) ? `<a href="#/community/edit/${esc(r.id)}">直す</a>` : ""}
          </td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">まだ記事がありません。</div>`}
    </section>

    <section class="app-sec">
      <h2 class="app-h2">分配額</h2>
      ${earns.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>対象月</th><th>直接クリック</th><th>間接クリック</th><th>ポイント</th><th>分配額</th></tr></thead>
        <tbody>${earns.map(e => `<tr>
          <td>${esc(e.month.slice(0, 7).replace("-", "年"))}月</td>
          <td class="num">${e.direct_clicks}</td><td class="num">${e.assisted_clicks}</td>
          <td class="num">${Number(e.points).toFixed(1)}</td>
          <td class="num">${e.amount_yen == null ? `<span class="fine">報酬確定待ち</span>` : `¥${e.amount_yen.toLocaleString("ja-JP")}`}</td>
        </tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">まだクリックの記録がありません。</div>`}
      <p class="fine">分配額は楽天アフィリエイトの報酬が確定してから計算されます。自分で押したクリックは数えません。</p>
    </section>
  </div>`;

  el.querySelector("#signout")!.addEventListener("click", () => void db!.auth.signOut());
  const pf = el.querySelector<HTMLFormElement>("#profile-form")!;
  pf.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(pf);
    const { error } = await db!.from("profiles").upsert({
      user_id: user.id,
      display_name: String(fd.get("display_name") ?? "").trim(),
      bio: String(fd.get("bio") ?? "").trim(),
    });
    el.querySelector("#profile-msg")!.textContent = error ? `保存できませんでした: ${error.message}` : "保存しました";
  });
  return "自分の記事";
}

/* ---------- 記事を書く・直す ---------- */
const secEditor = (s: Partial<ArticleSection> = {}) => `
  <fieldset class="sec-editor">
    <legend>セクション</legend>
    <label>見出し<input name="heading" maxlength="60" value="${esc(s.heading ?? "")}"></label>
    <label>本文(空行で段落を分けます)<textarea name="body" rows="6">${esc((s.body ?? []).join("\n\n"))}</textarea></label>
    <label>箇条書き(任意・1行に1つ)<textarea name="points" rows="3">${esc((s.points ?? []).join("\n"))}</textarea></label>
    <label>ワンポイント(任意)<input name="tip" maxlength="200" value="${esc(s.tip ?? "")}"></label>
    <button class="btn-link" type="button" data-remove-sec>このセクションを削除</button>
  </fieldset>`;

async function renderEditor(el: HTMLElement, user: User, id: string | null): Promise<string> {
  const [{ data: profile }, { data: accepted }, existing] = await Promise.all([
    db!.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
    db!.rpc("has_accepted_terms"),
    id ? db!.from("articles").select(ARTICLE_SELECT).eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  if (!profile) {
    el.innerHTML = head("記事を書く") + `<div class="wrap app-body">${notice('先に<a href="#/community/mine">表示名を登録</a>してください。')}</div>`;
    return "記事を書く";
  }
  const row = existing.data as unknown as DbArticle | null;
  if (id && (!row || row.author_id !== user.id || !EDITABLE.includes(row.status))) {
    el.innerHTML = head("記事を直す") + `<div class="wrap app-body">${notice("この記事は直せません(公開後の記事は運営に修正を依頼してください)。", "warn")}</div>`;
    return "記事を直す";
  }
  const a = row ? toArticle(row) : null;
  const chosen = new Set(a?.related ?? []);

  el.innerHTML = head(id ? "記事を直す" : "記事を書く", `署名: ${profile.display_name}`) + `
  <div class="wrap app-body app-narrow">
    ${row?.status === "rejected" && row.review_note ? notice(`差し戻し理由: ${esc(row.review_note)}`, "warn") : ""}
    <form class="form" id="editor" novalidate>
      <label>種類<select name="kind">${KINDS.map(k => `<option${a?.kind === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>
      <label>タイトル(80文字まで)<input name="title" required maxlength="80" value="${esc(a?.title ?? "")}"></label>
      <label>一覧に出す説明(160文字まで)<input name="summary" required maxlength="160" value="${esc(a?.summary ?? "")}"></label>
      <label>リード文(600文字まで)<textarea name="lead" required maxlength="600" rows="3">${esc(a?.lead ?? "")}</textarea></label>

      <div id="sec-list">${(a?.sections.length ? a.sections : [{}]).map(secEditor).join("")}</div>
      <button class="btn btn-outline" type="button" id="add-sec">+ セクションを追加</button>

      <fieldset class="picker">
        <legend>紹介する商品(${MAX_PRODUCTS}つまで・選定基準${site.passScore}点以上の掲載商品のみ)</legend>
        ${site.products.map(p => `<label class="pick"><input type="checkbox" name="products" value="${esc(p.id)}"${chosen.has(p.id) ? " checked" : ""}>
          <span>${esc(p.name)}</span><small>${p.score}点</small></label>`).join("")}
      </fieldset>

      ${accepted ? `<p class="fine">寄稿者規約(${TERMS.version}版)に同意済みです。</p>` : `
      <label class="check"><input type="checkbox" name="agree"> <span><a href="#/terms/creator" target="_blank">寄稿者規約</a>を読み、同意します(20歳以上であることを含む)。審査に出すときに必要です。</span></label>`}

      <div id="editor-msg" role="status"></div>
      <div class="app-actions">
        <button class="btn btn-outline" type="submit" value="draft">下書き保存</button>
        <button class="btn btn-gold" type="submit" value="pending_review">審査に出す</button>
      </div>
    </form>
  </div>`;

  const form = el.querySelector<HTMLFormElement>("#editor")!;
  const secList = el.querySelector<HTMLElement>("#sec-list")!;
  const msg = el.querySelector<HTMLElement>("#editor-msg")!;

  el.querySelector("#add-sec")!.addEventListener("click", () => secList.insertAdjacentHTML("beforeend", secEditor()));
  secList.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest("[data-remove-sec]");
    if (b && secList.children.length > 1) b.closest("fieldset")?.remove();
  });
  form.addEventListener("change", e => {
    const t = e.target as HTMLInputElement;
    if (t.name === "products" && t.checked && form.querySelectorAll('input[name="products"]:checked').length > MAX_PRODUCTS) {
      t.checked = false;
      msg.innerHTML = notice(`紹介できる商品は${MAX_PRODUCTS}つまでです。`, "warn");
    }
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const status = ((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "pending_review" ? "pending_review" : "draft";
    const fd = new FormData(form);
    const text = (k: string) => String(fd.get(k) ?? "").trim();

    const sections: ArticleSection[] = [...secList.querySelectorAll<HTMLFieldSetElement>(".sec-editor")].flatMap(fs => {
      const v = (n: string) => (fs.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${n}"]`)?.value ?? "").trim();
      const heading = v("heading");
      const body = v("body").split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
      const points = v("points").split("\n").map(t => t.trim()).filter(Boolean);
      const tip = v("tip");
      if (!heading && body.length === 0) return [];
      return [{ heading, body, ...(points.length ? { points } : {}), ...(tip ? { tip } : {}) }];
    });
    const codes = fd.getAll("products").map(String);

    const errors: string[] = [];
    if (!text("title")) errors.push("タイトルを入力してください");
    if (!text("summary")) errors.push("一覧に出す説明を入力してください");
    if (!text("lead")) errors.push("リード文を入力してください");
    if (status === "pending_review") {
      if (sections.length === 0 || sections.some(s => !s.heading || s.body.length === 0)) errors.push("見出しと本文のあるセクションが1つ以上必要です");
      if (codes.length === 0) errors.push("紹介する商品を1つ以上選んでください");
      if (!accepted && fd.get("agree") !== "on") errors.push("審査に出すには寄稿者規約への同意が必要です");
    }
    if (errors.length) { msg.innerHTML = notice(errors.map(esc).join("<br>"), "warn"); return; }

    form.querySelectorAll("button").forEach(b => (b.disabled = true));
    try {
      if (status === "pending_review" && !accepted) {
        const { data: version } = await db!.rpc("current_terms_version");
        const { error } = await db!.from("terms_acceptances").insert({ user_id: user.id, version });
        if (error && error.code !== "23505") throw error; // 23505 = 同意済み
      }

      const firstColl = site.products.find(p => p.id === codes[0])?.coll ?? null;
      const payload = {
        kind: text("kind"), title: text("title"), summary: text("summary"), lead: text("lead"),
        sections, jump_collection_key: firstColl, status, author_id: user.id,
      };
      const saved = id
        ? await db!.from("articles").update(payload).eq("id", id).select("id").single()
        : await db!.from("articles")
            .insert({ ...payload, slug: `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` })
            .select("id").single();
      if (saved.error) throw saved.error;
      const articleId = (saved.data as { id: string }).id;

      // 紹介する商品を入れ替える
      const del = await db!.from("article_products").delete().eq("article_id", articleId);
      if (del.error) throw del.error;
      if (codes.length) {
        const { data: prods, error } = await db!.from("products").select("id, code").in("code", codes);
        if (error) throw error;
        const idByCode = new Map((prods as { id: string; code: string }[]).map(p => [p.code, p.id]));
        const rows = codes.flatMap((c, i) => (idByCode.has(c) ? [{ article_id: articleId, product_id: idByCode.get(c)!, position: i }] : []));
        const ins = await db!.from("article_products").insert(rows);
        if (ins.error) throw ins.error;
      }
      location.hash = "#/community/mine";
    } catch (err) {
      msg.innerHTML = notice(`保存できませんでした: ${esc((err as { message?: string }).message ?? err)}`, "warn");
      form.querySelectorAll("button").forEach(b => (b.disabled = false));
    }
  });
  return id ? "記事を直す" : "記事を書く";
}

/* ---------- 審査(管理者) ---------- */
async function renderReview(el: HTMLElement, _user: User): Promise<string> {
  const { data: isAdmin } = await db!.rpc("is_admin");
  if (!isAdmin) {
    el.innerHTML = head("審査") + `<div class="wrap app-body">${notice("管理者だけが使えるページです。", "warn")}</div>`;
    return "審査";
  }
  const { data } = await db!.from("articles").select(ARTICLE_SELECT).eq("status", "pending_review").order("updated_at");
  const rows = (data ?? []) as unknown as DbArticle[];

  el.innerHTML = head("審査", "審査待ちの寄稿記事です。プレビューで内容を確認してから承認してください。") + `
  <div class="wrap app-body">
    ${rows.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>タイトル</th><th>寄稿者</th><th>申請日</th><th></th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td>${esc(r.title)}<div class="fine">${esc(r.summary)}</div></td>
        <td>${esc(r.profiles?.display_name ?? "")}</td>
        <td>${formatDate(r.updated_at)}</td>
        <td class="row-actions">
          <a href="#/article/${esc(r.slug)}" target="_blank">プレビュー</a>
          <button class="btn-link" data-approve="${esc(r.id)}">承認して公開</button>
          <button class="btn-link danger" data-reject="${esc(r.id)}">差し戻す</button>
        </td></tr>`).join("")}</tbody></table></div>`
    : `<div class="empty">審査待ちの記事はありません。</div>`}
    <div id="review-msg" role="status"></div>
  </div>`;

  // この画面の要素に付ける(画面を描き直すと要素ごと消えるので、ハンドラが溜まらない)
  el.querySelector(".app-body")!.addEventListener("click", async e => {
    const t = e.target as HTMLElement;
    const approve = t.closest<HTMLElement>("[data-approve]")?.dataset.approve;
    const reject = t.closest<HTMLElement>("[data-reject]")?.dataset.reject;
    if (!approve && !reject) return;
    const now = new Date().toISOString();
    let update: Record<string, unknown>;
    if (approve) {
      update = { status: "published", published_at: now, reviewed_at: now, review_note: null };
    } else {
      const note = prompt("差し戻しの理由(寄稿者に表示されます)");
      if (!note) return;
      update = { status: "rejected", reviewed_at: now, review_note: note };
    }
    const { error } = await db!.from("articles").update(update).eq("id", approve ?? reject!);
    if (error) el.querySelector("#review-msg")!.innerHTML = notice(esc(error.message), "warn");
    else void renderReview(el, _user);
  });
  return "審査";
}

/* ---------- 寄稿者規約 ---------- */
function renderTerms(el: HTMLElement): string {
  el.innerHTML = head("寄稿者規約", `「集まる」で記事を書く方と運営者との約束です。施行日: ${formatDate(TERMS.effective)}`) + `
  <div class="wrap app-body app-narrow terms">
    <ol class="terms-list">${TERMS_ARTICLES.map((a, i) => `
      <li id="terms-${i + 1}">
        <h2>第${i + 1}条 ${esc(a.title)}</h2>
        <ol>${a.items.map(t => `<li>${esc(t)}</li>`).join("")}</ol>
      </li>`).join("")}
    </ol>
    <p class="fine">版: ${esc(TERMS.version)}</p>
    <div class="app-actions"><a class="btn btn-gold" href="#/community/new">記事を書く</a><a class="btn btn-outline" href="#/community">集まるトップへ</a></div>
  </div>`;
  return "寄稿者規約";
}
