import {expect,test} from 'vitest'
import {CLIENT_PERSISTED_FUNNEL_EVENTS} from '@/lib/funnel-events'
import {build, tools} from '@/lib/application-workbench'
test('three distinct public tools handle missing answers without inventing work',()=>{
 expect(new Set(tools.map(t=>t.slug)).size).toBe(3)
 for(const tool of tools) expect(build(tool.id,[])).toBe('')
 expect(CLIENT_PERSISTED_FUNNEL_EVENTS.has('application_tool_used')).toBe(true)
})
test('make an editable bullet from a task and optional evidence',()=>{
 expect(build('bullet',['Scheduled','patient visits.','in Dentrix',''])).toBe('Scheduled patient visits in Dentrix.')
 expect(build('bullet',['Managed','bookings','for three locations','cut wait times by 10%'])).toBe('Managed bookings for three locations. Cut wait times by 10%.')
 expect(build('bullet',['Saved','   '])).toBe('')
})
test('map the skills evidenced by the tasks selected, highlight gaps without making claims',()=>{
 const text=build('skills',['Office assistant','scheduling','payments'])
 expect(text).toContain('Calendar management')
 expect(text).toContain('Payment processing')
 expect(text).toContain('Check before applying')
 expect(text).not.toContain('I have')
 expect(build('skills',['Office assistant','fake'])).toBe('')
})
test('draft a follow-up from supplied evidence, no blank tokens or invented dates',()=>{
 const text=build('email',['Coordinator','Acme','','I schedule five clinics.','Alex'])
 expect(text).toContain('Coordinator at Acme')
 expect(text).toContain('I schedule five clinics.')
 expect(text).toContain('Dear Hiring Manager,')
 expect(text).toMatch(/Alex$/)
 expect(build('email',['Coordinator'])).toBe('')
})
