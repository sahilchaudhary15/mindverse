alter table public.post_reactions drop constraint if exists post_reactions_reaction_check;
alter table public.post_reactions add constraint post_reactions_reaction_check check (reaction in ('insightful', 'mind_blown', 'curious', 'inspiring', 'love', 'sad', 'haha'));
