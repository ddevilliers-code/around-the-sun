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

sw.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;
	const url = new URL(event.request.url);
	if (url.origin !== sw.location.origin || !ASSETS.includes(url.pathname)) return;
	event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
});
