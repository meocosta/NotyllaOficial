import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	BLING_CLIENT_SECRET: { schema: (value: string | undefined) => value }
});
