import type { SupabaseClient } from "@supabase/supabase-js";
export function studio(db:SupabaseClient,action:string,args:Record<string,unknown>,session:{userId:string|null,guest:string|null,ip:string,live:boolean}):Promise<unknown>;
export function updateSearches(db:SupabaseClient):Promise<Record<string,unknown>>;
