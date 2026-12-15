-- Checks that the starter content (005) is complete and consistent, then plays it as a real user.
-- Run on a database with stubs and migrations 001-005 loaded.
create schema if not exists sc;
drop table if exists sc.r;
create table sc.r(label text, got text, want text, pass boolean);
create or replace function sc.chk(label text, got text, want text) returns void language sql as
$$ insert into sc.r values (label, got, want, coalesce(got like want, false)) $$;

select sc.chk('7 published scenarios', (select count(*)::text from what_if_scenarios where status='published'), '7');
select sc.chk('all 7 categories covered', (select count(distinct category)::text from what_if_scenarios where status='published'), '7');
select sc.chk('every scenario has intro, background, explanation', (select count(*)::text from what_if_scenarios where intro='' or background='' or scientific_explanation=''), '0');
select sc.chk('every scenario has 3+ facts', (select count(*)::text from what_if_scenarios where coalesce(array_length(facts,1),0) < 3), '0');
select sc.chk('every scenario has 4+ exploration paths', (select count(*)::text from what_if_scenarios s where (select count(*) from scenario_branches b where b.scenario_id=s.id and b.parent_branch_id is null) < 4), '0');
select sc.chk('every scenario has an unexpected possibility', (select count(*)::text from what_if_scenarios s where not exists (select 1 from scenario_branches b where b.scenario_id=s.id and b.is_unexpected)), '0');
select sc.chk('every scenario has a decision path (nested branch)', (select count(*)::text from what_if_scenarios s where not exists (select 1 from scenario_branches b where b.scenario_id=s.id and b.parent_branch_id is not null)), '0');
select sc.chk('every path has detail text and consequences', (select count(*)::text from scenario_branches where detail='' or coalesce(array_length(consequences,1),0)=0), '0');
select sc.chk('every scenario has related scenarios', (select count(*)::text from what_if_scenarios where coalesce(array_length(related_ids,1),0)=0), '0');
select sc.chk('related ids point at real scenarios', (select count(*)::text from what_if_scenarios s, unnest(s.related_ids) r where not exists (select 1 from what_if_scenarios x where x.id=r)), '0');
select sc.chk('all three plausibility labels are used', (select count(distinct plausibility)::text from scenario_branches), '3');
select sc.chk('earth-two-moons has the 5 example paths', (select count(*)::text from scenario_branches b join what_if_scenarios s on s.id=b.scenario_id where s.slug='earth-two-moons' and b.parent_branch_id is null and b.choice_label in ('Ocean and tides','Night sky','Animal behaviour','Earth''s environment','Human civilization')), '5');
select sc.chk('seeded scenarios are all curated, never presented as community', (select count(*)::text from what_if_scenarios where source_kind <> 'curated'), '0');

select sc.chk('7 published mysteries', (select count(*)::text from mysteries where status='published'), '7');
select sc.chk('all 5 mystery types present', (select count(distinct category)::text from mysteries), '5');
select sc.chk('all 3 difficulties present', (select count(distinct difficulty)::text from mysteries), '3');
select sc.chk('every mystery has a solution and explanation', (select count(*)::text from mysteries m where not exists (select 1 from mystery_solutions s where s.mystery_id=m.id and s.explanation<>'')), '0');
select sc.chk('every mystery has clues and 2+ hints', (select count(*)::text from mysteries m where jsonb_array_length(m.clues) < 1 or (select count(*) from mystery_hints h where h.mystery_id=m.id) < 2), '0');

select sc.chk('7 published quizzes', (select count(*)::text from quizzes where status='published'), '7');
select sc.chk('quiz kinds: daily, general, science, logic, memory', (select count(distinct kind)::text from quizzes), '5');
select sc.chk('every quiz has 5 questions', (select count(*)::text from quizzes q where (select count(*) from quiz_questions where quiz_id=q.id) <> 5), '0');
select sc.chk('every question has an answer key in range', (select count(*)::text from quiz_questions qq left join quiz_question_keys k on k.question_id=qq.id where k.question_id is null or k.correct_index >= jsonb_array_length(qq.options)), '0');
select sc.chk('a timed quiz exists', (select count(*)::text from quizzes where time_limit_seconds is not null), '1');
select sc.chk('a memory quiz has a prompt', (select count(*)::text from quizzes where kind='memory' and memory_prompt is not null and memory_seconds is not null), '1');
select sc.chk('2 daily quizzes to rotate', (select count(*)::text from quizzes where kind='daily'), '2');

