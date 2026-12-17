import { describe, test, expect, vi } from "vitest";
const services=vi.hoisted(()=>({
  getUser:vi.fn(), send:vi.fn(), prepare:vi.fn(), log:vi.fn(), profile:vi.fn(),
}));
vi.mock("@clerk/nextjs/server",()=>({clerkClient:async()=>({users:{getUser:services.getUser}})}));
vi.mock("@/lib/campaign-email",()=>({sendCampaignEmail:services.send,recordCampaignDelivery:services.log}));
vi.mock("@/lib/email-unsubscribe",()=>({prepareWebMarketingEmail:services.prepare}));
vi.mock("@/lib/supabase-admin",()=>({getSupabaseAdminClient:()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:services.profile})})})})}));
import { jobSearchMail, buildReminder } from "@/lib/job-search-mail";

describe("a private job alert",()=>{
  const to="example@example.org", member="user_fiction";
  const link="https://www.myaiskilltutor.com/unsubscribe/example";
  test("includes a return path and opt out in HTML and plain text",()=>{
    const message=buildReminder(link)
    for(const body of [message.html,message.text]){
      expect(body).toContain("https://www.myaiskilltutor.com/?view=saved-searches")
      expect(body).toContain(link)
      expect(body).toContain("Saved searches")
      expect(body).not.toMatch(/guarantee|you qualify|pay raise|checkout/i)
    }
  })
  test("only the matching Clerk user's verified primary address is eligible",async()=>{
    const info={id:member,primaryEmailAddressId:"ok",emailAddresses:[{id:"ok",emailAddress:to,verification:{status:"verified"}}]}
    services.getUser.mockResolvedValue(info)
    expect(await jobSearchMail.address(member)).toEqual(to)
    services.getUser.mockResolvedValue({...info,primaryEmailAddressId:"other"})
    expect(await jobSearchMail.address(member)).toBeNull()
    services.getUser.mockResolvedValue({...info,emailAddresses:[{...info.emailAddresses[0],verification:{status:"unverified"}}]})
    expect(await jobSearchMail.address(member)).toBeNull()
    services.getUser.mockResolvedValue({...info,id:"wrong"})
    expect(await jobSearchMail.address(member)).toBeNull()
  })
  test("checks suppression for the linked profile and passes opt-out headers and a stable key to the product sender",async()=>{
    services.profile.mockResolvedValue({data:{id:"profile-id"}})
    const headers={"List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}
    services.prepare.mockResolvedValue({send:true,headers,unsubscribeUrl:link})
    const prep=await jobSearchMail.prepare(to,member)
    expect(services.prepare).toHaveBeenCalledWith({email:to,learnerProfileId:"profile-id"})
    expect(prep).toMatchObject({send:true,learnerProfileId:"profile-id"})
    services.send.mockResolvedValue({ok:true,messageId:"accepted"})
    services.log.mockResolvedValue(undefined)
    await jobSearchMail.send({to,headers,unsubscribeUrl:link,idempotencyKey:"opaque-key",learnerProfileId:"profile-id"})
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({to,headers,idempotencyKey:"opaque-key"}))
    expect(services.log).toHaveBeenCalledWith(expect.objectContaining({campaignKey:"opaque-key",providerMessageId:"accepted",emailSource:"job_search",learnerProfileId:"profile-id"}))
    expect(services.send.mock.calls[0][0].html).not.toContain("profile-id")
  })
})
