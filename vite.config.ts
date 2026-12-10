import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Run the server in Tokyo (hnd1), next to the Supabase database (ap-northeast-1).
			adapter: adapter({ regions: ['hnd1'] }),
			// Batch E-0 (ADD-LATER 44): a content security policy, a second wall in case a
			// bug ever let someone's text run as code. Everything comes from the app itself:
			// fonts are bundled, and Supabase, Claude and Google are only reached from the
			// server. Inline style="" attributes stay allowed (Svelte uses them).
			// frame-ancestors 'none' = the app can't be shown inside another website.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'manifest-src': ['self'],
					'worker-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			},
			// Batch E-0 (ADD-LATER 45): look for a new version every 10 minutes (and whenever
			// the app comes back to the front), so "Update ready: tap to refresh" can show.
			version: { pollInterval: 10 * 60_000 }
		})
	],
	build: {
		// Fonts always ship as their own files. Small ones (e.g. a 3.6 KB Vietnamese subset) were
		// tucked into the CSS as data: addresses, which the security policy (font-src 'self')
		// rightly blocks, so the browser logged errors and fell back to a slower .woff copy.
		assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined)
	},
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'tests/**/*.test.ts'],
					testTimeout: 30_000,
					// Set-up steps talk to the TEST database too; 10 seconds was sometimes too short.
					hookTimeout: 30_000,
					// Test files take turns: they log in as the same test users, and a
					// new login code cancels the previous one.
					fileParallelism: false,
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
