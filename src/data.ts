/* ============================================================
   商品データ ── ここを書き換えるだけで一覧・ランキングが更新されます
   url    : 楽天ROOM の商品ページ(またはアフィリエイトリンク)に差し替え
   image  : 商品画像の URL(https://〜)。空 "" や読み込み失敗時はアイコンを表示
            例) image: "https://thumbnail.image.rakuten.co.jp/@0_mall/shop/cabinet/item.jpg",
   採点   : 書く必要はありません。name・desc・genres・coll・price・rating・reviews から
            src/scoring.ts が6項目すべてを自動で採点します(計算式は SCORING_RULES)。
            合計が PASS_SCORE 未満の商品は掲載されません
            (npm run check:scores で全商品の点数と理由を確認。ビルド時にも自動チェック)
   ============================================================ */
import type { Article, Collection, Criterion, ProductInput, SnsLink } from "./types";

/** 掲載ライン(この点数以上のみ表示) */
export const PASS_SCORE = 80;

export const PRODUCT_INPUTS: ProductInput[] = [
  { id: "BG-001", name: "観戦用 防水双眼鏡 8×42", coll: "RACE", genres: ["競馬", "競艇", "競輪"], price: 12800, rating: 4.6, reviews: 412,
    rank: 1,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/ebest/cabinet/314/4580130921469.jpg?_ex=240x240",
    desc: "明るい42mmレンズで夕方のナイターも見やすい。首掛けストラップ付き。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f44f4.dd2f4afe.5a2f44f5.6a69887c/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Febest%2F4580130921469%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-002", name: "折りたたみ 観戦チェア(ドリンクホルダー付)", coll: "RACE", genres: ["競馬", "競艇"], price: 4980, rating: 4.4, reviews: 238,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/higood/cabinet/10920601/10961914/046-1.jpg?_ex=240x240",
    desc: "芝生席やスタンド外でも座れる軽量タイプ。収納袋で持ち運びが楽。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f66ef.f193be2c.5a2f66f0.b91fcc2c/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fhigood%2Fhdgd-046%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-003", name: "競馬の統計学入門(書籍)", coll: "BOOKS", genres: ["競馬"], price: 1980, rating: 4.3, reviews: 96,
    rank: 3,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/vaboo/cabinet/items/bk0050/im250301965050.jpg?_ex=240x240",
    desc: "回収率・期待値の考え方をやさしく解説。データ派への第一歩に。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f48ba.c5f429be.5a2f48bb.55eaa69f/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fvaboo%2Fua56260806-0265%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-004", name: "ボートレース予想 完全ガイド(書籍)", coll: "BOOKS", genres: ["競艇"], price: 1650, rating: 4.2, reviews: 71,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/5807/9784073515807_1_3.jpg?_ex=240x240",
    desc: "出走表の見方、進入とスタートの読み方を図解で。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f5f99.c31f6a98.5a2f5f9a.e5b1b834/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbook%2F18290105%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },

  { id: "BG-006", name: "27インチ モニター(フルHD・IPS)", coll: "DESK", genres: ["競馬", "競艇", "競輪", "ゲーム"], price: 19800, rating: 4.5, reviews: 1290,
    rank: 2,
    image: "https://tshop.r10s.jp/fpdvision/cabinet/11675626/12618257/14281612/1.jpg?fitin=275:275",
    desc: "レース映像とオッズを並べるサブモニターに。VESA対応。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f34c8.6a0c26b0.5a2f34c9.21406ccf/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffpdvision%2Fh27t22c-jp%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-007", name: "モニターアーム デュアル", coll: "DESK", genres: ["ゲーム", "競馬"], price: 6980, rating: 4.4, reviews: 860,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/pixiogaming/cabinet/ps2d/ps2dw_top.jpg?_ex=240x240",
    desc: "2画面を上下・左右に自在配置。机の奥行きが狭くても使える。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f5a8a.b67dd00f.5a2f5a8b.8c47b601/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fpixiogaming%2Fps2d%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-008", name: "ワークチェア(ランバーサポート付)", coll: "DESK", genres: ["ゲーム", "麻雀"], price: 24800, rating: 4.3, reviews: 540,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/tansu/cabinet/garden/31500047_10a.jpg?_ex=240x240",
    desc: "長時間の観戦や対局でも腰が疲れにくい。メッシュで蒸れにくい。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f6ecb.0c26339f.5a2f6ecc.d1d88e90/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ftansu%2F31500047%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-009", name: "全自動麻雀卓(座卓・折りたたみ式)", coll: "GAME", genres: ["麻雀"], price: 168000, rating: 4.5, reviews: 132,
    rank: 4,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/kikou-shop/cabinet/11265108/11290255/11358695/om01.jpg?_ex=240x240",
    desc: "洗牌と積み込みを自動化。脚を外せば座卓として使える。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f4dfe.2bbbde6a.5a2f4dff.ec60f13f/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fkikou-shop%2Fzd-jfs-jh%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-010", name: "麻雀牌 マット付きセット", coll: "GAME", genres: ["麻雀"], price: 5480, rating: 4.3, reviews: 310,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/thnorigin/cabinet/omocha/mjtz/st.jpg?_ex=240x240",
    desc: "手積み派の入門セット。静音マットで夜でも打ちやすい。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f61d6.2e8455f6.5a2f61d7.1c1ed392/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fthnorigin%2F10000037%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-011", name: "ポーカーチップ 300枚セット", coll: "GAME", genres: ["ポーカー", "ゲーム"], price: 4280, rating: 4.4, reviews: 205,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/costway/cabinet/gameproduct/ty565432/ty565432bk001.jpg?_ex=240x240",
    desc: "重みのあるクレイ調チップ。ホームゲームやボードゲーム会に。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f6488.86b7c332.5a2f6489.b67104a5/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fcostway%2Fty565432%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-012", name: "ポーカートーナメントの考え方", coll: "GAME", genres: ["ポーカー", "ゲーム"], price: 1280, rating: 4.5, reviews: 640,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/6825/9784434376825_1_4.jpg?_ex=240x240",
    desc: "折れにくく水拭きできる。屋外でのカードゲームにも。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f5f99.c31f6a98.5a2f5f9a.e5b1b834/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbook%2F18538641%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-013", name: "ノイズキャンセリング イヤホン", coll: "DAILY", genres: ["競馬", "競艇", "競輪", "ゲーム"], price: 9980, rating: 4.4, reviews: 2100,
    rank: 5,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/braveyoung/cabinet/soundpeats/air5proplus/0.jpg?_ex=240x240",
    desc: "場内の雑音を抑えて実況に集中。通勤中のレース中継にも。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f5314.d7428de1.5a2f5315.896a2420/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbraveyoung%2Fb-air5proplus%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },
  { id: "BG-014", name: "モバイルバッテリー 20000mAh", coll: "DAILY", genres: ["競馬", "競艇", "競輪"], price: 3980, rating: 4.5, reviews: 3800,
    image: "https://thumbnail.image.rakuten.co.jp/@0_mall/f142158-ebina/cabinet/henreihin6/mot-mb20001_sku.jpg?_ex=240x240",
    desc: "一日中スマホで投票・中継を見てもバッテリー切れしない。", url: "https://hb.afl.rakuten.co.jp/ichiba/5a2f5cd2.d2901a2b.5a2f5cd3.0b9682fa/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ff142158-ebina%2F36-0033%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9" },

];

export const COLLECTIONS: Collection[] = [
  { key: "RACE", en: "RACE & VIEW", jp: "観戦グッズ" },
  { key: "BOOKS", en: "BOOKS & DATA", jp: "書籍・データ" },
  { key: "DESK", en: "DESK & GEAR", jp: "環境改善" },
  { key: "GAME", en: "GAME & HOBBY", jp: "ゲーム用品" },
  { key: "DAILY", en: "DAILY SELECT", jp: "日常アイテム" },
];

/** 選定基準。label は画面表示用、max は配点 */
export const CRITERIA: readonly Criterion[] = [
  {
    key: "relevance", label: "ターゲットとの関連性", max: 25,
    desc: "コレクションの基礎点(6〜10点)に、商品名・説明に含まれる競技や観戦・予想・対局の関連語(1語3点・最大9点)と、対象ジャンルの数(2〜6点)を足します。",
    rubric: [
      { min: 22, max: 25, text: "遊びに直結するコレクションで、関連語が3つ以上・対象ジャンルも複数" },
      { min: 16, max: 21, text: "関連語がいくつか含まれる" },
      { min: 0, max: 15, text: "関連語がほとんど含まれない" },
    ],
  },
  {
    key: "quality", label: "実用性・品質", max: 20,
    desc: "楽天のレビュー平均(★)を、件数が少ないほど★4.0に近づける補正をしてから点数にします。補正後の★3.5で0点、★4.5で満点です。",
    rubric: [
      { min: 18, max: 20, text: "補正後の★がおよそ4.4以上" },
      { min: 14, max: 17, text: "補正後の★がおよそ4.2〜4.4" },
      { min: 0, max: 13, text: "補正後の★がおよそ4.2未満" },
    ],
  },
  {
    key: "review", label: "レビュー・評価", max: 15,
    desc: "レビュー件数を対数で点数にします(3,000件で満点)。★4.0未満の商品は半分にします。",
    rubric: [
      { min: 13, max: 15, text: "レビューがおよそ800件以上" },
      { min: 9, max: 12, text: "レビューがおよそ100〜800件" },
      { min: 0, max: 8, text: "レビューがおよそ100件未満、または★4.0未満" },
    ],
  },
  {
    key: "price", label: "価格の妥当性", max: 15,
    desc: "同じコレクションの商品の価格の中央値と比べます。中央値と同じなら12点で、価格が2倍になるごとに4点引き、半額になるごとに4点足します。",
    rubric: [
      { min: 13, max: 15, text: "中央値より安い(およそ9割以下)" },
      { min: 10, max: 12, text: "中央値からおよそ1.5倍まで" },
      { min: 0, max: 9, text: "中央値のおよそ1.5倍を超える" },
    ],
  },
  {
    key: "unique", label: "独自性・トレンド", max: 15,
    desc: "サイト内でまだ商品の少ないジャンル(3〜9点)とコレクション(2〜6点)の商品ほど高くします。品ぞろえの穴を埋める商品を評価する項目です。",
    rubric: [
      { min: 13, max: 15, text: "扱いの少ないジャンル・コレクションの商品" },
      { min: 9, max: 12, text: "どちらかは扱いが少ない" },
      { min: 0, max: 8, text: "同じジャンル・コレクションの商品が多い" },
    ],
  },
  {
    key: "brand", label: "ブランドとの親和性", max: 10,
    desc: "基礎点6点に、商品名・説明に「快適」「疲れにくい」「収支」「入門」など、遊ぶ時間を快適・健全にすることを示す語があれば1語2点(最大4点)を足します。「必勝」「稼げる」など賭けを煽る表現があれば0点です。",
    rubric: [
      { min: 9, max: 10, text: "快適・健全を示す語が2つ以上" },
      { min: 7, max: 8, text: "快適・健全を示す語が1つ" },
      { min: 0, max: 6, text: "該当する語がない(6点)。賭けを煽る表現があれば0点" },
    ],
  },
];

export const ARTICLES: Article[] = [
  {
    slug: "binoculars", kind: "商品紹介", date: "2026-11-20", jump: "RACE",
    title: "観戦をもっと快適に。双眼鏡の選び方",
    summary: "倍率は8倍前後が基本。直線とゴール前、パドックで見え方がどう違うかをまとめました。",
    lead: "スタンドからでも、ゴール前の攻防や返し馬の様子をはっきり見たい。そんなときは双眼鏡が一つあるだけで観戦の解像度が変わります。スペック表の数字の読み方と、競技場で使うときの選び方をまとめました。",
    sections: [
      {
        heading: "「8×42」の読み方",
        body: [
          "双眼鏡の型番にある「8×42」は、前の数字が倍率、後ろの数字が対物レンズの口径(mm)です。",
          "口径を倍率で割った値を「ひとみ径」と呼び、大きいほど明るく見えます。8×42ならひとみ径は約5.3mm。夕方のレースやナイター開催でも暗くなりにくい数値です。",
        ],
        tip: "ナイターやドーム外の薄暗い時間帯に使うなら、口径40mm以上を目安にすると安心です。",
      },
      {
        heading: "倍率は8倍前後が基本",
        body: [
          "倍率が高いほど大きく見えますが、そのぶん視野が狭くなり、手ブレも目立ちます。走っている馬や艇、自転車を追い続ける観戦では、8倍前後がいちばん扱いやすい倍率です。",
        ],
        points: [
          "パドック・返し馬 ── 6〜8倍(近くの対象を広く見る)",
          "スタンドからゴール前 ── 8倍(追いやすさと大きさのバランス)",
          "向正面・バックストレッチ ── 8〜10倍(遠くを見たい人向け。手ブレに注意)",
        ],
      },
      {
        heading: "競技場で使うなら確認したい3点",
        body: [
          "屋外で長時間使う道具なので、光学性能と同じくらい扱いやすさが大切です。",
        ],
        points: [
          "防水 ── 急な雨でも気にせず使えます。結露しにくい窒素ガス封入タイプだとなお安心。",
          "重さ ── 首に掛けたまま一日過ごすなら、軽いほど楽です。購入前に重量を確認しましょう。",
          "アイレリーフ ── メガネを掛けたまま見る人は、15mm以上あると視野が欠けにくくなります。",
        ],
      },
      {
        heading: "競技ごとの使い分け",
        body: [
          "競艇は水面の照り返しがあるため、明るさに余裕のある大口径が見やすく感じます。競輪はバンクが1周333〜500mと比較的コンパクトなので、低めの倍率でも十分に追えます。",
          "観戦チェアと組み合わせれば、芝生席やスタンド外でも落ち着いて構えられます。",
        ],
      },
    ],
    related: ["BG-001", "BG-002", "BG-013"],
  },
  {
    slug: "boat-keirin-books", kind: "比較・選び方", date: "2026-11-13", jump: "BOOKS",
    title: "競艇・競輪の予想に役立つ本の選び方",
    summary: "出走表の読み方から展開予想まで。初心者向けと中級者向けの見分け方を紹介します。",
    lead: "出走表には情報がぎっしり詰まっていますが、何から見ればいいか分からないままだと、予想は勘頼みになりがちです。競艇と競輪、それぞれ最初の一冊で何を学ぶべきかを整理しました。",
    sections: [
      {
        heading: "競艇は「進入とスタート」から",
        body: [
          "ボートレースは6艇で争い、内側のコースほど有利になりやすい競技です。だからこそ、どの艇がどのコースに入るか(進入)と、スタートのタイミングが予想の土台になります。",
        ],
        points: [
          "展示航走・展示タイムの見方が載っているか",
          "スタートタイミング(ST)の読み方が図解されているか",
          "モーター・ボートの成績の扱い方に触れているか",
        ],
      },
      {
        heading: "競輪は「ライン」から",
        body: [
          "競輪では、同じ地区や同期の選手が隊列を組んで走る「ライン」が展開を大きく左右します。誰が先頭で風を受け、誰が後ろから差すのか。並び予想が読めるようになると、レースの見え方が一気に変わります。",
        ],
        points: [
          "脚質(逃げ・まくり・追込)の説明があるか",
          "並び予想から展開を組み立てる例が載っているか",
          "バンクの特徴(周長やカント)に触れているか",
        ],
      },
      {
        heading: "初心者向けと中級者向けの見分け方",
        body: [
          "初心者向けの本は用語解説と図解が多く、出走表の1行ずつの意味から説明しています。中級者向けはデータの読み方や展開パターンの分類が中心です。目次をぱらぱら見て、知らない用語が半分以上あれば初心者向けから始めるのがおすすめです。",
        ],
        tip: "「必ず勝てる」「回収率○○%保証」とうたう本や情報商材は避けましょう。当サイトでも紹介していません。",
      },
      {
        heading: "本と一緒に用意したいもの",
        body: [
          "読んだ内容を試したら、予想と結果をノートに書き残しておくと、自分の読みの癖が見えてきます。購入額の記録も同じノートに付けておけば、予算管理も自然に身につきます。",
        ],
      },
    ],
    related: ["BG-004", "BG-005", "BG-015"],
  },
  {
    slug: "keiba-statistics", kind: "知識・情報", date: "2026-11-06", jump: "BOOKS",
    title: "競馬の基本を学ぶ、はじめての統計学",
    summary: "回収率と的中率の違い、オッズと確率の関係。数字で楽しむための入門をまとめました。",
    lead: "「当たった」「外れた」だけで振り返ると、運と読みの区別がつきません。的中率、回収率、オッズと確率。この3つを押さえるだけで、競馬の見え方はぐっと変わります。",
    sections: [
      {
        heading: "的中率と回収率は別もの",
        body: [
          "的中率は「当たった回数 ÷ 買った回数」、回収率は「払戻金 ÷ 購入額 × 100」です。人気馬ばかり買えば的中率は上がりますが、配当が低いため回収率は伸びにくくなります。",
        ],
        points: [
          "10レース買って3回的中 → 的中率 30%",
          "1万円分買って払戻が8,000円 → 回収率 80%",
        ],
        tip: "的中率が高くても回収率が100%を下回っていれば、収支はマイナスです。両方をセットで見る習慣をつけましょう。",
      },
      {
        heading: "オッズは「みんなの予想」を表す数字",
        body: [
          "単勝オッズの逆数は、その馬がどれだけ支持されているかのおおよその目安になります。たとえばオッズ4.0倍なら約25%です。",
          "ただし全馬の逆数を足すと100%を超えます。この上乗せ分が主催者の取り分(控除率)で、JRAでは券種によっておよそ20〜30%に設定されています。",
        ],
      },
      {
        heading: "長い目で見ると、平均はマイナスになる",
        body: [
          "控除があるため、すべての馬券を平均すると回収率は100%を下回ります。統計を学ぶ目的は「必ず勝つ方法」を見つけることではありません。記録を付けて自分の買い方の傾向を知ること、そして決めた予算の中で楽しむことにあります。",
        ],
      },
      {
        heading: "入門書でまず読みたい章",
        body: [
          "統計の入門書を選ぶときは、次の3つが分かりやすく説明されているかを目次で確認すると失敗しにくくなります。",
        ],
        points: [
          "期待値 ── 確率と配当を掛け合わせて考える方法",
          "標本の大きさ ── 数レースの結果だけで判断しない理由",
          "記録の付け方 ── 何を、どの単位で残すと振り返りやすいか",
        ],
      },
    ],
    related: ["BG-003", "BG-015", "BG-006"],
  },
  {
    slug: "desk-setup", kind: "ライフスタイル", date: "2026-10-30", jump: "DESK",
    title: "レース観戦が快適になるデスク環境",
    summary: "モニター2台でオッズと映像を並べる。椅子まで含めた予算別の組み合わせ。",
    lead: "映像を見ながらオッズを確認して、メモも取る。ノートPC1台だと画面の切り替えだけで忙しくなります。モニター、アーム、椅子の順に整えていくと、無理のない予算で快適な環境が作れます。",
    sections: [
      {
        heading: "まずはサブモニターを1台",
        body: [
          "いちばん効果が大きいのは画面を増やすことです。27インチのフルHDなら、片側にレース映像、もう片側にオッズや出走表を並べても文字が読みやすい大きさです。",
          "VESA規格に対応したモデルを選んでおけば、あとからモニターアームに付け替えられます。",
        ],
      },
      {
        heading: "モニターアームで机を広く",
        body: [
          "モニターを宙に浮かせると、机の上にノートや飲み物を置くスペースが生まれます。画面の上端が目の高さか少し下に来るように調整すると、首や肩が疲れにくくなります。",
        ],
        tip: "デュアルアームなら2画面を上下にも並べられます。奥行きの狭い机でも使いやすい配置です。",
      },
      {
        heading: "椅子は「長時間」を前提に選ぶ",
        body: [
          "観戦や対局は気づけば数時間座りっぱなしになります。腰を支えるランバーサポートと、座面の高さ調整は外せないポイントです。夏場はメッシュ素材だと蒸れにくく快適です。",
        ],
      },
      {
        heading: "予算別の組み合わせ",
        body: [
          "一度にすべてそろえる必要はありません。効果の大きい順に少しずつ足していくのがおすすめです。",
        ],
        points: [
          "約2万円 ── 27インチモニターを追加",
          "約2万7千円 ── モニター+デュアルアーム",
          "約5万2千円 ── モニター+アーム+ワークチェア",
        ],
      },
      {
        heading: "目と体を休める時間もセットで",
        body: [
          "画面を見続けると目が疲れます。レースの合間に遠くを見たり、立ち上がって体を伸ばしたりする時間を挟みましょう。観戦する時間をあらかじめ決めておくと、メリハリもつきます。",
        ],
      },
    ],
    related: ["BG-006", "BG-007", "BG-008"],
  },
];

export const SNS: SnsLink[] = [
  { name: "楽天ROOM", handle: "@better_gaming", note: "全コレクションを掲載", url: "https://room.rakuten.co.jp/" },
  { name: "Instagram", handle: "@better_gaming", note: "写真で見る厳選アイテム", url: "https://www.instagram.com/" },
  { name: "Threads", handle: "@better_gaming", note: "観戦メモと新着情報", url: "https://www.threads.net/" },
];

/** JRA枠色 1〜8 : [背景, 文字] */
export const GATE_COLORS: readonly (readonly [bg: string, fg: string])[] = [
  ["#ffffff", "#111"], ["#111111", "#fff"], ["#d7262e", "#fff"], ["#1e5fbf", "#fff"],
  ["#f2d22e", "#111"], ["#2f9e44", "#fff"], ["#f08a24", "#111"], ["#f2a7c4", "#111"],
];
