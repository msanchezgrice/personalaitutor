import type { SupabaseClient } from "@supabase/supabase-js";
type JobSearchMail = typeof import("./job-search-mail").jobSearchMail;
export function studio(db:SupabaseClient,action:string,args:Record<string,unknown>,session:{userId:string|null,guest:string|null,ip:string,live:boolean,mail?:JobSearchMail}):Promise<unknown>;
export function updateSearches(db:SupabaseClient,mail?:JobSearchMail):Promise<Record<string,unknown>>;
