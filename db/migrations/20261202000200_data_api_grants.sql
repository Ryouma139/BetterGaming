-- =====================================================================
-- Neon Data API 用の権限
--   Data API はリクエストのトークンに応じて anonymous(未ログイン)/ authenticated(ログイン中)
--   のロールで SQL を実行する。ここでは「テーブルに触れてよい」という大枠だけを渡し、
--   実際にどの行を読み書きできるかは各テーブルの RLS ポリシーで制限する
--   (全テーブルで RLS を有効にしてあるので、ポリシーのない操作はすべて拒否される)
-- =====================================================================

grant usage on schema public to anonymous, authenticated;

-- 未ログイン: 読み取りだけ(どの行が見えるかは RLS の public_read ポリシー次第)
grant select on all tables in schema public to anonymous;

-- ログイン中: 読み書き(自分の記事・プロフィールなど、RLS で許した行だけ)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 関数(record_click / my_earnings / is_admin など)
grant execute on all functions in schema public to anonymous, authenticated;

-- このあと作るテーブルや関数にも同じ権限を付ける
alter default privileges in schema public grant select on tables to anonymous;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to anonymous, authenticated;
