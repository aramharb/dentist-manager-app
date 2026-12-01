-- Interface studio: the cabinet manager arranges what the login page, the doctor space and the
-- secretary space show (blocks, order, texts, photo, accent colour). The layout is data checked
-- against a fixed registry of blocks in the application, never HTML.

-- The manager's working copy, one per cabinet. draft_revision guards against two tabs overwriting
-- each other's changes.
CREATE TABLE cabinet_interface (
    cabinet_id BIGINT PRIMARY KEY REFERENCES cabinet(id) ON DELETE CASCADE,
    draft JSONB NOT NULL,
    draft_revision INT NOT NULL DEFAULT 0,
    draft_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    draft_updated_by BIGINT REFERENCES login(id) ON DELETE SET NULL
);

-- Published layouts. Rows are never changed: the live layout is the highest version, and restoring
-- an old version publishes a copy of it as a new version.
CREATE TABLE cabinet_interface_version (
    id BIGSERIAL PRIMARY KEY,
    cabinet_id BIGINT NOT NULL REFERENCES cabinet(id) ON DELETE CASCADE,
    version_no INT NOT NULL,
    layout JSONB NOT NULL,
    screens VARCHAR(60) NOT NULL,
    summary VARCHAR(200),
    published_by BIGINT REFERENCES login(id) ON DELETE SET NULL,
    published_by_name VARCHAR(160) NOT NULL,
    published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_cabinet_interface_version UNIQUE (cabinet_id, version_no)
);

-- Photos uploaded in the studio. Never overwritten, so an old version keeps its own photo.
CREATE TABLE cabinet_interface_image (
    id BIGSERIAL PRIMARY KEY,
    cabinet_id BIGINT NOT NULL REFERENCES cabinet(id) ON DELETE CASCADE,
    content_type VARCHAR(40) NOT NULL,
    data BYTEA NOT NULL,
    uploaded_by BIGINT REFERENCES login(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_cabinet_interface_image_cabinet ON cabinet_interface_image(cabinet_id);
