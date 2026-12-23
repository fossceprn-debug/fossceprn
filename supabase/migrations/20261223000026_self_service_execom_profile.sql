CREATE OR REPLACE FUNCTION public.update_my_execom_profile(
  p_full_name TEXT,
  p_department TEXT,
  p_semester TEXT,
  p_phone_number TEXT,
  p_github_url TEXT,
  p_linkedin_url TEXT,
  p_photo_url TEXT
)
RETURNS SETOF public.execom_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id
  INTO v_member_id
  FROM public.execom_members
  WHERE user_id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;

  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'No active ExeCom profile is linked to this account';
  END IF;

  RETURN QUERY
  UPDATE public.execom_members
  SET full_name = NULLIF(BTRIM(p_full_name), ''),
      department = BTRIM(p_department),
      semester = NULLIF(BTRIM(p_semester), ''),
      phone_number = NULLIF(BTRIM(p_phone_number), ''),
      github_url = NULLIF(BTRIM(p_github_url), ''),
      linkedin_url = NULLIF(BTRIM(p_linkedin_url), ''),
      photo_url = p_photo_url
  WHERE id = v_member_id
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_execom_profile(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_execom_profile(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated;
