import type {User} from "@clerk/nextjs/server"
export type Reminder={id:string,hour:number,until:number,subject:string,body:string,cta:string,path:string}
export const reminders: Reminder[]
export function identity(user:User,now:number):{email:string,fingerprint:string,enabled:boolean}|undefined
export function deliver<T extends {send:boolean}>(id:string,ops:{
 get:(id:string)=>Promise<User>,
 prepare:(email:string,id:string)=>Promise<T>,
 progress:(owner:string)=>Promise<{stages:string[],paid:boolean}>,
 send:(input:{rule:Reminder,to:string,mail:T,key:string})=>Promise<{ok:boolean,messageId?:string|null}>,
 record:(id:string,name:string,receipt:{at:number,messageId:string})=>Promise<void>
}):Promise<"skip"|"held"|"failed"|"accepted">
