-- このファイルは scripts/generate-seed.ts が src/data.ts から生成しています。直接編集しないでください。
-- 生成: npm run db:seed
begin;

insert into genres (name, sort_order) values
  ('競馬', 0),
  ('競艇', 1),
  ('競輪', 2),
  ('麻雀', 3),
  ('ポーカー', 4),
  ('ゲーム', 5);

insert into collections (key, name_en, name_ja, sort_order) values
  ('RACE', 'RACE & VIEW', '観戦グッズ', 0),
  ('BOOKS', 'BOOKS & DATA', '書籍・データ', 1),
  ('DESK', 'DESK & GEAR', '環境改善', 2),
  ('GAME', 'GAME & HOBBY', 'ゲーム用品', 3),
  ('DAILY', 'DAILY SELECT', '日常アイテム', 4);

insert into criteria (key, label, max_points, description, sort_order) values
  ('relevance', 'ターゲットとの関連性', 25, 'コレクションの基礎点(6〜10点)に、商品名・説明に含まれる競技や観戦・予想・対局の関連語(1語3点・最大9点)と、対象ジャンルの数(2〜6点)を足します。', 0),
  ('quality', '実用性・品質', 20, '楽天のレビュー平均(★)を、件数が少ないほど★4.0に近づける補正をしてから点数にします。補正後の★3.5で0点、★4.5で満点です。', 1),
  ('review', 'レビュー・評価', 15, 'レビュー件数を対数で点数にします(3,000件で満点)。★4.0未満の商品は半分にします。', 2),
  ('price', '価格の妥当性', 15, '同じコレクションの商品の価格の中央値と比べます。中央値と同じなら12点で、価格が2倍になるごとに4点引き、半額になるごとに4点足します。', 3),
  ('unique', '独自性・トレンド', 15, 'サイト内でまだ商品の少ないジャンル(3〜9点)とコレクション(2〜6点)の商品ほど高くします。品ぞろえの穴を埋める商品を評価する項目です。', 4),
  ('brand', 'ブランドとの親和性', 10, '基礎点6点に、商品名・説明に「快適」「疲れにくい」「収支」「入門」など、遊ぶ時間を快適・健全にすることを示す語があれば1語2点(最大4点)を足します。「必勝」「稼げる」など賭けを煽る表現があれば0点です。', 5);

insert into criterion_levels (criterion_key, min_points, max_points, text) values
  ('relevance', 22, 25, '遊びに直結するコレクションで、関連語が3つ以上・対象ジャンルも複数'),
  ('relevance', 16, 21, '関連語がいくつか含まれる'),
  ('relevance', 0, 15, '関連語がほとんど含まれない'),
  ('quality', 18, 20, '補正後の★がおよそ4.4以上'),
  ('quality', 14, 17, '補正後の★がおよそ4.2〜4.4'),
  ('quality', 0, 13, '補正後の★がおよそ4.2未満'),
  ('review', 13, 15, 'レビューがおよそ800件以上'),
  ('review', 9, 12, 'レビューがおよそ100〜800件'),
  ('review', 0, 8, 'レビューがおよそ100件未満、または★4.0未満'),
  ('price', 13, 15, '中央値より安い(およそ9割以下)'),
  ('price', 10, 12, '中央値からおよそ1.5倍まで'),
  ('price', 0, 9, '中央値のおよそ1.5倍を超える'),
  ('unique', 13, 15, '扱いの少ないジャンル・コレクションの商品'),
  ('unique', 9, 12, 'どちらかは扱いが少ない'),
  ('unique', 0, 8, '同じジャンル・コレクションの商品が多い'),
  ('brand', 9, 10, '快適・健全を示す語が2つ以上'),
  ('brand', 7, 8, '快適・健全を示す語が1つ'),
  ('brand', 0, 6, '該当する語がない(6点)。賭けを煽る表現があれば0点');

insert into site_settings (key, value) values
  ('pass_score', '80'::jsonb),
  ('manual_ranking', '["BG-001","BG-006","BG-003","BG-009","BG-013"]'::jsonb),  -- クリックが貯まるまでの手動ランキング(商品コード順)
  ('sns', '[{"name":"楽天ROOM","handle":"@better_gaming","note":"全コレクションを掲載","url":"https://room.rakuten.co.jp/"},{"name":"Instagram","handle":"@better_gaming","note":"写真で見る厳選アイテム","url":"https://www.instagram.com/"},{"name":"Threads","handle":"@better_gaming","note":"観戦メモと新着情報","url":"https://www.threads.net/"}]'::jsonb);

