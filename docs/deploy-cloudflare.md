# Cloudflare Pages での公開手順(GitHub 連携)

GitHub の `main` ブランチに push するたびに、Cloudflare が自動でビルドして公開する。

## 0. 公開の前に

- [ ] [src/legal.ts](../src/legal.ts) の `OPERATOR` に **運営者名** と **お問い合わせ用のメールアドレス** を入れる(空のままだと「準備中」と表示される)
- [ ] `npm run build` が通ることを確認して、`main` に push する

## 1. Cloudflare でプロジェクトを作る

1. Cloudflare のダッシュボード → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. GitHub を連携し、リポジトリ `BetterGaming` を選ぶ
3. ビルドの設定:

| 項目 | 値 |
|---|---|
| Production branch | `main` |
| Framework preset | `Vite`(または None) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | (空欄) |

4. **Environment variables**(Production と Preview の両方):

| 名前 | 値 |
|---|---|
| `VITE_NEON_DATABASE_URL` | `.env` と同じ値(Data API の https の URL。公開してよい値) |
| `NODE_VERSION` | `22` |

> `DATABASE_URL`(パスワード入りの接続文字列)は**入れない**。マイグレーションは手元の PC から `npm run db:migrate` で行う。

5. **Save and Deploy**。数分で `https://<プロジェクト名>.pages.dev` に公開される

## 2. Neon Auth に公開先の URL を登録する

登録しないと、公開したサイトでログイン(確認コード)が失敗する。

1. Neon Console → プロジェクト → **Auth** → 設定(Trusted domains / Allowed origins など)
2. `https://<プロジェクト名>.pages.dev` を追加(独自ドメインを使う場合はそれも)

## 3. 公開後の確認

- [ ] トップに商品が出る(出ない場合は環境変数 `VITE_NEON_DATABASE_URL` を確認。変えたら **再デプロイ** が必要。値はビルド時に埋め込まれる)
- [ ] `/admin` → `/admin/` に転送され、管理者でログインできる
- [ ] 「集まる」でログインできる
- [ ] フッターの 運営者情報・プライバシーポリシー・お問い合わせ が開く
- [ ] 「楽天で見る」を押すと楽天に移動し、管理画面の商品の詳細にクリックが記録される

## 補足

- `/admin` → `/admin/` の転送は Cloudflare Pages が自動で行う(`dist/admin/index.html` があるため)
- 応答ヘッダーは [public/_headers](../public/_headers)。`/admin/*` には検索エンジン除けの `X-Robots-Tag` を付けている
- 画面は `#/…` のハッシュで切り替えるので、SPA 用の `_redirects` は不要
- 独自ドメインは Pages プロジェクトの **Custom domains** から追加する。追加したら Neon Auth にも登録する
