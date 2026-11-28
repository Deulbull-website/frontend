-- 들불 26-2 정기공연 "설야" 셋리스트 22곡 (MySQL)
-- 기준: ERD의 song 테이블 (id PK, sort_order, title, artist, genre, is_current). id는 자동 증가로 가정
-- 장르(genre)는 목록에 없어서 NULL 입니다 (NOT NULL 컬럼이면 '' 로 바꿔서 실행하세요). 필요하면 나중에 UPDATE 하세요.
-- 공연 전이라 is_current 는 전부 0 (현재 곡 없음 → 화면에 "공연 시작 전입니다" 표시)
-- 곡 순서 = 보내주신 표 순서 (Pray = 1번 ... Pretender = 22번)

-- 이미 들어있는 테스트 곡을 비우고 새로 넣고 싶다면 아래 줄의 주석(--)을 풀고 실행하세요.
-- (team.song_id 가 song 을 참조하므로 팀 데이터가 이미 있으면 외래키 때문에 실패합니다 — 그 경우 team_member → team 순서로 먼저 지워야 합니다)
-- DELETE FROM song;

INSERT INTO song (sort_order, title, artist, genre, is_current) VALUES
  ( 1, 'Pray',                                          'Tommy heavenly6',     NULL, 0),
  ( 2, 'RBF',                                           'The Volunteers',      NULL, 0),
  ( 3, 'S.A.D',                                         'The Volunteers',      NULL, 0),
  ( 4, 'Broken Wedding',                                'The Volunteers',      NULL, 0),
  ( 5, '크리스마스 송',                                  'Back number',         NULL, 0),
  ( 6, 'lilac',                                         'Mrs. green apple',    NULL, 0),
  ( 7, '화석의 노래',                                    '브로큰발렌타인',       NULL, 0),
  ( 8, 'All I Want for Christmas Is You',               'Mariah Carey',        NULL, 0),
  ( 9, 'Stand up!',                                     '터치드',               NULL, 0),
  (10, '아카시아',                                       '쏜애플',               NULL, 0),
  (11, '토마토 살인사건',                                 '데카당',               NULL, 0),
  (12, 'Psychomania',                                   '김뜻돌',               NULL, 0),
  (13, '몽유병',                                         '로맨틱펀치',           NULL, 0),
  (14, '얼음요새',                                       '터치드',               NULL, 0),
  (15, '역광',                                           'ADO/Vaundy',          NULL, 0),
  (16, 'PARTY',                                         'KARDI(카디)',          NULL, 0),
  (17, 'Lonely Night',                                  '부활',                 NULL, 0),
  (18, 'cherry flavoured love inside your heart',       'wave to earth',       NULL, 0),
  (19, '맛있는 술',                                       '혁오',                 NULL, 0),
  (20, '나쁜아이',                                        '크리스탈 티',          NULL, 0),
  (21, 'Feathers',                                      '리도어',               NULL, 0),
  (22, 'Pretender',                                     'Official髭男dism',     NULL, 0);

-- 확인용
-- SELECT id, sort_order, title, artist, is_current FROM song ORDER BY sort_order;
