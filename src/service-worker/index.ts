// Keeps the app's own files (code, styles, icons) on the device so the app
// shell opens quickly and offline. It never stores pages or data: anything from
// the database or login always comes fresh from the network.
import { immutable, assets } from '$app/manifest';
import { version } from '$app/env';
import { asset } from '$app/paths';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `ats-cache-${version}`;
const ASSETS = [...immutable.map((f) => f.path), ...assets.map((f) => asset(f.path))];

sw.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then(async (keys) => {
			for (const key of keys) if (key !== CACHE) await caches.delete(key);
		})
	);
});

// Batch L-0: opening the app with no connection shows a calm "You're offline. Nothing is
// lost" page (static/offline.html, kept with the app's files) instead of the browser's error.
// Pages still always come from the network when there is one; nothing else is stored.
const OFFLINE = asset('/offline.html');

sw.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;
	if (event.request.mode === 'navigate') {
		event.respondWith(
			fetch(event.request).catch(async () => (await caches.match(OFFLINE)) ?? new Response('You’re offline. Nothing is lost.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }))
		);
		return;
	}
	const url = new URL(event.request.url);
	if (url.origin !== sw.location.origin || !ASSETS.includes(url.pathname)) return;
	event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
});

// Batch O-4: alerts you switched on in Settings → Alerts. The alert carries a short fixed
// line (no task names, nothing personal). Tapping it opens the app on its own page: an
// address anywhere else is never opened.
sw.addEventListener('push', (event) => {
	let data: { title?: unknown; body?: unknown; url?: unknown; tag?: unknown } = {};
	try {
		data = event.data?.json() ?? {};
	} catch {
		data = {};
	}
	const text = (v: unknown, fallback: string, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : fallback);
	event.waitUntil(
		sw.registration.showNotification(text(data.title, 'Around the Sun', 60), {
			body: text(data.body, '', 140),
			icon: asset('/icon-192.png'),
			badge: asset('/icon-192.png'),
			tag: text(data.tag, 'alert', 20),
			data: { url: text(data.url, '/today', 200) }
		})
	);
});

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const target = new URL(String(event.notification.data?.url ?? '/today'), sw.location.origin);
	if (target.origin !== sw.location.origin) return;
	event.waitUntil(
		sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
			for (const client of list) {
				if ('focus' in client) {
					await client.navigate(target.href).catch(() => null);
					return client.focus();
				}
			}
			return sw.clients.openWindow(target.href);
		})
	);
});
