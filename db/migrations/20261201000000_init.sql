-- =====================================================================
-- BETTER GAMING 初期スキーマ
--   マスタ   : genres / collections / criteria / criterion_levels / site_settings
--   商品     : products / product_genres / product_snapshots
--   採点     : score_runs / score_items
--   記事     : articles / article_products
--   計測     : clicks
--   管理者   : admins
--   公開用   : published_products(ビュー) / public_ranking()(関数)
--
-- Neon 用。先に Neon Console でこのデータベースの Data API と Neon Auth を有効にしておくこと
-- (ロール anonymous / authenticated と auth.user_id() が作られる)
-- =====================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated')
     or not exists (select 1 from pg_roles where rolname = 'anonymous')
     or to_regprocedure('auth.user_id()') is null then
    raise exception 'Neon の Data API が有効になっていません。Neon Console でこのデータベースの Data API を有効にしてから実行してください';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 型
-- ---------------------------------------------------------------------
create type publish_status as enum ('draft', 'published', 'archived');
create type score_source   as enum ('auto', 'ai', 'human');

-- ---------------------------------------------------------------------
-- 共通: updated_at を自動更新
-- ---------------------------------------------------------------------
create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 管理者
-- ---------------------------------------------------------------------
create table admins (
  user_id    text primary key,                           -- Neon Auth のユーザーID(auth.user_id())
  created_at timestamptz not null default now()
);

-- RLS のポリシーから呼ぶので security definer(admins 自体の RLS を回避)
create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.user_id());
$$;

-- ---------------------------------------------------------------------
-- マスタ
-- ---------------------------------------------------------------------
create table genres (
  id         smallint generated always as identity primary key,
  name       text not null unique,                 -- '競馬', 'ポーカー'
  sort_order smallint not null default 0
);

create table collections (
  key        text primary key,                     -- 'RACE'
  name_en    text not null,                        -- 'RACE & VIEW'
  name_ja    text not null,                        -- '観戦グッズ'
  sort_order smallint not null default 0
);

create table criteria (
  key         text primary key,                    -- 'relevance'
  label       text not null,
  max_points  smallint not null check (max_points > 0),
  description text not null,
  sort_order  smallint not null default 0
);

create table criterion_levels (                    -- 採点の目安「22〜25点:…」
  criterion_key text not null references criteria(key) on delete cascade,
  min_points    smallint not null check (min_points >= 0),
  max_points    smallint not null,
  text          text not null,
  primary key (criterion_key, min_points),
  check (min_points <= max_points)
);

create table site_settings (
  key   text primary key,                          -- 'pass_score', 'manual_ranking', 'sns'
  value jsonb not null
);

