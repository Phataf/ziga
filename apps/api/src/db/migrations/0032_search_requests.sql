-- Lot 12 bis, étape 2 — demandes de recherche des visiteurs et alertes (D31), recherches des clients d'une organisation.
--
-- Tables de plateforme, sans organization_id (comme users) : les demandes de la vitrine appartiennent à la plateforme ;
-- aucune organisation n'en voit la liste (règle 15, D17, D31). Protection validée par le porteur :
-- - RLS activée et FORCÉE ; app_api ne voit et n'écrit ces tables que dans la portée `app.platform_scope = 'search'`,
--   fixée par le seul service des demandes (withSearchScope), et jamais dans un contexte d'organisation
--   (`app.organization_id` vide) ;
-- - le propriétaire du schéma garde l'accès (fonctions SECURITY DEFINER : déclencheurs, back-office) ;
-- - app_admin n'a aucun droit direct ; le back-office passe par des fonctions dédiées, motif journalisé par l'API ;
-- - app_sync n'a aucun droit et rien n'est publié vers PowerSync ;
-- - droits réduits : une demande ne se supprime qu'en attente de confirmation ; messages en ajout seul (seul leur
--   résultat se note) ; file search_alert_events écrite par la base seule.

-- ---------------------------------------------------------------- interrupteurs du lot (docs/FEATURE-FLAGS.md)
INSERT INTO features (key, description, global_mode, plan_bound, requires) VALUES
	('listings.search_alerts', 'Demandes de recherche des visiteurs et alertes (D31, lot 12 bis)', 'enabled', false, ARRAY[]::text[]),
	('leads.client_searches', 'Recherches des clients d''une organisation, comparées à ses logements (D31, lot 12 bis)', 'enabled', false, ARRAY[]::text[])
--> statement-breakpoint

-- ---------------------------------------------------------------- prospects : source « Ça m'intéresse »
-- Un prospect `search_alert` naît d'un clic du visiteur, sans membre auteur, et vise toujours une annonce.
ALTER TABLE leads DROP CONSTRAINT leads_source_check
--> statement-breakpoint
ALTER TABLE leads ADD CONSTRAINT leads_source_check CHECK (source IN ('form', 'whatsapp', 'call', 'search_alert'))
--> statement-breakpoint
ALTER TABLE leads DROP CONSTRAINT leads_form
--> statement-breakpoint
ALTER TABLE leads ADD CONSTRAINT leads_form CHECK ((source IN ('form', 'search_alert')) = (created_by IS NULL))
--> statement-breakpoint
ALTER TABLE leads DROP CONSTRAINT leads_form_listing
--> statement-breakpoint
ALTER TABLE leads ADD CONSTRAINT leads_form_listing CHECK (source NOT IN ('form', 'search_alert') OR listing_id IS NOT NULL)
--> statement-breakpoint

-- ---------------------------------------------------------------- réglages (une seule ligne)
-- Valeurs validées par l'API (packages/shared, searchAlertSettingsSchema) ; lisibles par l'API, modifiables par le
-- back-office seul, chaque changement journalisé avec avant et après.
CREATE TABLE search_alert_settings (
	id boolean PRIMARY KEY DEFAULT true CHECK (id),
	settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object'),
	updated_at timestamptz NOT NULL DEFAULT now(),
	updated_by uuid REFERENCES users (id)
)
--> statement-breakpoint
INSERT INTO search_alert_settings (settings) VALUES ('{
	"budgetTolerancePct": 15,
	"bedroomsTolerance": 1,
	"maxRequestsPerPhone": 3,
	"monthlyCap": 8,
	"quietStartHour": 21,
	"quietEndHour": 7,
	"reconfirmAfterDays": 90,
	"reconfirmGraceDays": 7,
	"pendingTtlHours": 24,
	"retentionPausedDays": 180,
	"retentionStoppedDays": 30,
	"smsPriceFcfa": 25,
	"searchCodesPerHour": 200
}'::jsonb)
--> statement-breakpoint
REVOKE ALL ON search_alert_settings FROM app_api, app_admin
--> statement-breakpoint
GRANT SELECT ON search_alert_settings TO app_api
--> statement-breakpoint
GRANT SELECT, UPDATE (settings, updated_at, updated_by) ON search_alert_settings TO app_admin
--> statement-breakpoint

