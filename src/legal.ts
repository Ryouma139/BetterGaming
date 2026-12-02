/* ============================================================
   運営者情報・プライバシーポリシー・お問い合わせ
     #/about     運営者情報
     #/privacy   プライバシーポリシー
     #/contact   お問い合わせ
   - 運営者の名前・連絡先は OPERATOR の1か所だけを書き換える
   - 未記入(空文字)の項目は「準備中」と表示する
   - 集める情報や外部サービスを変えたら、PRIVACY_SECTIONS も直して updated を更新する
   ============================================================ */
import { esc, formatDate } from "./util";

export const OPERATOR = {
  /** サイト名 */
  site: "BETTER GAMING",
  /** 運営者名(個人の場合は氏名または屋号) TODO: 記入する */
  name: "R",
  /** お問い合わせ先のメールアドレス TODO: 記入する(個人のメールとは別のアドレスがおすすめ) */
  email: "tryoma0227@outlook.com",
  /** 所在地(任意。個人の場合は「請求があれば遅滞なく開示します」としてもよい) */
  address: "福岡県",
} as const;

export const PRIVACY = {
  effective: "2026-12-02",
  updated: "2026-12-02",
} as const;

export const isLegalRoute = (hash: string): boolean => /^#\/(about|privacy|contact)$/.test(hash);

const blank = (v: string) => (v.trim() ? esc(v) : `<span class="fine">準備中</span>`);
const mail = () => (OPERATOR.email.trim()
  ? `<a href="mailto:${esc(OPERATOR.email)}">${esc(OPERATOR.email)}</a>`
  : `<span class="fine">準備中</span>`);

const head = (en: string, title: string, lead = "") => `
  <div class="app-head">
    <div class="wrap">
      <nav class="crumbs" aria-label="パンくず"><a href="#top">ホーム</a><span aria-hidden="true">/</span><span>${esc(title)}</span></nav>
      <div class="en">${esc(en)}</div>
      <h1>${esc(title)}</h1>
      ${lead ? `<p>${esc(lead)}</p>` : ""}
    </div>
  </div>`;

const links = `
  <div class="app-actions">
    <a class="btn btn-outline" href="#/about">運営者情報</a>
    <a class="btn btn-outline" href="#/privacy">プライバシーポリシー</a>
    <a class="btn btn-outline" href="#/contact">お問い合わせ</a>
  </div>`;

/* ---------- プライバシーポリシー ---------- */
interface Section { title: string; items: string[] }

const PRIVACY_SECTIONS: Section[] = [
  {
    title: "基本方針",
    items: [
      `${OPERATOR.site}(以下「当サイト」)の運営者(以下「運営者」)は、個人情報の保護に関する法律その他の法令を守り、利用者の情報を以下のとおり取り扱います。`,
    ],
  },
  {
    title: "集める情報",
    items: [
      "「集まる」でログインする方のメールアドレス(ログインの確認コードを送るため)。",
      "寄稿者が登録した表示名・ひとこと、投稿した記事と推しコメント、寄稿者規約への同意の記録。",
      "「楽天で見る」ボタンが押されたこと(押された日時・商品・ボタンの場所・直前に読んだ記事)。閲覧者のIPアドレスやアカウントなど、押した人を特定する情報は記録しません。ただし、寄稿者本人のクリックを分配の計算から除くため、ログイン中の寄稿者が自分の記事から押した場合は「本人のクリック」であることだけを記録します。",
      "寄稿者への分配金を振り込む際の、氏名・振込先口座など支払いに必要な情報(振り込みの対象になった方にだけ、別途お知らせのうえいただきます)。",
      "お問い合わせの際にいただいたメールアドレスと内容。",
    ],
  },
  {
    title: "使う目的",
    items: [
      "ログインと本人確認、記事の投稿・審査・掲載のため。",
      "寄稿者への収益の分配額の計算と支払いのため。",
      "商品のランキング、オッズリーグ、寄稿者の影響力ランキングの集計のため(サイトに表示するのは表示名と集計結果だけです)。",
      "お問い合わせへの回答、規約に反する行為への対応、サイトの改善のため。",
    ],
  },
  {
    title: "ブラウザに保存する情報",
    items: [
      "ログインの状態を保つ情報と、ログイン後に元のページへ戻るための情報を、ブラウザ(ローカルストレージまたは Cookie)に保存します。",
      "直前に読んだ記事と時刻を、タブを閉じると消える領域(セッションストレージ)に保存します。記事を読んでから30分以内のクリックを、その記事の成果として数えるためです。",
      "当サイトはアクセス解析ツールや広告配信のための Cookie を使いません。",
    ],
  },
  {
    title: "外部のサービス",
    items: [
      "当サイトは楽天アフィリエイトに参加しています。「楽天で見る」から楽天市場に移動すると、成果の計測のため、楽天グループ株式会社が Cookie などで情報を取得します。取り扱いは楽天グループ株式会社のプライバシーポリシーに従います。",
      "サイトの配信に Cloudflare(Cloudflare, Inc.、米国)を、データベースとログインに Neon(Databricks, Inc. のサービス、米国。データはシンガポールのサーバーに保存)を使っています。これらの事業者には、サービスの提供に必要な範囲で通信の記録(IPアドレスなど)や保存したデータが渡ります。",
      "文字の表示に Google Fonts(Google LLC、米国)を使っており、ページを開くと Google のサーバーに接続します。",
      "米国・シンガポールには日本と同じ水準の個人情報保護の法律はありませんが、各事業者は自社のプライバシーポリシーに基づいて安全管理を行っています。",
    ],
  },
  {
    title: "第三者への提供",
    items: [
      "法令に基づく場合を除き、本人の同意なく個人情報を第三者に提供しません。",
    ],
  },
  {
    title: "安全管理",
    items: [
      "データベースの読み書きの権限をデータベース側で制限し、寄稿者は自分の情報と記事だけを、閲覧者は公開中の情報だけを読み書きできるようにしています。",
      "管理画面は、管理者として登録したアカウントだけが使えます。",
    ],
  },
  {
    title: "開示・訂正・削除のご請求",
    items: [
      "ご自身の情報の開示・訂正・利用停止・削除をご希望の方は、お問い合わせ先までご連絡ください。ご本人であることを確認したうえで、遅滞なく対応します。",
      "表示名・ひとことは「集まる」の「自分の記事・分配額」からいつでも変更できます。",
    ],
  },
  {
    title: "このポリシーの変更",
    items: [
      "内容を変更する場合は、このページでお知らせします。",
    ],
  },
];

