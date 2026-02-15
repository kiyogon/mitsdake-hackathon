-- focusing ステータスを active に正規化し、制約を5値に更新
UPDATE todos SET status = 'active' WHERE status = 'focusing';

ALTER TABLE todos DROP CONSTRAINT todos_status_check;
ALTER TABLE todos ADD CONSTRAINT todos_status_check
CHECK (status IN ('active', 'waiting', 'hold', 'completed', 'deleted'));
