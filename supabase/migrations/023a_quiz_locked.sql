create table if not exists public.quiz_locked (user_id uuid not null references public.profiles(id) on delete cascade, quiz_id uuid not null references public.quizzes(id) on delete cascade, question_id uuid not null references public.quiz_questions(id) on delete cascade, choice int not null, primary key (user_id, question_id));
alter table public.quiz_locked enable row level security;
