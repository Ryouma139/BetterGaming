# 画面 × テーブル × コード 対応表

各画面が「どのテーブル・ビュー・関数を読み書きしているか」と「どのファイルで描いているか」の一覧。
スクリーンショットは [screens/](screens/) に置いてある(2026-12-02、幅1280px、ローカルの開発サーバーで撮影)。

- **読** = select / 関数の呼び出し、**書** = insert / update / delete / upsert
- ビュー・関数の後ろの `(…)` は、その中で使っている元のテーブル
- DB につながらないときは、サイトの表示は `src/data.ts` の内容で代わりに行う([src/site.ts](../src/site.ts) の `staticSite`)

---

## 共通: サイトの起動時に読むもの

サイトの画面(管理画面以外)はすべて、起動時に [src/site.ts](../src/site.ts) の `loadSite()` で読んだデータを使う。

| 読み込むもの | 種類 | 元のテーブル | 使われる画面 |
|---|---|---|---|
| `published_products` | ビュー | products, product_genres, genres, score_runs, score_items, product_snapshots, site_settings | 商品カード全般、今週の注目、記事で紹介した商品、記事エディタの商品選択 |
| `articles`(+ `profiles`, `article_products`, `products`) | テーブル | — | 読みもの、記事ページ |
| `genres` | テーブル | — | ジャンルの絞り込み |
| `criteria` / `criterion_levels` | テーブル | — | 選定基準、スコア内訳 |
| `site_settings`(pass_score, sns, manual_ranking) | テーブル | — | 80点の基準、フォロー、ランキングの編集部の順 |
| `public_ranking()` | 関数 | clicks, products | 人気アイテムランキング |
| `public_creator_ranking()` | 関数 | clicks, products, articles, profiles | 寄稿者の影響力ランキング |
| `product_endorsements` | ビュー | article_products, articles, profiles, products | 商品カードの「○人が推薦」 |

「楽天で見る」を押すと、どの画面でも `record_click()`(→ **clicks に書く**)を呼ぶ([src/db.ts](../src/db.ts) の `recordClick`、[src/main.ts](../src/main.ts) の `onAffiliateClick`)。

---

## 1. サイト(閲覧者向け)

### 1-1. トップページ `/`

![トップページ(全体)](screens/00-top-full.png)

| 部分 | スクリーンショット | 読むもの | コード |
|---|---|---|---|
| 今週の注目(ヒーロー) | [01-top-hero](screens/01-top-hero.png) | published_products | [main.ts](../src/main.ts) `renderRacecard` |
| ジャンルで絞り込み | [01-top-hero](screens/01-top-hero.png) | genres | [main.ts](../src/main.ts) `renderGenreChips` |
| コレクション | [03-top-collections](screens/03-top-collections.png) | published_products(件数)、コレクションの定義は `src/data.ts` | [main.ts](../src/main.ts) `renderCollections`、[icons.ts](../src/icons.ts) |
| 厳選アイテム | [02-top-items](screens/02-top-items.png) | published_products, product_endorsements, criteria | [main.ts](../src/main.ts) `renderGrid` / `productCard` |
| 人気アイテムランキング TOP5 | [04-top-ranking](screens/04-top-ranking.png) | public_ranking()、site_settings(manual_ranking) | [main.ts](../src/main.ts) `renderRanking` |
| 寄稿者の影響力ランキング | [04-top-ranking](screens/04-top-ranking.png) | public_creator_ranking() | [creator-rank.ts](../src/creator-rank.ts)、[main.ts](../src/main.ts) `renderCreatorRanking` |
| 読みもの | [05-top-guide](screens/05-top-guide.png) | articles, profiles | [main.ts](../src/main.ts) `renderArticles`、[util.ts](../src/util.ts) `articleCard` |
| 集まるの案内 | [06-top-gather](screens/06-top-gather.png) | — | [index.html](../index.html) |

画面の骨組みは [index.html](../index.html)、見た目は [src/style.css](../src/style.css)。

### 1-2. 商品カード

| 通常 | 推薦あり |
|---|---|
| ![商品カード](screens/07-product-card.png) | ![推薦ありの商品カード](screens/07b-product-card-endorsed.png) |

| 表示 | 読むもの |
|---|---|
| 画像・名前・説明・ジャンル・コレクション | published_products(products, product_genres, genres) |
| 選定スコア・スコア内訳と根拠 | published_products(score_runs, score_items)、criteria |
| ★・レビュー件数・価格・価格の確認日 | published_products(product_snapshots) |
| ★ ○人が推薦・推しコメント | product_endorsements(article_products, articles, profiles) |

