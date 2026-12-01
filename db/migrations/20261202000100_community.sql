-- =====================================================================
-- 「集まる」: ログインユーザーによる記事投稿と、寄稿者への収益分配
--   profiles           寄稿者の表示名
--   terms_acceptances  寄稿者規約への同意履歴
--   articles           author_id / 審査メモを追加。寄稿者は自分の記事を下書き・審査申請できる
--   clicks             記事経由かどうか(attribution)と重み、自己クリック判定を追加
--   record_click()     クリックの記録はこの関数経由のみ(重みを利用者に書かせない)
--   revenue_months     月ごとの確定報酬と分配率(運営が入力)
--   author_monthly_earnings / my_earnings()  分配額の計算
--   payouts            支払い記録
-- =====================================================================

-- ---------------------------------------------------------------------
-- 設定値(寄稿者規約と同じ数字にしておく)
-- ---------------------------------------------------------------------
insert into site_settings (key, value) values
  ('creator_terms_version', '"2026-12-01"'),
  ('creator_share_rate', '0.5'),          -- 確定報酬のうち寄稿者に分配する割合
  ('assisted_click_weight', '0.5'),       -- 間接クリックの重み(直接クリックは 1)
  ('min_payout_yen', '1000')              -- 支払い最低額(未満は繰り越し)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 寄稿者
