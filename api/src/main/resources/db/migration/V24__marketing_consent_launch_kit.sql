-- POPIA s69: marketing consent recorded per organiser, with proof (wording, source, time), and withdrawable.
CREATE TABLE marketing_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organizer_id UUID REFERENCES organizers(id) ON DELETE CASCADE, -- NULL = Azantix itself (cross-promotion)
    channel VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
    status VARCHAR(20) NOT NULL,            -- granted | withdrawn
    source VARCHAR(40) NOT NULL,            -- checkout | follow | settings | stop_reply
    wording TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_marketing_consent ON marketing_consents (user_id, COALESCE(organizer_id, '00000000-0000-0000-0000-000000000000'::uuid), channel);
CREATE INDEX idx_marketing_consent_org ON marketing_consents (organizer_id, status);