select sc.chk('12 published discoveries', (select count(*)::text from discoveries where status='published'), '12');
select sc.chk('all 8 discovery categories covered', (select count(distinct category)::text from discoveries), '8');
select sc.chk('discoveries name their source', (select count(*)::text from discoveries where source_note is null), '0');
select sc.chk('featured discoveries exist', (select (count(*) >= 3)::text from discoveries where featured), 'true');

-- Play the seeded content as a real user
insert into auth.users(id,email,raw_user_meta_data) values ('99999999-0000-0000-0000-000000000001','p@x.com','{"username":"player1"}');
create or replace function sc.as_user(sql text) returns text language plpgsql as $$
declare v text; begin
  perform set_config('request.jwt.claim.sub','99999999-0000-0000-0000-000000000001', true);
  set local role authenticated;
  begin execute sql into v; reset role; return coalesce(v,'<null>');
  exception when others then reset role; return 'err:'||sqlerrm; end; end $$;
grant usage on schema sc to authenticated;

select sc.chk('seeded daily quiz: perfect run pays full xp',
  sc.as_user($$select score||'/'||xp_earned from submit_quiz_attempt((select id from quizzes where title='Daily Warm-up'), array[2,1,2,2,1])$$), '5/20');
select sc.chk('seeded memory quiz scores',
  sc.as_user($$select score||'/'||xp_earned from submit_quiz_attempt((select id from quizzes where title='Sequence Memory'), array[2,1,0,1,1])$$), '5/30');
select sc.chk('seeded logic quiz (bat and ball, syllogism, clock)',
  sc.as_user($$select score||'/'||xp_earned from submit_quiz_attempt((select id from quizzes where title='Reasoning Workout'), array[2,0,1,3,2])$$), '5/40');
select sc.chk('seeded mystery: hint is revealed on request',
  sc.as_user($$select reveal_hint((select id from mysteries where title='What Comes Next?'))$$), '%ubtract each number%');
select sc.chk('seeded mystery: wrong answer',
  sc.as_user($$select correct::text from check_mystery_answer((select id from mysteries where title='What Comes Next?'),'31')$$), 'false');
select sc.chk('seeded mystery: right answer pays 50 minus 10 for the hint',
  sc.as_user($$select correct||'/'||xp_earned from check_mystery_answer((select id from mysteries where title='What Comes Next?'),' 33 ')$$), 'true/40');
select sc.chk('alternate answers accepted (Rosetta)',
  sc.as_user($$select correct::text from check_mystery_answer((select id from mysteries where title='The Stone That Spoke'),'the rosetta stone')$$), 'true');
select sc.chk('observation puzzle: six',
  sc.as_user($$select correct::text from check_mystery_answer((select id from mysteries where title='Count the Letter F'),'Six')$$), 'true');
select sc.chk('liar puzzle: B',
  sc.as_user($$select correct::text from check_mystery_answer((select id from mysteries where title='The Liar''s Island'),'b')$$), 'true');
select sc.chk('3 quiz + 4 mystery rewards are in the xp history',
  (select count(*)::text from xp_events where user_id='99999999-0000-0000-0000-000000000001' and (reason like 'Quiz:%' or reason like 'Solved mystery:%')), '7');
select sc.chk('exploring a path is recorded',
  sc.as_user($$select record_exploration((select id from what_if_scenarios where slug='earth-two-moons'), (select id from scenario_branches where choice_label='Night sky'))::text$$), '%');
select sc.chk('explored path counted once',
  (select count(*)::text from scenario_visits where user_id='99999999-0000-0000-0000-000000000001'), '1');
select sc.chk('trending discoveries returns rows', (select count(*)::text from trending_discoveries(6)), '6');
select sc.chk('leaderboard lists the player', (select count(*)::text from leaderboard('all', 10) where username='player1'), '1');

select case when pass then 'PASS' else 'FAIL' end r, label, 'got='||got||' want='||want detail from sc.r where not pass;
select count(*) filter (where pass) || ' passed, ' || count(*) filter (where not pass) || ' failed of ' || count(*) as summary from sc.r;