insert into products (id, code, name, collection_key, description, image_url, affiliate_url, status, published_at) values
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', 'BG-001', '観戦用 防水双眼鏡 8×42', 'RACE', '明るい42mmレンズで夕方のナイターも見やすい。首掛けストラップ付き。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/ebest/cabinet/314/4580130921469.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f44f4.dd2f4afe.5a2f44f5.6a69887c/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Febest%2F4580130921469%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now()),
  ('655ef299-6eaf-5765-a8ae-4288ef279839', 'BG-002', '折りたたみ 観戦チェア(ドリンクホルダー付)', 'RACE', '芝生席やスタンド外でも座れる軽量タイプ。収納袋で持ち運びが楽。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/higood/cabinet/10920601/10961914/046-1.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f66ef.f193be2c.5a2f66f0.b91fcc2c/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fhigood%2Fhdgd-046%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now()),
  ('1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', 'BG-003', '競馬の統計学入門(書籍)', 'BOOKS', '回収率・期待値の考え方をやさしく解説。データ派への第一歩に。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/vaboo/cabinet/items/bk0050/im250301965050.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f48ba.c5f429be.5a2f48bb.55eaa69f/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fvaboo%2Fua56260806-0265%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('aa434ec1-faf4-54ee-8c11-c22757b18ed2', 'BG-004', 'ボートレース予想 完全ガイド(書籍)', 'BOOKS', '出走表の見方、進入とスタートの読み方を図解で。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/5807/9784073515807_1_3.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f5f99.c31f6a98.5a2f5f9a.e5b1b834/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbook%2F18290105%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', 'BG-006', '27インチ モニター(フルHD・IPS)', 'DESK', 'レース映像とオッズを並べるサブモニターに。VESA対応。', 'https://tshop.r10s.jp/fpdvision/cabinet/11675626/12618257/14281612/1.jpg?fitin=275:275', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f34c8.6a0c26b0.5a2f34c9.21406ccf/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffpdvision%2Fh27t22c-jp%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now()),
  ('25a64b78-c102-53b1-942f-3601b44fdbc1', 'BG-007', 'モニターアーム デュアル', 'DESK', '2画面を上下・左右に自在配置。机の奥行きが狭くても使える。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/pixiogaming/cabinet/ps2d/ps2dw_top.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f5a8a.b67dd00f.5a2f5a8b.8c47b601/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fpixiogaming%2Fps2d%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('b6863868-9c4e-5100-bcc1-f6a8b66afe1f', 'BG-008', 'ワークチェア(ランバーサポート付)', 'DESK', '長時間の観戦や対局でも腰が疲れにくい。メッシュで蒸れにくい。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/tansu/cabinet/garden/31500047_10a.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f6ecb.0c26339f.5a2f6ecc.d1d88e90/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ftansu%2F31500047%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('0a2bfbaa-4f02-5a80-b648-ab16c499342a', 'BG-009', '全自動麻雀卓(座卓・折りたたみ式)', 'GAME', '洗牌と積み込みを自動化。脚を外せば座卓として使える。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/kikou-shop/cabinet/11265108/11290255/11358695/om01.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f4dfe.2bbbde6a.5a2f4dff.ec60f13f/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fkikou-shop%2Fzd-jfs-jh%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('df3f8da6-3515-59d4-94c7-792b0671fbd7', 'BG-010', '麻雀牌 マット付きセット', 'GAME', '手積み派の入門セット。静音マットで夜でも打ちやすい。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/thnorigin/cabinet/omocha/mjtz/st.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f61d6.2e8455f6.5a2f61d7.1c1ed392/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fthnorigin%2F10000037%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('32cf2f22-4a2e-552f-8c95-47d1ed3ba379', 'BG-011', 'ポーカーチップ 300枚セット', 'GAME', '重みのあるクレイ調チップ。ホームゲームやボードゲーム会に。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/costway/cabinet/gameproduct/ty565432/ty565432bk001.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f6488.86b7c332.5a2f6489.b67104a5/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fcostway%2Fty565432%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'draft', null),
  ('97d4b3bd-84f6-5fe4-821c-534cc0226002', 'BG-012', 'ポーカートーナメントの考え方', 'GAME', '折れにくく水拭きできる。屋外でのカードゲームにも。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/6825/9784434376825_1_4.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f5f99.c31f6a98.5a2f5f9a.e5b1b834/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbook%2F18538641%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now()),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', 'BG-013', 'ノイズキャンセリング イヤホン', 'DAILY', '場内の雑音を抑えて実況に集中。通勤中のレース中継にも。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/braveyoung/cabinet/soundpeats/air5proplus/0.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f5314.d7428de1.5a2f5315.896a2420/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbraveyoung%2Fb-air5proplus%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now()),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', 'BG-014', 'モバイルバッテリー 20000mAh', 'DAILY', '一日中スマホで投票・中継を見てもバッテリー切れしない。', 'https://thumbnail.image.rakuten.co.jp/@0_mall/f142158-ebina/cabinet/henreihin6/mot-mb20001_sku.jpg?_ex=240x240', 'https://hb.afl.rakuten.co.jp/ichiba/5a2f5cd2.d2901a2b.5a2f5cd3.0b9682fa/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ff142158-ebina%2F36-0033%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9', 'published', now());

insert into product_genres (product_id, genre_id)
select v.product_id::uuid, g.id from (values
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', '競馬'),
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', '競艇'),
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', '競輪'),
  ('655ef299-6eaf-5765-a8ae-4288ef279839', '競馬'),
  ('655ef299-6eaf-5765-a8ae-4288ef279839', '競艇'),
  ('1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', '競馬'),
  ('aa434ec1-faf4-54ee-8c11-c22757b18ed2', '競艇'),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', '競馬'),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', '競艇'),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', '競輪'),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', 'ゲーム'),
  ('25a64b78-c102-53b1-942f-3601b44fdbc1', 'ゲーム'),
  ('25a64b78-c102-53b1-942f-3601b44fdbc1', '競馬'),
  ('b6863868-9c4e-5100-bcc1-f6a8b66afe1f', 'ゲーム'),
  ('b6863868-9c4e-5100-bcc1-f6a8b66afe1f', '麻雀'),
  ('0a2bfbaa-4f02-5a80-b648-ab16c499342a', '麻雀'),
  ('df3f8da6-3515-59d4-94c7-792b0671fbd7', '麻雀'),
  ('32cf2f22-4a2e-552f-8c95-47d1ed3ba379', 'ポーカー'),
  ('32cf2f22-4a2e-552f-8c95-47d1ed3ba379', 'ゲーム'),
  ('97d4b3bd-84f6-5fe4-821c-534cc0226002', 'ポーカー'),
  ('97d4b3bd-84f6-5fe4-821c-534cc0226002', 'ゲーム'),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', '競馬'),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', '競艇'),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', '競輪'),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', 'ゲーム'),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', '競馬'),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', '競艇'),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', '競輪')
) as v(product_id, genre_name) join genres g on g.name = v.genre_name;