-- ---------------------------------------------------------------- demandes
CREATE TABLE search_requests (
	id uuid PRIMARY KEY,
	status text NOT NULL CHECK (status IN ('pending_verification', 'active', 'paused', 'stopped', 'anonymized')),
	-- Critères validés par le schéma partagé (searchCriteria) ; colonnes indexées pour le préfiltre.
	criteria jsonb NOT NULL CHECK (jsonb_typeof(criteria) = 'object'),
	operation text NOT NULL CHECK (operation IN ('rent', 'sale')),
	commune_ids text[] NOT NULL CHECK (cardinality(commune_ids) BETWEEN 1 AND 10),
	budget_max bigint NOT NULL CHECK (budget_max >= 1),
	bedrooms_min smallint CHECK (bedrooms_min BETWEEN 0 AND 20),
	name text CHECK (char_length(name) BETWEEN 1 AND 80),
	-- Mobiles du Burkina seulement (réponse 2) : séries 0, 5, 6 et 7 ; jamais un fixe (série 2) ni un autre pays.
	phone text CHECK (phone ~ '^\+226[0567][0-9]{7}$'),
	consent_version smallint CHECK (consent_version >= 1),
	verified_at timestamptz,
	last_confirmed_at timestamptz,
	reconfirm_sent_at timestamptz,
	paused_at timestamptz,
	stopped_at timestamptz,
	anonymized_at timestamptz,
	-- Rattachement automatique au compte qui a le même numéro vérifié (choix validé par le porteur).
	user_id uuid REFERENCES users (id),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT search_requests_phone CHECK ((status = 'anonymized') = (phone IS NULL)),
	CONSTRAINT search_requests_anonymous CHECK (status <> 'anonymized' OR (name IS NULL AND user_id IS NULL)),
	CONSTRAINT search_requests_verified CHECK (
		(status = 'pending_verification') = (verified_at IS NULL) AND (verified_at IS NULL OR (consent_version IS NOT NULL AND last_confirmed_at IS NOT NULL))
	)
)
--> statement-breakpoint
CREATE INDEX search_requests_matching ON search_requests (operation, budget_max) WHERE status = 'active'
--> statement-breakpoint
CREATE INDEX search_requests_communes ON search_requests USING gin (commune_ids) WHERE status = 'active'
--> statement-breakpoint
CREATE INDEX search_requests_by_phone ON search_requests (phone) WHERE phone IS NOT NULL
--> statement-breakpoint

-- Statuts : née en attente ; confirmée par son code ; pause et relance ; arrêt définitif ; anonymisation (conservation).
-- Trois demandes actives ou en pause par numéro, réglage `maxRequestsPerPhone` (réponse 6).
CREATE FUNCTION search_requests_rules() RETURNS trigger
	LANGUAGE plpgsql
	SET search_path = pg_catalog, public
AS $$
DECLARE
	allowed boolean;
	cap integer;
	others integer;
