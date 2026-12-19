import {createHash} from "node:crypto"
import reviewed from "./data/posting-checks.json" with {type:"json"}

// Separate facts the applicant can confirm from employer decisions (screening,
// accommodations, etc). Never infer qualifications from the target title.
export const prompts={
 deviceSetup:"I’m comfortable with Windows, Microsoft 365, mobile devices and office equipment.",
 techDay:"I can work on site from 7 am to 4 pm, Monday through Friday.",
 publicSupport:"I have at least two years of customer service, clerical or administrative experience.",
 travelCenters:"I can travel between Atlanta clinics and work weekdays from 8 am to 5 pm.",
 accessDb:"I know how to use Word, Excel, Outlook and Microsoft Access.",
 warehouseSap:"I’ve used both SAP and a warehouse management system for at least two years.",
 shippingNight:"I can work Monday through Friday from 4 pm to 12:30 am.",
 medicalDesk:"I’ve worked at a medical front desk or in medical office administration for at least two years.",
 medicalRecords:"I’ve used both electronic medical records and practice management software.",
 ordersDay:"I can work on site Monday–Friday from 7 am to 5 pm.",
 clients:"I’ve handled several customer requests at once by phone and email.",
 officeSuite:"I’m comfortable using Excel, Outlook and Word.",
 adminTools:"I’ve used Excel, Outlook and Word for administrative work for at least two years.",
 officeDay:"I can work weekdays from 7:30 am to 4:30 pm.",
 customerCredit:"I can explain customer payments, refunds, credits and balances by phone and email.",
 outlookExcel:"I use Outlook and Excel for work.",
 billingDay:"I can work weekdays from 8 am to 5 pm.",
 scanner:"I’ve used an RF scanner for at least six months.",
 machinery:"I’m willing to train on powered warehouse equipment.",
 earlyDay:"I can work weekdays from 6 am to 2:30 pm.",
 lateDay:"I can work weekdays from 3 pm to 11:30 pm.",
 schedulingTools:"I can manage appointments and update customer records using scheduling and CRM software.",
 service:"I can handle customer calls and keep several requests organized at once.",
 products:"I’ve managed inventory and product codes for at least two years.",
 industrial:"I can work at heights of 20–30 feet, in heat, cold and noise, with accommodations if needed.",
 handheld:"I’m comfortable using Office, Outlook and handheld scanners.",
 hs:"I have a high school diploma or equivalent.",
 reception:"I’ve managed appointments and improved an office routine.",
 patient:"I’ve helped patients with check-in, scheduling or payments.",
 part:"Part-time work suits me.",
 weekend:"I can work weekends, including Saturdays 8 am–9 pm and Sundays 8 am–5 pm.",
 ehr:"I use Microsoft Office and electronic medical records.",
 hipaa:"I know how to protect patient information under HIPAA.",
 light:"I can handle the listed duties, including moving up to 25 lb, with accommodations if needed.",
 admin:"I’ve handled office records, scheduling and competing deadlines.",
 morning:"I can work Monday–Friday, 7:30 am–4 pm.",
 oracle:"I’ve used Oracle at work.",
 excel:"I build Excel reports with pivot tables, VLOOKUP, XLOOKUP, SUMIFS and IF.",
 factory:"I can work on a factory floor without climate control and move 50 lb with accommodations if needed.",
 payroll:"I’ve checked time sheets, staffing schedules and payroll entries.",
 teams:"I use Excel, Outlook, Teams and data entry systems.",
 calls:"I resolve customer issues by phone and in writing.",
 records:"I can handle billing calculations, payments and account records.",
 office:"I use Excel, Word, PowerPoint and Outlook.",
 margin:"I can calculate gross profit and handle customer orders.",
 license:"I hold a valid Georgia driver’s license.",
 cpr:"I have current CPR certification.",
 digital:"I’ve handled customer requests on a computer, including email and chat.",
 auto:"I can work at a dealership 8 am–6 pm and alternate Saturdays, including vehicle handoffs.",
 cash:"I’ve counted, sorted and balanced cash accurately.",
 vault:"I’m open to vault work, split shifts and the listed physical test.",
 orders:"I can read pick lists, scan stock and check item counts.",
 heavy:"I can move 50 lb regularly and 100 lb occasionally, with accommodations if needed.",
 mid:"I can work the mid shift in a warehouse without climate control.",
 shifts:"I can cover different shifts, holidays and overtime.",
 second:"I can work the noon–8:30 pm shift and learn equipment procedures.",
 lift:"I can stand for extended periods and move 50 lb with accommodations if needed.",
 inventory:"I use inventory management software.",
 driver:"I have a valid driver’s license and a good driving record.",
 outside:"I can work outdoors and carry 75 lb with accommodations if needed.",
 sell:"I’ve helped customers choose products and suggested additional purchases.",
 flexible:"I can work evenings, weekends and holidays.",
 airport:"I can work any airport shift, stand and lift 40–60 lb with accommodations if needed.",
 extra:"I can take extra shifts during peak sales periods.",
 guests:"I’ve checked hotel guests in, managed reservations and taken payments.",
 both:"I can work both 7 am–3 pm and 3 pm–11 pm, including weekends and holidays.",
 desk:"I can assist guests in English and handle front desk duties including standing, bending and lifting with accommodations if needed.",
 invoices:"I’ve matched invoices to orders, coded expenses and reconciled vendor statements.",
 payments:"I’ve processed checks, wires and ACH batches using three-way matching.",
 quickbooks:"I use QuickBooks.",
 contract:"I’m open to contract work.",
 degree:"I have a bachelor’s degree.",
 ledger:"I use Excel and accounting software for general ledger entries and financial reporting.",
 erp:"I use Oracle, apply GAAP and maintain vendor records.",
 temp:"I can take a temporary-to-hire job, Monday–Friday, 8 am–5 pm.",
 accounting:"I have a bachelor’s degree in accounting.",
 finance:"I’ve worked with enterprise accounting and expense systems.",
 short:"A 30–45 day assignment with four days on site each week works for me.",
 support:"I’ve handled escalated Windows support tickets and taken on more responsibility.",
 endpoints:"I support Microsoft 365, Teams, Exchange, SharePoint, Entra ID and managed devices.",
 network:"I troubleshoot VPNs, Wi-Fi, switches, DNS and DHCP at Tier 2.",
 incident:"I’ve diagnosed firewall and access point problems with network logs, Wireshark and Intune.",
 client:"I can join an on-call rotation and meet the client assignment conditions in the posting.",
 remote:"I’ve supported remote workers with MFA, permissions, OneDrive and network connectivity.",
 rack:"I’ve installed network equipment, servers and backup power supplies.",
 server:"I use Windows Server, IIS, SQL Server, LDAP, WINS, NetBIOS, ServiceNow and ITIL.",
 onsite:"I’ve done on-site and remote support and can travel, walk between sites and lift 25 lb with accommodations if needed."
}
const byURL=new Map(reviewed.map(row=>[row.url,row]))
export function checkPosting(job,entry=byURL.get(job.url)){
 if(!entry||entry.url!==job.url||entry.title!==job.title||entry.company!==job.company||
    job.availability?.status!=="open"||job.outside||!job.screen?.advertised||!job.listed||
    job.rateNote||job.estimated||!job.payEvidence||!(job.pay?.[0]>0)||!["year","hour"].includes(job.pay[2]))return
 const text=String(job.employerText||"").toLowerCase().replace(/[^a-z0-9]/g,"")
 if(!text||createHash("sha256").update(text).digest("hex")!==entry.sha256)return
 if(!entry.checks.length||!entry.checks.every(key=>Object.hasOwn(prompts,key)))return
 return {years:entry.years,checks:entry.checks.map(key=>({key,label:prompts[key]})),note:entry.note}
}

