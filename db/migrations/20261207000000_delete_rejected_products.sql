-- =====================================================================
-- 不採用の商品の削除
--   管理画面から delete_rejected_product(商品ID) を呼ぶ。1回のトランザクションで
--     products と、それに紐づく product_genres / product_snapshots / score_runs / score_items /
--     article_products / clicks / endorsement_events をまとめて消す
--   - 消せるのは「不採用」の商品だけ(管理者のみ)
--   - 確定報酬を登録済みの月(revenue_months)にクリックがある商品は消さない
--     (クリックを消すと、確定した分配額の計算が変わってしまうため)
--   - 消した商品のコードは deleted_products に残し、npm run db:sync が data.ts から
--     同じ商品を再び追加しないようにする
-- =====================================================================

create table deleted_products (
  code         text primary key,
  name         text not null,
  deleted_at   timestamptz not null default now(),
  deleted_by   text,                         -- 操作した管理者
  clicks       int not null default 0,       -- 削除時に一緒に消えたクリック数
  articles     int not null default 0        -- 削除時に紹介を外された記事の数
);
alter table deleted_products enable row level security;
create policy admin_all on deleted_products for all to authenticated using (is_admin()) with check (is_admin());

create function delete_rejected_product(p_id uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_code     text;
  v_name     text;
  v_status   text;
  v_clicks   int;
  v_articles int;
  v_locked   int;
begin
  if not is_admin() then
    raise exception '管理者だけが商品を削除できます' using errcode = '42501';
  end if;

  select code, name, status::text into v_code, v_name, v_status from products where id = p_id for update;
  if v_code is null then
    raise exception '商品が見つかりません';
  end if;
  if v_status <> 'rejected' then
    raise exception '「不採用」の商品だけを削除できます';
  end if;

  select count(*) into v_locked
  from clicks c
  join revenue_months r on r.month = jst_month(c.clicked_at)
  where c.product_id = p_id;
  if v_locked > 0 then
    raise exception '確定報酬を登録済みの月に、この商品のクリックが%件あるため削除できません(分配額が変わるため)', v_locked;
  end if;

  select count(*) into v_clicks   from clicks           where product_id = p_id;
  select count(*) into v_articles from article_products where product_id = p_id;

  -- product_genres / product_snapshots / score_runs(→ score_items)/ article_products / clicks は on delete cascade で消える
  update products set current_score_run_id = null where id = p_id;
  delete from products where id = p_id;

  -- 推薦の履歴は外部キーを持たないので個別に消す(上の cascade で追加された「取り下げ」の記録も含む)
  delete from endorsement_events where product_id = p_id;

  insert into deleted_products (code, name, deleted_by, clicks, articles)
  values (v_code, v_name, current_user_id(), v_clicks, v_articles)
  on conflict (code) do update
    set name = excluded.name, deleted_at = now(), deleted_by = excluded.deleted_by,
        clicks = excluded.clicks, articles = excluded.articles;

  return json_build_object('code', v_code, 'name', v_name, 'clicks', v_clicks, 'articles', v_articles);
end $$;

revoke execute on function delete_rejected_product(uuid) from public, anonymous;
grant execute on function delete_rejected_product(uuid) to authenticated;