BEGIN
	IF TG_OP = 'INSERT' THEN
		IF NEW.status <> 'pending_verification' THEN
			RAISE EXCEPTION 'SEARCH_REQUEST_BORN_PENDING: une demande naît en attente de confirmation' USING ERRCODE = 'P0001';
		END IF;
		RETURN NEW;
	END IF;
	IF OLD.status = 'anonymized' THEN
		RAISE EXCEPTION 'SEARCH_REQUEST_ANONYMIZED: une demande anonymisée ne change plus' USING ERRCODE = 'P0001';
	END IF;
	IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at
		OR (NEW.phone IS DISTINCT FROM OLD.phone AND NOT (NEW.status = 'anonymized' AND NEW.phone IS NULL)) THEN
		RAISE EXCEPTION 'SEARCH_REQUEST_IMMUTABLE: le numéro d''une demande ne change pas' USING ERRCODE = 'P0001';
	END IF;
	IF NEW.status IS DISTINCT FROM OLD.status THEN
		allowed := CASE OLD.status
			WHEN 'pending_verification' THEN NEW.status = 'active'
			WHEN 'active' THEN NEW.status IN ('paused', 'stopped')
			WHEN 'paused' THEN NEW.status IN ('active', 'stopped', 'anonymized')
			WHEN 'stopped' THEN NEW.status = 'anonymized'
			ELSE false
		END;
		IF NOT allowed THEN
			RAISE EXCEPTION 'SEARCH_REQUEST_TRANSITION: passage de % à % refusé', OLD.status, NEW.status USING ERRCODE = 'P0001';
		END IF;
		IF OLD.status = 'pending_verification' THEN
			SELECT (settings ->> 'maxRequestsPerPhone')::integer INTO cap FROM search_alert_settings;
			SELECT count(*) INTO others FROM search_requests
				WHERE phone = NEW.phone AND id <> NEW.id AND status IN ('active', 'paused');
			IF others >= cap THEN
				RAISE EXCEPTION 'SEARCH_REQUEST_LIMIT: % demandes actives ou en pause au plus par numéro', cap USING ERRCODE = 'P0001';
			END IF;
		END IF;
	END IF;
	NEW.updated_at := now();
	RETURN NEW;
END;
$$
--> statement-breakpoint
CREATE TRIGGER search_requests_rules BEFORE INSERT OR UPDATE ON search_requests FOR EACH ROW EXECUTE FUNCTION search_requests_rules()
--> statement-breakpoint

-- ---------------------------------------------------------------- jetons du lien personnel (hachés, jamais en clair)
CREATE TABLE search_request_tokens (
	id uuid PRIMARY KEY,
	search_request_id uuid NOT NULL REFERENCES search_requests (id) ON DELETE CASCADE,
	token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
	created_at timestamptz NOT NULL DEFAULT now(),
	revoked_at timestamptz
)
--> statement-breakpoint
CREATE INDEX search_request_tokens_request ON search_request_tokens (search_request_id)
--> statement-breakpoint

-- ---------------------------------------------------------------- rapprochements (demande, annonce)
-- L'annonce appartient à une organisation (table métier sous RLS) : pas de clé étrangère, son identifiant, sa référence
-- et son organisation au moment du rapprochement. Un même logement n'est signalé qu'une fois par demande, une seconde
-- fois seulement après une baisse de prix (round 1).
CREATE TABLE search_alert_matches (
	id uuid PRIMARY KEY,
	search_request_id uuid NOT NULL REFERENCES search_requests (id) ON DELETE CASCADE,
	listing_id uuid NOT NULL,
	listing_organization_id uuid NOT NULL,
	listing_reference text NOT NULL,
	kind text NOT NULL CHECK (kind IN ('exact', 'similar')),
	relaxed text CHECK (relaxed IN ('neighborhood', 'budget', 'bedrooms')),
	round smallint NOT NULL DEFAULT 0 CHECK (round IN (0, 1)),
	price_at_match bigint NOT NULL CHECK (price_at_match >= 1),
	state text NOT NULL CHECK (state IN ('pending', 'sent', 'shown', 'interested', 'dismissed', 'withdrawn')),
	sent_at timestamptz,
	message_id uuid,
	lead_id uuid,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (search_request_id, listing_id, round),
	CONSTRAINT search_alert_matches_relaxed CHECK ((kind = 'exact') = (relaxed IS NULL))
)
--> statement-breakpoint
CREATE INDEX search_alert_matches_pending ON search_alert_matches (search_request_id) WHERE state = 'pending'
--> statement-breakpoint
CREATE INDEX search_alert_matches_listing ON search_alert_matches (listing_id)
--> statement-breakpoint

