I'll verify live RSS and Atom feeds for all 18 fields by fetching each XML URL and checking that items are dated within the last 30 days. Starting with known trade-press and regulator feeds.

Feeder listings are not enough. I am fetching the XML URLs directly and checking item dates against the last 30 days.

Several feeds already return live XML with December 2026 items. Next I’ll check the rest of the trade, association, and regulator URLs the same way.

I'll keep verifying feed XML directly. Five fields still have no confirmed feed, and several others are short of six, so the next pass is those gaps.

Those Dive feeds are live. Next I’ll fetch the empty fields: product, sales, operations, legal, and government.

I still need live XML for the thinner job fields. I'll fetch candidate feed URLs directly and only keep the ones that return recent items.

Several feeds came back as live XML. The rest were bot walls, HTML pages, or dead URLs, so I’m fetching the next set of trade-press candidates.

I am filling the remaining short fields and re-checking feeds whose exact XML addresses were not fully recorded. Only feeds that return recent XML will go in the table.

Feeds below were fetched as XML (RSS or Atom) on 10 December 2026. The newest item in each one is on or after 10 November 2026. The volume is a rough read of the items in that fetch, not a full 30-day count. Several Industry Dive, Digiday, AdExchanger, Data Center Dynamics, Solar Power World, Smashing Magazine, and Harvard Business Review items are sponsored. The date below is an editorial item when the newest timestamp was an ad.

Fields that do not have six verified feeds are short on purpose. Unfetched or failed URLs are under “Could not verify.”

## 1. AI and machine learning work

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| MIT Technology Review, AI | https://www.technologyreview.com/topic/artificial-intelligence/feed | Wed, 09 Dec 2026 14:54:05 +0000 | Several items 7–9 Dec | Topic feed from the magazine’s own RSS | trade press |
| MIT News, Artificial intelligence | https://news.mit.edu/rss/topic/artificial-intelligence2 | Thu, 10 Dec 2026 00:00:00 -0500 | A few a week in the window | University research newsroom | research |
| IEEE Spectrum, AI | https://spectrum.ieee.org/feeds/topic/artificial-intelligence.rss | Wed, 09 Dec 2026 16:33:29 +0000 | Several in the first days of Dec | IEEE association magazine | association |
| arXiv cs.LG | https://export.arxiv.org/rss/cs.LG | Thu, 10 Dec 2026 00:00:00 -0500 | Very high on weekdays; feed skips Sat–Sun | Preprint server | research |
| BAIR Blog | https://bair.berkeley.edu/blog/feed.xml | Sat, 05 Dec 2026 01:00:00 -0800 | Low, well under weekly | Berkeley AI Research lab | research |
| NIST News | https://www.nist.gov/news-events/news/rss.xml | Wed, 09 Dec 2026 12:00:00 +0000 | Several a week; not all items are AI | Federal standards agency | regulator |

**Signal:** agentic systems, foundation models, model evaluation, training data, inference costs, open weights, risk framework, ai regulation, benchmark results, alignment research

**Noise:** artificial intelligence, machine learning, chatgpt, neural networks, deep learning

## 2. Software and AI engineering

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| InfoQ | https://feed.infoq.com/news/ | Thu, 10 Dec 2026 13:25:00 GMT | At least 15 items 7–10 Dec | Software-engineering news desk | trade press |
| The New Stack | https://thenewstack.io/feed/ | Thu, 10 Dec 2026 16:00:00 +0000 (editorial; a sponsored item is later the same hour) | Several a day | Channel is a software-infrastructure news site | trade press |
| Stack Overflow Blog | https://stackoverflow.blog/feed/ | Thu, 10 Dec 2026 18:00:00 GMT | Several a week, not a daily desk | Developer publisher | trade press |
| Ars Technica | https://feeds.arstechnica.com/arstechnica/index | Thu, 10 Dec 2026 16:19:39 +0000 | Many a day across all technology | “Serving the Technologist since 1998”; the feed is general tech, not a software-only desk | trade press |
| DevOps.com | https://devops.com/feed/ | Thu, 10 Dec 2026 13:33:01 +0000 | At least daily; much of the head is labeled Contributed Content | Channel title “devops.com”, description “Where the world meets DevOps” | trade press |
| The Decoder | https://the-decoder.com/feed/ | Thu, 10 Dec 2026 12:46:43 +0000 | Several a day in the fetched window | Independent AI-engineering news site | trade press |

