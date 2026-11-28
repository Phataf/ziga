-- Lot 12 — correctif d'un défaut du lot 10 bis, révélé par la date : à la sortie, la dernière période se raccourcit au
-- dernier jour facturé (D32). Quand ce jour précède la date d'échéance (sortie le 1er du mois, échéance le 5), la date
-- d'échéance doit suivre (contrainte rent_dues_period : jamais après la fin de la période) ; la règle de 0019 l'interdisait
-- et la fin du bail échouait. La date se ramène à la nouvelle fin de période, jamais plus tard ; le reste de la règle est
-- inchangé (même fonction que 0019, une condition modifiée).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION rent_dues_rules() RETURNS trigger
	LANGUAGE plpgsql
	SET search_path = pg_catalog, public
AS $$
DECLARE
	lease_status text;
	allocated bigint;
	exit_adjustment boolean;
BEGIN
	IF TG_OP = 'INSERT' THEN
		SELECT status INTO lease_status FROM leases WHERE organization_id = NEW.organization_id AND id = NEW.lease_id;
		-- Bail introuvable (autre organisation, sous la RLS) : la clé composite le refuse ensuite (23503).
		IF lease_status IS NOT NULL AND lease_status NOT IN ('signed', 'active', 'notice') THEN
			RAISE EXCEPTION 'RENT_DUE_LEASE_NOT_VALIDATED: pas d''échéance pour un bail brouillon, terminé ou annulé' USING ERRCODE = 'P0001';
		END IF;
		IF NEW.amount_paid <> 0 THEN
			RAISE EXCEPTION 'RENT_DUE_PAID_BY_ALLOCATIONS: une échéance naît sans paiement' USING ERRCODE = 'P0001';
		END IF;
		IF NEW.exit_adjusted_at IS NOT NULL THEN
			RAISE EXCEPTION 'RENT_DUE_EXIT_ADJUSTMENT: une échéance naît sans ajustement de sortie' USING ERRCODE = 'P0001';
		END IF;
		RETURN NEW;
	END IF;
	exit_adjustment := OLD.exit_adjusted_at IS NULL AND NEW.exit_adjusted_at IS NOT NULL;
	IF OLD.exit_adjusted_at IS NOT NULL AND NEW.exit_adjusted_at IS DISTINCT FROM OLD.exit_adjusted_at THEN
		RAISE EXCEPTION 'RENT_DUE_EXIT_ADJUSTMENT: l''ajustement de sortie ne se fait qu''une fois' USING ERRCODE = 'P0001';
	END IF;
	IF exit_adjustment THEN
		SELECT status INTO lease_status FROM leases WHERE organization_id = NEW.organization_id AND id = NEW.lease_id;
		IF lease_status NOT IN ('notice', 'ended') THEN
			RAISE EXCEPTION 'RENT_DUE_EXIT_ADJUSTMENT: seulement à la sortie (bail en préavis ou terminé)' USING ERRCODE = 'P0001';
		END IF;
		-- Lot 12 (défaut du lot 10 bis) : la date d'échéance suit la période raccourcie, ramenée au plus à sa nouvelle fin
		-- (sortie le 1er du mois, échéance le 5 : le jour de sortie) ; jamais plus tard, jamais ailleurs.
		IF NEW.amount_due > OLD.amount_due OR NEW.period_end > OLD.period_end OR NEW.period_end < NEW.period_start
			OR NEW.due_on IS DISTINCT FROM least(OLD.due_on, NEW.period_end)
			OR (NEW.id, NEW.organization_id, NEW.lease_id, NEW.period_start, NEW.is_advance, NEW.created_at, NEW.lease_version)
			IS DISTINCT FROM (OLD.id, OLD.organization_id, OLD.lease_id, OLD.period_start, OLD.is_advance, OLD.created_at, OLD.lease_version) THEN
			RAISE EXCEPTION 'RENT_DUE_EXIT_ADJUSTMENT: la dernière période se raccourcit et son montant baisse, rien d''autre' USING ERRCODE = 'P0001';
		END IF;
	ELSE
		IF (NEW.id, NEW.organization_id, NEW.lease_id, NEW.period_start, NEW.period_end, NEW.prorated, NEW.is_advance, NEW.created_at)
			IS DISTINCT FROM (OLD.id, OLD.organization_id, OLD.lease_id, OLD.period_start, OLD.period_end, OLD.prorated, OLD.is_advance,
			OLD.created_at) THEN
			RAISE EXCEPTION 'RENT_DUE_IMMUTABLE: la période d''une échéance ne change pas' USING ERRCODE = 'P0001';
		END IF;
		IF (NEW.rent, NEW.charges, NEW.amount_due, NEW.due_on, NEW.lease_version)
			IS DISTINCT FROM (OLD.rent, OLD.charges, OLD.amount_due, OLD.due_on, OLD.lease_version)
			AND (OLD.status <> 'upcoming' OR OLD.amount_paid > 0) THEN
			RAISE EXCEPTION 'RENT_DUE_ISSUED: une échéance émise ne change plus de montant' USING ERRCODE = 'P0001';
		END IF;
	END IF;
	IF OLD.status = 'waived' AND NEW.status <> 'waived' THEN
		RAISE EXCEPTION 'RENT_DUE_WAIVED: une échéance abandonnée le reste' USING ERRCODE = 'P0001';
	END IF;
	IF NEW.amount_paid IS DISTINCT FROM OLD.amount_paid THEN
		SELECT coalesce(sum(CASE direction WHEN 'allocate' THEN amount ELSE -amount END), 0) INTO allocated
		FROM payment_allocations WHERE organization_id = NEW.organization_id AND rent_due_id = NEW.id;
		IF NEW.amount_paid <> allocated THEN
			RAISE EXCEPTION 'RENT_DUE_PAID_BY_ALLOCATIONS: le montant payé est la somme des imputations (%)', allocated USING ERRCODE = 'P0001';
		END IF;
	END IF;
	RETURN NEW;
END;
$$