-- ---------------------------------------------------------------- messages envoyés (ajout seul)
CREATE TABLE search_alert_messages (
	id uuid PRIMARY KEY,
	search_request_id uuid NOT NULL REFERENCES search_requests (id) ON DELETE CASCADE,
	channel text NOT NULL CHECK (channel IN ('sms', 'push')),
	kind text NOT NULL CHECK (kind IN ('alert', 'reconfirm', 'link')),
	listing_ids uuid[] NOT NULL DEFAULT '{}',
	-- Au plus un message par demande, par jour et par nature : `alert:<demande>:<aaaa-mm-jj>`.
	idempotency_key text NOT NULL UNIQUE,
	cost_fcfa bigint NOT NULL CHECK (cost_fcfa >= 0),
	status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
	error text,
	created_at timestamptz NOT NULL DEFAULT now(),
	sent_at timestamptz
)
--> statement-breakpoint
CREATE INDEX search_alert_messages_request ON search_alert_messages (search_request_id, created_at)
--> statement-breakpoint

-- ---------------------------------------------------------------- abonnements aux notifications du navigateur
CREATE TABLE search_push_subscriptions (
	id uuid PRIMARY KEY,
	search_request_id uuid NOT NULL REFERENCES search_requests (id) ON DELETE CASCADE,
	endpoint text NOT NULL CHECK (endpoint ~ '^https://'),
	p256dh text NOT NULL,
	auth text NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	expired_at timestamptz,
	UNIQUE (search_request_id, endpoint)
)
--> statement-breakpoint

-- ---------------------------------------------------------------- file durable des déclencheurs de la vitrine
-- Écrite par la base, dans la transaction de la vitrine, jamais par l'API ; vidée par le worker, marquée, jamais
-- supprimée (comme listing_changes au lot 12).
CREATE TABLE search_alert_events (
	id uuid PRIMARY KEY DEFAULT uuid_v7(),
	listing_id uuid NOT NULL,
	kind text NOT NULL CHECK (kind IN ('published', 'price_drop', 'gone')),
	price bigint CHECK (price >= 1),
	created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
	processed_at timestamptz
)
--> statement-breakpoint
CREATE INDEX search_alert_events_pending ON search_alert_events (created_at) WHERE processed_at IS NULL
--> statement-breakpoint

-- ---------------------------------------------------------------- RLS des tables de plateforme
CREATE FUNCTION enable_platform_rls(target regclass, deletable text) RETURNS void
	LANGUAGE plpgsql
AS $$
DECLARE
	scope text := 'current_setting(''app.platform_scope'', true) = ''search'' AND coalesce(current_setting(''app.organization_id'', true), '''') = ''''';
	owner_is text := format('current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = %L::regclass)', target);
BEGIN
	EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
	EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
	EXECUTE format('CREATE POLICY schema_owner ON %s USING (%s) WITH CHECK (%s)', target, owner_is, owner_is);
	EXECUTE format('CREATE POLICY search_scope_read ON %s FOR SELECT TO app_api USING (%s)', target, scope);
	EXECUTE format('CREATE POLICY search_scope_insert ON %s FOR INSERT TO app_api WITH CHECK (%s)', target, scope);
	EXECUTE format('CREATE POLICY search_scope_update ON %s FOR UPDATE TO app_api USING (%s) WITH CHECK (%s)', target, scope, scope);
	IF deletable IS NOT NULL THEN
		EXECUTE format('CREATE POLICY search_scope_delete ON %s FOR DELETE TO app_api USING (%s AND (%s))', target, scope, deletable);
	END IF;
	EXECUTE format('REVOKE ALL ON %s FROM app_admin', target);
	EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON %s FROM app_api', target);
