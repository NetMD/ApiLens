-- 요약 표에 뿌리 구간의 주소(메서드 + 빈칸 + 경로 틀)와 종류를 둔다. 열 추가만 — 옛 행은 값 없음.
ALTER TABLE traces ADD COLUMN root_address TEXT;
ALTER TABLE traces ADD COLUMN root_kind TEXT;
