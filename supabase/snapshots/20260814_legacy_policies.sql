-- Audit-only snapshot of policies found in the live database on 2026-08-14.
-- DO NOT APPLY. The executable replacement is the harden_rls migration.

-- events
-- "Auth insert own events": INSERT TO authenticated
--   WITH CHECK (auth.uid() = user_id AND event_type IN
--   ('nfc_touch','page_view','review_click','button_click'))
-- "Public insert events": INSERT TO anon
--   WITH CHECK (event_type IN
--   ('nfc_touch','page_view','review_click','button_click') AND user_id IS NOT NULL)
-- "Read own events": SELECT TO authenticated USING (auth.uid() = user_id)

-- nfc_tags
-- "Allow delete own nfc tags": DELETE TO authenticated USING (auth.uid() = user_id)
-- "Allow insert own tags": INSERT TO authenticated WITH CHECK (auth.uid() = user_id)
-- "Allow read own tags": SELECT TO authenticated USING (auth.uid() = user_id)
-- "Allow update own tags": UPDATE TO authenticated
--   USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
-- "Public read nfc tags": SELECT TO anon USING (true)

-- pages1
-- "Allow delete own pages": DELETE TO authenticated USING (auth.uid() = user_id)
-- "Allow users to read their own pages": SELECT TO authenticated USING (auth.uid() = user_id)
-- "Allow users to update their own pages": UPDATE TO authenticated
--   USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
-- "Enable insert for authenticated users only": INSERT TO authenticated WITH CHECK (true)
-- "Public read pages": SELECT TO anon USING (true)
-- pages1_select_all: SELECT TO public USING (true)

-- review_snapshots
-- snapshots_delete_own: DELETE TO public USING (auth.uid() = user_id)
-- snapshots_insert_own: INSERT TO public WITH CHECK (auth.uid() = user_id)
-- snapshots_select_own: SELECT TO public USING (auth.uid() = user_id)

-- taplink_blocks
-- blocks_delete: DELETE TO public USING (true)
-- blocks_insert: INSERT TO public WITH CHECK (true)
-- blocks_select: SELECT TO public USING (true)
-- blocks_update: UPDATE TO public USING (true)
-- taplink_blocks_delete_auth: DELETE TO public USING (auth.uid() IS NOT NULL)
-- taplink_blocks_select_all: SELECT TO public USING (true)
-- taplink_blocks_update_auth: UPDATE TO public USING (auth.uid() IS NOT NULL)
-- taplink_blocks_write_auth: INSERT TO public WITH CHECK (auth.uid() IS NOT NULL)

-- RLS was disabled and no policies existed on public.pages and public.leads.

