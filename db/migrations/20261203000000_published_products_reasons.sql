-- 公開用ビュー published_products に、項目ごとの採点理由(reasons)を追加する
-- (トップページのカードの「スコア内訳」で根拠を表示するため)
-- create or replace view は既存の列の並びを変えられないので、新しい列は末尾に足す
create or replace view published_products with (security_invoker = true) as
select
  p.id, p.code, p.name, p.collection_key, p.description, p.image_url, p.affiliate_url,
  p.published_at, p.updated_at,
  coalesce((select array_agg(g.name order by g.sort_order)
            from product_genres pg join genres g on g.id = pg.genre_id
            where pg.product_id = p.id), '{}') as genres,
  s.total_score,
  s.scores,
  snap.price, snap.review_average, snap.review_count,
  snap.fetched_at as price_checked_at,
  s.reasons
from products p
join score_runs r
  on r.id = p.current_score_run_id and r.approved_at is not null
join lateral (
  select sum(points)::int                                            as total_score,
         jsonb_object_agg(criterion_key, points)                     as scores,
         jsonb_object_agg(criterion_key, coalesce(reason, ''))       as reasons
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

-- Data API にスキーマの変更を知らせる(対応していなければ Console の「Refresh schema cache」を押す)
notify pgrst, 'reload schema';
