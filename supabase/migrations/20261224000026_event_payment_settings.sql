ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS payment_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS registration_fee TEXT,
  ADD COLUMN IF NOT EXISTS payment_upi_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_qr_url TEXT;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-payment-proofs',
  'event-payment-proofs',
  FALSE,
  153600,
  ARRAY['image/jpeg']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 153600,
    allowed_mime_types = ARRAY['image/jpeg']::text[];

-- Keep the existing broad storage policies for all other buckets, but exclude payment proofs.
DROP POLICY IF EXISTS "Public can view storage objects" ON storage.objects;
CREATE POLICY "Public can view storage objects"
  ON storage.objects FOR SELECT
  USING (bucket_id <> 'event-payment-proofs');

DROP POLICY IF EXISTS "Anyone can insert storage objects" ON storage.objects;
CREATE POLICY "Anyone can insert storage objects"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id <> 'event-payment-proofs');

DROP POLICY IF EXISTS "Anyone can update storage objects" ON storage.objects;
CREATE POLICY "Anyone can update storage objects"
  ON storage.objects FOR UPDATE
  USING (bucket_id <> 'event-payment-proofs')
  WITH CHECK (bucket_id <> 'event-payment-proofs');

DROP POLICY IF EXISTS "Anyone can delete storage objects" ON storage.objects;
CREATE POLICY "Anyone can delete storage objects"
  ON storage.objects FOR DELETE
  USING (bucket_id <> 'event-payment-proofs');

DROP POLICY IF EXISTS "Anyone can upload event payment proofs" ON storage.objects;
CREATE POLICY "Anyone can upload event payment proofs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'event-payment-proofs'
    AND name LIKE 'payment-screenshots/%'
  );

DROP POLICY IF EXISTS "Authenticated users can view event payment proofs" ON storage.objects;
CREATE POLICY "Authenticated users can view event payment proofs"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'event-payment-proofs'
    AND auth.role() = 'authenticated'
  );

NOTIFY pgrst, 'reload schema';