insert into product_snapshots (product_id, price, review_average, review_count) values
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', 12800, 4.6, 412),
  ('655ef299-6eaf-5765-a8ae-4288ef279839', 4980, 4.4, 238),
  ('1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', 1980, 4.3, 96),
  ('aa434ec1-faf4-54ee-8c11-c22757b18ed2', 1650, 4.2, 71),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', 19800, 4.5, 1290),
  ('25a64b78-c102-53b1-942f-3601b44fdbc1', 6980, 4.4, 860),
  ('b6863868-9c4e-5100-bcc1-f6a8b66afe1f', 24800, 4.3, 540),
  ('0a2bfbaa-4f02-5a80-b648-ab16c499342a', 168000, 4.5, 132),
  ('df3f8da6-3515-59d4-94c7-792b0671fbd7', 5480, 4.3, 310),
  ('32cf2f22-4a2e-552f-8c95-47d1ed3ba379', 4280, 4.4, 205),
  ('97d4b3bd-84f6-5fe4-821c-534cc0226002', 1280, 4.5, 640),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', 9980, 4.4, 2100),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', 3980, 4.5, 3800);

insert into score_runs (id, product_id, note, approved_at) values
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'b20d3f4d-2ff4-52a5-9c27-f1c932209624', '自動採点(src/scoring.ts)', now()),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', '655ef299-6eaf-5765-a8ae-4288ef279839', '自動採点(src/scoring.ts)', now()),
  ('69140350-9426-5cac-bd19-de587d7b96f6', '1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', '自動採点(src/scoring.ts)', now()),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'aa434ec1-faf4-54ee-8c11-c22757b18ed2', '自動採点(src/scoring.ts)', now()),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', '94708ac3-7a6b-527f-a9a0-9f9090f2e436', '自動採点(src/scoring.ts)', now()),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', '25a64b78-c102-53b1-942f-3601b44fdbc1', '自動採点(src/scoring.ts)', now()),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'b6863868-9c4e-5100-bcc1-f6a8b66afe1f', '自動採点(src/scoring.ts)', now()),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', '0a2bfbaa-4f02-5a80-b648-ab16c499342a', '自動採点(src/scoring.ts)', now()),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'df3f8da6-3515-59d4-94c7-792b0671fbd7', '自動採点(src/scoring.ts)', now()),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', '32cf2f22-4a2e-552f-8c95-47d1ed3ba379', '自動採点(src/scoring.ts)', now()),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', '97d4b3bd-84f6-5fe4-821c-534cc0226002', '自動採点(src/scoring.ts)', now()),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', '自動採点(src/scoring.ts)', now()),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'a44853bc-fe1b-54fe-965a-8c94560e095b', '自動採点(src/scoring.ts)', now());

