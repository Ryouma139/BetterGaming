-- =====================================================================
-- ログイン中のユーザーIDを返す関数 current_user_id() を用意し、
-- RLS ポリシーとトリガーを auth.user_id() からこちらに切り替える
--
-- 理由: Neon の auth スキーマは Neon 管理のロール(cloud_admin)の持ち物で、
--   anonymous / authenticated には USAGE 権限がなく、付与もできない。
--   そのため、ポリシーやトリガーで auth.user_id() を直接呼ぶと
--   「permission denied for schema auth」になる(管理者は別ポリシーで通っていたため気づきにくい)。
--   current_user_id() は DB の所有者(auth を使える)の権限で動くので、誰が呼んでも ID を取れる。
--   値はリクエストの JWT から読むだけで、呼び出し元によって結果は変わらない。
-- =====================================================================

create or replace function current_user_id() returns text
language sql stable security definer set search_path = '' as $$
  select auth.user_id();
$$;
revoke all on function current_user_id() from public;
grant execute on function current_user_id() to anonymous, authenticated;

-- ---------- security definer の関数(所有者の権限で動くので元から動くが、揃えておく) ----------
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = current_user_id());
$$;

create or replace function has_accepted_terms() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from terms_acceptances
    where user_id = current_user_id() and version = current_terms_version());
$$;

-- ---------- 呼び出した人の権限で動くトリガー(今回のエラーの原因) ----------
create or replace function guard_author_article_update() returns trigger
language plpgsql as $$
begin
  -- 管理者と、サーバー側の処理(DB に直接つないだマイグレーション等でユーザーIDが無い場合)は制限しない
  if current_user_id() is null or is_admin() then return new; end if;
  if new.author_id is distinct from old.author_id
     or new.review_note is distinct from old.review_note
     or new.reviewed_at is distinct from old.reviewed_at
     or new.published_at is distinct from old.published_at
     or new.slug is distinct from old.slug then
    raise exception '寄稿者はこの項目を変更できません' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

-- ---------- RLS ポリシー(呼び出した人の権限で評価される) ----------
alter policy own_insert on profiles with check (user_id = current_user_id());
alter policy own_update on profiles using (user_id = current_user_id()) with check (user_id = current_user_id());

alter policy own_read   on terms_acceptances using (user_id = current_user_id());
alter policy own_insert on terms_acceptances with check (user_id = current_user_id() and version = current_terms_version());

alter policy own_read on payouts using (user_id = current_user_id());

alter policy author_read on articles using (author_id = current_user_id());
alter policy author_insert on articles
  with check (author_id = current_user_id()
              and (status = 'draft' or (status = 'pending_review' and has_accepted_terms())));
alter policy author_update on articles
  using (author_id = current_user_id() and status in ('draft', 'pending_review', 'rejected'))
  with check (author_id = current_user_id()
              and (status = 'draft' or (status = 'pending_review' and has_accepted_terms())));
alter policy author_delete on articles
  using (author_id = current_user_id() and status in ('draft', 'rejected'));

alter policy author_read on article_products
  using (exists (select 1 from articles a where a.id = article_id and a.author_id = current_user_id()));
alter policy author_write on article_products
  using (exists (select 1 from articles a
                 where a.id = article_id and a.author_id = current_user_id()
                   and a.status in ('draft', 'pending_review', 'rejected')))
  with check (exists (select 1 from articles a
                      where a.id = article_id and a.author_id = current_user_id()
                        and a.status in ('draft', 'pending_review', 'rejected'))
          and exists (select 1 from products p where p.id = product_id and p.status = 'published'));

-- record_click / my_earnings は security definer なのでそのままでも動くが、揃えておく
create or replace function my_earnings()
returns table (month date, direct_clicks bigint, assisted_clicks bigint, points numeric, amount_yen int)
language sql stable security definer set search_path = public as $$
  select month, direct_clicks, assisted_clicks, points, amount_yen
  from author_monthly_earnings
  where author_id = current_user_id()
  order by month desc;
$$;