**Signal:** coding agents, local ai, pull requests, staged rollout, llm outage, platform engineering, ci pipeline, software supply, developer productivity, agentic coding

**Noise:** javascript tutorial, learn python, best laptop, app review, open source

## 3. Product and project management

Three verified. Three short.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| TLDR Product | https://tldr.tech/api/rss/product | Tue, 08 Dec 2026 | About 2 | Product-management digest | trade press |
| Lenny’s Newsletter | https://www.lennysnewsletter.com/feed | Wed, 09 Dec 2026 13:02:44 GMT | About 1–2 | Practitioner newsletter; lastBuildDate Thu, 10 Dec 2026 | trade press |
| Product Talk | https://www.producttalk.org/feed/ | Tue, 08 Dec 2026 14:00:00 GMT | About 1 | Channel title “Product Talk”, description “Make better product decisions.” | trade press |

Silicon Valley Product Group’s article feed is live XML, but the newest item is Fri, 06 Nov 2026, outside 30 days: https://www.svpg.com/articles/feed/

**Signal:** product operating, continuous discovery, product roadmap, outcome metrics, discovery interviews, feature factory, product strategy, stakeholder roadmap, experiment design, product coaching

**Noise:** project manager, agile certification, scrum master, product owner, gantt chart

## 4. Marketing

Five verified. One short.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Marketing Dive | https://www.marketingdive.com/feeds/news/ | Thu, 10 Dec 2026 10:41:00 -0500 | Several per weekday | Industry Dive marketing desk | trade press |
| Digiday | https://digiday.com/feed/ | Thu, 10 Dec 2026 05:01:00 +0000 (editorial cluster; a later item that day is sponsored) | Several a day | Digital-media trade title | trade press |
| AdExchanger | https://www.adexchanger.com/feed/ | Thu, 10 Dec 2026 14:00:16 +0000 | Several a day; some Content Studio items are sponsored | “News and Views on Data-Driven Digital Advertising and Marketing.” | trade press |
| MarTech | https://martech.org/feed/ | Thu, 10 Dec 2026 15:24:57 +0000 | Several the same day; feed was truncated | “Marketing Technology News and Community for MarTech Professionals.” | trade press |
| Search Engine Journal | https://www.searchenginejournal.com/feed/ | Thu, 10 Dec 2026 16:00:20 +0000 | Multiple a day; one 10 Dec item is tagged Sponsored Posts | “The AI Search & SEO News That Matters.” | trade press |

**Signal:** retail media, zero-click search, generative engine, core update, commerce media, creator marketing, martech stack, bot traffic, search console, brand safety

**Noise:** social media, content marketing, email marketing, brand awareness, digital marketing

## 5. Sales and revenue operations

Three verified. Three short. Quota and commission coverage is thin. Payments Dive is the closest trade desk. HubSpot is a vendor blog.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Payments Dive | https://www.paymentsdive.com/feeds/news/ | Thu, 10 Dec 2026 09:45:26 -0500 | About daily | Industry Dive payments desk; recent items include card fees and agent payments | trade press |
| SaaStr | https://www.saastr.com/feed/ | Thu, 10 Dec 2026 15:00:20 +0000 | At least two items that day; the next item in the fetch is 17 Feb 2024, so recent volume looks low | Channel “SaaStrAI”, “B2B + AI Community, Events, Leads”; items cover pipeline, ARR, and sales cost | trade press |
| HubSpot Sales Blog | https://blog.hubspot.com/sales/rss.xml | Thu, 10 Dec 2026 14:00:04 GMT | Channel date is that day; weekly rate beyond “updated today” is not found in the truncated file | HubSpot’s own sales blog | vendor blog |

