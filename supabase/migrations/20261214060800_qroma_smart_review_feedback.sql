-- QROMA Smart Review and private feedback.
-- Additive only: existing QR rows are not updated, deleted, or re-saved.
ALTER TABLE public.qr_codes
  ADD COLUMN IF NOT EXISTS smart_review_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_alert_email text;

CREATE TABLE IF NOT EXISTS public.qroma_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  rating smallint NOT NULL CHECK (rating IN (1, 2)),
  customer_name text,
  customer_phone text,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 3000),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS qroma_feedback_code_created_idx
  ON public.qroma_feedback (code, created_at DESC);
CREATE INDEX IF NOT EXISTS qroma_feedback_created_idx
  ON public.qroma_feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS qroma_feedback_unread_idx
  ON public.qroma_feedback (created_at DESC)
  WHERE is_read = false;

ALTER TABLE public.qroma_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.qroma_feedback FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.qroma_feedback TO service_role;