コード: [main.ts](../src/main.ts) `productCard` / `endorsementBlock`。スコアの計算は [scoring.ts](../src/scoring.ts)。

### 1-3. 記事ページ `/#/article/<識別子>`

![記事ページ](screens/08-article.png)

| 読む / 書く | もの |
|---|---|
| 読 | `src/data.ts` の運営記事 → なければ articles(+ profiles, article_products, products)。未公開の記事は本人と管理者だけに返る(RLS) |
| 読 | published_products, product_endorsements(この記事で紹介したアイテム) |
| 書 | clicks(`record_click()`、記事の中のクリックは「直接」) |

コード: [main.ts](../src/main.ts) `route` / `renderArticleView`、[db.ts](../src/db.ts) `fetchArticleBySlug`

### 1-4. オッズリーグ `/#/league[/YYYY-MM]`

![オッズリーグ](screens/09-league.png)

| 部分 | 読むもの |
|---|---|
| 月の切り替え | `league_months()`(clicks) |
| 商品の総合ランキング・伸び率ランキング | `league_products(月)`(clicks, products, published_products) |
| 寄稿者の影響力ランキング | `league_creators(月)`(clicks, articles, products, profiles) |

コード: [league.ts](../src/league.ts) `renderLeague`。DB: [20261205000000_odds_league.sql](../db/migrations/20261205000000_odds_league.sql)

### 1-5. 選定基準 `/#/criteria[/<項目>]`

![選定基準](screens/10-criteria.png)

読: criteria, criterion_levels, site_settings(pass_score)。コード: [main.ts](../src/main.ts) `renderBars`、[index.html](../index.html) `#criteria-view`

### 1-6. フォロー `/#/follow`

![フォロー](screens/11-follow.png)

読: site_settings(sns)。コード: [main.ts](../src/main.ts) `renderSns`

### 1-7. 運営者情報・プライバシーポリシー・お問い合わせ `/#/about`、`/#/privacy`、`/#/contact`

| 運営者情報 | プライバシーポリシー | お問い合わせ |
|---|---|---|
| ![運営者情報](screens/16-about.png) | ![プライバシーポリシー](screens/17-privacy.png) | ![お問い合わせ](screens/18-contact.png) |

DB は使わない。運営者名・連絡先と本文は [legal.ts](../src/legal.ts)、ルーティングは [main.ts](../src/main.ts) `route`

---

## 2. 集まる(寄稿者向け)

ルーティングは [community.ts](../src/community.ts) `renderApp`。ログインは Neon Auth([login.ts](../src/login.ts) `mountOtpLogin`)。

### 2-1. 集まるトップ `/#/community`

![集まるトップ](screens/12-community.png)

読: articles(公開中の寄稿記事 + profiles, article_products, products)、public_creator_ranking()。
コード: [community.ts](../src/community.ts) `renderHub`、[db.ts](../src/db.ts) `fetchCommunityArticles`

### 2-2. ログイン `/#/community/login`

![ログイン](screens/13-community-login.png)

DB のテーブルは使わない(Neon Auth の確認コード)。コード: [login.ts](../src/login.ts)

### 2-3. 自分の記事・分配額 `/#/community/mine`(ログインが必要)

| 読む / 書く | もの |
|---|---|
| 読 | profiles(表示名・ひとこと)、articles(自分の記事)、`is_admin()`(admins) |
| 読 | `my_earnings()` → author_monthly_earnings ビュー(clicks, articles, revenue_months) |
| 書 | profiles(upsert: 表示名・ひとことの登録) |

コード: [community.ts](../src/community.ts) `renderMine`

### 2-4. 記事を書く・直す `/#/community/new`、`/#/community/edit/<id>`(ログインが必要)

| 読む / 書く | もの |
|---|---|
| 読 | profiles、`has_accepted_terms()`(terms_acceptances)、articles(直す記事)、published_products(商品の選択肢) |
| 書 | terms_acceptances(規約に同意して審査に出すとき。版は `current_terms_version()`) |
| 書 | articles(insert / update。寄稿者が変えてはいけない項目は `guard_author_article_update` トリガーで止める) |
| 書 | article_products(紹介する商品と推しコメント。変更すると `log_endorsement` トリガーで **endorsement_events** に履歴が残る) |

コード: [community.ts](../src/community.ts) `renderEditor`、[editor.ts](../src/editor.ts) `replaceArticleProducts` ほか(管理画面と共通の部品)

### 2-5. 寄稿者規約 `/#/terms/creator`

![寄稿者規約](screens/14-terms-creator.png)