function renderAbout(el: HTMLElement): string {
  el.innerHTML = head("About", "運営者情報") + `
  <div class="wrap app-body app-narrow terms">
    <table class="legal-table">
      <tr><th>サイト名</th><td>${esc(OPERATOR.site)}</td></tr>
      <tr><th>運営者</th><td>${blank(OPERATOR.name)}</td></tr>
      <tr><th>所在地</th><td>${OPERATOR.address.trim() ? esc(OPERATOR.address) : "請求があった場合は遅滞なく開示します"}</td></tr>
      <tr><th>お問い合わせ</th><td>${mail()}(<a href="#/contact">お問い合わせ</a>)</td></tr>
      <tr><th>サイトの内容</th><td>競馬・競艇・競輪・麻雀・ポーカー・ゲームを楽しむ人のための道具を、自動採点で80点以上のものだけ選んで紹介するセレクトメディアです。</td></tr>
      <tr><th>広告について</th><td>当サイトは楽天アフィリエイトに参加しており、紹介した商品の購入により収益を得ることがあります。紹介する商品は<a href="#/criteria">選定基準</a>に基づく自動採点で選んでおり、メーカーや販売店からの依頼はスコアに影響しません。</td></tr>
    </table>
    ${links}
  </div>`;
  return "運営者情報";
}

function renderPrivacy(el: HTMLElement): string {
  el.innerHTML = head("Privacy Policy", "プライバシーポリシー", `制定日: ${formatDate(PRIVACY.effective)} ・ 最終更新日: ${formatDate(PRIVACY.updated)}`) + `
  <div class="wrap app-body app-narrow terms">
    <ol class="terms-list">${PRIVACY_SECTIONS.map((s, i) => `
      <li id="privacy-${i + 1}">
        <h2>${i + 1}. ${esc(s.title)}</h2>
        <ol>${s.items.map(t => `<li>${esc(t)}</li>`).join("")}</ol>
      </li>`).join("")}
    </ol>
    <p>お問い合わせ先: ${blank(OPERATOR.name)} ・ ${mail()}</p>
    ${links}
  </div>`;
  return "プライバシーポリシー";
}

function renderContact(el: HTMLElement): string {
  el.innerHTML = head("Contact", "お問い合わせ", "サイトの内容、寄稿、掲載商品、個人情報の取り扱いについてのご連絡はこちらへ。") + `
  <div class="wrap app-body app-narrow terms">
    <p>メール: ${mail()}</p>
    <ul>
      <li>返信まで数日いただくことがあります。</li>
      <li>商品の価格・在庫・配送・返品については、楽天市場の各ショップへお問い合わせください。当サイトでは販売を行っていません。</li>
      <li>商品の掲載のご依頼はお受けしていません(掲載は<a href="#/criteria">選定基準</a>に基づく自動採点で決まります)。</li>
      <li>いただいた情報は、<a href="#/privacy">プライバシーポリシー</a>に沿って回答のためだけに使います。</li>
    </ul>
    ${links}
  </div>`;
  return "お問い合わせ";
}

export function renderLegal(hash: string, el: HTMLElement): string {
  if (hash === "#/about") return renderAbout(el);
  if (hash === "#/privacy") return renderPrivacy(el);
  return renderContact(el);
}
