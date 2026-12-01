-- =====================================================================
-- 寄稿者の影響力ランキング(サイトに公開する集計)
--   影響力 = 直近 p_days 日の、その人の公開中の寄稿記事から生まれたクリックのポイント
--            (直接 = 1 / 間接 = 0.5。本人のクリック・非公開の記事や商品は除く。分配額と同じ考え方)
--   boosted = 押し上げた商品(寄与の大きい順)。share はその商品のクリック全体に占める割合(%)
--   clicks は一般公開しないので security definer で集計結果だけ返す。ユーザーIDは返さない
-- =====================================================================
create function public_creator_ranking(top_n int default 5, p_days int default 30)
returns table (
  rank            int,
  display_name    text,
  points          numeric,
  direct_clicks   bigint,
  assisted_clicks bigint,
  articles        int,
  boosted         jsonb
)
language sql stable security definer set search_path = public as $$
  with c as (
    select k.product_id, k.weight, k.attribution, k.is_self, a.author_id
    from clicks k
    join products p on p.id = k.product_id and p.status = 'published'
    left join articles a on a.id = k.article_id and a.status = 'published'
    where k.clicked_at >= now() - make_interval(days => p_days)
  ),
  product_total as (
    select product_id, count(*) filter (where not is_self) as total
    from c group by product_id
  ),
  per as (
    select author_id, product_id,
           sum(weight)                                       as pts,
           count(*) filter (where attribution = 'direct')    as d,
           count(*) filter (where attribution = 'assisted')  as a
    from c
    where author_id is not null and not is_self and attribution <> 'none'
    group by author_id, product_id
  ),
  agg as (
    select per.author_id,
           sum(per.pts) as points,
           sum(per.d)   as direct_clicks,
           sum(per.a)   as assisted_clicks,
           jsonb_agg(jsonb_build_object(
             'code',   pr.code,
             'name',   pr.name,
             'points', per.pts,
             'share',  round(per.pts / nullif(pt.total, 0) * 100)
           ) order by per.pts desc) as boosted
    from per
    join products pr on pr.id = per.product_id
    join product_total pt on pt.product_id = per.product_id
    group by per.author_id
  )
  select (rank() over (order by agg.points desc))::int,
         pf.display_name,
         agg.points,
         agg.direct_clicks,
         agg.assisted_clicks,
         (select count(*) from articles x where x.author_id = agg.author_id and x.status = 'published')::int,
         agg.boosted
  from agg
  join profiles pf on pf.user_id = agg.author_id
  where agg.points > 0
  order by agg.points desc, pf.display_name
  limit greatest(top_n, 0);
$$;

grant execute on function public_creator_ranking(int, int) to anonymous, authenticated;

notify pgrst, 'reload schema';
