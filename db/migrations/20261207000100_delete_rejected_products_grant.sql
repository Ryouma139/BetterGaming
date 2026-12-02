-- delete_rejected_product が Data API から見つからない(schema cache にない)問題の対応
-- ほかの関数と同じく anonymous にも実行権限を付ける。関数の中で is_admin() を確かめるので、
-- 管理者以外が呼んでも「管理者だけが商品を削除できます」で止まる
grant execute on function delete_rejected_product(uuid) to anonymous, authenticated;
notify pgrst, 'reload schema';
