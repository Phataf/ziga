-- Lot 12, étape 3b — annonce suspendue ou retirée : la page (410) dit « Ce logement n'est plus disponible » (ou
-- « Loué ») avec un lien vers les autres annonces de l'organisation et vers la recherche (ajout du porteur). La vitrine
-- ne lit que la projection publique ; cette fonction ne renvoie, pour une référence qui a déjà été en ligne et ne l'est
-- plus, que l'organisation, l'opération et la cause publique. Jamais une annonce restée interne.
--> statement-breakpoint
CREATE FUNCTION showcase_gone(ref text)
	RETURNS TABLE (organization_id uuid, operation text, rented boolean)
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT l.organization_id, l.operation, l.visibility = 'suspended' AND l.suspension_reason = 'unit_rented'
	FROM listings l
	WHERE l.reference = ref
		AND l.first_published_at IS NOT NULL
		AND NOT EXISTS (SELECT FROM showcase_listings s WHERE s.listing_id = l.id AND s.visible)
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION showcase_gone(text) FROM PUBLIC
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION showcase_gone(text) TO app_api