**Signal:** sales quota, pipeline coverage, commission plan, revenue operations, sales enablement, quote to cash, discount approval, win rate, sales hiring, forecast accuracy

**Noise:** sales tips, cold calling, closing deals, crm software, sales motivation

## 6. Customer support and customer success

Two verified. Four short. No native HDI or ICMI XML URL was found.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| CX Dive | https://www.customerexperiencedive.com/feeds/news/ | Wed, 09 Dec 2026 15:36:00 -0500 | About daily | Industry Dive customer-experience desk | trade press |
| CMSWire | https://feeds.feedburner.com/CMSWire | Thu, 10 Dec 2026 10:00:00 -0500 | About 1–2 editorial items per weekday; several items are tagged sponcon | “CMSWire.com - All News”; newest editorial item is average handle time | trade press |

The page https://www.cmswire.com/rss/ is HTML. The Feedburner URL above is the one that returned XML. The file names a self link of https://www.cmswire.com/fb-index.rss, which was not fetched separately.

**Signal:** average handle, contact center, customer success, voice of customer, agent handoff, first response, ticket deflection, support staffing, churn risk, quality monitoring

**Noise:** customer service, help desk, live chat, net promoter, call center

## 7. Business operations and administrative work

Three verified. Three short.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Facilities Dive | https://www.facilitiesdive.com/feeds/news/ | Thu, 10 Dec 2026 09:45:34 -0500 | About daily | Workplace-operations trade desk | trade press |
| MIT Sloan Management Review | https://sloanreview.mit.edu/feed/ | Tue, 24 Nov 2026 12:00:48 +0000 | About one article every week or two | Management research journal | research |
| Harvard Business Review | https://feeds.feedburner.com/harvardbusiness | 2026-12-10T13:15:57Z | Several per weekday; a 8 Dec Deloitte item is sponsored | Atom feed titled “HBR CMS” | research |

**Signal:** operating model, back office, process automation, shared services, administrative work, workplace policy, middle management, cost reduction, hybrid work, business process

**Noise:** small business, productivity tips, time management, office supplies, leadership quotes

## 8. Supply chain, logistics and procurement

Four verified. Two short. Procurement-association coverage was not found as a live feed.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Supply Chain Dive | https://www.supplychaindive.com/feeds/news/ | Thu, 10 Dec 2026 10:29:00 -0500 | About daily | Industry Dive supply-chain desk | trade press |
| FreightWaves | https://www.freightwaves.com/feed | Thu, 10 Dec 2026 16:15:16 +0000 | Several a day | Freight-market news site | trade press |
| Trucking Dive | https://www.truckingdive.com/feeds/news/ | Thu, 10 Dec 2026 10:13:00 -0500 | About daily | Industry Dive trucking desk | trade press |
| DC Velocity | https://www.dcvelocity.com/feeds/feed.rss | Wed, 09 Dec 2026 21:18:58 +0000 | A few a day in the fetched window | Channel title “DC Velocity” | trade press |

**Signal:** freight rates, port congestion, broker transparency, cargo theft, warehouse automation, extended producer, carrier capacity, procurement policy, last mile, inventory levels

**Noise:** supply chain, logistics news, shipping container, truck driver, global trade

## 9. Accounting and finance operations

Three verified. Three short. FASB and IFRS feeds were not fetched.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| CFO Dive | https://www.cfodive.com/feeds/news/ | Wed, 09 Dec 2026 16:00:18 -0500 | About daily | Finance-executive trade desk | trade press |
| Accounting Today | https://www.accountingtoday.com/feed?rss=true | Thu, 10 Dec 2026 15:28:31 GMT | Several a day | Accounting trade paper | trade press |
| Journal of Accountancy | https://www.journalofaccountancy.com/feed/ | Wed, 09 Dec 2026 19:21:30 +0000 | About one to several items on most weekdays | AICPA publication | association |

