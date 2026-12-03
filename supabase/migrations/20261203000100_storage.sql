-- Public bucket for asset photography / media. Uploads happen server-side with the service role
-- after the admin wallet is verified. Only image types are accepted.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('asset-media', 'asset-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
    on conflict (id) do nothing;
  end if;
end;
$$;