insert into score_items (run_id, criterion_key, points, source, reason) values
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'relevance', 22, 'auto', 'コレクション基礎点 10 + 関連語 2個(観戦・ナイター)6 + 対象ジャンル 3つ 6'),
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'quality', 20, 'auto', '★4.6(412件)を件数で補正すると ★4.54'),
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'review', 11, 'auto', 'レビュー 412件(3,000件で満点)'),
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'price', 10, 'auto', '同じコレクションの中央値 8,890円 に対して 1.4倍'),
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'unique', 13, 'auto', 'いちばん商品の少ないジャンルが 4件 → 7 + 同じコレクションが 2件 → 6'),
  ('bef3ce80-b202-571e-913b-84d426c6836d', 'brand', 8, 'auto', '基礎点 6 + 快適・健全を示す語 1個(見やすい)2'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'relevance', 17, 'auto', 'コレクション基礎点 10 + 関連語 1個(観戦)3 + 対象ジャンル 2つ 4'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'quality', 17, 'auto', '★4.4(238件)を件数で補正すると ★4.33'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'review', 10, 'auto', 'レビュー 238件(3,000件で満点)'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'price', 15, 'auto', '同じコレクションの中央値 8,890円 に対して 56%'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'unique', 11, 'auto', 'いちばん商品の少ないジャンルが 6件 → 5 + 同じコレクションが 2件 → 6'),
  ('7c006881-8791-50b4-a834-3ecf15f33ee5', 'brand', 10, 'auto', '基礎点 6 + 快適・健全を示す語 2個(持ち運び・軽量)4'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'relevance', 21, 'auto', 'コレクション基礎点 10 + 関連語 4個(競馬・回収率・期待値・統計)9 + 対象ジャンル 1つ 2'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'quality', 14, 'auto', '★4.3(96件)を件数で補正すると ★4.20'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'review', 9, 'auto', 'レビュー 96件(3,000件で満点)'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'price', 11, 'auto', '同じコレクションの中央値 1,815円 に対して 1.1倍'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'unique', 9, 'auto', 'いちばん商品の少ないジャンルが 7件 → 3 + 同じコレクションが 2件 → 6'),
  ('69140350-9426-5cac-bd19-de587d7b96f6', 'brand', 10, 'auto', '基礎点 6 + 快適・健全を示す語 3個(解説・やさしく・入門)4'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'relevance', 21, 'auto', 'コレクション基礎点 10 + 関連語 5個(予想・レース・出走表・進入・スタート)9 + 対象ジャンル 1つ 2'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'quality', 12, 'auto', '★4.2(71件)を件数で補正すると ★4.12'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'review', 8, 'auto', 'レビュー 71件(3,000件で満点)'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'price', 13, 'auto', '同じコレクションの中央値 1,815円 に対して 91%'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'unique', 11, 'auto', 'いちばん商品の少ないジャンルが 6件 → 5 + 同じコレクションが 2件 → 6'),
  ('731682b4-9a5d-5a37-a0cb-f6b2589329f8', 'brand', 8, 'auto', '基礎点 6 + 快適・健全を示す語 1個(図解)2'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'relevance', 19, 'auto', 'コレクション基礎点 7 + 関連語 2個(レース・オッズ)6 + 対象ジャンル 4つ 6'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'quality', 20, 'auto', '★4.5(1290件)を件数で補正すると ★4.48'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'review', 13, 'auto', 'レビュー 1,290件(3,000件で満点)'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'price', 12, 'auto', '同じコレクションの中央値 19,800円 に対して 1.0倍'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'unique', 11, 'auto', 'いちばん商品の少ないジャンルが 4件 → 7 + 同じコレクションが 3件 → 4'),
  ('176ef241-c5a6-59e4-9c60-348646bf4849', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'relevance', 11, 'auto', 'コレクション基礎点 7 + 関連語 0個(なし)0 + 対象ジャンル 2つ 4'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'quality', 18, 'auto', '★4.4(860件)を件数で補正すると ★4.38'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'review', 13, 'auto', 'レビュー 860件(3,000件で満点)'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'price', 15, 'auto', '同じコレクションの中央値 19,800円 に対して 35%'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'unique', 9, 'auto', 'いちばん商品の少ないジャンルが 6件 → 5 + 同じコレクションが 3件 → 4'),
  ('aad32b6b-55a8-5a82-ac7a-7a1bd0478d76', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'relevance', 17, 'auto', 'コレクション基礎点 7 + 関連語 2個(観戦・対局)6 + 対象ジャンル 2つ 4'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'quality', 15, 'auto', '★4.3(540件)を件数で補正すると ★4.27'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'review', 12, 'auto', 'レビュー 540件(3,000件で満点)'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'price', 11, 'auto', '同じコレクションの中央値 19,800円 に対して 1.3倍'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'unique', 11, 'auto', 'いちばん商品の少ないジャンルが 3件 → 7 + 同じコレクションが 3件 → 4'),
  ('d5142614-6ee2-5e6f-9bcb-36b8979dfddd', 'brand', 10, 'auto', '基礎点 6 + 快適・健全を示す語 3個(疲れにく・蒸れにく・長時間)4'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'relevance', 20, 'auto', 'コレクション基礎点 9 + 関連語 4個(麻雀・牌・洗牌・卓)9 + 対象ジャンル 1つ 2'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'quality', 17, 'auto', '★4.5(132件)を件数で補正すると ★4.36'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'review', 9, 'auto', 'レビュー 132件(3,000件で満点)'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'price', 0, 'auto', '同じコレクションの中央値 4,880円 に対して 34.4倍'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'unique', 10, 'auto', 'いちばん商品の少ないジャンルが 3件 → 7 + 同じコレクションが 4件 → 3'),
  ('0b2a5c7c-af6d-5e7b-837b-7392f5679544', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'relevance', 17, 'auto', 'コレクション基礎点 9 + 関連語 2個(麻雀・牌)6 + 対象ジャンル 1つ 2'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'quality', 15, 'auto', '★4.3(310件)を件数で補正すると ★4.26'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'review', 11, 'auto', 'レビュー 310件(3,000件で満点)'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'price', 11, 'auto', '同じコレクションの中央値 4,880円 に対して 1.1倍'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'unique', 10, 'auto', 'いちばん商品の少ないジャンルが 3件 → 7 + 同じコレクションが 4件 → 3'),
  ('e356088a-6048-5f02-ba7a-25b738110086', 'brand', 10, 'auto', '基礎点 6 + 快適・健全を示す語 2個(静音・入門)4'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'relevance', 22, 'auto', 'コレクション基礎点 9 + 関連語 3個(ポーカー・チップ・ボードゲーム)9 + 対象ジャンル 2つ 4'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'quality', 16, 'auto', '★4.4(205件)を件数で補正すると ★4.32'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'review', 10, 'auto', 'レビュー 205件(3,000件で満点)'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'price', 13, 'auto', '同じコレクションの中央値 4,880円 に対して 88%'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'unique', 12, 'auto', 'いちばん商品の少ないジャンルが 2件 → 9 + 同じコレクションが 4件 → 3'),
  ('dfc00633-92b8-5941-a95f-1f25ad9794f1', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'relevance', 22, 'auto', 'コレクション基礎点 9 + 関連語 3個(ポーカー・カードゲーム・トーナメント)9 + 対象ジャンル 2つ 4'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'quality', 19, 'auto', '★4.5(640件)を件数で補正すると ★4.46'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'review', 12, 'auto', 'レビュー 640件(3,000件で満点)'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'price', 15, 'auto', '同じコレクションの中央値 4,880円 に対して 26%'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'unique', 12, 'auto', 'いちばん商品の少ないジャンルが 2件 → 9 + 同じコレクションが 4件 → 3'),
  ('d81abde5-60c9-5c50-9f6e-e3f1915e16e0', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'relevance', 21, 'auto', 'コレクション基礎点 6 + 関連語 3個(レース・実況・中継)9 + 対象ジャンル 4つ 6'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'quality', 18, 'auto', '★4.4(2100件)を件数で補正すると ★4.39'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'review', 14, 'auto', 'レビュー 2,100件(3,000件で満点)'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'price', 10, 'auto', '同じコレクションの中央値 6,980円 に対して 1.4倍'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'unique', 13, 'auto', 'いちばん商品の少ないジャンルが 4件 → 7 + 同じコレクションが 2件 → 6'),
  ('79d21889-88d6-56b3-90f4-ee72529baebd', 'brand', 8, 'auto', '基礎点 6 + 快適・健全を示す語 1個(集中)2'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'relevance', 18, 'auto', 'コレクション基礎点 6 + 関連語 2個(中継・投票)6 + 対象ジャンル 3つ 6'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'quality', 20, 'auto', '★4.5(3800件)を件数で補正すると ★4.49'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'review', 15, 'auto', 'レビュー 3,800件(3,000件で満点)'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'price', 15, 'auto', '同じコレクションの中央値 6,980円 に対して 57%'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'unique', 13, 'auto', 'いちばん商品の少ないジャンルが 4件 → 7 + 同じコレクションが 2件 → 6'),
  ('7612e655-ef61-5f3e-bc33-ad4b74ca5908', 'brand', 6, 'auto', '基礎点 6 + 快適・健全を示す語 0個(なし)0');

