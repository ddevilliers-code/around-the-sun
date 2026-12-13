// Settings → Alerts: what the screen shows and what its buttons do (batch O-4).
// All of it is your own press on your own data: your choices, your devices, a test alert.
import { UUID } from '../../checks.ts';
import { deviceLabel, lastSentLine, parseAlertForm, pushEndpointOk, readAlertSettings, type AlertSendRow } from '../../alerts.ts';
import { DEFAULT_TIME_ZONE } from '../../days.ts';
import { formAction, formId, type Db } from '../form-action.ts';
import { no, ok } from '../result.ts';
import { liveOrLocal } from '../where.ts';
import { sendTestAlert } from './job.ts';
import { publicKeyFrom, webPushSender } from './send.ts';

/** Only the live app (or a computer running the tests) may send; a test version never does. */
const privateKey = () => (liveOrLocal(process.env) ? process.env.VAPID_PRIVATE_KEY : undefined);

export async function loadAlerts(db: Db, savedSettings: unknown, usualWake: string, timeZone: string = DEFAULT_TIME_ZONE) {
	const [{ data }, sends] = await Promise.all([
		db.from('push_devices').select('id, label, added_at, endpoint').order('added_at'),
		// Batch Q-1: your own alert history (row-level security: yours only), newest first.
		db.from('alert_sends').select('kind, day, claimed_at, result').order('claimed_at', { ascending: false }).limit(60)
	]);
	const history = (sends.data ?? []) as AlertSendRow[];
	return {
		settings: readAlertSettings(savedSettings, usualWake),
		devices: (data ?? []) as { id: string; label: string; added_at: string; endpoint: string }[],
		lastSent: { morning: lastSentLine(history, 'morning', timeZone), due: lastSentLine(history, 'due', timeZone) },
		// The public half of the app's alert key. Empty = alerts aren't set up on this version.
		publicKey: publicKeyFrom(privateKey())
	};
}

export const alertActions = {
	alertSave: formAction(async (db, f) => {
		const parsed = parseAlertForm(f);
		if (!parsed.ok) return no(parsed.message);
		const { data } = await db.from('profiles').update({ alert_settings: parsed.settings }).not('id', 'is', null).select('id');
		return data?.length === 1 ? ok('Saved') : no('Couldn’t save that. Try again.');
	}),
	alertDeviceAdd: formAction(async (db, f, event) => {
		const endpoint = String(f.get('endpoint') ?? '');
		if (!pushEndpointOk(endpoint)) return no('This browser’s alert service isn’t one the app sends to.');
		const { error } = await db.rpc('push_device_add', {
			p_endpoint: endpoint,
			p_p256dh: String(f.get('p256dh') ?? ''),
			p_auth: String(f.get('auth') ?? ''),
			p_label: deviceLabel(event.request.headers.get('user-agent') ?? '')
		});
		if (error) return no(error.message.includes('Too many') ? 'You have 10 devices already: remove one first.' : 'Couldn’t add this device. Try again.');
		return ok('Alerts are on for this device.');
	}),
	alertDeviceRemove: formAction(async (db, f) => {
		const id = formId(f);
		if (!UUID.test(id)) return no('That device wasn’t found.');
		const { data } = await db.from('push_devices').delete().eq('id', id).select('id');
		return data?.length === 1 ? ok('Removed. That device gets no more alerts.') : no('That device wasn’t found.');
	}),
	alertTest: formAction((db, f, event) => sendTestAlert(db, webPushSender(privateKey(), event.url.origin), String(f.get('endpoint') ?? '')))
};
