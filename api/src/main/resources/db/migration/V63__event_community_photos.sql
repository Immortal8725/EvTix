-- Event photos use private, bounded database storage. Never expose through public media routes.
CREATE TABLE event_community_photos (
    id uuid PRIMARY KEY,
    event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    author_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    audience_key varchar(160) NOT NULL,
    caption varchar(220),
    photo bytea,
    status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'removed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    moderated_by uuid REFERENCES users(id) ON DELETE SET NULL,
    moderated_at timestamptz,
    moderation_reason varchar(220),
    CONSTRAINT event_community_photo_payload CHECK (
        (status = 'removed' AND photo IS NULL AND caption IS NULL)
        OR (status IN ('pending', 'published') AND photo IS NOT NULL AND octet_length(photo) BETWEEN 1 AND 1048576)
    )
);

CREATE INDEX event_community_photos_feed ON event_community_photos(event_id, status, created_at DESC, id);
CREATE INDEX event_community_photos_author ON event_community_photos(event_id, author_user_id);

CREATE TABLE event_community_photo_reports (
    photo_id uuid NOT NULL REFERENCES event_community_photos(id) ON DELETE CASCADE,
    reporter_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason varchar(220) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(photo_id, reporter_user_id)
);

-- One row per uploading account, not one row per request.
CREATE TABLE event_community_photo_upload_quota (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    window_start timestamptz NOT NULL,
    attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 8)
);
