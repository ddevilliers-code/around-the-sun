// Voice anywhere (batch J-0): the 🎤 on any text box and the Ask panel. All the checks
// live in voiceRequest() (src/lib/server/voice-api.ts) so they can be tested.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { voiceRequest } from '#lib/server/voice-api.ts';

export const POST: RequestHandler = async ({ locals, request }) => {
	const r = await voiceRequest(locals.supabase, !!locals.user, request.headers.get('content-type'), await request.text());
	return json(r.body, { status: r.status });
};