END;
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION enable_platform_rls(regclass, text) FROM PUBLIC
--> statement-breakpoint
-- Une demande ne se supprime qu'en attente de confirmation (effacée au bout de 24 heures) ; jetons et abonnements
-- s'effacent à l'anonymisation ; rapprochements, messages et événements ne se suppriment jamais.
SELECT enable_platform_rls('search_requests', 'status = ''pending_verification''')
--> statement-breakpoint
SELECT enable_platform_rls('search_request_tokens', 'true')
--> statement-breakpoint
SELECT enable_platform_rls('search_alert_matches', NULL)
--> statement-breakpoint
SELECT enable_platform_rls('search_alert_messages', NULL)
--> statement-breakpoint
SELECT enable_platform_rls('search_push_subscriptions', 'true')
--> statement-breakpoint
SELECT enable_platform_rls('search_alert_events', NULL)
--> statement-breakpoint
REVOKE DELETE ON search_alert_matches, search_alert_messages, search_alert_events FROM app_api
--> statement-breakpoint
-- Messages : seul le résultat de l'envoi se note.
REVOKE UPDATE ON search_alert_messages FROM app_api
--> statement-breakpoint
GRANT UPDATE (status, sent_at, error) ON search_alert_messages TO app_api
--> statement-breakpoint
-- File : écrite par la base seule ; l'API ne marque que la date de traitement.
REVOKE INSERT, UPDATE ON search_alert_events FROM app_api
--> statement-breakpoint
GRANT UPDATE (processed_at) ON search_alert_events TO app_api
--> statement-breakpoint
-- Jetons : seule la révocation se note ; abonnements : seule l'expiration.
REVOKE UPDATE ON search_request_tokens, search_push_subscriptions FROM app_api
--> statement-breakpoint
GRANT UPDATE (revoked_at) ON search_request_tokens TO app_api
--> statement-breakpoint
GRANT UPDATE (expired_at) ON search_push_subscriptions TO app_api
--> statement-breakpoint

-- ---------------------------------------------------------------- déclencheurs de la vitrine (réponse 9)
-- Publication et remise en ligne à la main : une ligne visible apparaît dans la projection. Baisse de prix d'une ligne
-- visible. Retrait de la vitrine : la ligne disparaît. Le retour de l'interrupteur `listings.publication` (ligne
-- masquée puis visible de nouveau) ne déclenche rien.
CREATE FUNCTION search_alerts_signal() RETURNS trigger
	LANGUAGE plpgsql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
BEGIN
	IF TG_OP = 'INSERT' AND NEW.visible THEN
		INSERT INTO search_alert_events (listing_id, kind, price) VALUES (NEW.listing_id, 'published', NEW.price);
	ELSIF TG_OP = 'UPDATE' AND NEW.visible AND OLD.visible AND NEW.price < OLD.price THEN
		INSERT INTO search_alert_events (listing_id, kind, price) VALUES (NEW.listing_id, 'price_drop', NEW.price);
	ELSIF TG_OP = 'DELETE' THEN
		INSERT INTO search_alert_events (listing_id, kind, price) VALUES (OLD.listing_id, 'gone', NULL);
	ELSE
		RETURN NULL;
	END IF;
	-- Réveil immédiat du worker ; la file fait foi.
	PERFORM pg_notify('search_alerts_changed', '');
	RETURN NULL;
END;
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION search_alerts_signal() FROM PUBLIC
--> statement-breakpoint
CREATE TRIGGER search_alerts_signal AFTER INSERT OR UPDATE OR DELETE ON showcase_listings FOR EACH ROW EXECUTE FUNCTION search_alerts_signal()
--> statement-breakpoint

