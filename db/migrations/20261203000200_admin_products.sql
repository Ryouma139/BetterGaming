-- =====================================================================
-- 管理画面用: 全商品をスコア・価格・利用状況つきで一覧するビュー
--   security_invoker なので、読める行は読む人の RLS に従う
--   (管理者 = 全商品 / それ以外 = 公開中の商品だけ。クリック数は管理者以外 0 になる)
--
-- 商品の状態(products.status)の意味。値は記事と共通の publish_status を使う
--   draft          = 候補(未判定)
--   pending_review = 採用(掲載を決めたが、まだ公開していない)
--   published      = 公開(掲載基準を満たしていればサイトに表示)
--   archived       = 公開停止
--   rejected       = 不採用
-- =====================================================================
create view admin_products with (security_invoker = true) as
select
  p.id, p.code, p.name, p.collection_key, p.status, p.description, p.image_url, p.affiliate_url,
  p.published_at, p.updated_at,
  coalesce((select array_agg(g.name order by g.sort_order)
            from product_genres pg join genres g on g.id = pg.genre_id
            where pg.product_id = p.id), '{}') as genres,
  s.total_score,
  s.scores,
  s.reasons,
  (r.approved_at is not null) as score_approved,
  coalesce(s.total_score >= coalesce(
    (select (value #>> '{}')::int from site_settings where key = 'pass_score'), 80), false) as meets_pass,
  snap.price, snap.review_average, snap.review_count, snap.fetched_at as price_checked_at,
  (select count(*) from article_products ap where ap.product_id = p.id)::int as article_count,
  (select count(*) from clicks c
    where c.product_id = p.id and c.clicked_at >= now() - interval '30 days')::int as clicks_30d
from products p
left join score_runs r on r.id = p.current_score_run_id
left join lateral (
  select sum(points)::int                                      as total_score,
         jsonb_object_agg(criterion_key, points)               as scores,
         jsonb_object_agg(criterion_key, coalesce(reason, '')) as reasons
  from score_items where run_id = r.id
) s on true
left join lateral (
  select price, review_average, review_count, fetched_at
  from product_snapshots
  where product_id = p.id
  order by fetched_at desc
  limit 1
) snap on true;

-- Data API にスキーマの変更を知らせる
notify pgrst, 'reload schema';
