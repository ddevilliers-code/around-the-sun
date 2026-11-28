import type { SupabaseClient, User } from '@supabase/supabase-js';

declare global {
	namespace App {
		interface Locals {
			supabase: SupabaseClient;
			/** The logged-in user, checked with Supabase on every request. null = logged out. */
			user: User | null;
		}
	}
}

export {};