-- ---------------------------------------------------------------------
-- 商品
-- ---------------------------------------------------------------------
create table products (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique,       -- 'BG-001'(人が見る用)
  name                 text not null,
  collection_key       text not null references collections(key),
  description          text not null default '',
  image_url            text check (image_url is null or image_url ~ '^https://'),
  affiliate_url        text not null check (affiliate_url ~ '^https://'),
  rakuten_item_code    text unique,                -- 'shop:item'。楽天APIで再取得する鍵
  status               publish_status not null default 'draft',
  current_score_run_id uuid,                       -- 公開中の採点(FK は score_runs 作成後)
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger products_updated_at before update on products
  for each row execute function set_updated_at();

create table product_genres (                      -- 商品 × ジャンル(多対多)
  product_id uuid     not null references products(id) on delete cascade,
  genre_id   smallint not null references genres(id) on delete cascade,
  primary key (product_id, genre_id)
);

create table product_snapshots (                   -- 楽天から取得した値の履歴
  id             bigint generated always as identity primary key,
  product_id     uuid not null references products(id) on delete cascade,
  price          integer not null check (price >= 0),
  review_average numeric(2,1) check (review_average between 0 and 5),
  review_count   integer not null default 0 check (review_count >= 0),
  fetched_at     timestamptz not null default now() -- =「価格の確認日」
);
create index product_snapshots_latest on product_snapshots (product_id, fetched_at desc);

-- ---------------------------------------------------------------------
-- 採点
--   再採点しても上書きせず score_runs に1行追加し、
--   products.current_score_run_id を付け替える(履歴が残る)
-- ---------------------------------------------------------------------
create table score_runs (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  note        text,
  created_at  timestamptz not null default now(),
  approved_by text,                                 -- 承認した管理者のユーザーID
  approved_at timestamptz                          -- 人が承認したら入る。未承認は公開されない
);
create index score_runs_product on score_runs (product_id, created_at desc);

alter table products
  add constraint products_current_score_run_fk
  foreign key (current_score_run_id) references score_runs(id) on delete set null;

create table score_items (
  run_id        uuid not null references score_runs(id) on delete cascade,
  criterion_key text not null references criteria(key),
  points        smallint not null check (points >= 0),
  source        score_source not null,             -- 自動計算 / AI / 人
  reason        text,                              -- なぜこの点数か
  model         text,                              -- AI 採点ならモデル名
  primary key (run_id, criterion_key)
);

-- 「点数 ≤ その項目の配点」は別テーブル参照なので CHECK では書けない → トリガー
create function check_score_item_points() returns trigger
language plpgsql as $$
declare
  cap smallint;
begin
  select max_points into cap from criteria where key = new.criterion_key;
  if new.points > cap then
    raise exception '「%」は % 点までです(% 点が入力されました)', new.criterion_key, cap, new.points
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger score_items_points before insert or update on score_items
  for each row execute function check_score_item_points();

-- current_score_run_id は、その商品自身の採点しか指せないようにする
create function check_current_score_run() returns trigger
language plpgsql as $$
begin
  if new.current_score_run_id is not null and not exists (
    select 1 from score_runs where id = new.current_score_run_id and product_id = new.id
  ) then
    raise exception '採点 % は商品 % のものではありません', new.current_score_run_id, new.code
      using errcode = 'foreign_key_violation';
  end if;
  return new;
end $$;
create trigger products_current_score_run before insert or update of current_score_run_id on products
  for each row execute function check_current_score_run();

-- ---------------------------------------------------------------------
-- 記事
-- ---------------------------------------------------------------------
create table articles (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9-]+$'),
  kind                text not null,
  title               text not null,
  summary             text not null,
  lead                text not null,
  sections            jsonb not null default '[]'  -- ArticleSection[] をそのまま
                        check (jsonb_typeof(sections) = 'array'),
  jump_collection_key text references collections(key),
  status              publish_status not null default 'draft',
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger articles_updated_at before update on articles
  for each row execute function set_updated_at();

create table article_products (                    -- 記事で紹介する商品と並び順
  article_id uuid not null references articles(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  position   smallint not null default 0,
  primary key (article_id, product_id)
);

-- ---------------------------------------------------------------------
-- クリック計測(個人を特定する情報は保存しない)
-- ---------------------------------------------------------------------
create table clicks (
  id         bigint generated always as identity primary key,
  product_id uuid not null references products(id) on delete cascade,
  placement  text not null check (placement in ('card', 'ranking', 'article')),
  article_id uuid references articles(id) on delete set null,
  clicked_at timestamptz not null default now()
);
create index clicks_by_time on clicks (clicked_at, product_id);

-- =====================================================================
-- 公開用
-- =====================================================================

-- 掲載基準を満たした公開商品(合計スコアは保存せず毎回計算)
-- security_invoker: 読む人の権限(RLS)で評価される
create view published_products with (security_invoker = true) as
select
  p.id, p.code, p.name, p.collection_key, p.description, p.image_url, p.affiliate_url,
  p.published_at, p.updated_at,
  coalesce((select array_agg(g.name order by g.sort_order)
            from product_genres pg join genres g on g.id = pg.genre_id
            where pg.product_id = p.id), '{}') as genres,
  s.total_score,
  s.scores,
  snap.price, snap.review_average, snap.review_count,
  snap.fetched_at as price_checked_at
from products p
join score_runs r
  on r.id = p.current_score_run_id and r.approved_at is not null
join lateral (
  select sum(points)::int                    as total_score,
         jsonb_object_agg(criterion_key, points) as scores
  from score_items where run_id = r.id
) s on true
left join lateral (
  select price, review_average, review_count, fetched_at
  from product_snapshots
  where product_id = p.id
  order by fetched_at desc
  limit 1
) snap on true
where p.status = 'published'
  and s.total_score >= coalesce(
        (select (value #>> '{}')::int from site_settings where key = 'pass_score'), 80);

-- 先月のクリック数ランキング。clicks は一般公開しないので集計結果だけ返す
create function public_ranking(top_n int default 5)
returns table (product_id uuid, clicks bigint, rank int)
language sql stable security definer set search_path = public as $$
  select c.product_id, count(*) as clicks,
         (rank() over (order by count(*) desc))::int as rank
  from clicks c
  join products p on p.id = c.product_id and p.status = 'published'
  where c.clicked_at >= date_trunc('month', now()) - interval '1 month'
    and c.clicked_at <  date_trunc('month', now())
  group by c.product_id
  order by clicks desc
  limit top_n;
$$;

-- =====================================================================
-- RLS(行単位のアクセス制御)
--   一般公開(anonymous)  : 公開済みのものだけ読める。clicks は追加だけ
--   管理者           : すべて読み書き
-- =====================================================================
alter table admins            enable row level security;
alter table genres            enable row level security;
alter table collections       enable row level security;
alter table criteria          enable row level security;
alter table criterion_levels  enable row level security;
alter table site_settings     enable row level security;
alter table products          enable row level security;
alter table product_genres    enable row level security;
alter table product_snapshots enable row level security;
alter table score_runs        enable row level security;
alter table score_items       enable row level security;
alter table articles          enable row level security;
alter table article_products  enable row level security;
alter table clicks            enable row level security;

-- 管理者: 全テーブル読み書き
create policy admin_all on admins            for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on genres            for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on collections       for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on criteria          for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on criterion_levels  for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on site_settings     for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on products          for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on product_genres    for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on product_snapshots for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on score_runs        for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on score_items       for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on articles          for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on article_products  for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on clicks            for all to authenticated using (is_admin()) with check (is_admin());

-- 一般公開: マスタは誰でも読める
create policy public_read on genres           for select to anonymous, authenticated using (true);
create policy public_read on collections      for select to anonymous, authenticated using (true);
create policy public_read on criteria         for select to anonymous, authenticated using (true);
create policy public_read on criterion_levels for select to anonymous, authenticated using (true);
create policy public_read on site_settings    for select to anonymous, authenticated using (true);

-- 一般公開: 公開済みの商品と、それにぶら下がる情報
create policy public_read on products for select to anonymous, authenticated
  using (status = 'published');
create policy public_read on product_genres for select to anonymous, authenticated
  using (exists (select 1 from products p where p.id = product_id and p.status = 'published'));
create policy public_read on product_snapshots for select to anonymous, authenticated
  using (exists (select 1 from products p where p.id = product_id and p.status = 'published'));
-- 採点は「公開中の商品の、現在の承認済み採点」だけ見える(下書きや過去の採点は見えない)
create policy public_read on score_runs for select to anonymous, authenticated
  using (approved_at is not null and exists (
    select 1 from products p
    where p.current_score_run_id = score_runs.id and p.status = 'published'));
create policy public_read on score_items for select to anonymous, authenticated
  using (exists (
    select 1 from score_runs r join products p on p.current_score_run_id = r.id
    where r.id = run_id and r.approved_at is not null and p.status = 'published'));

-- 一般公開: 公開済みの記事
create policy public_read on articles for select to anonymous, authenticated
  using (status = 'published');
create policy public_read on article_products for select to anonymous, authenticated
  using (exists (select 1 from articles a where a.id = article_id and a.status = 'published')
     and exists (select 1 from products p where p.id = product_id and p.status = 'published'));

-- 一般公開: クリックは追加だけ(読めない)。公開中の商品に限る
create policy public_insert on clicks for insert to anonymous, authenticated
  with check (exists (select 1 from products p where p.id = product_id and p.status = 'published'));

grant execute on function public_ranking(int) to anonymous, authenticated;
