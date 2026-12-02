-- 寄稿者への分配率を 50% → 40% に変更(寄稿者規約 src/terms.ts の shareRate と揃える)
-- 変更時点で revenue_months は0件だったため、確定済みの月への影響はない
update site_settings set value = '0.4' where key = 'creator_share_rate';
alter table revenue_months alter column share_rate set default 0.4;