**Signal:** client advisory, audit quality, tax credit, financial close, accounting standards, cpa exam, revenue recognition, payroll tax, expense management, ai bookkeeping

**Noise:** personal finance, tax tips, small business, quickbooks tutorial, investing advice

## 10. HR and recruiting

Three verified. Three short. SHRM has no native RSS that was found.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| HR Dive | https://www.hrdive.com/feeds/news/ | Wed, 09 Dec 2026 14:02:00 -0500 | About daily | Industry Dive HR desk | trade press |
| HRMorning | https://www.hrmorning.com/feed/ | Thu, 10 Dec 2026 10:06:00 +0000 | Several a week | Channel title “HRMorning”; wage, payroll, and hiring items | trade press |
| HR Brew | https://www.hr-brew.com/feed | Thu, 10 Dec 2026 15:42:13 +0000 | About 1–2 per weekday | “HR Brew” newsroom; description covers recruiting, retention, and HR tech | trade press |

The HR Brew file also names https://www.hr-brew.com/feed.xml as its self link. That exact URL was not fetched. The URL in the table is the one that returned XML.

**Signal:** automatic enrollment, minimum wage, pay transparency, independent contractor, employee handbook, skills based, return to office, layoff notice, hiring freeze, exempt status

**Noise:** human resources, company culture, employee engagement, talent management, workplace wellness

## 11. Legal, compliance, risk, insurance and fraud

Five verified. One short. Compliance Week, Law.com, and NAIC were not fetched.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Insurance Journal | https://www.insurancejournal.com/rss/news/ | Thu, 10 Dec 2026 16:09:33 +0000 | Several a day | Insurance trade paper | trade press |
| FTC press releases | https://www.ftc.gov/feeds/press-release.xml | Wed, 09 Dec 2026 07:00:00 -0500 | Several a week | Federal Trade Commission | regulator |
| SEC press releases | https://www.sec.gov/news/pressreleases.rss | Thu, 10 Dec 2026 09:57:00 -0500 | Several a week | Securities and Exchange Commission | regulator |
| Above the Law | https://abovethelaw.com/feed/ | Thu, 10 Dec 2026 16:09:02 +0000 | Multiple a day | “News, Insights, and Opinions on Law Firms, Lawyers…”; skews toward firm pay | trade press |
| ABA Journal Daily News | https://www.abajournal.com/news/rss | 2026-12-10T16:12:00+00:00 (`dc:date`) | Several per weekday 4–10 Dec | American Bar Association journal. The channel `lastBuildDate` is still July 2020; the item dates are current | association |

**Signal:** billable hour, associate bonus, off channel, beneficial ownership, deceptive pricing, fiduciary duty, professional conduct, aml compliance, insurance fraud, sanctions screening

**Noise:** law school, supreme court, personal injury, criminal justice, celebrity lawsuit

## 12. Healthcare administration, revenue cycle, medical coding and clinical research

Four verified. Two short. Coding is covered by AAPC. Revenue-cycle trade press was not verified.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Healthcare Dive | https://www.healthcaredive.com/feeds/news/ | Wed, 09 Dec 2026 14:18:06 -0500 | About daily | Health-system trade desk | trade press |
| BioPharma Dive | https://www.biopharmadive.com/feeds/news/ | Thu, 10 Dec 2026 11:04:00 -0500 | About daily | Skews to biotech deals and trials | trade press |
| Fierce Healthcare | https://www.fiercehealthcare.com/rss/xml | Dec 10, 2026 7:45am | Several a day 7–10 Dec | Dates are not RFC 822, but they are explicit. Newest item is agentic AI for administrative work | trade press |
| AAPC Knowledge Center | https://www.aapc.com/blog/feed/ | Wed, 09 Dec 2026 18:57:47 +0000 | About 1–2 | “Medical coding news, guidelines, and information…” | association |

**Signal:** prior authorization, revenue cycle, medical coding, clinical trials, denial management, surprise billing, ehr modernization, coding update, claims denial, clinical documentation

