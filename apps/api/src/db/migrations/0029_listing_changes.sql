-- Lot 12, étape 3a — l'annonce suit l'unité (prompt §1, D14, règle 13 de CLAUDE.md).
--
-- - listings : image Open Graph de l'annonce (JPEG dédié, WhatsApp n'affichant pas toujours le WebP) et la photo dont
--   elle est tirée, pour la refaire quand la première photo change.
-- - listing_changes : file durable des changements (décision du porteur du 28/11/2026, à la place d'un simple
--   `pg_notify`, perdu si le worker est arrêté). Quand une écriture peut changer la disponibilité d'une cible ou ce que
--   la vitrine en montre (bail, unité, bien, photo, mandat et ses portées, organisation), un déclencheur écrit une ligne
--   (organisation, unité ou bien concerné, motif) **dans la même transaction**, seulement si l'organisation a une annonce
--   vivante (en préparation, publiée ou suspendue), quel que soit le chemin de l'écriture (route, envoi de l'appareil,
--   import, tâches de nuit, back-office). Le worker vide la file au démarrage puis à intervalle court ; `pg_notify` ne
--   sert que de réveil immédiat. Une ligne traitée est marquée (`processed_at`), jamais supprimée. La tâche de nuit
--   reste le filet de sécurité.
-- - Les déclencheurs sont posés sur les tables d'autres modules : ils n'écrivent que dans `listing_changes` et ne lisent
--   que `listings` (CLAUDE.md §4, décision du porteur). RLS, clés composites, jamais synchronisée.
--> statement-breakpoint
ALTER TABLE listings ADD COLUMN og_image_key text CHECK (og_image_key ~ '^[A-Za-z0-9_-]{22,64}$')
--> statement-breakpoint
ALTER TABLE listings ADD COLUMN og_media_id uuid
--> statement-breakpoint
ALTER TABLE listings ADD CONSTRAINT listings_og_media_fk FOREIGN KEY (organization_id, og_media_id) REFERENCES media (organization_id, id)
--> statement-breakpoint
-- Organisation qui a une annonce vivante : SECURITY DEFINER (le back-office modifie une organisation sans son
-- contexte), ne renvoie qu'un booléen.
CREATE FUNCTION organization_has_live_listing(org uuid) RETURNS boolean
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT EXISTS (SELECT FROM listings l WHERE l.organization_id = org AND l.visibility IN ('pending_review', 'published', 'suspended'))
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION organization_has_live_listing(uuid) FROM PUBLIC
--> statement-breakpoint
-- File durable : écrite par la base seule (déclencheurs ci-dessous), marquée par le worker, jamais supprimée.
CREATE TABLE listing_changes (
	id uuid PRIMARY KEY DEFAULT uuid_v7(),
	organization_id uuid NOT NULL REFERENCES organizations (id),
	property_id uuid,
	unit_id uuid,
	reason text NOT NULL CHECK (reason IN ('lease', 'unit', 'property', 'media', 'mandate', 'mandate_scope', 'organization')),
	created_at timestamptz NOT NULL DEFAULT now(),
	processed_at timestamptz,
	UNIQUE (organization_id, id),
	CONSTRAINT listing_changes_property_fk FOREIGN KEY (organization_id, property_id) REFERENCES properties (organization_id, id),
	CONSTRAINT listing_changes_unit_fk FOREIGN KEY (organization_id, unit_id) REFERENCES units (organization_id, id)
)
--> statement-breakpoint
CREATE INDEX listing_changes_pending ON listing_changes (organization_id, created_at) WHERE processed_at IS NULL
--> statement-breakpoint
SELECT enable_organization_rls('listing_changes')
--> statement-breakpoint
-- Le worker ne fait que marquer une ligne traitée.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON listing_changes FROM app_api, app_admin
--> statement-breakpoint
GRANT UPDATE (processed_at) ON listing_changes TO app_api
--> statement-breakpoint
CREATE POLICY schema_owner_insert ON listing_changes FOR INSERT
	WITH CHECK (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'listing_changes'::regclass))
--> statement-breakpoint
CREATE POLICY schema_owner_read ON listing_changes FOR SELECT
	USING (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'listing_changes'::regclass))
--> statement-breakpoint
-- Organisations qui ont des changements à traiter : seulement des identifiants (le worker ouvre ensuite chacune dans son
-- propre contexte, sous la RLS).
CREATE FUNCTION pending_listing_change_organizations() RETURNS SETOF uuid
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT DISTINCT organization_id FROM listing_changes WHERE processed_at IS NULL
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION pending_listing_change_organizations() FROM PUBLIC
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pending_listing_change_organizations() TO app_api
--> statement-breakpoint
CREATE FUNCTION listings_signal_change() RETURNS trigger
	LANGUAGE plpgsql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
DECLARE
	row_data jsonb := to_jsonb(NEW);
	org uuid;
	property uuid;
	unit uuid;
BEGIN
	-- Une seule fonction pour toutes les tables : les colonnes se lisent par leur nom.
	org := CASE WHEN TG_TABLE_NAME = 'organizations' THEN NEW.id ELSE (row_data ->> 'organization_id')::uuid END;
	IF NOT organization_has_live_listing(org) THEN
		RETURN NULL;
	END IF;
	property := CASE TG_TABLE_NAME
		WHEN 'properties' THEN NEW.id
		WHEN 'units' THEN (row_data ->> 'property_id')::uuid
		WHEN 'media' THEN (row_data ->> 'property_id')::uuid
		WHEN 'mandate_scopes' THEN (row_data ->> 'property_id')::uuid
	END;
	unit := CASE TG_TABLE_NAME
		WHEN 'units' THEN NEW.id
		WHEN 'leases' THEN (row_data ->> 'unit_id')::uuid
		WHEN 'media' THEN (row_data ->> 'unit_id')::uuid
		WHEN 'mandate_scopes' THEN (row_data ->> 'unit_id')::uuid
	END;
	INSERT INTO listing_changes (organization_id, property_id, unit_id, reason)
	VALUES (org, property, unit, CASE TG_TABLE_NAME
		WHEN 'leases' THEN 'lease'
		WHEN 'units' THEN 'unit'
		WHEN 'properties' THEN 'property'
		WHEN 'media' THEN 'media'
		WHEN 'mandates' THEN 'mandate'
		WHEN 'mandate_scopes' THEN 'mandate_scope'
		ELSE 'organization'
	END);
	-- Réveil immédiat du worker, à la validation ; la file reste la source si la notification se perd.
	PERFORM pg_notify('listings_changed', org::text);
	RETURN NULL;
END;
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION listings_signal_change() FROM PUBLIC
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER INSERT OR UPDATE OF status, starts_on, ends_on, exit_on ON leases
	FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER INSERT OR UPDATE ON units FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER UPDATE ON properties FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER UPDATE OF status ON media FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER INSERT OR UPDATE ON mandates FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER INSERT OR UPDATE ON mandate_scopes FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
--> statement-breakpoint
CREATE TRIGGER listings_signal_change AFTER UPDATE OF type, legal_name, trade_name, phone, verification_status, logo_id, public_slug,
	public_presentation, public_phone_visible ON organizations FOR EACH ROW EXECUTE FUNCTION listings_signal_change()
