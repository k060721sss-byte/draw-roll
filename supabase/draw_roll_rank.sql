-- 그린 대로 굴러감 랭킹 표. Supabase → SQL Editor에 붙여 넣고 한 번 실행한다 (여러 번 실행해도 괜찮다)
create table if not exists public.draw_roll_rank (
  v          smallint    not null,               -- 물리 규칙 버전 (그림 코드 첫 숫자). 규칙이 바뀌면 순위표도 새로 시작한다
  day        integer     not null,               -- 0 = 정해진 길, 20261223 = 그날의 길
  pid        uuid        not null,               -- 브라우저마다 만든 무작위 번호. 밖으로 내보내지 않는다
  name       text        not null check (char_length(name) <= 10),
  steps      integer     not null check (steps > 0), -- 완주까지 걸린 스텝 (60 = 1초)
  code       text        not null check (char_length(code) <= 6000),
  checked    boolean     not null default false, -- 서버가 끝까지 다시 굴려 확인했나
  created_at timestamptz not null default now(),
  primary key (v, day, pid),
  unique (v, day, code)                          -- 같은 기록을 다른 이름으로 또 올리지 못하게
);
create index if not exists draw_roll_rank_top on public.draw_roll_rank (v, day, steps, created_at);

-- 브라우저가 직접 읽고 쓰지 못한다. 서버 함수만 쓴다
alter table public.draw_roll_rank enable row level security;
revoke all on public.draw_roll_rank from anon, authenticated;
grant select, insert, update, delete on public.draw_roll_rank to service_role;
