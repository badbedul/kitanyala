-- KITA NYALA — DATABASE SCHEMA V1
-- PostgreSQL | Locked baseline
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE user_role AS ENUM ('USER','ADMIN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE user_status AS ENUM ('ACTIVE','INACTIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE volunteer_status AS ENUM ('REGISTERED','PROFILE_COMPLETE','ACTIVE','INACTIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE program_status AS ENUM ('DRAFT','PUBLISHED','ACTIVE','COMPLETED','CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE campaign_status AS ENUM ('DRAFT','PUBLISHED','ACTIVE','COMPLETED','CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE donation_status AS ENUM ('PENDING','PAYMENT_SUBMITTED','VERIFIED','REJECTED','EXPIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_status AS ENUM ('PENDING','SUBMITTED','VERIFIED','REJECTED','EXPIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE activity_status AS ENUM ('DRAFT','PUBLISHED','ACTIVE','FULL','COMPLETED','CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE application_status AS ENUM ('PENDING','APPROVED','REJECTED','ATTENDED','COMPLETED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE attendance_status AS ENUM ('PRESENT','ABSENT','LATE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE article_status AS ENUM ('DRAFT','PUBLISHED','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE documentation_media_type AS ENUM ('IMAGE','VIDEO','DOCUMENT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE theme_status AS ENUM ('DRAFT','PUBLISHED','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(150) NOT NULL, email VARCHAR(255) NOT NULL,
 phone VARCHAR(30), password_hash TEXT NOT NULL, role user_role NOT NULL DEFAULT 'USER',
 status user_status NOT NULL DEFAULT 'ACTIVE', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT uq_users_email UNIQUE(email), CONSTRAINT chk_users_name CHECK(btrim(name)<>''), CONSTRAINT chk_users_email CHECK(btrim(email)<>'')
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role); CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
DROP TRIGGER IF EXISTS trg_users_updated_at ON users; CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS volunteer_profiles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL UNIQUE, bio TEXT, photo_url TEXT, city VARCHAR(100), gender VARCHAR(30), birth_date DATE, availability TEXT,
 status volunteer_status NOT NULL DEFAULT 'REGISTERED', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT fk_vp_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_vp_city ON volunteer_profiles(city); CREATE INDEX IF NOT EXISTS idx_vp_status ON volunteer_profiles(status);
DROP TRIGGER IF EXISTS trg_vp_updated_at ON volunteer_profiles; CREATE TRIGGER trg_vp_updated_at BEFORE UPDATE ON volunteer_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS skills (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(100) NOT NULL, slug VARCHAR(120) NOT NULL UNIQUE, description TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT chk_skills_name CHECK(btrim(name)<>'')
);
CREATE TABLE IF NOT EXISTS interests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(100) NOT NULL, slug VARCHAR(120) NOT NULL UNIQUE, description TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT chk_interests_name CHECK(btrim(name)<>'')
);
DROP TRIGGER IF EXISTS trg_skills_updated_at ON skills; CREATE TRIGGER trg_skills_updated_at BEFORE UPDATE ON skills FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_interests_updated_at ON interests; CREATE TRIGGER trg_interests_updated_at BEFORE UPDATE ON interests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS volunteer_skills (
 volunteer_id UUID NOT NULL, skill_id UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(volunteer_id,skill_id),
 FOREIGN KEY(volunteer_id) REFERENCES volunteer_profiles(id) ON DELETE CASCADE, FOREIGN KEY(skill_id) REFERENCES skills(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_vs_skill ON volunteer_skills(skill_id);
CREATE TABLE IF NOT EXISTS volunteer_interests (
 volunteer_id UUID NOT NULL, interest_id UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(volunteer_id,interest_id),
 FOREIGN KEY(volunteer_id) REFERENCES volunteer_profiles(id) ON DELETE CASCADE, FOREIGN KEY(interest_id) REFERENCES interests(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_vi_interest ON volunteer_interests(interest_id);

CREATE TABLE IF NOT EXISTS programs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title VARCHAR(200) NOT NULL, slug VARCHAR(220) NOT NULL UNIQUE, description TEXT NOT NULL,
 category VARCHAR(100), location VARCHAR(200), beneficiary TEXT, start_date DATE, end_date DATE, cover_image_url TEXT,
 status program_status NOT NULL DEFAULT 'DRAFT', created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_program_dates CHECK(end_date IS NULL OR start_date IS NULL OR end_date>=start_date),
 CONSTRAINT chk_program_title CHECK(btrim(title)<>''), CONSTRAINT chk_program_description CHECK(btrim(description)<>'')
);
CREATE INDEX IF NOT EXISTS idx_programs_status ON programs(status); CREATE INDEX IF NOT EXISTS idx_programs_category ON programs(category); CREATE INDEX IF NOT EXISTS idx_programs_start ON programs(start_date); CREATE INDEX IF NOT EXISTS idx_programs_created_by ON programs(created_by);
DROP TRIGGER IF EXISTS trg_programs_updated_at ON programs; CREATE TRIGGER trg_programs_updated_at BEFORE UPDATE ON programs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS campaigns (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), program_id UUID NOT NULL, title VARCHAR(200) NOT NULL, slug VARCHAR(220) NOT NULL UNIQUE, description TEXT NOT NULL,
 target_amount NUMERIC(15,2) NOT NULL, start_date DATE, end_date DATE, status campaign_status NOT NULL DEFAULT 'DRAFT', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE RESTRICT, CONSTRAINT chk_campaign_target CHECK(target_amount>0),
 CONSTRAINT chk_campaign_dates CHECK(end_date IS NULL OR start_date IS NULL OR end_date>=start_date), CONSTRAINT chk_campaign_title CHECK(btrim(title)<>''), CONSTRAINT chk_campaign_description CHECK(btrim(description)<>'')
);
CREATE INDEX IF NOT EXISTS idx_campaigns_program ON campaigns(program_id); CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON campaigns; CREATE TRIGGER trg_campaigns_updated_at BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS donations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id UUID NOT NULL, user_id UUID, donor_name VARCHAR(150) NOT NULL, donor_email VARCHAR(255), donor_phone VARCHAR(30), amount NUMERIC(15,2) NOT NULL,
 anonymous BOOLEAN NOT NULL DEFAULT FALSE, status donation_status NOT NULL DEFAULT 'PENDING', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), verified_at TIMESTAMPTZ,
 FOREIGN KEY(campaign_id) REFERENCES campaigns(id) ON DELETE RESTRICT, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL,
 CONSTRAINT chk_donation_amount CHECK(amount>0), CONSTRAINT chk_donation_name CHECK(btrim(donor_name)<>''),
 CONSTRAINT chk_donation_verified_timestamp CHECK(status<>'VERIFIED' OR verified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_donations_campaign ON donations(campaign_id); CREATE INDEX IF NOT EXISTS idx_donations_user ON donations(user_id); CREATE INDEX IF NOT EXISTS idx_donations_status ON donations(status); CREATE INDEX IF NOT EXISTS idx_donations_created ON donations(created_at);

CREATE TABLE IF NOT EXISTS payments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), donation_id UUID NOT NULL UNIQUE, method VARCHAR(50) NOT NULL, reference VARCHAR(200), proof_url TEXT,
 submitted_at TIMESTAMPTZ, verified_at TIMESTAMPTZ, status payment_status NOT NULL DEFAULT 'PENDING', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(donation_id) REFERENCES donations(id) ON DELETE RESTRICT, CONSTRAINT chk_payment_method CHECK(btrim(method)<>''),
 CONSTRAINT chk_payment_verified_timestamp CHECK(status<>'VERIFIED' OR verified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status); CREATE INDEX IF NOT EXISTS idx_payments_reference ON payments(reference);
DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments; CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS activities (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), program_id UUID NOT NULL, title VARCHAR(200) NOT NULL, description TEXT NOT NULL, location VARCHAR(200),
 start_at TIMESTAMPTZ NOT NULL, end_at TIMESTAMPTZ NOT NULL, quota INTEGER, status activity_status NOT NULL DEFAULT 'DRAFT', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE RESTRICT, CONSTRAINT chk_activity_time CHECK(end_at>start_at), CONSTRAINT chk_activity_quota CHECK(quota IS NULL OR quota>0),
 CONSTRAINT chk_activity_title CHECK(btrim(title)<>''), CONSTRAINT chk_activity_description CHECK(btrim(description)<>'')
);
CREATE INDEX IF NOT EXISTS idx_activities_program ON activities(program_id); CREATE INDEX IF NOT EXISTS idx_activities_status ON activities(status); CREATE INDEX IF NOT EXISTS idx_activities_start ON activities(start_at); CREATE INDEX IF NOT EXISTS idx_activities_location ON activities(location);
DROP TRIGGER IF EXISTS trg_activities_updated_at ON activities; CREATE TRIGGER trg_activities_updated_at BEFORE UPDATE ON activities FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS applications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), activity_id UUID NOT NULL, volunteer_id UUID NOT NULL, status application_status NOT NULL DEFAULT 'PENDING', applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), reviewed_at TIMESTAMPTZ, reviewed_by UUID, notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(activity_id,volunteer_id),
 FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE RESTRICT, FOREIGN KEY(volunteer_id) REFERENCES volunteer_profiles(id) ON DELETE RESTRICT, FOREIGN KEY(reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_app_activity ON applications(activity_id); CREATE INDEX IF NOT EXISTS idx_app_volunteer ON applications(volunteer_id); CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status); CREATE INDEX IF NOT EXISTS idx_app_reviewer ON applications(reviewed_by);
DROP TRIGGER IF EXISTS trg_applications_updated_at ON applications; CREATE TRIGGER trg_applications_updated_at BEFORE UPDATE ON applications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS attendance (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), application_id UUID NOT NULL UNIQUE, check_in_at TIMESTAMPTZ, check_out_at TIMESTAMPTZ, status attendance_status NOT NULL, verified_by UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(application_id) REFERENCES applications(id) ON DELETE RESTRICT, FOREIGN KEY(verified_by) REFERENCES users(id) ON DELETE SET NULL,
 CONSTRAINT chk_attendance_time CHECK(check_out_at IS NULL OR check_in_at IS NULL OR check_out_at>=check_in_at)
);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance(status); CREATE INDEX IF NOT EXISTS idx_attendance_verified_by ON attendance(verified_by);
DROP TRIGGER IF EXISTS trg_attendance_updated_at ON attendance; CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS updates (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), program_id UUID NOT NULL, title VARCHAR(200) NOT NULL, content TEXT NOT NULL, image_url TEXT, published_at TIMESTAMPTZ, created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE RESTRICT, FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_update_title CHECK(btrim(title)<>''), CONSTRAINT chk_update_content CHECK(btrim(content)<>'')
);
CREATE INDEX IF NOT EXISTS idx_updates_program ON updates(program_id); CREATE INDEX IF NOT EXISTS idx_updates_published ON updates(published_at);

CREATE TABLE IF NOT EXISTS documentations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), program_id UUID NOT NULL, title VARCHAR(200) NOT NULL, description TEXT, media_type documentation_media_type NOT NULL, file_url TEXT NOT NULL, created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE RESTRICT, FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_doc_title CHECK(btrim(title)<>''), CONSTRAINT chk_doc_file CHECK(btrim(file_url)<>'')
);
CREATE INDEX IF NOT EXISTS idx_docs_program ON documentations(program_id); CREATE INDEX IF NOT EXISTS idx_docs_type ON documentations(media_type);

