/**
 * Prospects (lot 12) : permission `lead.manage`, interrupteur `leads.contact_form` dès la création de la route
 * (CLAUDE.md §8), sur chaque route : posé sur la classe, il passerait avant le contexte d'organisation. L'application les lit dans sa base locale ; ces routes servent les mêmes règles en ligne.
 */
import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { idSchema } from '@ziga/shared/ids';
import { manualLeadSchema, updateLeadSchema } from '@ziga/shared/listings';
import { RequiresFeature } from '../features/feature.guards.js';
import { Can, OrganizationScoped } from '../organizations/organization-context.js';
import { LeadsService } from './leads.service.js';

@Controller('leads')
@OrganizationScoped()
export class LeadsController {
	constructor(private readonly leads: LeadsService) {}

	@Get()
	@Can('lead.manage')
	@RequiresFeature('leads.contact_form')
	list() {
		return this.leads.list();
	}

	@Get(':id')
	@Can('lead.manage')
	@RequiresFeature('leads.contact_form')
	get(@Param('id') id: string) {
		return this.leads.get(idSchema.parse(id));
	}

	/** Échange WhatsApp ou appel, noté à la main ; un clic sur WhatsApp n'en crée jamais. */
	@Post()
	@Can('lead.manage')
	@RequiresFeature('leads.contact_form')
	@HttpCode(201)
	create(@Body() body: unknown) {
		return this.leads.createManual(manualLeadSchema.parse(body));
	}

	@Patch(':id')
	@Can('lead.manage')
	@RequiresFeature('leads.contact_form')
	update(@Param('id') id: string, @Body() body: unknown) {
		return this.leads.update(idSchema.parse(id), updateLeadSchema.parse(body));
	}
}