-- ---------------------------------------------------------------- back-office : fonctions dédiées (motif journalisé par l'API)
CREATE FUNCTION admin_search_requests_by_phone(p_phone text)
	RETURNS TABLE (id uuid, status text, operation text, criteria jsonb, created_at timestamptz, verified_at timestamptz, last_confirmed_at timestamptz,
		messages_sent bigint, last_message_at timestamptz)
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT r.id, r.status, r.operation, r.criteria, r.created_at, r.verified_at, r.last_confirmed_at,
		(SELECT count(*) FROM search_alert_messages m WHERE m.search_request_id = r.id AND m.status = 'sent'),
		(SELECT max(m.sent_at) FROM search_alert_messages m WHERE m.search_request_id = r.id)
	FROM search_requests r
	WHERE r.phone = p_phone
	ORDER BY r.created_at DESC
$$
--> statement-breakpoint
CREATE FUNCTION admin_stop_search_request(p_id uuid) RETURNS text
	LANGUAGE sql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	UPDATE search_requests SET status = 'stopped', stopped_at = now() WHERE id = p_id AND status IN ('active', 'paused') RETURNING status
$$
--> statement-breakpoint
-- Renvoi du lien : nouveau jeton (haché par l'API), les anciens révoqués ; l'API envoie le SMS.
CREATE FUNCTION admin_rotate_search_request_token(p_id uuid, p_token_hash bytea) RETURNS text
	LANGUAGE plpgsql
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
DECLARE
	target_phone text;
BEGIN
	SELECT phone INTO target_phone FROM search_requests WHERE id = p_id AND status IN ('active', 'paused');
	IF target_phone IS NULL THEN
		RETURN NULL;
	END IF;
	UPDATE search_request_tokens SET revoked_at = now() WHERE search_request_id = p_id AND revoked_at IS NULL;
	INSERT INTO search_request_tokens (id, search_request_id, token_hash) VALUES (uuid_v7(), p_id, p_token_hash);
	RETURN target_phone;
END;
$$
--> statement-breakpoint
-- Suivi agrégé du mois, sans aucune donnée personnelle.
CREATE FUNCTION admin_search_stats(p_month date)
	RETURNS TABLE (pending bigint, active bigint, paused bigint, stopped bigint, anonymized bigint, messages bigint, sms bigint, push bigint,
		cost_fcfa bigint, matches_sent bigint, interested bigint, stopped_this_month bigint)
	LANGUAGE sql STABLE
	SECURITY DEFINER
	SET search_path = pg_catalog, public
AS $$
	SELECT
		count(*) FILTER (WHERE status = 'pending_verification'),
		count(*) FILTER (WHERE status = 'active'),
		count(*) FILTER (WHERE status = 'paused'),
		count(*) FILTER (WHERE status = 'stopped'),
		count(*) FILTER (WHERE status = 'anonymized'),
		(SELECT count(*) FROM search_alert_messages m WHERE m.status = 'sent' AND m.sent_at >= p_month AND m.sent_at < p_month + interval '1 month'),
		(SELECT count(*) FROM search_alert_messages m WHERE m.status = 'sent' AND m.channel = 'sms' AND m.sent_at >= p_month AND m.sent_at < p_month + interval '1 month'),
		(SELECT count(*) FROM search_alert_messages m WHERE m.status = 'sent' AND m.channel = 'push' AND m.sent_at >= p_month AND m.sent_at < p_month + interval '1 month'),
		(SELECT coalesce(sum(m.cost_fcfa), 0)::bigint FROM search_alert_messages m WHERE m.status = 'sent' AND m.sent_at >= p_month AND m.sent_at < p_month + interval '1 month'),
		(SELECT count(*) FROM search_alert_matches x WHERE x.sent_at >= p_month AND x.sent_at < p_month + interval '1 month'),
		(SELECT count(*) FROM search_alert_matches x WHERE x.state = 'interested' AND x.updated_at >= p_month AND x.updated_at < p_month + interval '1 month'),
		count(*) FILTER (WHERE stopped_at >= p_month AND stopped_at < p_month + interval '1 month')
	FROM search_requests
$$
--> statement-breakpoint
REVOKE ALL ON FUNCTION admin_search_requests_by_phone(text), admin_stop_search_request(uuid), admin_rotate_search_request_token(uuid, bytea),
	admin_search_stats(date) FROM PUBLIC
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION admin_search_requests_by_phone(text), admin_stop_search_request(uuid), admin_rotate_search_request_token(uuid, bytea),
	admin_search_stats(date) TO app_admin
--> statement-breakpoint

-- ---------------------------------------------------------------- codes SMS des demandes (module identity)
-- `search_request` : confirme une demande précise ; `find_requests` : « Retrouver mes demandes ». Sans compte.
ALTER TABLE otp_codes ADD COLUMN search_request_id uuid
--> statement-breakpoint
ALTER TABLE otp_codes DROP CONSTRAINT otp_codes_purpose_check
--> statement-breakpoint
ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_purpose_check
	CHECK (purpose IN ('verify_phone', 'reset_password', 'change_phone', 'link_record', 'search_request', 'find_requests'))
--> statement-breakpoint
ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_search_request CHECK ((purpose = 'search_request') = (search_request_id IS NOT NULL))
--> statement-breakpoint

-- ---------------------------------------------------------------- recherches des clients d'une organisation
CREATE TABLE client_searches (
	id uuid PRIMARY KEY,
	organization_id uuid NOT NULL REFERENCES organizations (id),
	criteria jsonb NOT NULL CHECK (jsonb_typeof(criteria) = 'object'),
	operation text NOT NULL CHECK (operation IN ('rent', 'sale')),
	name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
	phone text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
	lead_id uuid,
	assigned_member_id uuid,
	status text NOT NULL CHECK (status IN ('active', 'found', 'abandoned')),
	-- « Le client accepte d'être recontacté », avec sa date ; vide : pas de « Prévenir par WhatsApp » (réponse 7).
	contact_consent_at timestamptz,
	created_by uuid NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (organization_id, id),
	CONSTRAINT client_searches_lead_fk FOREIGN KEY (organization_id, lead_id) REFERENCES leads (organization_id, id),
	CONSTRAINT client_searches_assigned_fk FOREIGN KEY (organization_id, assigned_member_id) REFERENCES organization_members (organization_id, user_id),
	CONSTRAINT client_searches_author_fk FOREIGN KEY (organization_id, created_by) REFERENCES organization_members (organization_id, user_id)
)
--> statement-breakpoint
CREATE INDEX client_searches_active ON client_searches (organization_id, status)
--> statement-breakpoint
SELECT enable_organization_rls('client_searches')
--> statement-breakpoint
-- Une recherche ne se supprime jamais : elle est trouvée ou abandonnée.
REVOKE DELETE, TRUNCATE ON client_searches FROM app_api, app_admin
--> statement-breakpoint
CREATE FUNCTION client_searches_rules() RETURNS trigger
	LANGUAGE plpgsql
	SET search_path = pg_catalog, public
AS $$
BEGIN
	IF TG_OP = 'UPDATE' AND (NEW.id, NEW.organization_id, NEW.created_by, NEW.created_at)
		IS DISTINCT FROM (OLD.id, OLD.organization_id, OLD.created_by, OLD.created_at) THEN
		RAISE EXCEPTION 'CLIENT_SEARCH_IMMUTABLE: l''organisation et l''auteur d''une recherche ne changent pas' USING ERRCODE = 'P0001';
	END IF;
	NEW.updated_at := now();
	RETURN NEW;
END;
$$
--> statement-breakpoint
CREATE TRIGGER client_searches_rules BEFORE INSERT OR UPDATE ON client_searches FOR EACH ROW EXECUTE FUNCTION client_searches_rules()
--> statement-breakpoint
-- Synchronisée par PowerSync (docs/SYNC.md §3) : utilisable hors connexion.
GRANT SELECT ON client_searches TO app_sync
--> statement-breakpoint
CREATE POLICY sync_read ON client_searches FOR SELECT TO app_sync USING (true)
--> statement-breakpoint
ALTER PUBLICATION powersync ADD TABLE client_searches