**Noise:** health insurance, hospital news, patient care, medical research, wellness program

## 13. Education, instructional design and career coaching

Four verified. Two short. Instructional-design and career-coaching desks were not found as live feeds.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Higher Ed Dive | https://www.highereddive.com/feeds/news/ | Thu, 10 Dec 2026 05:00:00 -0500 | About daily | Higher-education trade desk | trade press |
| EdSurge | https://www.edsurge.com/articles_rss | Thu, 10 Dec 2026 00:00:00 GMT | Several a week | Education-technology newsroom | trade press |
| K-12 Dive | https://www.k12dive.com/feeds/news/ | Thu, 10 Dec 2026 05:00:00 -0500 | About daily | K-12 trade desk | trade press |
| Inside Higher Ed | https://www.insidehighered.com/rss.xml | Thu, 10 Dec 2026 08:00:00 +0000 | Many items the same morning | Higher-ed trade paper; channel date “Thu, 10 Dec 26” | trade press |

**Signal:** early career, teacher shortage, instructional design, learning management, faculty hiring, student retention, career coaching, science of reading, adjunct pay, enrollment decline

**Noise:** online learning, higher education, student loans, college admissions, education reform

## 14. Government, nonprofit and grants

Six verified. Grants and philanthropy are the thin slice. Federal Register is very high volume.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Government Executive | https://www.govexec.com/rss/all/ | Wed, 09 Dec 2026 18:20:03 -0500 | Several a day | Federal-workforce trade paper | trade press |
| Federal Register, all documents | https://www.federalregister.gov/api/v1/documents.rss | Thu, 10 Dec 2026 05:00:00 GMT | Very high | Official rulemaking feed | regulator |
| Nonprofit Quarterly | https://nonprofitquarterly.org/feed/ | Thu, 10 Dec 2026 10:58:15 +0000 | Several a week | Nonprofit management magazine | trade press |
| Smart Cities Dive | https://www.smartcitiesdive.com/feeds/news/ | Thu, 10 Dec 2026 10:55:00 -0500 | About daily | Local-government and infrastructure desk | trade press |
| FedScoop | https://fedscoop.com/feed/ | Wed, 09 Dec 2026 22:31:22 +0000 | Several government-IT items that day | Federal technology trade site | trade press |
| Nextgov/FCW | https://www.nextgov.com/rss/all/ | Thu, 10 Dec 2026 11:10:00 -0500 | Multiple items 9–10 Dec | “Federal technology and cybersecurity news and best practices.” | trade press |

**Signal:** grant compliance, federal hiring, sole source, acquisition workforce, nonprofit finance, hatch act, program integrity, cooperative agreement, civil service, oversight report

**Noise:** government news, public policy, nonprofit sector, federal budget, white house

## 15. IT support, data analysis, QA and cybersecurity

Six verified. Help desk, QA, and data-analysis coverage is thin. The feeds are mostly cybersecurity and CIO work.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Cybersecurity Dive | https://www.cybersecuritydive.com/feeds/news/ | Wed, 09 Dec 2026 18:01:30 -0500 | Several per weekday; two 7 Dec items are sponsored | “Cybersecurity News” | trade press |
| CIO Dive | https://www.ciodive.com/feeds/news/ | Wed, 09 Dec 2026 16:00:28 -0500 | Several per weekday | “News, voices and jobs for CIOs.” | trade press |
| CISA, all advisories | https://www.cisa.gov/cybersecurity-advisories/all.xml | Thu, 10 Dec 26 12:00:00 +0000 | Multiple the same day | “All CISA Advisories”; two-digit year is 2026 | regulator |
| Krebs on Security | https://krebsonsecurity.com/feed/ | Wed, 09 Dec 2026 00:42:14 +0000 | About 1 | “In-depth security news and investigation” | trade press |
| Dark Reading | https://www.darkreading.com/rss.xml | Thu, 10 Dec 2026 11:20:00 GMT | Several a day | Security trade site. Atom self link in the file is https://www.darkreading.com/feeds/rss.xml, which was not fetched separately | trade press |
| SANS Internet Storm Center | https://isc.sans.edu/rssfeed.xml | Thu, 10 Dec 2026 10:35:11 GMT | About daily | SANS handler diary | association |

