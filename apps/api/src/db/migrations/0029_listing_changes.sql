-- Lot 12, étape 3a — l'annonce suit l'unité (prompt §1, D14, règle 13 de CLAUDE.md).
--
-- - listings : image Open Graph de l'annonce (JPEG dédié, WhatsApp n'affichant pas toujours le WebP) et la photo dont
--   elle est tirée, pour la refaire quand la première photo change.
-- - Changements signalés : quand une écriture peut changer la disponibilité d'une cible ou ce que la vitrine en montre
--   (bail, unité, bien, photo, mandat et ses portées, organisation), la base envoie `pg_notify('listings_changed',
--   <organisation>)`, seulement si l'organisation a une annonce vivante (en préparation, publiée ou suspendue). La
--   notification ne part qu'à la validation de la transaction, quel que soit le chemin de l'écriture (route, envoi de
--   l'appareil, import, tâche de nuit, back-office) ; elle ne porte que l'identifiant de l'organisation. Le worker
--   l'écoute et relit l'organisation dans son propre contexte (module listings) ; une passe périodique et la passe de
--   nuit rattrapent une notification perdue. Aucune autre table n'est lue ni écrite par ces déclencheurs.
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
CREATE FUNCTION listings_signal_change() RETURNS trigger
	LANGUAGE plpgsql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
DECLARE
	org uuid;
BEGIN
	-- Une seule fonction pour toutes les tables : la colonne se lit par son nom (organizations n'a que son id).
	org := CASE WHEN TG_TABLE_NAME = 'organizations' THEN NEW.id ELSE (to_jsonb(NEW) ->> 'organization_id')::uuid END;
	IF organization_has_live_listing(org) THEN
		PERFORM pg_notify('listings_changed', org::text);
	END IF;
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
