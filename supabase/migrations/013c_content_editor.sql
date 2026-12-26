-- 013c: functions + audit log for moderator content edits.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_publish_question(uuid,uuid)'::regprocedure);
  execute replace(d, 'public.is_admin()', 'public.is_content_editor()');
  d := pg_get_functiondef('public.mystery_state(uuid)'::regprocedure);
  execute replace(d, 'public.is_admin()', 'public.is_content_editor()');
end $$;

drop trigger if exists audit_scenarios on public.what_if_scenarios;
create trigger audit_scenarios after insert or update or delete on public.what_if_scenarios
  for each row execute function public.audit_row_change('staff');
drop trigger if exists audit_branches on public.scenario_branches;
create trigger audit_branches after insert or update or delete on public.scenario_branches
  for each row execute function public.audit_row_change('staff');
drop trigger if exists audit_discoveries on public.discoveries;
create trigger audit_discoveries after insert or update or delete on public.discoveries
  for each row execute function public.audit_row_change('staff');
drop trigger if exists audit_mysteries on public.mysteries;
create trigger audit_mysteries after insert or update or delete on public.mysteries
  for each row execute function public.audit_row_change('staff');
drop trigger if exists audit_quizzes on public.quizzes;
create trigger audit_quizzes after insert or update or delete on public.quizzes
  for each row execute function public.audit_row_change('staff');