update products p set current_score_run_id = v.run_id::uuid from (values
  ('b20d3f4d-2ff4-52a5-9c27-f1c932209624', 'bef3ce80-b202-571e-913b-84d426c6836d'),
  ('655ef299-6eaf-5765-a8ae-4288ef279839', '7c006881-8791-50b4-a834-3ecf15f33ee5'),
  ('1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', '69140350-9426-5cac-bd19-de587d7b96f6'),
  ('aa434ec1-faf4-54ee-8c11-c22757b18ed2', '731682b4-9a5d-5a37-a0cb-f6b2589329f8'),
  ('94708ac3-7a6b-527f-a9a0-9f9090f2e436', '176ef241-c5a6-59e4-9c60-348646bf4849'),
  ('25a64b78-c102-53b1-942f-3601b44fdbc1', 'aad32b6b-55a8-5a82-ac7a-7a1bd0478d76'),
  ('b6863868-9c4e-5100-bcc1-f6a8b66afe1f', 'd5142614-6ee2-5e6f-9bcb-36b8979dfddd'),
  ('0a2bfbaa-4f02-5a80-b648-ab16c499342a', '0b2a5c7c-af6d-5e7b-837b-7392f5679544'),
  ('df3f8da6-3515-59d4-94c7-792b0671fbd7', 'e356088a-6048-5f02-ba7a-25b738110086'),
  ('32cf2f22-4a2e-552f-8c95-47d1ed3ba379', 'dfc00633-92b8-5941-a95f-1f25ad9794f1'),
  ('97d4b3bd-84f6-5fe4-821c-534cc0226002', 'd81abde5-60c9-5c50-9f6e-e3f1915e16e0'),
  ('fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', '79d21889-88d6-56b3-90f4-ee72529baebd'),
  ('a44853bc-fe1b-54fe-965a-8c94560e095b', '7612e655-ef61-5f3e-bc33-ad4b74ca5908')
) as v(product_id, run_id) where p.id = v.product_id::uuid;

