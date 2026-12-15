create schema t;
create table t.vars(k text primary key, v text);
create table t.results(n serial, label text, got text, want text, pass boolean);
insert into t.vars values
 ('A','aaaaaaaa-0000-0000-0000-000000000001'),('B','aaaaaaaa-0000-0000-0000-000000000002'),
 ('ADMIN','aaaaaaaa-0000-0000-0000-000000000003'),('MOD','aaaaaaaa-0000-0000-0000-000000000004'),
 ('BAN','aaaaaaaa-0000-0000-0000-000000000005'),
 ('P1','ffffffff-0000-0000-0000-000000000001'),('P2','ffffffff-0000-0000-0000-000000000002'),
 ('S1','eeeeeeee-0000-0000-0000-000000000001'),('M1','dddddddd-0000-0000-0000-000000000001'),
 ('Q1','cccccccc-0000-0000-0000-000000000001'),('QA','cccccccc-0000-0000-0000-0000000000a1'),('QB','cccccccc-0000-0000-0000-0000000000a2');
create function t.sub(s text) returns text language plpgsql as $$
declare r record; begin for r in select * from t.vars loop s := replace(s,'{'||r.k||'}',r.v); end loop; return s; end $$;
create function t.try(uid text, rl text, stmt text) returns text language plpgsql as $$
declare n bigint; sq text := t.sub(stmt); sid text := case when uid='' then '' else t.sub('{'||uid||'}') end; begin
  perform set_config('request.jwt.claim.sub', sid, true);
  execute format('set local role %I', rl);
  begin execute sq; get diagnostics n = row_count; reset role; return 'ok:'||n;
  exception when others then reset role; return 'err:'||sqlstate; end;
end $$;
create function t.val(uid text, rl text, stmt text) returns text language plpgsql as $$
declare v text; sq text := t.sub(stmt); sid text := case when uid='' then '' else t.sub('{'||uid||'}') end; begin
  perform set_config('request.jwt.claim.sub', sid, true);
  execute format('set local role %I', rl);
  begin execute sq into v; reset role; return coalesce(v,'<null>');
  exception when others then reset role; return 'err:'||sqlstate; end;
end $$;
create function t.assert(label text, got text, want text) returns void language plpgsql as $$
begin insert into t.results(label,got,want,pass) values (label,got,want,coalesce(got like want,false)); end $$;

