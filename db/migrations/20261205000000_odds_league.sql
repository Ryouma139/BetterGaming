-- =====================================================================
-- オッズリーグ: 月ごとの3つのランキング(サイトに公開する集計)
--   league_months()            集計できる月の一覧
--   league_products(月)        商品の総合ランキング(その月のクリック数順)と前月の成績
--                              伸び率ランキングは、この結果(今月と前月のクリック数)から画面で計算する
--   league_creators(月)        寄稿者の影響力ランキング(その月のポイント順)と前月の順位
-- - 月の区切りは日本時間
-- - 本人のクリックは数えない。公開中の商品・記事だけ
-- - clicks は一般公開しないので security definer で集計結果だけ返す。ユーザーIDは返さない
-- =====================================================================

-- 日本時間での「月」(その月の1日)
create function jst_month(ts timestamptz) returns date
language sql immutable as $$
  select date_trunc('month', ts at time zone 'Asia/Tokyo')::date;
$$;

create function league_months()
returns table (month date, clicks bigint)
language sql stable security definer set search_path = public as $$
  select jst_month(clicked_at) as month, count(*) as clicks
  from clicks
  where not is_self
  group by 1
  order by 1 desc
  limit 24;
$$;

create function league_products(p_month date)
returns table (
  rank        int,
  prev_rank   int,
  code        text,
  name        text,
  collection_key text,
  clicks      bigint,
  prev_clicks bigint,
  share       numeric,   -- その月の全クリックに占める割合(%)
  odds        numeric,   -- 人気の目安 = その月の全クリック ÷ この商品のクリック
  total_score int        -- 選定スコア
)
language sql stable security definer set search_path = public as $$
  with b as (select date_trunc('month', p_month)::date as m),
  c as (
    select k.product_id, jst_month(k.clicked_at) as m
    from clicks k
    join products p on p.id = k.product_id and p.status = 'published'
    cross join b
    where not k.is_self
      and jst_month(k.clicked_at) between (b.m - interval '1 month')::date and b.m
  ),
  cur  as (select c.product_id, count(*) as n from c, b where c.m = b.m group by c.product_id),
  prev as (select c.product_id, count(*) as n from c, b where c.m = (b.m - interval '1 month')::date group by c.product_id),
  prev_ranked as (select product_id, (rank() over (order by n desc))::int as r from prev),
  tot as (select coalesce(sum(n), 0) as t from cur)
  select
    (rank() over (order by cur.n desc))::int,
    pr.r,
    p.code, p.name, p.collection_key,
    cur.n,
    coalesce(prev.n, 0),
    round(cur.n * 100.0 / nullif(tot.t, 0), 1),
    round(tot.t::numeric / cur.n, 1),
    pub.total_score
  from cur
  join products p on p.id = cur.product_id
  cross join tot
  left join prev        on prev.product_id = cur.product_id
  left join prev_ranked pr on pr.product_id = cur.product_id
  left join published_products pub on pub.id = p.id
  order by cur.n desc, p.code;
$$;

create function league_creators(p_month date)
returns table (
  rank            int,
  prev_rank       int,
  display_name    text,
  points          numeric,
  direct_clicks   bigint,
  assisted_clicks bigint,
  products        int,      -- クリックを生んだ商品の数
  top_products    text[]    -- 寄与の大きい商品(最大3つ)
)
language sql stable security definer set search_path = public as $$
  with b as (select date_trunc('month', p_month)::date as m),
  c as (
    select a.author_id, k.product_id, k.weight, k.attribution, jst_month(k.clicked_at) as m
    from clicks k
    join articles a on a.id = k.article_id and a.status = 'published' and a.author_id is not null
    join products p on p.id = k.product_id and p.status = 'published'
    cross join b
    where not k.is_self and k.attribution <> 'none'
      and jst_month(k.clicked_at) between (b.m - interval '1 month')::date and b.m
  ),
  per_product as (
    select c.author_id, c.product_id, sum(c.weight) as pts,
           count(*) filter (where c.attribution = 'direct')   as d,
           count(*) filter (where c.attribution = 'assisted') as a
    from c, b where c.m = b.m
    group by c.author_id, c.product_id
  ),
  cur as (
    select pp.author_id, sum(pp.pts) as points, sum(pp.d) as d, sum(pp.a) as a,
           count(*)::int as products,
           (array_agg(pr.name order by pp.pts desc))[1:3] as top_products
    from per_product pp join products pr on pr.id = pp.product_id
    group by pp.author_id
  ),
  prev as (
    select c.author_id, sum(c.weight) as points
    from c, b where c.m = (b.m - interval '1 month')::date
    group by c.author_id
  ),
  prev_ranked as (select author_id, (rank() over (order by points desc))::int as r from prev where points > 0)
  select
    (rank() over (order by cur.points desc))::int,
    pr.r,
    pf.display_name,
    cur.points, cur.d, cur.a, cur.products, cur.top_products
  from cur
  join profiles pf on pf.user_id = cur.author_id
  left join prev_ranked pr on pr.author_id = cur.author_id
  where cur.points > 0
  order by cur.points desc, pf.display_name;
$$;

grant execute on function league_months() to anonymous, authenticated;
grant execute on function league_products(date) to anonymous, authenticated;
grant execute on function league_creators(date) to anonymous, authenticated;

notify pgrst, 'reload schema';