insert into articles (id, slug, kind, title, summary, lead, sections, jump_collection_key, status, published_at) values
  ('9e2cb5c2-0733-5b8a-b304-97ed890ab9d5', 'binoculars', '商品紹介', '観戦をもっと快適に。双眼鏡の選び方', '倍率は8倍前後が基本。直線とゴール前、パドックで見え方がどう違うかをまとめました。', 'スタンドからでも、ゴール前の攻防や返し馬の様子をはっきり見たい。そんなときは双眼鏡が一つあるだけで観戦の解像度が変わります。スペック表の数字の読み方と、競技場で使うときの選び方をまとめました。', '[{"heading":"「8×42」の読み方","body":["双眼鏡の型番にある「8×42」は、前の数字が倍率、後ろの数字が対物レンズの口径(mm)です。","口径を倍率で割った値を「ひとみ径」と呼び、大きいほど明るく見えます。8×42ならひとみ径は約5.3mm。夕方のレースやナイター開催でも暗くなりにくい数値です。"],"tip":"ナイターやドーム外の薄暗い時間帯に使うなら、口径40mm以上を目安にすると安心です。"},{"heading":"倍率は8倍前後が基本","body":["倍率が高いほど大きく見えますが、そのぶん視野が狭くなり、手ブレも目立ちます。走っている馬や艇、自転車を追い続ける観戦では、8倍前後がいちばん扱いやすい倍率です。"],"points":["パドック・返し馬 ── 6〜8倍(近くの対象を広く見る)","スタンドからゴール前 ── 8倍(追いやすさと大きさのバランス)","向正面・バックストレッチ ── 8〜10倍(遠くを見たい人向け。手ブレに注意)"]},{"heading":"競技場で使うなら確認したい3点","body":["屋外で長時間使う道具なので、光学性能と同じくらい扱いやすさが大切です。"],"points":["防水 ── 急な雨でも気にせず使えます。結露しにくい窒素ガス封入タイプだとなお安心。","重さ ── 首に掛けたまま一日過ごすなら、軽いほど楽です。購入前に重量を確認しましょう。","アイレリーフ ── メガネを掛けたまま見る人は、15mm以上あると視野が欠けにくくなります。"]},{"heading":"競技ごとの使い分け","body":["競艇は水面の照り返しがあるため、明るさに余裕のある大口径が見やすく感じます。競輪はバンクが1周333〜500mと比較的コンパクトなので、低めの倍率でも十分に追えます。","観戦チェアと組み合わせれば、芝生席やスタンド外でも落ち着いて構えられます。"]}]'::jsonb, 'RACE', 'published', '2026-11-20'::timestamptz),
  ('7a82b6f4-a8a3-50f8-b73d-501e576f4b2f', 'boat-keirin-books', '比較・選び方', '競艇・競輪の予想に役立つ本の選び方', '出走表の読み方から展開予想まで。初心者向けと中級者向けの見分け方を紹介します。', '出走表には情報がぎっしり詰まっていますが、何から見ればいいか分からないままだと、予想は勘頼みになりがちです。競艇と競輪、それぞれ最初の一冊で何を学ぶべきかを整理しました。', '[{"heading":"競艇は「進入とスタート」から","body":["ボートレースは6艇で争い、内側のコースほど有利になりやすい競技です。だからこそ、どの艇がどのコースに入るか(進入)と、スタートのタイミングが予想の土台になります。"],"points":["展示航走・展示タイムの見方が載っているか","スタートタイミング(ST)の読み方が図解されているか","モーター・ボートの成績の扱い方に触れているか"]},{"heading":"競輪は「ライン」から","body":["競輪では、同じ地区や同期の選手が隊列を組んで走る「ライン」が展開を大きく左右します。誰が先頭で風を受け、誰が後ろから差すのか。並び予想が読めるようになると、レースの見え方が一気に変わります。"],"points":["脚質(逃げ・まくり・追込)の説明があるか","並び予想から展開を組み立てる例が載っているか","バンクの特徴(周長やカント)に触れているか"]},{"heading":"初心者向けと中級者向けの見分け方","body":["初心者向けの本は用語解説と図解が多く、出走表の1行ずつの意味から説明しています。中級者向けはデータの読み方や展開パターンの分類が中心です。目次をぱらぱら見て、知らない用語が半分以上あれば初心者向けから始めるのがおすすめです。"],"tip":"「必ず勝てる」「回収率○○%保証」とうたう本や情報商材は避けましょう。当サイトでも紹介していません。"},{"heading":"本と一緒に用意したいもの","body":["読んだ内容を試したら、予想と結果をノートに書き残しておくと、自分の読みの癖が見えてきます。購入額の記録も同じノートに付けておけば、予算管理も自然に身につきます。"]}]'::jsonb, 'BOOKS', 'published', '2026-11-13'::timestamptz),
  ('da1f7548-9012-5487-a483-4aab03c03631', 'keiba-statistics', '知識・情報', '競馬の基本を学ぶ、はじめての統計学', '回収率と的中率の違い、オッズと確率の関係。数字で楽しむための入門をまとめました。', '「当たった」「外れた」だけで振り返ると、運と読みの区別がつきません。的中率、回収率、オッズと確率。この3つを押さえるだけで、競馬の見え方はぐっと変わります。', '[{"heading":"的中率と回収率は別もの","body":["的中率は「当たった回数 ÷ 買った回数」、回収率は「払戻金 ÷ 購入額 × 100」です。人気馬ばかり買えば的中率は上がりますが、配当が低いため回収率は伸びにくくなります。"],"points":["10レース買って3回的中 → 的中率 30%","1万円分買って払戻が8,000円 → 回収率 80%"],"tip":"的中率が高くても回収率が100%を下回っていれば、収支はマイナスです。両方をセットで見る習慣をつけましょう。"},{"heading":"オッズは「みんなの予想」を表す数字","body":["単勝オッズの逆数は、その馬がどれだけ支持されているかのおおよその目安になります。たとえばオッズ4.0倍なら約25%です。","ただし全馬の逆数を足すと100%を超えます。この上乗せ分が主催者の取り分(控除率)で、JRAでは券種によっておよそ20〜30%に設定されています。"]},{"heading":"長い目で見ると、平均はマイナスになる","body":["控除があるため、すべての馬券を平均すると回収率は100%を下回ります。統計を学ぶ目的は「必ず勝つ方法」を見つけることではありません。記録を付けて自分の買い方の傾向を知ること、そして決めた予算の中で楽しむことにあります。"]},{"heading":"入門書でまず読みたい章","body":["統計の入門書を選ぶときは、次の3つが分かりやすく説明されているかを目次で確認すると失敗しにくくなります。"],"points":["期待値 ── 確率と配当を掛け合わせて考える方法","標本の大きさ ── 数レースの結果だけで判断しない理由","記録の付け方 ── 何を、どの単位で残すと振り返りやすいか"]}]'::jsonb, 'BOOKS', 'published', '2026-11-06'::timestamptz),
  ('32a4f085-14af-5118-bd9b-20480247c284', 'desk-setup', 'ライフスタイル', 'レース観戦が快適になるデスク環境', 'モニター2台でオッズと映像を並べる。椅子まで含めた予算別の組み合わせ。', '映像を見ながらオッズを確認して、メモも取る。ノートPC1台だと画面の切り替えだけで忙しくなります。モニター、アーム、椅子の順に整えていくと、無理のない予算で快適な環境が作れます。', '[{"heading":"まずはサブモニターを1台","body":["いちばん効果が大きいのは画面を増やすことです。27インチのフルHDなら、片側にレース映像、もう片側にオッズや出走表を並べても文字が読みやすい大きさです。","VESA規格に対応したモデルを選んでおけば、あとからモニターアームに付け替えられます。"]},{"heading":"モニターアームで机を広く","body":["モニターを宙に浮かせると、机の上にノートや飲み物を置くスペースが生まれます。画面の上端が目の高さか少し下に来るように調整すると、首や肩が疲れにくくなります。"],"tip":"デュアルアームなら2画面を上下にも並べられます。奥行きの狭い机でも使いやすい配置です。"},{"heading":"椅子は「長時間」を前提に選ぶ","body":["観戦や対局は気づけば数時間座りっぱなしになります。腰を支えるランバーサポートと、座面の高さ調整は外せないポイントです。夏場はメッシュ素材だと蒸れにくく快適です。"]},{"heading":"予算別の組み合わせ","body":["一度にすべてそろえる必要はありません。効果の大きい順に少しずつ足していくのがおすすめです。"],"points":["約2万円 ── 27インチモニターを追加","約2万7千円 ── モニター+デュアルアーム","約5万2千円 ── モニター+アーム+ワークチェア"]},{"heading":"目と体を休める時間もセットで","body":["画面を見続けると目が疲れます。レースの合間に遠くを見たり、立ち上がって体を伸ばしたりする時間を挟みましょう。観戦する時間をあらかじめ決めておくと、メリハリもつきます。"]}]'::jsonb, 'DESK', 'published', '2026-10-30'::timestamptz);

