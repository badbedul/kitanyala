-- Additional transaction procedures for Kita Nyala V1.
-- No business table is added or altered. These procedures enforce atomic workflows.

CREATE OR REPLACE FUNCTION public.kn_publish_theme(p_theme_id UUID, p_user_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_theme themes%ROWTYPE;
BEGIN
  SELECT * INTO v_theme FROM themes WHERE id = p_theme_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'THEME_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  IF v_theme.status NOT IN ('DRAFT', 'PUBLISHED') THEN
    RAISE EXCEPTION 'INVALID_THEME_STATUS' USING ERRCODE = 'P0001';
  END IF;
  UPDATE themes SET status = 'ARCHIVED', updated_at = NOW()
    WHERE status = 'PUBLISHED' AND id <> p_theme_id;
  UPDATE themes SET status = 'PUBLISHED', published_at = NOW(), updated_at = NOW()
    WHERE id = p_theme_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_user_id, 'THEME_PUBLISHED', 'theme', p_theme_id,
          jsonb_build_object('status', v_theme.status),
          jsonb_build_object('status', 'PUBLISHED', 'version', v_theme.version));
  RETURN p_theme_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_create_donation(
  p_campaign_id UUID, p_user_id UUID, p_donor_name TEXT, p_donor_email TEXT,
  p_donor_phone TEXT, p_amount NUMERIC, p_anonymous BOOLEAN, p_method TEXT
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_campaign campaigns%ROWTYPE; v_donation donations%ROWTYPE; v_payment payments%ROWTYPE;
BEGIN
  SELECT * INTO v_campaign FROM campaigns WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND OR v_campaign.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'CAMPAIGN_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF (v_campaign.start_date IS NOT NULL AND v_campaign.start_date > CURRENT_DATE)
     OR (v_campaign.end_date IS NOT NULL AND v_campaign.end_date < CURRENT_DATE) THEN
    RAISE EXCEPTION 'CAMPAIGN_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR COALESCE(BTRIM(p_donor_name), '') = '' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE = '22023';
  END IF;
  INSERT INTO donations(campaign_id, user_id, donor_name, donor_email, donor_phone, amount, anonymous, status)
  VALUES (p_campaign_id, p_user_id, BTRIM(p_donor_name), NULLIF(LOWER(BTRIM(p_donor_email)), ''),
          NULLIF(BTRIM(p_donor_phone), ''), p_amount, COALESCE(p_anonymous, FALSE), 'PENDING')
  RETURNING * INTO v_donation;
  INSERT INTO payments(donation_id, method, status)
  VALUES (v_donation.id, COALESCE(NULLIF(BTRIM(p_method), ''), 'MANUAL'), 'PENDING')
  RETURNING * INTO v_payment;
  RETURN jsonb_build_object('donation', to_jsonb(v_donation), 'payment', to_jsonb(v_payment));
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_submit_donation_payment(
  p_donation_id UUID, p_proof_ref TEXT, p_reference TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_donation donations%ROWTYPE; v_payment payments%ROWTYPE;
BEGIN
  SELECT * INTO v_donation FROM donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND OR v_donation.status <> 'PENDING' THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;
  IF COALESCE(p_proof_ref, '') !~ '^gdrive://[A-Za-z0-9_-]{10,}$' THEN
    RAISE EXCEPTION 'PAYMENT_PROOF_REQUIRED' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_payment FROM payments WHERE donation_id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  UPDATE payments SET proof_url = p_proof_ref, reference = NULLIF(BTRIM(p_reference), ''),
         status = 'SUBMITTED', submitted_at = NOW(), updated_at = NOW()
    WHERE id = v_payment.id;
  UPDATE donations SET status = 'PAYMENT_SUBMITTED' WHERE id = p_donation_id;
  RETURN p_donation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_verify_donation(p_donation_id UUID, p_admin_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_donation donations%ROWTYPE; v_payment payments%ROWTYPE;
BEGIN
  SELECT * INTO v_donation FROM donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND OR v_donation.status <> 'PAYMENT_SUBMITTED' THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_payment FROM payments WHERE donation_id = p_donation_id FOR UPDATE;
  IF NOT FOUND OR v_payment.status <> 'SUBMITTED' OR COALESCE(v_payment.proof_url, '') = '' THEN
    RAISE EXCEPTION 'PAYMENT_PROOF_REQUIRED' USING ERRCODE = 'P0001';
  END IF;
  UPDATE payments SET status = 'VERIFIED', verified_at = NOW(), updated_at = NOW() WHERE id = v_payment.id;
  UPDATE donations SET status = 'VERIFIED', verified_at = NOW() WHERE id = p_donation_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_admin_id, 'DONATION_VERIFIED', 'donation', p_donation_id,
          jsonb_build_object('donation_status', v_donation.status, 'payment_status', v_payment.status),
          jsonb_build_object('donation_status', 'VERIFIED', 'payment_status', 'VERIFIED'));
  RETURN p_donation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_reject_donation(p_donation_id UUID, p_admin_id UUID, p_reason TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_donation donations%ROWTYPE; v_payment payments%ROWTYPE;
BEGIN
  IF COALESCE(BTRIM(p_reason), '') = '' THEN RAISE EXCEPTION 'REJECTION_REASON_REQUIRED' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_donation FROM donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND OR v_donation.status NOT IN ('PENDING', 'PAYMENT_SUBMITTED') THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_payment FROM payments WHERE donation_id = p_donation_id FOR UPDATE;
  UPDATE payments SET status = 'REJECTED', updated_at = NOW() WHERE donation_id = p_donation_id;
  UPDATE donations SET status = 'REJECTED' WHERE id = p_donation_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_admin_id, 'DONATION_REJECTED', 'donation', p_donation_id,
          jsonb_build_object('donation_status', v_donation.status, 'payment_status', v_payment.status),
          jsonb_build_object('donation_status', 'REJECTED', 'payment_status', 'REJECTED', 'reason', BTRIM(p_reason)));
  RETURN p_donation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_review_application(
  p_application_id UUID, p_admin_id UUID, p_action TEXT, p_notes TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_app applications%ROWTYPE; v_activity activities%ROWTYPE; v_approved_count INTEGER;
        v_new_status application_status;
BEGIN
  IF p_action NOT IN ('APPROVED', 'REJECTED') THEN RAISE EXCEPTION 'INVALID_REVIEW_ACTION' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_app FROM applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_app.status <> 'PENDING' THEN RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO v_activity FROM activities WHERE id = v_app.activity_id FOR UPDATE;
  IF p_action = 'APPROVED' THEN
    IF v_activity.status NOT IN ('PUBLISHED', 'ACTIVE') THEN RAISE EXCEPTION 'ACTIVITY_NOT_OPEN' USING ERRCODE = 'P0001'; END IF;
    SELECT COUNT(*) INTO v_approved_count FROM applications
      WHERE activity_id = v_app.activity_id AND status IN ('APPROVED', 'ATTENDED', 'COMPLETED');
    IF v_activity.quota IS NOT NULL AND v_approved_count >= v_activity.quota THEN
      RAISE EXCEPTION 'ACTIVITY_QUOTA_FULL' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  v_new_status := p_action::application_status;
  UPDATE applications SET status = v_new_status, reviewed_at = NOW(), reviewed_by = p_admin_id,
      notes = NULLIF(BTRIM(p_notes), ''), updated_at = NOW()
    WHERE id = p_application_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_admin_id, 'APPLICATION_' || p_action, 'application', p_application_id,
          jsonb_build_object('status', v_app.status),
          jsonb_build_object('status', v_new_status, 'notes', p_notes));
  RETURN p_application_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_set_attendance(
  p_application_id UUID, p_admin_id UUID, p_status TEXT, p_check_in TIMESTAMPTZ DEFAULT NULL,
  p_check_out TIMESTAMPTZ DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_app applications%ROWTYPE; v_attendance_id UUID; v_old JSONB;
BEGIN
  IF p_status NOT IN ('PRESENT', 'ABSENT', 'LATE') THEN RAISE EXCEPTION 'INVALID_ATTENDANCE_STATUS' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_app FROM applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_app.status NOT IN ('APPROVED', 'ATTENDED') THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;
  SELECT to_jsonb(a) INTO v_old FROM attendance a WHERE a.application_id = p_application_id;
  INSERT INTO attendance(application_id, check_in_at, check_out_at, status, verified_by)
  VALUES (p_application_id, p_check_in, p_check_out, p_status::attendance_status, p_admin_id)
  ON CONFLICT (application_id) DO UPDATE
    SET check_in_at = EXCLUDED.check_in_at, check_out_at = EXCLUDED.check_out_at,
        status = EXCLUDED.status, verified_by = EXCLUDED.verified_by, updated_at = NOW()
  RETURNING id INTO v_attendance_id;
  UPDATE applications SET status = CASE WHEN p_status IN ('PRESENT', 'LATE') THEN 'ATTENDED'::application_status ELSE 'APPROVED'::application_status END,
      updated_at = NOW()
    WHERE id = p_application_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_admin_id, 'ATTENDANCE_UPDATED', 'attendance', v_attendance_id, v_old,
          jsonb_build_object('application_id', p_application_id, 'status', p_status, 'check_in_at', p_check_in, 'check_out_at', p_check_out));
  RETURN v_attendance_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kn_complete_application(p_application_id UUID, p_admin_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_app applications%ROWTYPE; v_attendance attendance%ROWTYPE;
BEGIN
  SELECT * INTO v_app FROM applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_app.status <> 'ATTENDED' THEN RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO v_attendance FROM attendance WHERE application_id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_attendance.status NOT IN ('PRESENT', 'LATE') THEN RAISE EXCEPTION 'ATTENDANCE_REQUIRED' USING ERRCODE = 'P0001'; END IF;
  UPDATE applications SET status = 'COMPLETED', updated_at = NOW() WHERE id = p_application_id;
  INSERT INTO audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_admin_id, 'APPLICATION_COMPLETED', 'application', p_application_id,
          jsonb_build_object('status', v_app.status), jsonb_build_object('status', 'COMPLETED'));
  RETURN p_application_id;
END;
$$;

REVOKE ALL ON FUNCTION public.kn_publish_theme(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_create_donation(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_submit_donation_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_verify_donation(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_reject_donation(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_review_application(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_set_attendance(UUID, UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kn_complete_application(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.kn_publish_theme(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_create_donation(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, BOOLEAN, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_submit_donation_payment(UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_verify_donation(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_reject_donation(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_review_application(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_set_attendance(UUID, UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.kn_complete_application(UUID, UUID) TO service_role;
