import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	BLING_CLIENT_SECRET: { schema: (value: string | undefined) => value },
	BLING_ACCESS_TOKEN: { schema: (value: string | undefined) => value },
	NOTYLLA_ALERT_KEY: { schema: (value: string | undefined) => value },
	UPSTASH_REDIS_REST_URL: { schema: (value: string | undefined) => value },
	UPSTASH_REDIS_REST_TOKEN: { schema: (value: string | undefined) => value }
});