insert into article_products (article_id, product_id, position) values
  ('9e2cb5c2-0733-5b8a-b304-97ed890ab9d5', 'b20d3f4d-2ff4-52a5-9c27-f1c932209624', 0),
  ('9e2cb5c2-0733-5b8a-b304-97ed890ab9d5', '655ef299-6eaf-5765-a8ae-4288ef279839', 1),
  ('9e2cb5c2-0733-5b8a-b304-97ed890ab9d5', 'fd180f03-f8c6-5a8b-b9f7-93cc4c9bc7bb', 2),
  ('7a82b6f4-a8a3-50f8-b73d-501e576f4b2f', 'aa434ec1-faf4-54ee-8c11-c22757b18ed2', 0),
  ('da1f7548-9012-5487-a483-4aab03c03631', '1a66cd1b-55cf-5e42-b8c4-a72b151eb1e1', 0),
  ('da1f7548-9012-5487-a483-4aab03c03631', '94708ac3-7a6b-527f-a9a0-9f9090f2e436', 1),
  ('32a4f085-14af-5118-bd9b-20480247c284', '94708ac3-7a6b-527f-a9a0-9f9090f2e436', 0),
  ('32a4f085-14af-5118-bd9b-20480247c284', '25a64b78-c102-53b1-942f-3601b44fdbc1', 1),
  ('32a4f085-14af-5118-bd9b-20480247c284', 'b6863868-9c4e-5100-bcc1-f6a8b66afe1f', 2);

commit;
