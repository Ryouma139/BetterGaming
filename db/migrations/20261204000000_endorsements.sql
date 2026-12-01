-- =====================================================================
-- 推薦(記事で商品を推すこと)と、その履歴・影響の集計
--   article_products.comment     推しコメント(商品ごとの一言)
--   endorsement_events           推薦の追加・取り下げ・コメント変更の履歴(トリガーで自動記録)
--   product_endorsements         サイト用: 公開中の寄稿記事による推薦(商品カードに表示)
--   product_article_influence    管理用: どの記事から何回クリックされたか(月別)
--   creator_stats                管理用: 寄稿者ごとの記事数・推した商品・クリック・分配額
-- 推薦はスコア(自動採点)には影響しない
-- =====================================================================

alter table article_products
  add column comment    text not null default '' check (char_length(comment) <= 100),
  add column created_at timestamptz not null default now();

-- ---------------------------------------------------------------------
-- 推薦の履歴
--   記事や商品が削除されても履歴は残るよう、ID は外部キーにせず、タイトル等を写しておく
-- ---------------------------------------------------------------------
create table endorsement_events (
  id            bigint generated always as identity primary key,
  product_id    uuid,
  product_code  text not null,
  article_id    uuid,
  article_title text not null,
  author_id     text,                       -- 寄稿者(運営の記事は null)
  action        text not null check (action in ('added', 'removed', 'comment_changed')),
  comment       text,
  actor_id      text,                       -- 操作した人(寄稿者本人 / 管理者)
  at            timestamptz not null default now()
);
create index endorsement_events_product on endorsement_events (product_id, at desc);
create index endorsement_events_author  on endorsement_events (author_id, at desc);

alter table endorsement_events enable row level security;
create policy admin_all on endorsement_events for all to authenticated using (is_admin()) with check (is_admin());

-- article_products の変更を履歴に書く(書き込みは誰が操作しても行えるよう security definer)
create function log_endorsement() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r       article_products%rowtype;
  v_title text;
  v_author text;
  v_code  text;
  v_action text;
  v_comment text;
begin
  if tg_op = 'DELETE' then
    r := old; v_action := 'removed'; v_comment := old.comment;
  elsif tg_op = 'INSERT' then
    r := new; v_action := 'added'; v_comment := new.comment;
  elsif new.comment is distinct from old.comment then
    r := new; v_action := 'comment_changed'; v_comment := new.comment;
  else
    return null;   -- 並び順だけの変更は記録しない
  end if;

  -- 記事ごと削除された場合は記事がもう無いので、タイトルは不明として残す
  select title, author_id into v_title, v_author from articles where id = r.article_id;
  select code into v_code from products where id = r.product_id;

  insert into endorsement_events (product_id, product_code, article_id, article_title, author_id, action, comment, actor_id)
  values (r.product_id, coalesce(v_code, '(削除された商品)'), r.article_id,
          coalesce(v_title, '(削除された記事)'), v_author, v_action, v_comment, current_user_id());
  return null;
end $$;

create trigger article_products_log
  after insert or update or delete on article_products
  for each row execute function log_endorsement();

-- 既存の紹介商品を「追加」として履歴に入れておく
insert into endorsement_events (product_id, product_code, article_id, article_title, author_id, action, comment, at)
select ap.product_id, p.code, ap.article_id, a.title, a.author_id, 'added', ap.comment, coalesce(a.published_at, a.created_at)
from article_products ap
join articles a on a.id = ap.article_id
join products p on p.id = ap.product_id;

-- ---------------------------------------------------------------------
-- サイト用: 公開中の寄稿記事による推薦
--   寄稿者のユーザーIDは出さず、表示名だけを出す
-- ---------------------------------------------------------------------
create view product_endorsements with (security_invoker = true) as
select
  pr.code         as product_code,
  ar.slug         as article_slug,
  ar.title        as article_title,
  ar.kind         as article_kind,
  pf.display_name as author_name,
  ap.comment,
  ap.created_at   as endorsed_at,
  ar.published_at
from article_products ap
join articles ar on ar.id = ap.article_id and ar.status = 'published' and ar.author_id is not null
join profiles pf on pf.user_id = ar.author_id
join products pr on pr.id = ap.product_id and pr.status = 'published';

-- ---------------------------------------------------------------------
-- 管理用: どの記事から何回クリックされたか(月別)
--   clicks は管理者しか読めないので、管理者以外には空になる
-- ---------------------------------------------------------------------
create view product_article_influence with (security_invoker = true) as
select
  date_trunc('month', c.clicked_at)::date as month,
  c.product_id,
  pr.code        as product_code,
  c.article_id,
  ar.title       as article_title,
  ar.slug        as article_slug,
  ar.author_id,
  pf.display_name as author_name,
  count(*) filter (where c.attribution = 'direct'   and not c.is_self)::int as direct_clicks,
  count(*) filter (where c.attribution = 'assisted' and not c.is_self)::int as assisted_clicks,
  count(*) filter (where c.is_self)::int                                   as self_clicks
from clicks c
join products pr on pr.id = c.product_id
left join articles ar on ar.id = c.article_id
left join profiles pf on pf.user_id = ar.author_id
where c.article_id is not null
group by 1, 2, 3, 4, 5, 6, 7, 8;

-- ---------------------------------------------------------------------
-- 管理用: 寄稿者ごとの影響力(管理者以外には行を返さない)
-- ---------------------------------------------------------------------
create view creator_stats with (security_invoker = true) as
select
  pf.user_id,
  pf.display_name,
  pf.created_at,
  (select count(*) from articles a where a.author_id = pf.user_id and a.status = 'published')::int as published_articles,
  (select count(*) from articles a where a.author_id = pf.user_id)::int                           as total_articles,
  (select count(distinct ap.product_id) from article_products ap join articles a on a.id = ap.article_id
    where a.author_id = pf.user_id and a.status = 'published')::int                               as endorsed_products,
  (select count(*) from clicks c join articles a on a.id = c.article_id
    where a.author_id = pf.user_id and c.attribution = 'direct' and not c.is_self)::int           as direct_clicks,
  (select count(*) from clicks c join articles a on a.id = c.article_id
    where a.author_id = pf.user_id and c.attribution = 'assisted' and not c.is_self)::int         as assisted_clicks,
  (select count(*) from clicks c join articles a on a.id = c.article_id
    where a.author_id = pf.user_id and c.attribution <> 'none' and not c.is_self
      and c.clicked_at >= now() - interval '30 days')::int                                         as clicks_30d,
  coalesce((select sum(e.points) from author_monthly_earnings e where e.author_id = pf.user_id), 0) as total_points,
  coalesce((select sum(e.amount_yen) from author_monthly_earnings e where e.author_id = pf.user_id), 0)::int as total_amount_yen
from profiles pf
where is_admin();

notify pgrst, 'reload schema';