CREATE TABLE IF NOT EXISTS impact_reports (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), program_id UUID NOT NULL UNIQUE, beneficiary_count INTEGER NOT NULL DEFAULT 0, volunteer_count INTEGER NOT NULL DEFAULT 0, donor_count INTEGER NOT NULL DEFAULT 0,
 amount_collected NUMERIC(15,2) NOT NULL DEFAULT 0, location VARCHAR(200), summary TEXT NOT NULL, published_at TIMESTAMPTZ, created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE RESTRICT, FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_impact_beneficiary CHECK(beneficiary_count>=0), CONSTRAINT chk_impact_volunteer CHECK(volunteer_count>=0), CONSTRAINT chk_impact_donor CHECK(donor_count>=0), CONSTRAINT chk_impact_amount CHECK(amount_collected>=0), CONSTRAINT chk_impact_summary CHECK(btrim(summary)<>'')
);
CREATE INDEX IF NOT EXISTS idx_impact_published ON impact_reports(published_at);
DROP TRIGGER IF EXISTS trg_impact_updated_at ON impact_reports; CREATE TRIGGER trg_impact_updated_at BEFORE UPDATE ON impact_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS articles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title VARCHAR(250) NOT NULL, slug VARCHAR(280) NOT NULL UNIQUE, excerpt TEXT, content TEXT NOT NULL, cover_image_url TEXT, category VARCHAR(100), author_id UUID NOT NULL, program_id UUID, status article_status NOT NULL DEFAULT 'DRAFT', published_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(author_id) REFERENCES users(id) ON DELETE RESTRICT, FOREIGN KEY(program_id) REFERENCES programs(id) ON DELETE SET NULL,
 CONSTRAINT chk_article_title CHECK(btrim(title)<>''), CONSTRAINT chk_article_content CHECK(btrim(content)<>'')
);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status); CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category); CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at); CREATE INDEX IF NOT EXISTS idx_articles_program ON articles(program_id);
DROP TRIGGER IF EXISTS trg_articles_updated_at ON articles; CREATE TRIGGER trg_articles_updated_at BEFORE UPDATE ON articles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS themes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(100) NOT NULL, version INTEGER NOT NULL DEFAULT 1, status theme_status NOT NULL DEFAULT 'DRAFT', created_by UUID NOT NULL, published_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE RESTRICT, CONSTRAINT chk_theme_version CHECK(version>0), CONSTRAINT chk_theme_name CHECK(btrim(name)<>'')
);
CREATE INDEX IF NOT EXISTS idx_themes_status ON themes(status);
DROP TRIGGER IF EXISTS trg_themes_updated_at ON themes; CREATE TRIGGER trg_themes_updated_at BEFORE UPDATE ON themes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS theme_settings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), theme_id UUID NOT NULL, setting_key VARCHAR(150) NOT NULL, setting_value JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(theme_id,setting_key), FOREIGN KEY(theme_id) REFERENCES themes(id) ON DELETE CASCADE, CONSTRAINT chk_theme_key CHECK(btrim(setting_key)<>'')
);
CREATE INDEX IF NOT EXISTS idx_theme_settings_theme ON theme_settings(theme_id);
DROP TRIGGER IF EXISTS trg_theme_settings_updated_at ON theme_settings; CREATE TRIGGER trg_theme_settings_updated_at BEFORE UPDATE ON theme_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS page_settings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), page_key VARCHAR(100) NOT NULL UNIQUE, settings JSONB NOT NULL DEFAULT '{}'::jsonb, updated_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE RESTRICT, CONSTRAINT chk_page_key CHECK(btrim(page_key)<>'')
);
DROP TRIGGER IF EXISTS trg_page_settings_updated_at ON page_settings; CREATE TRIGGER trg_page_settings_updated_at BEFORE UPDATE ON page_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS audit_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID, action VARCHAR(100) NOT NULL, entity_type VARCHAR(100) NOT NULL, entity_id UUID, old_data JSONB, new_data JSONB, ip_address INET, user_agent TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL, CONSTRAINT chk_audit_action CHECK(btrim(action)<>''), CONSTRAINT chk_audit_entity CHECK(btrim(entity_type)<>'')
);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id); CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type,entity_id); CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action); CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