-- ---------- signup trigger
insert into auth.users(id,email,raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a@x.com','{"username":"alice"}'),
 ('aaaaaaaa-0000-0000-0000-000000000002','b@x.com','{"username":"bob_b"}'),
 ('aaaaaaaa-0000-0000-0000-000000000003','c@x.com','{"username":"theadmin"}'),
 ('aaaaaaaa-0000-0000-0000-000000000004','d@x.com','{"username":"themod"}'),
 ('aaaaaaaa-0000-0000-0000-000000000005','e@x.com','{"username":"banned1"}'),
 ('aaaaaaaa-0000-0000-0000-000000000006','f@x.com','{"username":"ALICE"}'),
 ('aaaaaaaa-0000-0000-0000-000000000007','g@x.com','{"username":"a!"}'),
 ('aaaaaaaa-0000-0000-0000-000000000008','h@x.com','{}');
select t.assert('signup creates profile', (select username from profiles where id='aaaaaaaa-0000-0000-0000-000000000001'),'alice');
select t.assert('signup creates user_xp row', (select count(*)::text from user_xp where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'1');
select t.assert('case-insensitive duplicate username gets fallback', (select username from profiles where id='aaaaaaaa-0000-0000-0000-000000000006'),'user_%');
select t.assert('invalid username gets fallback', (select username from profiles where id='aaaaaaaa-0000-0000-0000-000000000007'),'user_%');
select t.assert('missing username gets fallback', (select username from profiles where id='aaaaaaaa-0000-0000-0000-000000000008'),'user_%');
update profiles set role='admin' where id='aaaaaaaa-0000-0000-0000-000000000003';
update profiles set role='moderator' where id='aaaaaaaa-0000-0000-0000-000000000004';
update profiles set is_banned=true where id='aaaaaaaa-0000-0000-0000-000000000005';
select t.assert('username availability: taken (any case)', t.val('','anon',$$select is_username_available('ALICE')::text$$),'false');
select t.assert('username availability: free', t.val('','anon',$$select is_username_available('new_name')::text$$),'true');
select t.assert('username availability: invalid', t.val('','anon',$$select is_username_available('a!')::text$$),'false');

-- ---------- profiles
select t.assert('own profile update', t.try('A','authenticated',$$update profiles set bio='hi' where id='{A}'$$),'ok:1');
select t.assert('cannot update another profile', t.try('A','authenticated',$$update profiles set bio='x' where id='{B}'$$),'ok:0');
select t.assert('cannot self-promote to admin', t.try('A','authenticated',$$update profiles set role='admin' where id='{A}'$$),'err:%');
select t.assert('cannot unban/ban self', t.try('BAN','authenticated',$$update profiles set is_banned=false where id='{BAN}'$$),'err:%');
select t.assert('username unique (exact)', t.try('A','authenticated',$$update profiles set username='bob_b' where id='{A}'$$),'err:23505');
select t.assert('username unique (case-insens.)', t.try('A','authenticated',$$update profiles set username='BOB_B' where id='{A}'$$),'err:23505');
select t.assert('cannot insert profile directly', t.try('A','authenticated',$$insert into profiles(id,username) values (gen_random_uuid(),'zzz')$$),'err:%');
select t.assert('cannot delete profile', t.try('A','authenticated',$$delete from profiles where id='{A}'$$),'ok:0');
select t.assert('anon cannot update profile', t.try('','anon',$$update profiles set bio='x'$$),'ok:0');
select t.assert('admin can ban a user', t.try('ADMIN','authenticated',$$update profiles set is_banned=true where id='{B}'$$),'ok:1');
update profiles set is_banned=false where id='aaaaaaaa-0000-0000-0000-000000000002';
select t.assert('moderator cannot change roles (blocked)', t.try('MOD','authenticated',$$update profiles set role='admin' where id='{B}'$$),'%:%');
select t.assert('...and role is unchanged', (select role from profiles where id='aaaaaaaa-0000-0000-0000-000000000002'),'user');
select t.assert('profiles readable by anon', t.try('','anon','select * from profiles'),'ok:_%');

-- ---------- posts
select t.assert('create own post', t.try('A','authenticated',$$insert into posts(id,author_id,title,body) values ('{P1}','{A}','Hello world','b')$$),'ok:1');
select t.assert('cannot post as someone else', t.try('A','authenticated',$$insert into posts(author_id,title) values ('{B}','Impersonate')$$),'err:42501');
select t.assert('anon cannot post', t.try('','anon',$$insert into posts(author_id,title) values ('{A}','anon post')$$),'err:42501');
select t.assert('banned user cannot post', t.try('BAN','authenticated',$$insert into posts(author_id,title) values ('{BAN}','banned post')$$),'err:42501');
select t.assert('other user cannot edit post', t.try('B','authenticated',$$update posts set title='hacked' where id='{P1}'$$),'ok:0');
select t.assert('other user cannot delete post', t.try('B','authenticated',$$delete from posts where id='{P1}'$$),'ok:0');
select t.assert('owner edits post', t.try('A','authenticated',$$update posts set title='Edited title' where id='{P1}'$$),'ok:1');
select t.assert('owner cannot reassign author', t.try('A','authenticated',$$update posts set author_id='{B}' where id='{P1}'$$),'err:42501');
select t.assert('owner cannot self-hide (moderation flag)', t.try('A','authenticated',$$update posts set is_hidden=true where id='{P1}'$$),'err:42501');
select t.assert('moderator hides post', t.try('MOD','authenticated',$$update posts set is_hidden=true where id='{P1}'$$),'ok:1');
select t.assert('hidden post invisible to anon', t.try('','anon',$$select * from posts where id='{P1}'$$),'ok:0');
select t.assert('hidden post visible to owner', t.try('A','authenticated',$$select * from posts where id='{P1}'$$),'ok:1');
update posts set is_hidden=false where id='ffffffff-0000-0000-0000-000000000001';
select t.assert('published post visible to anon', t.try('','anon',$$select * from posts where id='{P1}'$$),'ok:1');
insert into posts(id,author_id,title) values ('ffffffff-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','Second post');
select t.assert('moderator deletes post', t.try('MOD','authenticated',$$delete from posts where id='{P2}'$$),'ok:1');
select t.assert('first-post achievement granted', (select count(*)::text from user_achievements ua join achievements a on a.id=ua.achievement_id where ua.user_id='aaaaaaaa-0000-0000-0000-000000000001' and a.slug='first-post'),'1');

-- ---------- likes / notifications
select t.assert('like a post', t.try('B','authenticated',$$insert into likes(user_id,target_type,target_id) values ('{B}','post','{P1}')$$),'ok:1');
select t.assert('cannot like as someone else', t.try('B','authenticated',$$insert into likes(user_id,target_type,target_id) values ('{A}','post','{P1}')$$),'err:42501');
select t.assert('duplicate like rejected', t.try('B','authenticated',$$insert into likes(user_id,target_type,target_id) values ('{B}','post','{P1}')$$),'err:23505');
select t.assert('cannot remove others likes', t.try('A','authenticated',$$delete from likes where user_id='{B}'$$),'ok:0');
select t.assert('like notifies post owner', (select count(*)::text from notifications where user_id='aaaaaaaa-0000-0000-0000-000000000001' and kind='like'),'1');
-- (the first post also unlocks the First Spark achievement, which notifies A with a 'challenge' notification)
select t.assert('owner reads own notifications', t.try('A','authenticated','select * from notifications'),'ok:2');
select t.assert('others cannot read my notifications', t.try('B','authenticated',$$select * from notifications where user_id='{A}'$$),'ok:0');
select t.assert('cannot forge notifications', t.try('B','authenticated',$$insert into notifications(user_id,kind) values ('{A}','system')$$),'err:42501');
select t.assert('owner marks notification read', t.try('A','authenticated',$$update notifications set read_at=now() where user_id='{A}'$$),'ok:2');
select t.assert('others cannot modify my notifications', t.try('B','authenticated',$$update notifications set read_at=null where user_id='{A}'$$),'ok:0');

-- ---------- follows
select t.assert('follow', t.try('B','authenticated',$$insert into follows(follower_id,following_id) values ('{B}','{A}')$$),'ok:1');
select t.assert('cannot follow as someone else', t.try('B','authenticated',$$insert into follows(follower_id,following_id) values ('{A}','{B}')$$),'err:42501');
select t.assert('cannot follow self', t.try('B','authenticated',$$insert into follows(follower_id,following_id) values ('{B}','{B}')$$),'err:%');
select t.assert('follow notifies target', (select count(*)::text from notifications where user_id='aaaaaaaa-0000-0000-0000-000000000001' and kind='follow'),'1');
select t.assert('a stranger cannot remove others follows', t.try('MOD','authenticated',$$delete from follows where follower_id='{B}'$$),'ok:0');
select t.assert('unfollow', t.try('B','authenticated',$$delete from follows where follower_id='{B}' and following_id='{A}'$$),'ok:1');

-- ---------- saved posts
select t.assert('save post', t.try('A','authenticated',$$insert into saved_posts(user_id,post_id) values ('{A}','{P1}')$$),'ok:1');
select t.assert('saved posts private', t.try('B','authenticated','select * from saved_posts'),'ok:0');
select t.assert('cannot save as someone else', t.try('B','authenticated',$$insert into saved_posts(user_id,post_id) values ('{A}','{P1}')$$),'err:42501');

-- ---------- blocks
select t.assert('block user', t.try('A','authenticated',$$insert into blocks(blocker_id,blocked_id) values ('{A}','{B}')$$),'ok:1');
select t.assert('block list private', t.try('B','authenticated','select * from blocks'),'ok:0');
select t.assert('blocked user cannot see blocker posts', t.try('B','authenticated',$$select * from posts where id='{P1}'$$),'ok:0');
select t.assert('blocker still sees own posts', t.try('A','authenticated',$$select * from posts where id='{P1}'$$),'ok:1');
select t.assert('blocked user cannot follow blocker', t.try('B','authenticated',$$insert into follows(follower_id,following_id) values ('{B}','{A}')$$),'err:42501');
select t.assert('unblock', t.try('A','authenticated',$$delete from blocks where blocker_id='{A}'$$),'ok:1');

-- ---------- comments
select t.assert('comment on post', t.try('B','authenticated',$$insert into comments(author_id,post_id,body) values ('{B}','{P1}','nice')$$),'ok:1');
select t.assert('comment needs exactly one target', t.try('B','authenticated',$$insert into comments(author_id,post_id,scenario_id,body) values ('{B}','{P1}','{S1}','x')$$),'err:%');
select t.assert('cannot comment as someone else', t.try('B','authenticated',$$insert into comments(author_id,post_id,body) values ('{A}','{P1}','x')$$),'err:42501');
select t.assert('banned user cannot comment', t.try('BAN','authenticated',$$insert into comments(author_id,post_id,body) values ('{BAN}','{P1}','x')$$),'err:42501');
select t.assert('comment notifies post owner', (select count(*)::text from notifications where user_id='aaaaaaaa-0000-0000-0000-000000000001' and kind='comment'),'1');
select t.assert('cannot delete others comments', t.try('A','authenticated',$$delete from comments where author_id='{B}'$$),'ok:0');
select t.assert('moderator deletes comment', t.try('MOD','authenticated',$$delete from comments where author_id='{B}'$$),'ok:1');

-- ---------- what-if questions & scenarios
select t.assert('submit what-if question', t.try('A','authenticated',$$insert into what_if_questions(author_id,question,category) values ('{A}','What if the moon vanished?','space')$$),'ok:1');
select t.assert('cannot self-publish question', t.try('A','authenticated',$$insert into what_if_questions(author_id,question,category,status) values ('{A}','What if gravity doubled?','space','published')$$),'err:42501');
select t.assert('questions are private to author', t.try('B','authenticated','select * from what_if_questions'),'ok:0');
select t.assert('author cannot approve own question', t.try('A','authenticated',$$update what_if_questions set status='published' where author_id='{A}'$$),'err:42501');
select t.assert('staff approves question', t.try('MOD','authenticated',$$update what_if_questions set status='approved' where author_id='{A}'$$),'ok:1');
select t.assert('author cannot edit after review', t.try('A','authenticated',$$update what_if_questions set question='Edited question text here' where author_id='{A}'$$),'ok:0');
select t.assert('user cannot create scenario', t.try('A','authenticated',$$insert into what_if_scenarios(slug,title,category,intro) values ('s-one','Scenario one','space','x')$$),'err:42501');
select t.assert('moderator cannot create scenario', t.try('MOD','authenticated',$$insert into what_if_scenarios(slug,title,category,intro) values ('s-one','Scenario one','space','x')$$),'err:42501');
select t.assert('admin creates draft scenario', t.try('ADMIN','authenticated',$$insert into what_if_scenarios(id,slug,title,category,intro) values ('{S1}','s-one','Scenario one','space','x')$$),'ok:1');
select t.assert('draft scenario hidden from anon', t.try('','anon','select * from what_if_scenarios'),'ok:0');
select t.assert('no theory on unpublished scenario', t.try('A','authenticated',$$insert into community_theories(scenario_id,author_id,body) values ('{S1}','{A}','My theory is solid')$$),'err:42501');
select t.assert('admin publishes scenario', t.try('ADMIN','authenticated',$$update what_if_scenarios set status='published', published_at=now() where id='{S1}'$$),'ok:1');
select t.assert('published scenario visible to anon', t.try('','anon','select * from what_if_scenarios'),'ok:1');
select t.assert('admin adds branch', t.try('ADMIN','authenticated',$$insert into scenario_branches(scenario_id,choice_label,outcome) values ('{S1}','Choice','Outcome')$$),'ok:1');
select t.assert('branch visible to anon when published', t.try('','anon','select * from scenario_branches'),'ok:1');
select t.assert('user cannot add branch', t.try('A','authenticated',$$insert into scenario_branches(scenario_id,choice_label,outcome) values ('{S1}','Choice','Outcome')$$),'err:42501');
select t.assert('user submits theory', t.try('A','authenticated',$$insert into community_theories(scenario_id,author_id,body) values ('{S1}','{A}','My theory is solid')$$),'ok:1');
select t.assert('cannot submit theory as other', t.try('A','authenticated',$$insert into community_theories(scenario_id,author_id,body) values ('{S1}','{B}','Forged theory text')$$),'err:42501');
select t.assert('theory cannot claim to be fact', t.try('A','authenticated',$$insert into community_theories(scenario_id,author_id,body,content_type) values ('{S1}','{A}','Claiming fact here','fact')$$),'err:23514');

-- ---------- mysteries
select t.assert('submit mystery via rpc', t.try('A','authenticated',$$select submit_mystery('A title here','A long story goes here for the mystery','Easy','logical','[]'::jsonb,'["h1","h2"]'::jsonb,'The Answer','Because')$$),'ok:1');
update t.vars set v=(select id::text from mysteries where author_id='aaaaaaaa-0000-0000-0000-000000000001') where k='M1';
select t.assert('pending mystery hidden from others', t.try('B','authenticated','select * from mysteries'),'ok:0');
select t.assert('pending mystery visible to author', t.try('A','authenticated','select * from mysteries'),'ok:1');
select t.assert('solutions not readable by users (even author)', t.try('A','authenticated','select * from mystery_solutions'),'ok:0');
select t.assert('cannot insert published mystery directly', t.try('A','authenticated',$$insert into mysteries(title,story,author_id,status) values ('x title','long enough story text here','{A}','published')$$),'err:42501');
select t.assert('cannot check answer of unpublished mystery', t.val('B','authenticated',$$select correct::text from check_mystery_answer('{M1}','x')$$),'err:%');
select t.assert('admin publishes mystery', t.try('ADMIN','authenticated',$$update mysteries set status='published' where id='{M1}'$$),'ok:1');
select t.assert('wrong answer rejected', t.val('B','authenticated',$$select correct::text from check_mystery_answer('{M1}','wrong')$$),'false');
select t.assert('wrong answer leaks no explanation', t.val('B','authenticated',$$select explanation from check_mystery_answer('{M1}','wrong')$$),'<null>');
select t.assert('correct answer accepted (case/space insensitive)', t.val('B','authenticated',$$select correct::text from check_mystery_answer('{M1}','  the answer ')$$),'true');
select t.assert('solver achievement granted', (select count(*)::text from user_achievements where user_id='aaaaaaaa-0000-0000-0000-000000000002'),'1');
select t.assert('anon cannot check answers', t.val('','anon',$$select correct::text from check_mystery_answer('{M1}','x')$$),'err:%');

-- ---------- quizzes / XP
insert into quizzes(id,title,kind,xp_reward,status) values ('cccccccc-0000-0000-0000-000000000001','Daily','daily',100,'published');
insert into quizzes(title,kind,status) values ('Hidden draft','logic','draft');
insert into quiz_questions(id,quiz_id,prompt,options,sort_order) values
 ('cccccccc-0000-0000-0000-0000000000a1','cccccccc-0000-0000-0000-000000000001','Q one?','["a","b"]',1),
 ('cccccccc-0000-0000-0000-0000000000a2','cccccccc-0000-0000-0000-000000000001','Q two?','["a","b"]',2);
insert into quiz_question_keys values ('cccccccc-0000-0000-0000-0000000000a1',0,'e1'),('cccccccc-0000-0000-0000-0000000000a2',1,'e2');
select t.assert('anon sees only published quizzes', t.try('','anon','select * from quizzes'),'ok:1');
select t.assert('questions readable', t.try('A','authenticated','select * from quiz_questions'),'ok:2');
select t.assert('answer keys hidden from users', t.try('A','authenticated','select * from quiz_question_keys'),'ok:0');
select t.assert('answer keys visible to admin', t.try('ADMIN','authenticated','select * from quiz_question_keys'),'ok:2');
select t.assert('user cannot create quiz', t.try('A','authenticated',$$insert into quizzes(title,kind) values ('mine','daily')$$),'err:42501');
select t.assert('perfect attempt scored server-side', t.val('A','authenticated',$$select score||'/'||total||'/'||xp_earned from submit_quiz_attempt('{Q1}', array[0,1])$$),'2/2/100');
select t.assert('xp total (quiz 100 + achievements: first-post, challenger, flawless, asked-why, theorist = 135)', (select total_xp::text from user_xp where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'235');
select t.assert('level derived from xp', (select level::text from user_xp where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'2');
select t.assert('repeat attempt earns no xp', t.val('A','authenticated',$$select score||'/'||total||'/'||xp_earned from submit_quiz_attempt('{Q1}', array[1,0])$$),'0/2/0');
select t.assert('xp unchanged after repeat', (select total_xp::text from user_xp where user_id='aaaaaaaa-0000-0000-0000-000000000001'),'235');
select t.assert('wrong answer count rejected', t.val('A','authenticated',$$select score::text from submit_quiz_attempt('{Q1}', array[0])$$),'err:%');
select t.assert('cannot forge attempts', t.try('A','authenticated',$$insert into quiz_attempts(user_id,quiz_id,score,total,xp_earned) values ('{A}','{Q1}',2,2,9999)$$),'err:42501');
select t.assert('cannot edit own xp', t.try('A','authenticated',$$update user_xp set total_xp=999999 where user_id='{A}'$$),'ok:0');
select t.assert('cannot insert xp rows', t.try('A','authenticated',$$insert into user_xp(user_id,total_xp) values ('{B}',5)$$),'err:42501');
select t.assert('cannot call award_xp', t.try('A','authenticated',$$select award_xp('{A}'::uuid,1000,'x','k')$$),'err:42501');
select t.assert('cannot call grant_achievement', t.try('A','authenticated',$$select grant_achievement('{A}','perfect-score')$$),'err:42501');
select t.assert('cannot forge achievements', t.try('A','authenticated',$$insert into user_achievements(user_id,achievement_id) select '{A}', id from achievements limit 1$$),'err:42501');
select t.assert('attempts private to owner', t.try('B','authenticated','select * from quiz_attempts'),'ok:0');
select t.assert('own attempts visible', t.try('A','authenticated','select * from quiz_attempts'),'ok:2');

-- ---------- reports
select t.assert('file report', t.try('A','authenticated',$$insert into reports(reporter_id,target_type,target_id,reason) values ('{A}','post','{P1}','spam')$$),'ok:1');
select t.assert('duplicate report rejected', t.try('A','authenticated',$$insert into reports(reporter_id,target_type,target_id,reason) values ('{A}','post','{P1}','spam')$$),'err:23505');
select t.assert('reports private from other users', t.try('B','authenticated','select * from reports'),'ok:0');
select t.assert('moderator reads reports', t.try('MOD','authenticated','select * from reports'),'ok:1');
select t.assert('reporter cannot resolve own report', t.try('A','authenticated',$$update reports set status='resolved'$$),'ok:0');
select t.assert('reporter cannot pre-resolve on insert', t.try('B','authenticated',$$insert into reports(reporter_id,target_type,target_id,reason,status) values ('{B}','post','{P1}','spam','resolved')$$),'err:42501');
select t.assert('moderator resolves report', t.try('MOD','authenticated',$$select resolve_report((select id from reports order by created_at limit 1),'resolved','Handled by moderator')$$),'ok:1');

-- ---------- categories / achievements admin-only writes
select t.assert('user cannot edit categories', t.try('A','authenticated',$$insert into categories(kind,slug,label) values ('whatif','x-cat','X cat')$$),'err:42501');
select t.assert('admin edits categories', t.try('ADMIN','authenticated',$$insert into categories(kind,slug,label) values ('whatif','x-cat','X cat')$$),'ok:1');
select t.assert('user cannot create achievements', t.try('A','authenticated',$$insert into achievements(slug,name,description) values ('cheat-one','Cheat','x')$$),'err:42501');

-- ---------- storage policies
select t.assert('upload into own folder', t.try('A','authenticated',$$insert into storage.objects(bucket_id,name) values ('profile-images','{A}/pic.png')$$),'ok:1');
select t.assert('cannot upload into other folder', t.try('A','authenticated',$$insert into storage.objects(bucket_id,name) values ('profile-images','{B}/pic.png')$$),'err:42501');
select t.assert('cannot upload to unknown bucket', t.try('A','authenticated',$$insert into storage.objects(bucket_id,name) values ('secrets','{A}/pic.png')$$),'err:42501');
select t.assert('anon cannot upload', t.try('','anon',$$insert into storage.objects(bucket_id,name) values ('post-images','{A}/x.png')$$),'err:42501');
select t.assert('anyone can read public images', t.try('','anon','select * from storage.objects'),'ok:1');
select t.assert('cannot delete others files', t.try('B','authenticated',$$delete from storage.objects where name like '{A}%'$$),'ok:0');
select t.assert('delete own file', t.try('A','authenticated',$$delete from storage.objects where name like '{A}%'$$),'ok:1');
select t.assert('buckets configured with limits', (select count(*)::text from storage.buckets where file_size_limit is not null and allowed_mime_types is not null),'4');

select case when pass then 'PASS' else 'FAIL' end as r, label, case when pass then '' else 'got='||got||' want='||want end as detail from t.results where not pass order by n;
select count(*) filter (where pass) || ' passed, ' || count(*) filter (where not pass) || ' failed of ' || count(*) as summary from t.results;
