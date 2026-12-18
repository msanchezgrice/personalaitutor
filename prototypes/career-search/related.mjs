// Keep extra searches bounded and employer-facing terms independent of private answers.
const families = [
 ["Receptionist","Office Assistant","Scheduling Coordinator","Front Desk Coordinator"],
 ["Medical Receptionist","Patient Services Representative","Office Assistant","Patient Scheduler","Medical Office Assistant","Dental Receptionist","Patient Access Representative"],
 ["Administrative Assistant","Office Coordinator","Office Assistant","Administrative Coordinator","Administrative Support Assistant","Records Clerk"],
 ["Front Desk Coordinator","Receptionist","Administrative Assistant","Hotel Front Desk Agent","Guest Services Agent"],
 ["Customer Service Representative","Customer Support Specialist","Billing Clerk","Customer Service Specialist","Call Center Representative","Customer Success Representative"],
 ["Order Entry Clerk","Customer Service Representative","Office Assistant","Order Processing Specialist"],
 ["Bank Teller","Member Services Representative","Accounts Receivable Clerk","Teller","Credit Union Teller","Personal Banker"],
 ["Shipping and Receiving Clerk","Inventory Clerk","Warehouse Associate","Warehouse Worker","Material Handler","Shipping Clerk"],
 ["Accounts Payable Specialist","Accounting Clerk","Billing Specialist","Accounts Payable Clerk","Bookkeeper","Accounting Assistant"],
 ["Accounts Receivable Specialist","Billing Specialist","Accounting Clerk","Accounts Receivable Clerk"],
 ["IT Support Specialist","Help Desk Technician","Desktop Support Technician","IT Technician","Help Desk Analyst","Service Desk Technician"],
 ["Product Manager","Product Owner","Product Operations Manager"],
 ["Retail Sales Associate","Customer Service Representative","Order Entry Clerk"],
 ["Legal Assistant","Legal Secretary","Administrative Assistant"]
]
export function adjacentTitles(title){
 const q=title.trim().toLowerCase()
 const same=t=>t.toLowerCase()===q
 const group=families.find(g=>same(g[0]))||families.find(g=>g.some(same))
 return group?.filter(t=>!same(t)).slice(0,2)||[]
}
