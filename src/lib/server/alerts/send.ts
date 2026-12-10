// Sends one alert to one device through the phone or browser maker's own alert service
// (standard "web push"). The private key that proves alerts come from this app lives only
// in Vercel (VAPID_PRIVATE_KEY); the matching public key is worked out from it here, so
// there is nothing else to set. Missing or wrong key = alerts are simply off.
import { createECDH } from 'node:crypto';
import { sendNotification } from 'web-push';
import { pushEndpointOk, type AlertPayload } from '../../alerts.ts';

export type Device = { id: string; endpoint: string; p256dh: string; auth: string };
/** sent = the alert service took it. gone = that device no longer wants alerts. */
export type SendOutcome = 'sent' | 'gone' | 'failed';
export type Sender = (device: Device, payload: AlertPayload) => Promise<SendOutcome>;

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The public half of the key (safe to give to the browser), or null if the key is missing or wrong. */
export function publicKeyFrom(privateKey: string | undefined): string | null {
	if (!privateKey || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)) return null;
	try {
		const ecdh = createECDH('prime256v1');
		ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
		return b64url(ecdh.getPublicKey());
	} catch {
		return null;
	}
}

/** The real sender. `origin` is the app's own address (the alert services ask who is sending). */
export function webPushSender(privateKey: string | undefined, origin: string): Sender | null {
	const publicKey = publicKeyFrom(privateKey);
	if (!publicKey || !privateKey || !origin.startsWith('https://')) return null;
	return async (device, payload) => {
		if (!pushEndpointOk(device.endpoint)) return 'failed';
		try {
			await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify(payload), {
				vapidDetails: { subject: origin, publicKey, privateKey },
				TTL: 3600, // an hour late is too late: the service drops it after that
				urgency: 'normal',
				timeout: 8000
			});
			return 'sent';
		} catch (e) {
			const status = (e as { statusCode?: number })?.statusCode;
			return status === 404 || status === 410 ? 'gone' : 'failed';
		}
	};
}
