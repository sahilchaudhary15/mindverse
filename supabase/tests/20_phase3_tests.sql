-- Phase 3 tests. Run after 10_rls_tests.sql (reuses its t.* helpers and users A, B, ADMIN, MOD, BAN).
insert into t.vars values
 ('S2','eeeeeeee-0000-0000-0000-000000000002'),('BR1','bbbbbbbb-0000-0000-0000-000000000001'),('BR2','bbbbbbbb-0000-0000-0000-000000000002'),
 ('PQ','ffffffff-0000-0000-0000-00000000000a'),('D1','dddddddd-0000-0000-0000-0000000000d1'),('D2','dddddddd-0000-0000-0000-0000000000d2'),
 ('Q2','cccccccc-0000-0000-0000-0000000000b2'),('Q3','cccccccc-0000-0000-0000-0000000000b3'),('Q4','cccccccc-0000-0000-0000-0000000000b4'),
 ('Q5','cccccccc-0000-0000-0000-0000000000b5'),
 ('K1','cccccccc-0000-0000-0000-0000000000c1'),('K2','cccccccc-0000-0000-0000-0000000000c2'),('K3','cccccccc-0000-0000-0000-0000000000c3'),
 ('K4','cccccccc-0000-0000-0000-0000000000c4'),('K5','cccccccc-0000-0000-0000-0000000000c5'),
 ('M2','dddddddd-0000-0000-0000-000000000002'),('M3','dddddddd-0000-0000-0000-000000000003'),('M4','dddddddd-0000-0000-0000-000000000004'),
 ('TH','00000000-0000-0000-0000-0000000000a1'),('WQ','00000000-0000-0000-0000-0000000000a2');
update t.vars set v=(select id::text from community_theories limit 1) where k='TH';
update t.vars set v=(select id::text from what_if_questions limit 1) where k='WQ';

-- ---------- scenarios: new columns, exploration tracking
insert into what_if_scenarios(id,slug,title,category,intro,background,facts,status,published_at,featured)
 values ('eeeeeeee-0000-0000-0000-000000000002','two-moons','What if Earth had two moons?','space','intro text',
         'background text', array['fact one','fact two'],'published',now(),true);
insert into scenario_branches(id,scenario_id,choice_label,outcome,detail,consequences,plausibility)
 values ('bbbbbbbb-0000-0000-0000-000000000001','eeeeeeee-0000-0000-0000-000000000002','Tides','Bigger tides','Long detail',array['c1','c2'],'fact');
insert into scenario_branches(id,scenario_id,parent_branch_id,choice_label,outcome,plausibility,is_unexpected)
 values ('bbbbbbbb-0000-0000-0000-000000000002','eeeeeeee-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000001','Moons align','Spring tides',  'hypothesis', true);
