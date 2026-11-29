/**
 * Recherches des clients d'une organisation (lot 12 bis, D31) : `client_search.read` pour lire (profil lecture compris),
 * `client_search.manage` pour noter et modifier, interrupteur `leads.client_searches` sur chaque route. L'application
 * les lit dans sa base locale ; ces routes servent les mêmes règles en ligne. Aucune route ne supprime : une recherche
 * est trouvée ou abandonnée.
 */
import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { idSchema } from '@ziga/shared/ids';
import { clientSearchCreateSchema, clientSearchUpdateSchema } from '@ziga/shared/search-match';
import { RequiresFeature } from '../features/feature.guards.js';
import { Can, OrganizationScoped } from '../organizations/organization-context.js';
import { ClientSearchesService } from './client-searches.service.js';

@Controller('client-searches')
@OrganizationScoped()
export class ClientSearchesController {
	constructor(private readonly searches: ClientSearchesService) {}

	@Get()
	@Can('client_search.read')
	@RequiresFeature('leads.client_searches')
	list() {
		return this.searches.list();
	}

	@Get(':id')
	@Can('client_search.read')
	@RequiresFeature('leads.client_searches')
	get(@Param('id') id: string) {
		return this.searches.get(idSchema.parse(id));
	}

	@Post()
	@Can('client_search.manage')
	@RequiresFeature('leads.client_searches')
	@HttpCode(201)
	create(@Body() body: unknown) {
		return this.searches.create(clientSearchCreateSchema.parse(body));
	}

	@Patch(':id')
	@Can('client_search.manage')
	@RequiresFeature('leads.client_searches')
	update(@Param('id') id: string, @Body() body: unknown) {
		return this.searches.update(idSchema.parse(id), clientSearchUpdateSchema.parse(body));
	}
}