DB は使わない。本文は [terms.ts](../src/terms.ts)、描画は [community.ts](../src/community.ts) `renderTerms`

---

## 3. 管理画面 `/admin/`

骨組みは [admin/index.html](../admin/index.html)、処理は [src/admin.ts](../src/admin.ts)。管理者でログインしたときだけ使える(`is_admin()` → admins)。

![管理者ログイン](screens/15-admin-login.png)

ログイン後の画面は、メールの確認コードが必要なため撮影していない。

| 画面 | URL | 読むもの | 書くもの | 関数 |
|---|---|---|---|---|
| 記事の一覧 | `#/articles` | articles(+ profiles) | — | `renderList` |
| 審査待ちの件数(メニュー) | — | articles(status = pending_review) | — | `refreshPendingCount` |
| 承認・差し戻し・削除 | 一覧・編集から | articles | articles(update / delete) | `approve` / `reject` / `removeArticle` |
| 記事の編集・新規 | `#/articles/<id>`、`#/articles/new` | articles、published_products、products | articles、article_products(→ endorsement_events) | `renderEditor` |
| 商品の一覧 | `#/products` | admin_products ビュー(products, product_genres, genres, score_runs, score_items, product_snapshots, article_products, clicks, site_settings) | products(状態: 候補 → 採用 → 公開 / 不採用 / 公開停止)。不採用の削除は `delete_rejected_product()`(→ products と紐づく全テーブル、deleted_products) | `renderProducts` / `changeProductStatus` / `deleteProduct` |
| 商品の詳細 | `#/products/<code>` | admin_products、article_products(+ articles, profiles)、product_article_influence ビュー(clicks, products, articles, profiles)、endorsement_events | products(状態)、不採用の削除(`delete_rejected_product()`) | `renderProductDetail` / `deleteProduct` |
| 寄稿者 | `#/creators` | creator_stats ビュー(profiles, articles, article_products, clicks, author_monthly_earnings)、article_products(+ products, articles)、author_monthly_earnings | — | `renderCreators` |

---

## 4. 画面を持たないもの(コマンド・手作業)

| 作業 | 書くテーブル | コード |
|---|---|---|
| `npm run db:sync`(商品の自動採点と反映) | genres, products, product_genres, product_snapshots, score_runs, score_items | [scripts/db-sync.ts](../scripts/db-sync.ts)、[scripts/sync-products.ts](../scripts/sync-products.ts)、[src/scoring.ts](../src/scoring.ts) |
| `npm run db:migrate` | 全テーブルの定義 | [scripts/db-migrate.ts](../scripts/db-migrate.ts)、[db/migrations/](../db/migrations/) |
| 確定報酬の登録(毎月・SQL で手入力) | revenue_months | — |
| 管理者の登録(SQL で手入力) | admins | — |
| 寄稿者への振り込みの記録 | payouts(画面からは未使用) | — |

---

## 5. テーブルから引く(逆引き)

| テーブル | 読む画面 | 書く画面・処理 |
|---|---|---|
| products | ほぼ全画面(ビュー経由) | 管理: 商品の一覧・詳細、db:sync |
| product_genres / genres | 商品カード、ジャンルの絞り込み | db:sync |
| product_snapshots | 商品カード(価格・★) | db:sync |
| score_runs / score_items | 商品カード(スコア)、管理: 商品 | db:sync |
| criteria / criterion_levels | 選定基準、スコア内訳 | マイグレーション(seed) |
| site_settings | トップ、選定基準、フォロー | マイグレーション(seed) |
| articles | 読みもの、記事、集まる、管理: 記事 | 集まる: 記事を書く、管理: 記事 |
| article_products | 記事、商品カード(推薦)、管理: 商品の詳細・寄稿者 | 集まる: 記事を書く、管理: 記事の編集 |
| endorsement_events | 管理: 商品の詳細(推薦の履歴) | article_products の変更時にトリガーで自動 |
| profiles | 寄稿者名の出る画面すべて、自分の記事 | 自分の記事(表示名の登録) |
| terms_acceptances | 記事を書く(同意済みか) | 記事を書く(審査に出すとき) |
| clicks | ランキング、オッズリーグ、分配額、管理: 商品・寄稿者(すべて関数・ビュー経由) | 「楽天で見る」(`record_click()`) |
| revenue_months | 分配額(author_monthly_earnings 経由) | 手入力 |
| admins | `is_admin()`(管理画面、自分の記事) | 手入力 |
| payouts | — | — |
| deleted_products | db:sync(削除済みの商品を飛ばす) | 管理: 不採用の商品の削除(`delete_rejected_product()`) |