-- Derived metrics: VERIFIED donations only.
-- Guest donor identity is approximated by normalized email, then phone;
-- registered account id is used when contact details are unavailable.
CREATE OR REPLACE VIEW campaign_donation_metrics AS
SELECT
    c.id AS campaign_id,
    c.program_id,
    COUNT(d.id) FILTER (WHERE d.status = 'VERIFIED') AS verified_donation_count,
    COUNT(DISTINCT d.user_id) FILTER (
        WHERE d.status = 'VERIFIED' AND d.user_id IS NOT NULL
    ) AS verified_registered_donor_count,
    COUNT(DISTINCT CASE WHEN d.status = 'VERIFIED' THEN
        COALESCE(
            NULLIF(LOWER(BTRIM(d.donor_email)), ''),
            NULLIF(REGEXP_REPLACE(COALESCE(d.donor_phone, ''), '\D', '', 'g'), ''),
            CASE WHEN d.user_id IS NOT NULL THEN 'user:' || d.user_id::text END,
            'donation:' || d.id::text
        )
    END) AS verified_donor_count,
    COALESCE(SUM(d.amount) FILTER (WHERE d.status = 'VERIFIED'), 0)::NUMERIC(15,2)
        AS verified_amount_collected
FROM campaigns c
LEFT JOIN donations d ON d.campaign_id = c.id
GROUP BY c.id, c.program_id;