// Require a schedule for this position. Benefits for full-time staff,
// branch opening hours and the training schedule are not evidence of a shift.
export function workweek(job){
 const text=(job.employerText||"").replace(/&(?:ndash|mdash|#8211|#8212);/gi,"–").replace(/\s+/g," ")
 // Remove only explicit exclusions. A separate weekend requirement still conflicts.
 const schedule=text.replace(/\bno (?:nights, )?weekends?(?:,? or holiday shifts)?(?=[.,;]|$| benefits\b| required\b)/gi," ")
 const shift=schedule.replace(/temporary assignments outside the normal work location/gi,"other worksites").replace(/performance measurement guidelines of the contract\b/gi,"performance guidelines")
 const terms=[job.title,job.kind,job.availability?.commitment,shift].join(" ")
 if(job.availability?.status!=="open"||!text)return "unknown"
 if(job.availability?.partTime||/\b(?:sat(?:urday)?s?|sun(?:day)?s?|weekends?|on[- ]call|part[- ]time|temporary|seasonal(?! conditions)|contract(?:or|ed)?|(?:6|six)[- ]day (?:period|workweek)|per diem|prn|rotating shifts?)\b/i.test(terms))return "conflict"
 const days=/\bmon(?:day)?\s*(?:[-–—]|to|through|thru)\s*fri(?:day)?\b/i
 const full=job.availability.fullTime===true||/\bscheduled weekly hours\s*:?\s*40\b/i.test(text)||/\b(?:employment type|job type|position type)\s*:?\s*(?:regular[- ])?full[- ]time\b/i.test(text)||/\bfull[- ]time\b/i.test(job.title)||
    /\bfull[- ]time (?:role|schedule|position|shift|job)\b/i.test(text)
 if(!full)return "unknown"
 if(/\bflexible schedules within (?:our )?core working hours of M-F \d{1,2}:\d{2}am-\d{1,2}pm\b/i.test(text))return "confirmed"
 const occurrence=text.match(days)
 if(!occurrence)return "unknown"
 const near=text.slice(Math.max(0,occurrence.index-100),occurrence.index+105)
 if(/training|business hours|office hours|open from|hours of operation|orientation|availability|as needed/i.test(near)||
   !/(?:\bshift\b|\bschedule\b|\d\s*(?:[ap]\.?m\.?))/i.test(near))return "unknown"
 return "confirmed"
}
