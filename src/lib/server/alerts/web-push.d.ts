// The small part of the web-push add-on the app uses (it ships without its own types).
declare module 'web-push' {
	export interface PushSubscription {
		endpoint: string;
		keys: { p256dh: string; auth: string };
	}
	export interface SendOptions {
		vapidDetails?: { subject: string; publicKey: string; privateKey: string };
		TTL?: number;
		urgency?: 'very-low' | 'low' | 'normal' | 'high';
		topic?: string;
		timeout?: number;
	}
	export class WebPushError extends Error {
		statusCode: number;
	}
	export function sendNotification(subscription: PushSubscription, payload?: string | Buffer | null, options?: SendOptions): Promise<{ statusCode: number }>;
}