**Signal:** patch tuesday, zero day, identity management, help desk, data governance, vulnerability disclosure, security operations, endpoint management, quality assurance, access control

**Noise:** cybersecurity news, data breach, hacker attack, it support, computer virus

## 16. Design, content and video

Three verified. Three short. Video-trade and association design feeds were not verified.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Nielsen Norman Group | https://www.nngroup.com/feed/rss/ | Tue, 08 Dec 2026 06:58:29 +0000 (event); articles Fri, 04 Dec 2026 | A few a week | UX research group | research |
| Smashing Magazine | https://www.smashingmagazine.com/feed/ | Wed, 09 Dec 2026 11:00:00 GMT | A few a week; an 8 Dec design-system piece is sponsored | Front-end and design magazine | trade press |
| Dezeen | https://www.dezeen.com/feed/ | Thu, 10 Dec 2026 16:00:00 +0000 | Many a day; architecture-heavy, thinner on studio hiring and tools | “architecture and design magazine.” | trade press |

**Signal:** design systems, content operations, user research, design tokens, editorial workflow, video production, accessibility audit, brand guidelines, generative design, design hiring

**Noise:** graphic design, interior design, logo design, video editing, creative inspiration

## 17. Skilled trades, manufacturing, maintenance, data centers, HVAC, electrical, solar and construction

Six verified. Electrical does not have its own feed. HVAC is ACHR News.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Manufacturing Dive | https://www.manufacturingdive.com/feeds/news/ | Thu, 10 Dec 2026 10:59:09 -0500 | About daily | Manufacturing trade desk | trade press |
| Construction Dive | https://www.constructiondive.com/feeds/news/ | Thu, 10 Dec 2026 10:00:00 -0500 | About daily | Construction trade desk | trade press |
| Utility Dive | https://www.utilitydive.com/feeds/news/ | Thu, 10 Dec 2026 10:47:45 -0500 | About daily | Grid, solar, storage, and nuclear; not HVAC | trade press |
| Solar Power World | https://www.solarpowerworldonline.com/feed/ | Wed, 09 Dec 2026 20:54:28 +0000 | Several a week; some 1 Dec items are sponsored | Solar-installation trade site | trade press |
| Data Center Dynamics | https://www.datacenterdynamics.com/en/rss/ | Thu, 10 Dec 2026 16:19:54 +0000 | Many the same day; some sponsored | Channel title “DCD” | trade press |
| ACHR News | https://www.achrnews.com/rss/16 | Thu, 10 Dec 2026 11:00:00 -0500 | Multiple items most days | HVACR trade paper. https://www.achrnews.com/rss is an index, not the feed | trade press |

**Signal:** skilled trades, technician hiring, heat pump, permitting reform, data center, refrigerant transition, apprenticeship program, prevailing wage, solar installation, maintenance backlog

**Noise:** construction news, manufacturing industry, renewable energy, home improvement, electric vehicles

## 18. Retail, e-commerce, pricing and hospitality revenue

Six verified. Modern Retail and Food Dive also returned recent XML and are extras, not a seventh slot.

