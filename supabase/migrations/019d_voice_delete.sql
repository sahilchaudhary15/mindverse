create policy "mv message audio delete" on storage.objects for delete to authenticated using (bucket_id = 'message-audio' and (storage.foldername(name))[1] = auth.uid()::text);