select t.assert('anon reads branch detail of published scenario', t.val('','anon',$$select detail from scenario_branches where id='{BR1}'$$),'Long detail');
select t.assert('record exploration (scenario root)', t.try('A','authenticated',$$select record_exploration('{S2}')$$),'ok:1');
select t.assert('record exploration (path)', t.try('A','authenticated',$$select record_exploration('{S2}','{BR1}')$$),'ok:1');
select t.assert('repeat exploration is not double counted', t.try('A','authenticated',$$select record_exploration('{S2}','{BR1}')$$),'ok:1');
select t.assert('visits counted once each', (select count(*)::text from scenario_visits where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'2');
select t.assert('bad path rejected', t.try('A','authenticated',$$select record_exploration('{S1}','{BR1}')$$),'err:%');
select t.assert('anon cannot record exploration', t.try('','anon',$$select record_exploration('{S2}')$$),'err:42501');
select t.assert('cannot insert visits directly', t.try('A','authenticated',$$insert into scenario_visits(user_id,scenario_id) values ('{A}','{S2}')$$),'err:42501');
select t.assert('visits are private', t.try('B','authenticated',$$select * from scenario_visits where user_id='{A}'$$),'ok:0');
select t.assert('explorer achievement unlocked', (select count(*)::text from xp_events where user_id='aaaaaaaa-0000-0000-0000-000000000001' and source_key='ach:first-steps'),'1');

-- ---------- questions: statuses, notifications, official publishing
select t.assert('staff can mark under review', t.try('MOD','authenticated',$$update what_if_questions set status='under_review' where id='{WQ}'$$),'ok:1');
select t.assert('status change notifies author', (select count(*)::text from notifications where user_id='aaaaaaaa-0000-0000-0000-000000000001' and kind='system' and target_type='question'),'2');
select t.assert('invalid status rejected', t.try('MOD','authenticated',$$update what_if_questions set status='bogus' where id='{WQ}'$$),'err:23514');
select t.assert('moderator cannot publish officially', t.try('MOD','authenticated',$$select admin_publish_question('{WQ}','{S2}')$$),'err:42501');
select t.assert('user cannot publish officially', t.try('A','authenticated',$$select admin_publish_question('{WQ}','{S2}')$$),'err:42501');
select t.assert('admin publishes official discovery', t.try('ADMIN','authenticated',$$select admin_publish_question('{WQ}','{S2}')$$),'ok:1');
select t.assert('question marked published', (select status from what_if_questions where id=(select v::uuid from t.vars where k='WQ')),'published');
select t.assert('scenario now official', (select source_kind from what_if_scenarios where id='eeeeeeee-0000-0000-0000-000000000002'),'official');
select t.assert('author rewarded once', (select count(*)::text from xp_events where source_key like 'question:%'),'1');
select t.assert('republishing does not reward twice', t.try('ADMIN','authenticated',$$select admin_publish_question('{WQ}','{S2}')$$)||(select count(*)::text from xp_events where source_key like 'question:%'),'ok:11');

-- ---------- theories, comments on theories, likes
select t.assert('comment on theory', t.try('B','authenticated',$$insert into comments(author_id,theory_id,body) values ('{B}','{TH}','Interesting take')$$),'ok:1');
select t.assert('comment targets are exclusive', t.try('B','authenticated',$$insert into comments(author_id,theory_id,post_id,body) values ('{B}','{TH}','{P1}','x')$$),'err:23514');
select t.assert('theory comment notifies theory author', (select count(*)::text from notifications where user_id='aaaaaaaa-0000-0000-0000-000000000001' and kind='comment'),'2');
select t.assert('like a discovery target', t.try('B','authenticated',$$insert into likes(user_id,target_type,target_id) values ('{B}','discovery','{D1}')$$),'ok:1');
select t.assert('unknown like target type rejected', t.try('B','authenticated',$$insert into likes(user_id,target_type,target_id) values ('{B}','bogus','{D1}')$$),'err:23514');
select t.assert('like_state counts for anon', t.val('','anon',$$select like_count::text from like_state('post', array['{P1}'::uuid])$$),'1');
select t.assert('like_state shows my like', t.val('B','authenticated',$$select liked::text from like_state('post', array['{P1}'::uuid])$$),'true');

-- ---------- polls
select t.assert('create poll', t.try('A','authenticated',$$insert into posts(id,author_id,type,title,poll_options) values ('{PQ}','{A}','poll','Best moon?','["Io","Europa","Titan"]'::jsonb)$$),'ok:1');
select t.assert('poll needs 2+ options', t.try('A','authenticated',$$insert into posts(author_id,type,title,poll_options) values ('{A}','poll','One option poll','["x"]'::jsonb)$$),'err:22023');
select t.assert('poll options must be an array', t.try('A','authenticated',$$insert into posts(author_id,type,title,poll_options) values ('{A}','poll','Bad poll here','"x"'::jsonb)$$),'err:%');
insert into posts(id,author_id,title,poll_options) values ('ffffffff-0000-0000-0000-00000000000b','aaaaaaaa-0000-0000-0000-000000000001','Plain post here','["a","b"]'::jsonb);
select t.assert('non-poll posts drop poll options', (select (poll_options is null)::text from posts where id='ffffffff-0000-0000-0000-00000000000b'),'true');
select t.assert('vote on poll', t.try('B','authenticated',$$insert into poll_votes(post_id,user_id,option_index) values ('{PQ}','{B}',1)$$),'ok:1');
select t.assert('one vote per user', t.try('B','authenticated',$$insert into poll_votes(post_id,user_id,option_index) values ('{PQ}','{B}',2)$$),'err:23505');
select t.assert('option out of range rejected', t.try('A','authenticated',$$insert into poll_votes(post_id,user_id,option_index) values ('{PQ}','{A}',5)$$),'err:22023');
select t.assert('anon cannot vote', t.try('','anon',$$insert into poll_votes(post_id,user_id,option_index) values ('{PQ}','{A}',0)$$),'err:42501');
select t.assert('cannot vote as someone else', t.try('B','authenticated',$$insert into poll_votes(post_id,user_id,option_index) values ('{PQ}','{A}',0)$$),'err:42501');
select t.assert('poll results aggregate', t.val('','anon',$$select string_agg(votes::text, ',' order by idx) from poll_state('{PQ}')$$),'0,1,0');
select t.assert('poll shows my vote', t.val('B','authenticated',$$select idx::text from poll_state('{PQ}') where mine$$),'1');
select t.assert('votes are private', t.try('A','authenticated','select * from poll_votes'),'ok:0');
select t.assert('options locked after voting', t.try('A','authenticated',$$update posts set poll_options='["a","b"]'::jsonb where id='{PQ}'$$),'err:22023');
select t.assert('post type is immutable', t.try('A','authenticated',$$update posts set type='post' where id='{PQ}'$$),'err:22023');
select t.assert('owner can edit poll title', t.try('A','authenticated',$$update posts set title='Best moon of all?' where id='{PQ}'$$),'ok:1');

-- ---------- discoveries and bookmarks
insert into discoveries(id,slug,title,summary,category,status,published_at,tags)
 values ('dddddddd-0000-0000-0000-0000000000d1','octopus-hearts','Octopuses have three hearts','Two pump blood to the gills, one to the body.','nature','published',now(),array['animals']);
insert into discoveries(id,slug,title,summary,category,status)
 values ('dddddddd-0000-0000-0000-0000000000d2','draft-one','A draft discovery title','Not public yet at all.','science','draft');
select t.assert('anon sees only published discoveries', t.try('','anon','select * from discoveries'),'ok:1');
select t.assert('user cannot publish discoveries', t.try('A','authenticated',$$insert into discoveries(slug,title,summary,category) values ('x-disc','Some title here','Some summary text here','science')$$),'err:42501');
select t.assert('admin creates discovery', t.try('ADMIN','authenticated',$$insert into discoveries(slug,title,summary,category,status) values ('x-disc','Some title here','Some summary text here','science','published')$$),'ok:1');
select t.assert('bookmark a discovery', t.try('B','authenticated',$$insert into bookmarks(user_id,target_type,target_id) values ('{B}','discovery','{D1}')$$),'ok:1');
select t.assert('bookmarks private', t.try('A','authenticated','select * from bookmarks'),'ok:0');
select t.assert('cannot bookmark as someone else', t.try('B','authenticated',$$insert into bookmarks(user_id,target_type,target_id) values ('{A}','discovery','{D1}')$$),'err:42501');
select t.assert('trending discoveries ranks bookmarked item first', t.val('','anon','select slug from trending_discoveries(5) limit 1'),'octopus-hearts');

-- ---------- daily missions
select t.assert('missions listed with progress', t.val('B','authenticated','select count(*)::text from daily_missions()'),'4');
select t.assert('mission progress reflects bookmark', t.val('B','authenticated',$$select progress::text from daily_missions() where slug='save-something'$$),'1');
select t.assert('incomplete mission cannot be claimed', t.val('B','authenticated',$$select claim_mission('daily-quiz')::text$$),'err:22023');
select t.assert('complete mission pays out', t.val('B','authenticated',$$select claim_mission('save-something')::text$$),'10');
select t.assert('mission cannot be claimed twice', t.val('B','authenticated',$$select claim_mission('save-something')::text$$),'0');
select t.assert('mission shows as claimed', t.val('B','authenticated',$$select claimed::text from daily_missions() where slug='save-something'$$),'true');
select t.assert('anon cannot see missions state', t.val('','anon','select count(*)::text from daily_missions()'),'err:42501');

-- ---------- quizzes: timers, memory, retake rewards
insert into quizzes(id,title,kind,xp_reward,status,time_limit_seconds) values
 ('cccccccc-0000-0000-0000-0000000000b2','Timed','science',40,'published',10),
 ('cccccccc-0000-0000-0000-0000000000b3','Timed no start','science',40,'published',10),
 ('cccccccc-0000-0000-0000-0000000000b4','Retakes','general',100,'published',null);
insert into quizzes(id,title,kind,xp_reward,status,memory_prompt,memory_seconds) values
 ('cccccccc-0000-0000-0000-0000000000b5','Memory','memory',30,'published','Remember: red, 7, owl',5);
insert into quiz_questions(id,quiz_id,prompt,options,sort_order) values
 ('cccccccc-0000-0000-0000-0000000000c1','cccccccc-0000-0000-0000-0000000000b2','Test question?','["a","b"]',1),
 ('cccccccc-0000-0000-0000-0000000000c2','cccccccc-0000-0000-0000-0000000000b3','Test question?','["a","b"]',1),
 ('cccccccc-0000-0000-0000-0000000000c3','cccccccc-0000-0000-0000-0000000000b4','R1?','["a","b","c"]',1),
 ('cccccccc-0000-0000-0000-0000000000c4','cccccccc-0000-0000-0000-0000000000b4','R2?','["a","b","c"]',2),
 ('cccccccc-0000-0000-0000-0000000000c5','cccccccc-0000-0000-0000-0000000000b5','Which colour?','["red","blue"]',1);
insert into quiz_question_keys values
 ('cccccccc-0000-0000-0000-0000000000c1',0,''),('cccccccc-0000-0000-0000-0000000000c2',0,''),
 ('cccccccc-0000-0000-0000-0000000000c3',1,'x'),('cccccccc-0000-0000-0000-0000000000c4',2,'y'),
 ('cccccccc-0000-0000-0000-0000000000c5',0,'red');
select t.assert('quiz sessions are private', t.try('B','authenticated','select * from quiz_sessions'),'ok:0');
select t.assert('cannot start unpublished quiz', t.try('B','authenticated',$$select start_quiz((select id from quizzes where status='draft' limit 1))$$),'err:%');
select t.assert('start timed quiz', t.try('A','authenticated',$$select start_quiz('{Q2}')$$),'ok:1');
select t.assert('timed quiz in time pays xp', t.val('A','authenticated',$$select score||'/'||xp_earned||'/'||timed_out from submit_quiz_attempt('{Q2}', array[0])$$),'1/40/false');
select t.assert('timed quiz without start earns nothing', t.val('A','authenticated',$$select score||'/'||xp_earned||'/'||timed_out from submit_quiz_attempt('{Q3}', array[0])$$),'1/0/true');
select t.assert('late attempt not counted as perfect', (select count(*)::text from quiz_attempts where user_id='aaaaaaaa-0000-0000-0000-000000000001' and quiz_id='cccccccc-0000-0000-0000-0000000000b3' and timed_out),'1');
select t.assert('retake step 1: half score half xp', t.val('B','authenticated',$$select score||'/'||xp_earned from submit_quiz_attempt('{Q4}', array[1,0])$$),'1/50');
select t.assert('retake step 2: pays only the improvement', t.val('B','authenticated',$$select score||'/'||xp_earned from submit_quiz_attempt('{Q4}', array[1,2])$$),'2/50');
select t.assert('retake step 3: nothing more', t.val('B','authenticated',$$select score||'/'||xp_earned from submit_quiz_attempt('{Q4}', array[1,2])$$),'2/0');
select t.assert('quiz total never exceeds reward', (select sum(amount)::text from xp_events where user_id='aaaaaaaa-0000-0000-0000-000000000002' and source_key like 'quiz:cccccccc-0000-0000-0000-0000000000b4:%'),'100');
select t.assert('unanswered (-1) allowed', t.val('B','authenticated',$$select score::text from submit_quiz_attempt('{Q4}', array[-1,-1])$$),'0');
select t.assert('out-of-range answer rejected', t.val('B','authenticated',$$select score::text from submit_quiz_attempt('{Q4}', array[9,0])$$),'err:%');
select t.assert('memory quiz exposes prompt', t.val('B','authenticated',$$select memory_prompt from quizzes where id='{Q5}'$$),'Remember: red, 7, owl');

-- ---------- mysteries: hints, answers, give up, caps
insert into mysteries(id,title,story,difficulty,category,clues,status) values
 ('dddddddd-0000-0000-0000-000000000002','The vanishing light','A long enough story for the mystery goes here.','Medium','detective','["clue a"]','published'),
 ('dddddddd-0000-0000-0000-000000000003','The silent clock','Another long enough story for a mystery here.','Easy','logical','[]','published'),
 ('dddddddd-0000-0000-0000-000000000004','The cap case','Yet another long enough story for the mystery.','Hard','scientific','[]','published');
insert into mystery_solutions values
 ('dddddddd-0000-0000-0000-000000000002','Moon|The Moon','It was the moon.'),
 ('dddddddd-0000-0000-0000-000000000003','Clock','It was the clock.'),
 ('dddddddd-0000-0000-0000-000000000004','Nothing','Nothing at all.');
insert into mystery_hints values
 ('dddddddd-0000-0000-0000-000000000002',0,'hint one'),('dddddddd-0000-0000-0000-000000000002',1,'hint two'),('dddddddd-0000-0000-0000-000000000002',2,'hint three');
select t.assert('hints table is admin-only', t.try('A','authenticated','select * from mystery_hints'),'ok:0');
select t.assert('state hides hints and answer at first', t.val('A','authenticated',$$select (mystery_state('{M2}')->>'hint_count')||'/'||(mystery_state('{M2}')->>'hints_used')||'/'||coalesce(mystery_state('{M2}')->>'answer','none')$$),'3/0/none');
select t.assert('reveal first hint', t.val('A','authenticated',$$select reveal_hint('{M2}')$$),'hint one');
select t.assert('reveal second hint', t.val('A','authenticated',$$select reveal_hint('{M2}')$$),'hint two');
select t.assert('state lists revealed hints only', t.val('A','authenticated',$$select mystery_state('{M2}')->'revealed'->>1$$),'hint two');
select t.assert('hint three not leaked in state', t.val('A','authenticated',$$select (mystery_state('{M2}')->'revealed')::text like '%three%'$$),'false');
select t.assert('wrong guess: no xp, attempts counted', t.val('A','authenticated',$$select correct||'/'||xp_earned||'/'||attempts from check_mystery_answer('{M2}','sun')$$),'false/0/1');
select t.assert('alternate accepted answer, xp reduced by hints (50-20)', t.val('A','authenticated',$$select correct||'/'||xp_earned from check_mystery_answer('{M2}','  the   MOON ')$$),'true/30');
select t.assert('solved state exposes answer', t.val('A','authenticated',$$select mystery_state('{M2}')->>'answer'$$),'Moon');
select t.assert('solving again pays nothing', t.val('A','authenticated',$$select xp_earned::text from check_mystery_answer('{M2}','moon')$$),'0');
select t.assert('mystery xp recorded once', (select count(*)::text from xp_events where source_key='mystery:dddddddd-0000-0000-0000-000000000002'),'1');
select t.assert('no hints left', t.val('A','authenticated',$$select reveal_hint('{M2}')||reveal_hint('{M2}')$$),'err:%');
select t.assert('give up reveals answer', t.val('B','authenticated',$$select answer from give_up_mystery('{M3}')$$),'Clock');
select t.assert('answering after giving up earns no xp', t.val('B','authenticated',$$select correct||'/'||xp_earned from check_mystery_answer('{M3}','clock')$$),'true/0');
select t.assert('given-up mystery is not counted as solved', (select (solved_at is null)::text from mystery_progress where user_id='aaaaaaaa-0000-0000-0000-000000000002' and mystery_id='dddddddd-0000-0000-0000-000000000003'),'true');
select t.assert('seed progress row', t.val('B','authenticated',$$select attempts::text from check_mystery_answer('{M4}','nope')$$),'1');
update mystery_progress set attempts=30 where user_id='aaaaaaaa-0000-0000-0000-000000000002' and mystery_id='dddddddd-0000-0000-0000-000000000004';
select t.assert('attempt cap blocks brute force', t.val('B','authenticated',$$select correct::text from check_mystery_answer('{M4}','nothing')$$),'err:P0001');
select t.assert('progress is private', t.try('B','authenticated',$$select * from mystery_progress where user_id='{A}'$$),'ok:0');
select t.assert('submit mystery stores hints privately', (select count(*)::text from mystery_hints h join mysteries m on m.id=h.mystery_id where m.author_id='aaaaaaaa-0000-0000-0000-000000000001'),'2');
select t.assert('blank answer rejected', t.val('A','authenticated',$$select correct::text from check_mystery_answer('{M2}','   ')$$),'err:22023');
select t.assert('solver achievement (mysteries)', (select count(*)::text from xp_events where user_id='aaaaaaaa-0000-0000-0000-000000000001' and source_key='ach:mystery-solver'),'1');

-- ---------- XP integrity, history, leaderboard
select t.assert('cannot write xp events', t.try('A','authenticated',$$insert into xp_events(user_id,amount,reason,source_key) values ('{A}',999,'x','hack')$$),'err:42501');
select t.assert('xp history is private', t.try('B','authenticated',$$select * from xp_events where user_id='{A}'$$),'ok:0');
select t.assert('own xp history visible', t.val('A','authenticated','select (count(*) > 3)::text from xp_events'),'true');
select t.assert('cannot call evaluate_achievements', t.try('A','authenticated',$$select evaluate_achievements('{A}')$$),'err:42501');
select t.assert('cannot call metric_value', t.try('A','authenticated',$$select metric_value('{A}','posts_created')$$),'err:42501');
select t.assert('user_xp equals sum of history (A)', (select (ux.total_xp = (select sum(amount) from xp_events where user_id=ux.user_id))::text from user_xp ux where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'true');
select t.assert('user_xp equals sum of history (B)', (select (ux.total_xp = (select sum(amount) from xp_events where user_id=ux.user_id))::text from user_xp ux where user_id='aaaaaaaa-0000-0000-0000-000000000002'),'true');
select t.assert('level matches formula', (select (level = floor(sqrt(total_xp/100.0))::int + 1)::text from user_xp where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'true');
select t.assert('leaderboard (all time) readable by anon', t.val('','anon',$$select username from leaderboard('all',1)$$),'alice');
select t.assert('leaderboard (weekly) readable by anon', t.val('','anon',$$select (count(*) >= 2)::text from leaderboard('weekly',10)$$),'true');
select t.assert('leaderboard hides banned users', t.val('','anon',$$select count(*)::text from leaderboard('all',50) where username='banned1'$$),'0');
select t.assert('trending posts readable', t.val('','anon',$$select (count(*) >= 1)::text from trending_posts(5)$$),'true');

-- ---------- rate limiting (last: it fills the posting quota)
select t.assert('20 posts/hour limit: 17 more succeed, 8 of 25 are blocked', (select count(*) filter (where r like 'err:P0001')||'/'||count(*) filter (where r = 'ok:1') from (select t.try('A','authenticated',$$insert into posts(author_id,title) values ('{A}','Spam post')$$) as r from generate_series(1,25)) x),'8/17');
select t.assert('staff are exempt from the limit', (select count(*)::text from (select t.try('MOD','authenticated',$$insert into posts(author_id,title) values ('{MOD}','Staff post')$$) as r from generate_series(1,25)) x where r = 'ok:1'),'25');

select case when pass then 'PASS' else 'FAIL' end as r, label, case when pass then '' else 'got='||got||' want='||want end as detail from t.results where not pass order by n;
select count(*) filter (where pass) || ' passed, ' || count(*) filter (where not pass) || ' failed of ' || count(*) as summary from t.results;