-- ---------------------------------------------------------------------
create table profiles (
  user_id      text primary key,                         -- Neon Auth のユーザーID(auth.user_id())
  display_name text not null check (char_length(display_name) between 1 and 30),
  bio          text not null default '' check (char_length(bio) <= 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_updated_at before update on profiles
  for each row execute function set_updated_at();

create table terms_acceptances (
  user_id     text not null,
  version     text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

create function current_terms_version() returns text
language sql stable as $$
  select value #>> '{}' from site_settings where key = 'creator_terms_version';
$$;

create function has_accepted_terms() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from terms_acceptances
    where user_id = auth.user_id() and version = current_terms_version());
$$;

-- ---------------------------------------------------------------------
-- 記事: 寄稿者と審査
-- ---------------------------------------------------------------------
alter table articles
  add column author_id   text references profiles(user_id) on delete set null,  -- null は運営の記事
  add column review_note text,                                                   -- 差し戻し理由など
  add column reviewed_at timestamptz,
  add constraint articles_title_len   check (char_length(title)   between 1 and 80),
  add constraint articles_summary_len check (char_length(summary) between 1 and 160),
  add constraint articles_lead_len    check (char_length(lead)    between 1 and 600);
create index articles_author on articles (author_id, updated_at desc);

-- 寄稿者が審査を経ずに公開したり、審査結果を書き換えたりできないようにする
create function guard_author_article_update() returns trigger
language plpgsql as $$
begin
  -- 管理者と、サーバー側の処理(DB に直接つないだマイグレーション等で auth.user_id() が無い場合)は制限しない
  if auth.user_id() is null or is_admin() then return new; end if;
  if new.author_id is distinct from old.author_id
     or new.review_note is distinct from old.review_note
     or new.reviewed_at is distinct from old.reviewed_at
     or new.published_at is distinct from old.published_at
     or new.slug is distinct from old.slug then
    raise exception '寄稿者はこの項目を変更できません' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger articles_guard_author before update on articles
  for each row execute function guard_author_article_update();

-- ---------------------------------------------------------------------
-- クリック計測
--   direct   : 寄稿記事のページ内の「楽天で見る」
--   assisted : 記事を読んだあと30分以内に、サイト内の別ページで押された「楽天で見る」
--   none     : 記事と関係ないクリック
-- ---------------------------------------------------------------------
alter table clicks
  add column attribution text not null default 'none' check (attribution in ('none', 'direct', 'assisted')),
  add column weight      numeric(3,2) not null default 0 check (weight between 0 and 1),
  add column is_self     boolean not null default false;   -- 記事の投稿者本人によるクリック

-- 直接の insert は許可しない(重みや記事を偽装できてしまうため)。record_click() 経由のみ
drop policy public_insert on clicks;

create function record_click(
  p_product_code text,
  p_placement    text,
  p_article_slug text default null,
  p_attribution  text default 'none'
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_product uuid;
  v_article uuid;
  v_author  text;
  v_attr    text := p_attribution;
  v_weight  numeric;
begin
  select id into v_product from products where code = p_product_code and status = 'published';
  if v_product is null then return; end if;   -- 非公開・存在しない商品は記録しない

  if p_article_slug is not null then
    select id, author_id into v_article, v_author
    from articles where slug = p_article_slug and status = 'published';
  end if;
  if v_article is null or v_attr not in ('direct', 'assisted') then
    v_attr := 'none';
  end if;

  v_weight := case v_attr
    when 'direct'   then 1
    when 'assisted' then coalesce((select (value #>> '{}')::numeric from site_settings where key = 'assisted_click_weight'), 0.5)
    else 0 end;

  insert into clicks (product_id, placement, article_id, attribution, weight, is_self)
  values (
    v_product,
    case when p_placement in ('card', 'ranking', 'article') then p_placement else 'card' end,
    v_article, v_attr, v_weight,
    coalesce(v_author = auth.user_id(), false)   -- 未ログインや運営記事では false
  );
end $$;
grant execute on function record_click(text, text, text, text) to anonymous, authenticated;

-- ---------------------------------------------------------------------
-- 収益分配
--   分配額 = 確定報酬 × 分配率 × 寄稿者のポイント ÷ その月のサイト全体のクリック数
--   ポイント = 直接クリック × 1 + 間接クリック × 0.5(自己クリックは除く)
--   クリック1回の重みは 1 以下なので、分配額の合計は 確定報酬 × 分配率 を超えない
-- ---------------------------------------------------------------------
create table revenue_months (
  month                date primary key check (extract(day from month) = 1),  -- 月初日
  confirmed_reward_yen integer not null check (confirmed_reward_yen >= 0),
  share_rate           numeric(3,2) not null default 0.5 check (share_rate between 0 and 1),
  note                 text,
  created_at           timestamptz not null default now()
);

create view author_monthly_earnings with (security_invoker = true) as
with base as (
  select date_trunc('month', k.clicked_at)::date as month,
         a.author_id, k.attribution, k.weight, k.is_self
  from clicks k
  left join articles a on a.id = k.article_id
),
totals as (
  select month, count(*) filter (where not is_self) as site_clicks
  from base group by month
),
per_author as (
  select month, author_id,
         count(*) filter (where attribution = 'direct')   as direct_clicks,
         count(*) filter (where attribution = 'assisted') as assisted_clicks,
         sum(weight)                                      as points
  from base
  where author_id is not null and not is_self and attribution <> 'none'
  group by month, author_id
)
select p.month, p.author_id, p.direct_clicks, p.assisted_clicks, p.points,
       t.site_clicks, r.confirmed_reward_yen, r.share_rate,
       case when r.month is null or t.site_clicks = 0 then null
            else floor(r.confirmed_reward_yen * r.share_rate * p.points / t.site_clicks)::int
       end as amount_yen     -- null = その月の確定報酬が未入力
from per_author p
join totals t using (month)
left join revenue_months r on r.month = p.month;

-- 寄稿者本人の分配状況(clicks は本人にも読ませないので security definer で集計だけ返す)
create function my_earnings()
returns table (month date, direct_clicks bigint, assisted_clicks bigint, points numeric, amount_yen int)
language sql stable security definer set search_path = public as $$
  select month, direct_clicks, assisted_clicks, points, amount_yen
  from author_monthly_earnings
  where author_id = auth.user_id()
  order by month desc;
$$;
grant execute on function my_earnings() to authenticated;

create table payouts (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null references profiles(user_id) on delete restrict,
  month      date not null,
  amount_yen integer not null check (amount_yen >= 0),
  status     text not null default 'pending' check (status in ('pending', 'paid', 'carried_over', 'cancelled')),
  paid_at    timestamptz,
  note       text,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

-- =====================================================================
-- RLS
-- =====================================================================
alter table profiles          enable row level security;
alter table terms_acceptances enable row level security;
alter table revenue_months    enable row level security;
alter table payouts           enable row level security;

create policy admin_all on profiles          for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on terms_acceptances for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on revenue_months    for all to authenticated using (is_admin()) with check (is_admin());
create policy admin_all on payouts           for all to authenticated using (is_admin()) with check (is_admin());

-- 表示名は記事の署名に使うので誰でも読める。編集は本人だけ
create policy public_read on profiles for select to anonymous, authenticated using (true);
create policy own_insert  on profiles for insert to authenticated with check (user_id = auth.user_id());
create policy own_update  on profiles for update to authenticated using (user_id = auth.user_id()) with check (user_id = auth.user_id());

create policy own_read   on terms_acceptances for select to authenticated using (user_id = auth.user_id());
create policy own_insert on terms_acceptances for insert to authenticated
  with check (user_id = auth.user_id() and version = current_terms_version());

create policy own_read on payouts for select to authenticated using (user_id = auth.user_id());

-- 記事: 寄稿者は自分の記事を読める(未公開のプレビュー用)
create policy author_read on articles for select to authenticated using (author_id = auth.user_id());
-- 作成: 下書きか審査待ちのみ。審査に出すには最新の規約への同意が必要
create policy author_insert on articles for insert to authenticated
  with check (author_id = auth.user_id()
              and (status = 'draft' or (status = 'pending_review' and has_accepted_terms())));
-- 更新: 公開前(下書き・審査待ち・差し戻し)の自分の記事だけ。公開には運営の承認が必要
create policy author_update on articles for update to authenticated
  using (author_id = auth.user_id() and status in ('draft', 'pending_review', 'rejected'))
  with check (author_id = auth.user_id()
              and (status = 'draft' or (status = 'pending_review' and has_accepted_terms())));
create policy author_delete on articles for delete to authenticated
  using (author_id = auth.user_id() and status in ('draft', 'rejected'));

-- 記事で紹介する商品: 公開前の自分の記事に、公開中の商品だけ付けられる
create policy author_read on article_products for select to authenticated
  using (exists (select 1 from articles a where a.id = article_id and a.author_id = auth.user_id()));
create policy author_write on article_products for all to authenticated
  using (exists (select 1 from articles a
                 where a.id = article_id and a.author_id = auth.user_id()
                   and a.status in ('draft', 'pending_review', 'rejected')))
  with check (exists (select 1 from articles a
                      where a.id = article_id and a.author_id = auth.user_id()
                        and a.status in ('draft', 'pending_review', 'rejected'))
          and exists (select 1 from products p where p.id = product_id and p.status = 'published'));

grant execute on function is_admin() to authenticated;
grant execute on function has_accepted_terms() to authenticated;
grant execute on function current_terms_version() to anonymous, authenticated;
