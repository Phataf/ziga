-- Lot 12 bis, étape 3c : réglages des alertes lus et modifiés par le back-office au moyen de fonctions dédiées, comme
-- les autres gestes du back-office sur les demandes (migration 0032). Seul le sous-domaine des demandes nomme leurs
-- tables dans le code (test d'architecture). La validation des réglages reste dans l'API (searchAlertSettingsSchema).
CREATE FUNCTION admin_search_alert_settings() RETURNS TABLE (settings jsonb, updated_at timestamptz, updated_by uuid)
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT s.settings, s.updated_at, s.updated_by FROM search_alert_settings s
$$
--> statement-breakpoint
-- Renvoie les réglages d'avant (journal avant et après tenu par l'API, dans la même transaction).
CREATE FUNCTION admin_update_search_alert_settings(p_settings jsonb, p_user uuid) RETURNS jsonb
	LANGUAGE plpgsql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
DECLARE
	previous jsonb;
BEGIN
	IF p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
		RAISE EXCEPTION 'SEARCH_SETTINGS_INVALID: réglages invalides' USING ERRCODE = 'P0001';
	END IF;
	SELECT s.settings INTO previous FROM search_alert_settings s FOR UPDATE;
	UPDATE search_alert_settings SET settings = p_settings, updated_at = now(), updated_by = p_user;
	RETURN previous;
END;
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION admin_search_alert_settings(), admin_update_search_alert_settings(jsonb, uuid) FROM PUBLIC
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION admin_search_alert_settings(), admin_update_search_alert_settings(jsonb, uuid) TO app_admin