CREATE OR REPLACE VIEW activity_volunteer_metrics AS
SELECT
    a.id AS activity_id,
    a.program_id,
    COUNT(ap.id) FILTER (
        WHERE ap.status IN ('APPROVED', 'ATTENDED', 'COMPLETED')
    ) AS approved_application_count,
    COUNT(DISTINCT ap.volunteer_id) FILTER (
        WHERE ap.status = 'COMPLETED'
    ) AS completed_volunteer_count,
    COUNT(att.id) FILTER (WHERE att.status = 'PRESENT') AS present_count
FROM activities a
LEFT JOIN applications ap ON ap.activity_id = a.id
LEFT JOIN attendance att ON att.application_id = ap.id
GROUP BY a.id, a.program_id;

CREATE OR REPLACE VIEW program_impact_metrics AS
SELECT
    p.id AS program_id,
    COALESCE((
        SELECT SUM(d.amount)
        FROM campaigns c
        JOIN donations d ON d.campaign_id = c.id
        WHERE c.program_id = p.id AND d.status = 'VERIFIED'
    ), 0)::NUMERIC(15,2) AS verified_amount_collected,
    COALESCE((
        SELECT COUNT(*)
        FROM campaigns c
        JOIN donations d ON d.campaign_id = c.id
        WHERE c.program_id = p.id AND d.status = 'VERIFIED'
    ), 0) AS verified_donation_count,
    COALESCE((
        SELECT COUNT(DISTINCT COALESCE(
            NULLIF(LOWER(BTRIM(d.donor_email)), ''),
            NULLIF(REGEXP_REPLACE(COALESCE(d.donor_phone, ''), '\D', '', 'g'), ''),
            CASE WHEN d.user_id IS NOT NULL THEN 'user:' || d.user_id::text END,
            'donation:' || d.id::text
        ))
        FROM campaigns c
        JOIN donations d ON d.campaign_id = c.id
        WHERE c.program_id = p.id AND d.status = 'VERIFIED'
    ), 0) AS verified_donor_count,
    COALESCE((
        SELECT COUNT(DISTINCT ap.volunteer_id)
        FROM activities a
        JOIN applications ap ON ap.activity_id = a.id
        WHERE a.program_id = p.id AND ap.status = 'COMPLETED'
    ), 0) AS completed_volunteer_count,
    COALESCE((
        SELECT COUNT(*)
        FROM activities a
        JOIN applications ap ON ap.activity_id = a.id
        JOIN attendance att ON att.application_id = ap.id
        WHERE a.program_id = p.id AND att.status = 'PRESENT'
    ), 0) AS present_count
FROM programs p;

-- Auth session/JWT is intentionally left open at V1 schema level.
-- PostgreSQL is the transactional source of truth; Sheets is supporting workflow.
-- Binary files live in Google Drive; PostgreSQL stores references.
-- Business workflow authorization/status transitions are enforced by backend services.

COMMIT;