| Publication | Feed URL | Newest item seen | Items per week | Why it is credible | Type |
|---|---|---|---|---|---|
| Retail Dive | https://www.retaildive.com/feeds/news/ | Wed, 09 Dec 2026 12:29:00 -0500 | About daily | Retail trade desk | trade press |
| Restaurant Dive | https://www.restaurantdive.com/feeds/news/ | Thu, 10 Dec 2026 10:52:00 -0500 | About daily | Restaurant trade desk | trade press |
| Grocery Dive | https://www.grocerydive.com/feeds/news/ | Thu, 10 Dec 2026 10:10:00 -0500 | About daily | Grocery trade desk | trade press |
| Hotel Dive | https://www.hoteldive.com/feeds/news/ | Thu, 10 Dec 2026 09:23:17 -0500 | About 1–2 per weekday | “Hotel news for industry leaders. Covering brands, tech, workforce, operations, and more.” | trade press |
| Skift | https://skift.com/feed/ | Thu, 10 Dec 2026 10:55:30 +0000 (editorial; later items that day are partner content) | Several a day | “Travel News, Airline News, Hotel News & Tourism News” | trade press |
| Modern Retail | https://www.modernretail.co/feed/ | Thu, 10 Dec 2026 15:00:00 +0000 | About 1–2 per weekday | “Authority and honesty on the reinvention of retail.” | trade press |

Food Dive, https://www.fooddive.com/feeds/news/, newest Thu, 10 Dec 2026 10:07:00 -0500, is verified and more CPG than store operations.

**Signal:** retail media, price match, dynamic pricing, agentic shopping, store labor, hotel rates, franchise rule, inventory shrink, ecommerce returns, revenue management

**Noise:** online shopping, holiday sales, consumer spending, restaurant review, travel deals

## Could not verify

| URL | Reason |
|---|---|
| https://www.mindtheproduct.com/feed/ | Returned JSON, not RSS or Atom |
| IAPP news | Native RSS not found. A third-party page scrape is not a feed |
| SHRM | Native RSS not found |
| https://www.marketingweek.com/feed/ | “Just a moment…”, not XML |
| https://www.searchengineland.com/feed and https://searchengineland.com/feed | “Just a moment…”, not XML |
| https://hrexecutive.com/feed/ | 404 HTML |
| https://www.benefitnews.com/feed | HTML article list, not RSS or Atom |
| https://www.ecmweb.com/rss.xml | 404 HTML |
| https://queue.acm.org/rss/feeds/queuecontent.xml | Live XML, channel discontinued, no items |
| https://www.cmswire.com/rss/ | HTML about page. The Feedburner URL in section 6 did return XML |
| https://www.abajournal.com/feed | 404 HTML. https://www.abajournal.com/news/rss did return XML and is listed |
| https://www.theregister.com/software/headlines.atom | Cross-host redirect. Destination not fetched |
| http://feeds.infotoday.com/DestinationCRMAllArticles | Fetch failed: error sending request for the HTTPS URL |
| https://www.beckershospitalreview.com/feed | “Please enable JS and disable any ad blocker”, not XML |
| https://www.svpg.com/articles/feed/ | Real RSS. Newest item Fri, 06 Nov 2026, older than 30 days |
| https://contentmarketinginstitute.com/feed/ | HTML article list dated through 10 Dec 2026, not XML |
| https://www.chronicle.com/feed | Sign-in HTML, not XML |
| https://www.edweek.org/feed | Page says RSS feeds are “Coming soon”, not a feed |
| https://gtmnow.com/feed/ | “Just a moment…”, not XML |
| https://revcycleintelligence.com/feed | Fetch failed: unconditional drop overload |
| https://eyeondesign.aiga.org/feed/ | 404 |
| https://benefitspro.com/feed/ | Cross-host redirect from www. Destination not fetched |
| HDI SupportWorld and ICMI | No XML URL found |
| Selling Power | FeedSpot says “Generate RSS”. No native XML URL found |
| FASB, IFRS, DOJ press, Compliance Week, HFMA, ISM, JOC, American Shipper | not found as a fetched XML URL |

## How to read the gaps

Closed at six: fields 1, 2, 14, 15, 17, and 18.

Short: product and project management (3), marketing (5), sales (3), customer support (2), business operations (3), supply chain (4), accounting (3), HR (3), legal (5), healthcare administration (4), education (4), design (3).

The weakest beats for a job-change briefing are sales quota and commission, contact-center associations, medical revenue cycle beyond AAPC, instructional design, and electrical trades.
