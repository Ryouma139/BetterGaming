-- 寄稿記事の審査用に公開状態を追加する。
-- (新しい enum 値は追加したトランザクション内では使えないため、別ファイルに分けている)
alter type publish_status add value if not exists 'pending_review' before 'published';  -- 審査待ち
alter type publish_status add value if not exists 'rejected' after 'archived';           -- 差し戻し
