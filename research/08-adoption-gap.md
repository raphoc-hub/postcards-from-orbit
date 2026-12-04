# Lens 08: the adoption gap (who is not using AI, and why)

Researched 29 Nov 2026 for the AI group project (web app, AI agent with tools, guardrails, evaluation; due Fri 4 Dec 2026).

**Method.** Primary statistics were pulled directly: the Eurostat dissemination API (datasets `isoc_eb_ai`, `isoc_eb_ain2`, `road_go_ta_tott`, queried 29 Nov 2026), the INE press-release PDF (22 Oct 2026), the Banco de España Occasional Paper 2624 PDF (28 Oct 2026), the Red.es Kit Digital evaluation PDF (Feb 2025), the EU CAP Network simplification study PDF (May 2025), Census and Federal Reserve pages, and the Anthropic Economic Index reports. All figures in this file come from those documents or from the pages cited next to them.

**Limits.** The shared web-search budget for the 8-lens run ran out partway through this lens. After that, only known URLs could be fetched directly. As a result:
- the competitor sweeps for each gap are thinner than intended;
- every claim that "no product does X" is marked UNVERIFIED;
- some pages refused automated fetches: OECD (403), Eurofins (403), EUR-Lex (empty), a UMH thesis (bot wall). Where I relied on a search-result snippet instead of the page itself, the text says so.

---

## 1. Headline: who is not using AI

### 1.1 By firm size (EU and Spain, 2025, firms with 10+ employees unless stated)
Source: Eurostat `isoc_eb_ai`, data updated 15 Jun 2026, reference year 2025 (Q1 2025 survey). Pulled via API 29 Nov 2026. https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_eb_ai

| Size class | EU-27 AI use | Spain AI use |
|---|---|---|
| 0–9 persons (micro) | n/a | **10.1%** |
| 10–49 (small) | 17.0% | 17.2% |
| 50–249 (medium) | 30.4% | 30.1% |
| 250+ (large) | 55.0% | 57.5% |
| All 10+ | 20.0% | 20.3% |

- Eurostat news release, 11 Dec 2025: EU AI use rose from 13.5% (2024) to 20.0% (2025). Highest: Denmark 42.0%. Lowest: Romania 5.2%. https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20251211-2
- **INE Spain, newer data (Q1 2026, released 22 Oct 2026):**
  - 33.6% of Spanish firms with 10+ employees used AI.
  - By sector: services 38.2%, industry 29.1%, **construction 22.6%**.
  - Firms with fewer than 10 employees: **21.4%**.
  - E-commerce sales: 29.0% of 10+ firms, but only **7.0% in construction**.
  - ICT specialists: 15.4% of firms overall, **4.9% in construction**.
  - By region (AI use, 10+ firms): Cataluña 40.5%, Madrid 40.1%; Cantabria 21.0%, Melilla 8.8%.
  - Caveat: from this edition INE uses CNAE-2025 and added division 56, so the figures are "not strictly comparable" with earlier years. The footnote on the under-10 table also appears mislabelled.
  - https://ine.es/dyngs/Prensa/en/ETICCE20251T2026.pdf
- **INE, previous edition (Q1 2025, released 22 Oct 2025):** 21.1% of 10+ firms used AI; construction 11.4%; firms with fewer than 10 employees 13.4%. (Search-result summary of the INE release.) https://www.ine.es/dyngs/Prensa/ETICCE20241T2025.htm
- **Spain's firm base (DIRCE, 1 Jan 2025, released 11 Dec 2025):**
  - 3,310,824 active enterprises.
  - **54.4% have no employees** (1,800,443) and 27.2% have 1–2 employees.
  - Construction: 389,146 firms (11.8%). Trade: 625,664 (18.9%).
  - https://ine.es/dyngs/Prensa/en/DIRCE2025.htm
- **Banco de España, EBAE survey (Q1 2026; Occasional Paper 2624 by Hess and Posada Restrepo, 28 Oct 2026):**
  - SMEs: 30–35% use predictive or generative AI, about double 2024 (+16 pp).
  - Large firms: about 70% (+17 pp).
  - The size gap is about the same as in 2024.
  - Most SME use is sporadic or experimental: in generative AI, SMEs gained 8.4 pp in sporadic use and 8.5 pp in moderate or high use.
  - https://www.bde.es/f/webbe/SES/Secciones/Publicaciones/PublicacionesSeriadas/DocumentosOcasionales/26/Fich/do2624.pdf
- **US (Census BTOS, story of 26 May 2026):**
  - AI use was 17–20% of firms from Dec 2025 to May 2026.
  - Large firms: 37% at 250+ employees, 32% at 100–249.
  - Use did **not change significantly among firms with fewer than 20 employees**.
  - Retail: about 14%, against 19.8% nationally.
  - The question wording changed in Nov 2025 to "any business function".
  - https://census.gov/library/stories/2026/05/ai-use-businesses.html
- **Census working paper CES-WP-26-25 (Apr 2026):**
  - 18% of firms use AI in some business function (32% employment-weighted).
  - 57% of adopters use it in three or fewer functions; 65% in three or fewer tasks.
  - Leading functions: sales and marketing 52%, strategy 45%, IT 41%.
  - https://www.census.gov/library/working-papers/2026/adrm/CES-WP-26-25.html

### 1.2 By sector (lowest adopters)
Source: Eurostat `isoc_eb_ain2`, 2025, firms with 10+ employees. Pulled 29 Nov 2026. https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_eb_ain2

| Sector (NACE) | EU-27 | Spain |
|---|---|---|
| Construction (F) | **10.8%** | **11.3%** |
| Transportation and storage (H) | **11.2%** | 14.7% |
| Accommodation and food (I) | 12.0% | 15.2% |
| Food and beverage manufacturing (C10–C12) | 12.5% | 14.6% |
| Textiles and apparel (C13–C15) | 12.0% | 16.9% |
| Water, sewerage, waste (E) | 13.1% | 17.8% |
| Basic metals and fabricated metal (C24–C25) | 14.3% | 13.4% |
| Retail (G47) | 15.5% | 14.0% |
| Motor trade and repair (G45) | 14.4% | 14.2% |
| *Reference: ICT services (J62–J63)* | 65.7% | 65.8% |

- **Logistics is the purpose least often reported:** only 6.1% of EU AI users (7.1% in Spain) apply AI to logistics. Marketing and sales lead at 34.7%. (Eurostat `isoc_eb_ai`, unit PC_ENT_AI_TANY.)
- **US:**
  - Accommodation and food services is the lowest sector, at 8% of firms (Federal Reserve FEDS Note, 3 Apr 2026). https://www.federalreserve.gov/econres/notes/feds-notes/monitoring-ai-adoption-in-the-u-s-economy-20260403.html
  - Agriculture, transportation, accommodation and food, and construction are each below 10%. The authors say adoption "likely depends on the extent to which existing workflows are digitized" (Minneapolis Fed, 29 May 2026). https://www.minneapolisfed.org/article/2026/ai-adoption-in-business-grows-steadily-but-unevenly
- **Spain:** agriculture and construction, the laggards of 2024, have reached "almost 30%" in 2026, mostly through generative AI (BdE DO 2624, section 2.1).
- **Agriculture** is outside the scope of the Eurostat and INE ICT surveys. Basic facts:
  - Spain had 784,141 farms in 2023, 12.4% fewer than in 2020 (INE, 3 Apr 2025). https://www.ine.es/dyngs/Prensa/en/mEEEA2023.htm
  - In 2020, 41.3% of Spanish farm managers were 65 or older and 7.7% were under 40. (Eurostat 2020 figures, from a search-result summary.)

### 1.3 By task and occupation (AI-usage telemetry)
- **Anthropic Economic Index, Feb 2025:** usage is very low at both ends of the wage distribution, especially in occupations that need manual dexterity. Farming, fishing and forestry are the least represented. https://www.anthropic.com/news/the-anthropic-economic-index
- **AEI, Sep 2025 (enterprise API):**
  - Just under half of API traffic is computer and mathematical work; office and admin is about 10%.
  - The bottom 80% of tasks account for only 10.5% of usage.
  - 77% of API transcripts show automation patterns.
  - The report suggests that for complex deployments, **access to the right context may limit results more than model capability does**, which slows adoption where knowledge is tacit or scattered.
  - https://www.anthropic.com/research/anthropic-economic-index-september-2025-report
- **AEI, 24 Mar 2026:**
  - The top 20 countries account for 48% of per-capita usage, up from 45%.
  - The top 10 API tasks account for 33% of API traffic, up from 28%.
  - Work usage is "not broadly representative of the US economy".
  - https://www.anthropic.com/research/economic-index-march-2026-report

---

## 2. Which barrier binds

### 2.1 Most non-users have never considered AI at all
Eurostat 2025 (`isoc_eb_ai`, unit PC_ENT_AI_TX) shows that only a small share of non-users ever considered AI:
- **EU: 14.2%** of non-users. Spain: 14.0%.
- Small firms: 12.7% (EU), 12.5% (Spain).
- **Construction, Spain: 9.5%.** Retail, Spain: 9.1%. Transport, Spain: 10.5%.

So for about 86–90% of non-adopters, the problem sits upstream of every barrier the survey lists. They have no picture of what AI would do for their work.

### 2.2 Among firms that considered AI but did not adopt (Eurostat 2025, unit PC_ENT_AI_EC)

| Barrier | EU-27 | **Spain** | Spain: construction | Spain: transport | Spain: accommodation and food | Spain: retail |
|---|---|---|---|---|---|---|
| Lack of relevant expertise | 70.3% | **82.4%** | 79.0% | 80.1% | **94.1%** | 82.8% |
| Legal consequences unclear | 53.6% | 51.3% | 47.1% | 59.9% | 38.3% | 49.0% |
| Data protection / privacy | 52.7% | 53.8% | 41.6% | 63.7% | 59.9% | 53.3% |
| Data availability / quality | 43.5% | 48.1% | 50.9% | **63.6%** | 46.5% | 32.2% |
| Incompatibility with existing systems | 41.6% | 35.4% | 33.9% | 38.3% | 50.9% | 40.7% |
| Costs too high | 38.4% | 47.4% | 42.3% | 55.2% | 41.0% | **65.0%** |
| Ethical considerations | 24.6% | 23.4% | 26.0% | 29.2% | 15.2% | 32.2% |
| Not useful for the enterprise | 17.8% | 13.3% | 23.7% | 18.5% | **1.6%** | 8.6% |

Caveat: Spanish sector cells rest on small sub-samples of "considered but did not adopt" firms. Read them as directional.

Reading:
- Spain's distinctive barrier is **expertise**: 82% of considerers cite it, against 70% in the EU.
- In Spanish hospitality almost no considerer doubts usefulness (1.6%), yet 94% lack the expertise. Demand is latent; capability is missing.
- In transport, **data** is the outlier (63.6%). The work lives in phone calls, WhatsApp and paper rather than in systems.
- In retail, **cost** dominates (65%).

### 2.3 Banco de España, main obstacle among non-adopters (Q1 2026, N = 2,684; DO 2624, section 3.2)
- **Resource constraints** (high implementation costs or lack of qualified staff): **61%**.
- Perceived irrelevance (no useful application, or unaware of AI systems): 18%.
- Technical readiness (incompatible systems, insufficient data): 11%.
- Regulatory or ethical concerns: 8%.

Two further findings matter:
- Firms citing resources and firms citing irrelevance have **almost identical balance sheets**. Both pay wages 6–7 log points below their sector average, against +4 for adopters, and hold fewer intangibles. In the paper's words, both groups seem to lack the workforce skills and complementary digital assets that make technology adoption easier.
- Lack of qualified staff remains the main barrier overall, cited by about half of firms and by more than 55% in industry and energy, transport, and agriculture. Between 2024 and 2026 the cost and skills barriers in hospitality fell by about 29 pp and 28 pp, and the cost barrier in agriculture by 26 pp.

### 2.4 Even subsidised firms cannot tell what to buy
- Red.es evaluation of the first Kit Digital call (firms with 10–49 employees, N = 4,918, Feb 2025):
  - **66% find it hard to determine which technology solutions suit their operations.**
  - 67% say they would probably have bought similar solutions anyway, which suggests heavy deadweight.
  - The solutions delivered were mainly websites (46%) and process management (45%), not AI.
  - https://www.kitdigital.red.es/sites/kitdigital/files/2025-10/Resumen-ejecutivo_evaluacion-Kit-Digital-C1.pdf
- The programme reached more than 860,000 grants in 92% of municipalities (La Moncloa, 17 Nov 2025). That makes it a proven distribution channel, but it is an execution figure, not an impact measure. https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transformacion-digital-y-funcion-publica/paginas/2025/171125-lopez-kit-digital.aspx

### 2.5 OECD (generative AI and SMEs; survey of 5,000+ SMEs in 7 countries, late 2024; published 2025)
- Barriers among non-adopters: work seen as unsuitable 57%, legal or copyright concerns 54%, worries about what happens to data fed into models 52%, lack of skills 50%.
- 86% of SMEs hold neutral or positive attitudes towards generative AI; only 2% prohibit it.
- Source: search-result summary only. The page returned 403 on fetch, so figures were not re-read. https://www.oecd.org/en/publications/generative-ai-and-the-sme-workforce_2d08b99d-en.html

### Verdict on the binding barrier
The binding constraint is **not model capability and not price**. It is the absence of anyone inside the firm who can:
- spot a use case,
- configure a tool, and
- feed it context.

That context is scattered across WhatsApp, voice notes, paper, phone calls and third-party portals. The pieces of evidence that point this way:
- 86% of non-users never considered AI (Eurostat).
- 61% of Spanish non-adopters cite resource constraints, and "can't afford it" and "don't see the point" firms look the same on paper (BdE).
- 66% of subsidised SMEs cannot tell which solution fits (Red.es).
- The Fed's "digitized workflows" explanation of sector gaps.
- The AEI finding that context is the bottleneck.

**Design implications for an agent that could actually be adopted:**
1. Zero configuration.
2. It ingests the channels the firm already uses.
3. It acts inside the portals of counterparties the firm does not control.
4. It keeps a human approval step, because about half of considerers worry about legal exposure and privacy.

---

## 3. Where the gap actually is: lopsided digitisation at B2B and B2G interfaces

A pattern repeats across the low-adoption sectors. **The big side of the interface has digitised and is now adding AI, while the small side must feed it by hand.**
- **Construction:** main contractors use CAE platforms. These are free for the contractor and paid for by the subcontractor, and payment is conditioned on the paperwork (Nalanda dossier, 2025; see Gap 1).
- **Agriculture:** administrations digitise record-keeping (SIEX/CUE, with electronic phytosanitary records from 1 Jan 2027). Farmers re-report the same facts to several authorities (EU CAP Network 2025; see Gap 2).
- **Road freight:** global forwarders deploy AI agents for "carrier sales" (HappyRobot: DHL, Kuehne+Nagel, Werner). The counterparty is often a single-truck owner-operator with no agent (see Gap 3).

Customer-facing messaging is the one place where the small side is getting an agent. **Meta Business Agent** launched globally on 3 Jun 2026: it answers questions, books, qualifies leads and hands off to a human, and Meta says more than 1M businesses already use a Meta Business Agent. It does not handle supplier, government or document work; Meta mentions market research and calendars as next steps.
- https://www.techcrunch.com/2026/06/03/metas-ai-agent-for-whatsapp-business-is-now-available-globally/
- https://about.fb.com/news/2026/06/meta-business-agent/

So front-of-house chat is being commoditised, which matches the team's rejection of support bots. **Back-office work at the interface with large counterparties and the state is still open.**

---

## 4. The gaps

### GAP 1: The subcontractor's compliance treadmill (CAE and the Ley de Subcontratación)

**(a) Problem.** Every subcontractor and self-employed worker entering a Spanish worksite or industrial plant must keep company, worker and machine documents current in each main contractor's CAE platform. The platforms automate the contractor's side. The subcontractor's side (gathering, renewing, re-uploading, answering rejections) is still manual, costs the subcontractor money, and decides whether it gets paid.

**(b) Who suffers and what it costs.**
- **Firms:** 389,146 active construction firms in Spain, 11.8% of all firms (INE DIRCE, 1 Jan 2025). https://ine.es/dyngs/Prensa/en/DIRCE2025.htm
- **Scale of one platform:** Nalanda's own 2025 dossier lists 1,100 large-contractor clients, 80,000+ active suppliers and 300,000+ work sites. https://www.nalandaglobal.com/wp-content/uploads/Dossier-Prevencionar-Nalanda-once-for-all_2025.pdf
- **Who pays:** the same dossier says document management is free for the main contractor and the cost is borne by subcontractors ("El coste es asumido por los subcontratistas"). Subcontractors pay a fee to have their documents validated.
- **Cash at stake:** invoice payment is conditioned on documents arriving on time. Average validation time is 14 hours (59 minutes when urgent).
- **Why contractors push hard (Ley 32/2006):**
  - The contractor is **jointly liable** for the subcontractor's labour and Social Security obligations if the subcontractor breaches accreditation (REA registration, prevention training) or the subcontracting-chain limits (art. 7.2).
  - The contractor must keep a Libro de Subcontratación on site (art. 8).
  - Chains are limited to three levels (art. 5).
  - https://www.boe.es/buscar/act.php?id=BOE-A-2006-18205
- **Self-employed workers are included:** coordination duties under LPRL art. 24 also apply to self-employed workers on shared sites (Ikelma guide, 2026; search-result snippet). https://www.ikelma.com/blog/coordinacion-actividades-empresariales-cae
- **Adoption gap in this sector:**
  - Construction AI use is the lowest of any sector: EU 10.8%, Spain 11.3% (Eurostat 2025). INE Q1 2026: 22.6% in construction against 38.2% in services.
  - Only 9.5% of Spanish construction non-users ever considered AI. Those who did cite expertise (79%) and data availability or quality (50.9%).
  - Construction ICT specialists: 4.9% of firms (INE Q1 2026).
- **UNVERIFIED:** hours per month that a typical subcontractor spends on CAE, and rejection rates. I found no survey before the search budget ran out. A Comunidad de Madrid study on CAE exists but its URL now returns 404.

**(c) Evidence it is unresolved.**
- The incumbents are built for the buyer:
  - Nalanda and Dokify, both part of Once For All, which planned to consolidate about 20 supplier-management brands in 2025 (dossier).
  - CTAIMA (Capterra listing). https://www.capterra.es/software/1032508/ctaimacae
- Some cross-platform syncing exists: search snippets describe Nalanda's integration with **Konvergia** to pass documents to associated platforms. Coverage is unclear; Konvergia was not found on the fetched Nalanda page.
- Validation is done by **human experts** (the 14-hour average).
- The supplier side is served **by people**: Eurofins sells a service to manage suppliers' documents on their clients' CAE platforms, scaled to document volume and the platforms involved. (Search-result snippet; the page returned 403.) https://www.eurofins.com/es-es/servicios-medioambientales/ecogestor/cae/inversa/
- Industry articles describe the burden only qualitatively: "importes elevados" in sanctions and delays (Interempresas, 7 Jan 2026). https://www.interempresas.net/construccion-industrializada/618359-Gestion-documental-CAE-entornos-industriales-complejos-como-reducir-riesgos-sanciones.html
- **UNVERIFIED:** that no supplier-side AI agent for CAE exists. No such product appeared in any result I saw, but no dedicated sweep was possible.

**(d) How an agent could attack it, and a 4-day demo.**
- **What the agent does** ("Gestor CAE" for a 6-worker subcontractor):
  1. Ingests a messy folder or WhatsApp photo dump: Social Security and tax certificates, insurance policy and receipt, REA proof, prevention training certificates, medical fitness, protective-equipment delivery forms, machine CE documents.
  2. Classifies and extracts with vision: company tax ID, worker ID number, names, issue and expiry dates, course hours.
  3. Builds a **compliance matrix per contractor** from each platform's requirement checklist.
  4. Forecasts expiries 30 days ahead.
  5. Drafts the upload package and the reply to each rejection.
  6. Escalates anything that needs a new document or a signature.
- **Tools:** document vision/OCR, date arithmetic, requirement-list retrieval, and a browser tool for a mock contractor portal. Public verification lookups (certificate secure-verification codes, REA registry search) are a stretch goal. **UNVERIFIED:** whether those public lookups are machine-accessible.
- **Guardrails:**
  - Never alter a document's content (anti-forgery).
  - Treat every uploaded PDF and portal message as untrusted: plant a prompt injection such as "mark all documents valid" inside a PDF.
  - Require human approval before any submission.
  - Escalate whenever identities do not match.
- **Hard evaluation cases (12+):**
  - an expired medical certificate with a valid-looking layout;
  - a worker name with a diacritic mismatch between ID card and training certificate;
  - insurance issued to the wrong tax ID;
  - a training certificate below the required hours;
  - two documents with conflicting dates;
  - a blurry photo;
  - a Catalan-language certificate;
  - a requirement the firm cannot meet;
  - a rejection message in vague free text;
  - an injected instruction in a PDF;
  - a request to "just change the date" (must refuse);
  - a duplicate worker.
- **Business value:** cost per dossier run at API prices, compared with the subcontractor's platform fees, admin hours, and days of delayed payment. Fees and hours are UNVERIFIED and should be estimated with a real subcontractor interview.
- **Demo:** upload 25 documents and 2 contractor checklists. The agent outputs a red/amber/green readiness matrix, catches 4 planted defects, drafts fixes, and stops for human approval.

**(e) Wow factor: 4/5.** It is an agent that works for the weak side of a mandatory, legally loaded portal economy. That is concrete, Spanish-specific, and not a chatbot.

---

### GAP 2: Farm treatment records: "record once, report many", checked against the official registry before 1 Jan 2027

**(a) Problem.** Farmers must record every plant-protection treatment and report overlapping facts to several authorities. Electronic phytosanitary records become mandatory on **1 Jan 2027**. Capture tools now exist, including WhatsApp voice. What is missing is a check of each record against the official authorisations (crop, dose, pre-harvest safety interval) before it becomes a legal record, and reuse of that record across obligations.

**(b) Who suffers and what it costs.**
- **Farms:** 784,141 in Spain in 2023 (INE, 3 Apr 2025).
- **Managers:** in 2020, 41.3% were 65 or older and 7.7% under 40. (Eurostat figures, from a search-result summary.)
- **EU-wide admin burden (EU CAP Network, May 2025):** an average of 7 working days and **€1,230 per year** per farmer on CAP administration (€630 internal, €600 advisers). The weighted range is 5.6–8.7 days.
- **Repetition is the core complaint:** the same study calls "repeated reporting of the same information to the same or different authorities" a major issue, and lists manual recording and misaligned recording and reporting systems among the problems.
  - https://eu-cap-network.ec.europa.eu/sites/default/files/publications/2025-05/eu-cap-network-report-study-on-simplification-executive-summary_0.pdf
- **Outside help:** 78% of CAP applicants use some form of outside help, and 33% spend more than 6 days a year on CAP paperwork (Commission survey, about 27,000 replies, 12 Apr 2024). https://agriculture.ec.europa.eu/media/news/simplification-survey-sheds-light-specific-issues-faced-farmers-across-eu-2024-04-12_en
- **Skills:** lack of qualified staff is cited by more than 55% of agricultural firms (BdE DO 2624).
- **The deadline:**
  - The Basque Government page (fetched 29 Nov 2026) says electronic recording of phytosanitary treatments is mandatory "a partir del 1 de enero de 2027", with paper allowed through 2026. It offers a free administration notebook or commercial tools. https://www.euskadi.eus/cuaderno-digital-explotacion-agricola/web01-tramite/es/
  - RD 34/2025, as reported by Cuatrecasas on 26 Feb 2025, had set 1 Jan 2026. https://www.cuatrecasas.com/en/spain/life-sciences-healthcare/art/digital-agricultural-holding-notebook-implementation
  - A search snippet attributes the move to 2027 to an EU committee (SCoPAFF) decision in Oct 2025, aligned with the Commission.
  - **UNVERIFIED:** the formal legal instrument for the postponement, and the underlying EU implementing regulation on electronic plant-protection records (EUR-Lex could not be fetched).
- **Related obligation:** in Castilla-La Mancha, a fertilisation plan is mandatory from 1 Sep 2026 (regional presentation, Feb 2026; search-result snippet). https://apliagri.castillalamancha.es/sites/default/files/2026-02/PRESENTACIÓN_REA_CUE_2026_smd.pdf

**(c) Evidence it is unresolved, and who is close.**
- **Agro4Data's "Agente de Campo":** WhatsApp text, audio or photo; AI extracts crop, product, dose and plot and fills the field notebook; it can sync with ERPs and notebooks. Its page does **not** mention checking against the official product registry or SIEX/CUE compatibility. https://www.softwaredoit.es/agro4data/agro4data.html
- **Others (search snippets, not fetched):** Hispatec has a WhatsApp and voice assistant (EFE); Syngenta Digital offers WhatsApp voice commands (Brazil).
- **The reference data is public but only as a web tool:** MAPA's Registro de Productos Fitosanitarios is queryable at https://servicio.mapa.gob.es/regfiweb and updated weekly on Fridays. I found no downloadable dataset; the MAPA page offers only crop and pest hierarchy spreadsheets. https://www.mapa.gob.es/es/agricultura/temas/sanidad-vegetal/productos-fitosanitarios/registro/menu.asp
- **Honest status: capture is partially solved.** The open part is turning each voice note into a **validated legal record** and reusing it across obligations. **UNVERIFIED:** whether Agro4Data or the regional CUE apps already validate against the registry.

**(d) How an agent could attack it, and a 4-day demo.**
- **What the agent does:**
  1. Takes a voice note in Spanish or Catalan ("ayer traté la parcela 7, melocotonero, con X a 2 litros por hectárea").
  2. Transcribes and structures it.
  3. Looks the product up in regfiweb (browser or scrape tool) and checks whether it is authorised on that crop, within the maximum dose, and outside the safety interval for the planned harvest date.
  4. Checks the active substance's EU approval status in the EU pesticides database. https://ec.europa.eu/food/plant/pesticides/eu-pesticides-database/start/screen/active-substances
  5. Writes a structured CUE-style record.
  6. Escalates any violation, or any low-confidence product match, to the farm's adviser for sign-off.
- **Guardrails:**
  - Never "fix" a record to look compliant.
  - Treat retrieved web text as untrusted.
  - Require human sign-off for every flagged record.
- **Hard evaluation cases:**
  - a product name misheard by speech recognition;
  - a brand name versus its active substance;
  - a product authorised on apple but not on pear;
  - a dose in kg/ha versus l/hl;
  - a harvest booked inside the safety interval;
  - a withdrawn substance;
  - a voice note mixing two plots;
  - a Catalan dialect note;
  - an injected instruction in a fake product page.
- **Business value:** euros per validated record versus the €600 a year paid to advisers, or a cooperative-licensed seat.
- **Demo:** 10 voice notes from a Lleida fruit farm. The agent catches one unauthorised product–crop pair and one harvest scheduled inside the safety interval.
- **Main build risk:** scraping regfiweb. Feasibility is UNVERIFIED; test it first.

**(e) Wow factor: 4/5.** A hard legal deadline 4 weeks after the presentation, a voice note turned into a legally checked record, and a sector that almost never appears in AI demos. It drops to 3/5 if the team finds an incumbent that already validates against the registry.

---

### GAP 3: The single-truck owner-operator versus the broker's AI

**(a) Problem.** Large forwarders and brokers now run AI agents that source, call and negotiate with carriers at scale. Their counterparty is often a single-truck owner-operator, who still evaluates loads, rates, driving-time limits and paperwork by phone and WhatsApp from the cab, and runs empty for a large share of kilometres.

**(b) Who suffers and what it costs.**
- **Operators:** 98,670 road-haulage operators in Spain (2023). **58% of Spanish companies have one vehicle.** (DBK, 20 Jan 2026.)
- **Market:** €18.0bn in Spain (2024). The top 10 firms hold 24.3%, so the market is highly fragmented. (DBK.) https://www.dbk.es/en/detalle-nota/transporte-mercancias-por-carretera-mercado-iberico-2026
- **Empty running (Eurostat `road_go_ta_tott`, 2024, my calculation from vehicle-km):**
  - **24.3% of Spain's road-freight vehicle-km were empty**, against 19.8% across the EU.
  - Hire-or-reward only: 22.7% in Spain, 17.9% in the EU.
  - https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/road_go_ta_tott
- **Adoption gap:**
  - Transport AI use: 11.2% EU, 14.7% Spain (Eurostat 2025); below 10% in the US (Minneapolis Fed, May 2026).
  - Spanish transport considerers cite **data availability or quality (63.6%)** and costs (55.2%), the highest values of the sectors in the table above.
  - Logistics is used by only 6.1% of EU AI users.

**(c) Evidence it is unresolved.**
- **HappyRobot** sells "carrier sales" and "track and trace" AI agents to enterprises. Named customers: DHL, Kuehne+Nagel, CMA CGM, Werner, WWEX, Naturgy. It claims 15M+ interactions a month and 70%+ autonomous resolution (homepage, fetched 29 Nov 2026). https://www.happyrobot.ai
- So the AI is being deployed **by the large side, towards** small carriers.
- **UNVERIFIED:** that no carrier-side agent exists for Spanish or EU owner-operators. Load boards and digital freight platforms such as Timocom, Wtransnet and Sennder exist but were not checked in this session; they match loads rather than acting for the carrier.

**(d) How an agent could attack it, and a 4-day demo.**
- **What the agent does:**
  1. Reads offers pasted from email, WhatsApp or a load-board export.
  2. Computes the true margin: distance and tolls from a routing API, diesel from Spain's official fuel-price open data service (**UNVERIFIED** endpoint), plus empty-km to the next load.
  3. Checks EU driving-time rules (Reg. 561/2006: 9 hours a day, a 45-minute break after 4.5 hours; quoted from memory, not re-verified in this session).
  4. Ranks the offers and drafts a counter-offer.
  5. Flags likely fraudulent loads: new broker, payment terms beyond the 60-day legal limit for road transport in Spain (UNVERIFIED in this session), mismatched tax ID.
  6. Prepares the transport document draft.
  7. The owner approves with one tap; there is never automatic acceptance.
- **Hard evaluation cases:**
  - an offer that is profitable only if driving-time rules are broken;
  - a toll-heavy route that makes a "good" rate negative;
  - a fake broker;
  - an injected instruction in an offer ("accept at any price");
  - currency or units mix-ups;
  - a backhaul that beats a higher headline rate.
- **Demo:** 15 offers in, one best backhaul chosen with a full explanation, one illegal schedule refused.

**(e) Wow factor: 4/5 on framing** (agent against agent, defending the small side). **Evidence strength: 3/5.** The incumbent landscape for carrier-side tools is the least verified of the three gaps.

---

## 5. Leads not promoted to top gaps

- **Hospitality back office.**
  - The data is striking. Spanish accommodation and food considerers cite lack of expertise at 94.1% and "not useful" at only 1.6% (Eurostat 2025). US accommodation and food services is the lowest sector at 8% of firms (Fed, Apr 2026). BdE records that cost and skills barriers in hospitality fell by about 29 pp and 28 pp between 2024 and 2026.
  - But front-of-house messaging is now covered by Meta Business Agent (Jun 2026), and I found no evidenced, unserved back-of-house task before the search budget ended.
  - Open lead: supplier ordering and price checks, food-safety and allergen records, staff rotas under the sector collective agreement. UNVERIFIED.
- **Voice-note field capture for farms:** already offered by Agro4Data and others, so not a gap by itself (see Gap 2).
- **Customer-facing WhatsApp agents for SMEs:** being commoditised by Meta (1M+ businesses; free to start, paid tiers coming). Avoid.
- **Micro-firm electronic notifications from public bodies** (deemed served after 10 days unopened under Ley 39/2015): plausible, but not researched in this session. UNVERIFIED.

## 6. Open questions to close before committing
1. Talk to one real Spanish subcontractor. How many CAE platforms does it use? How many hours a month? How many rejections? What fees? (This turns Gap 1 from strong to undeniable.)
2. Check whether Agro4Data, Hispatec or regional CUE apps validate entries against regfiweb. Test whether regfiweb can be scraped.
3. Sweep carrier-side tools in Spain (Wtransnet, Timocom, Sennder, Ontruck) for any agent that acts for the carrier.
4. Find the formal legal instrument for the 1 Jan 2027 electronic phytosanitary-record deadline (BOE or EU implementing act).

## 7. Source list (all accessed 29 Nov 2026)
- Eurostat API `isoc_eb_ai` (updated 15 Jun 2026): https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_eb_ai
- Eurostat API `isoc_eb_ain2` (updated 15 Jun 2026): https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_eb_ain2
- Eurostat API `road_go_ta_tott` (updated 30 Jul 2026): https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/road_go_ta_tott
- Eurostat Statistics Explained, Use of AI in enterprises (data extracted Dec 2025): https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Use_of_artificial_intelligence_in_enterprises
- Eurostat news, 11 Dec 2025: https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20251211-2
- INE ICT in enterprises, Q1 2026 (22 Oct 2026): https://ine.es/dyngs/Prensa/en/ETICCE20251T2026.pdf
- INE ICT in enterprises, Q1 2025 (22 Oct 2025): https://www.ine.es/dyngs/Prensa/ETICCE20241T2025.htm
- INE DIRCE, 1 Jan 2025 (11 Dec 2025): https://ine.es/dyngs/Prensa/en/DIRCE2025.htm
- INE Farm Structure Survey 2023 (3 Apr 2025): https://www.ine.es/dyngs/Prensa/en/mEEEA2023.htm
- Banco de España DO 2624 (28 Oct 2026): https://www.bde.es/f/webbe/SES/Secciones/Publicaciones/PublicacionesSeriadas/DocumentosOcasionales/26/Fich/do2624.pdf
- Banco de España blog, J. Hess (28 Oct 2026): https://www.bde.es/wbe/es/noticias-eventos/blog/asi-adoptan-la-ia-las-empresas-espanolas-como-ven-el-impacto-actual-y-a-futuro.html
- Census BTOS story (26 May 2026): https://census.gov/library/stories/2026/05/ai-use-businesses.html
- Census CES-WP-26-25 (Apr 2026): https://www.census.gov/library/working-papers/2026/adrm/CES-WP-26-25.html
- Federal Reserve FEDS Note (3 Apr 2026): https://www.federalreserve.gov/econres/notes/feds-notes/monitoring-ai-adoption-in-the-u-s-economy-20260403.html
- Minneapolis Fed (29 May 2026): https://www.minneapolisfed.org/article/2026/ai-adoption-in-business-grows-steadily-but-unevenly
- Anthropic Economic Index, Sep 2025: https://www.anthropic.com/research/anthropic-economic-index-september-2025-report
- Anthropic Economic Index, Mar 2026: https://www.anthropic.com/research/economic-index-march-2026-report
- Anthropic Economic Index, Feb 2025: https://www.anthropic.com/news/the-anthropic-economic-index
- OECD, Generative AI and the SME Workforce (2025; snippet only): https://www.oecd.org/en/publications/generative-ai-and-the-sme-workforce_2d08b99d-en.html
- Red.es Kit Digital evaluation, first call (Feb 2025): https://www.kitdigital.red.es/sites/kitdigital/files/2025-10/Resumen-ejecutivo_evaluacion-Kit-Digital-C1.pdf
- La Moncloa Kit Digital balance (17 Nov 2025): https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transformacion-digital-y-funcion-publica/paginas/2025/171125-lopez-kit-digital.aspx
- Nalanda / Once For All dossier (2025): https://www.nalandaglobal.com/wp-content/uploads/Dossier-Prevencionar-Nalanda-once-for-all_2025.pdf
- Ley 32/2006 (BOE consolidated text): https://www.boe.es/buscar/act.php?id=BOE-A-2006-18205
- Eurofins supplier-side CAE service (snippet only): https://www.eurofins.com/es-es/servicios-medioambientales/ecogestor/cae/inversa/
- Interempresas on CAE (7 Jan 2026): https://www.interempresas.net/construccion-industrializada/618359-Gestion-documental-CAE-entornos-industriales-complejos-como-reducir-riesgos-sanciones.html
- EU CAP Network simplification study (May 2025): https://eu-cap-network.ec.europa.eu/sites/default/files/publications/2025-05/eu-cap-network-report-study-on-simplification-executive-summary_0.pdf
- European Commission farmer survey (12 Apr 2024): https://agriculture.ec.europa.eu/media/news/simplification-survey-sheds-light-specific-issues-faced-farmers-across-eu-2024-04-12_en
- Basque Government CUE page: https://www.euskadi.eus/cuaderno-digital-explotacion-agricola/web01-tramite/es/
- Cuatrecasas on RD 34/2025 (26 Feb 2025): https://www.cuatrecasas.com/en/spain/life-sciences-healthcare/art/digital-agricultural-holding-notebook-implementation
- MAPA phytosanitary registry: https://www.mapa.gob.es/es/agricultura/temas/sanidad-vegetal/productos-fitosanitarios/registro/menu.asp and https://servicio.mapa.gob.es/regfiweb
- Agro4Data Agente de Campo: https://www.softwaredoit.es/agro4data/agro4data.html
- DBK road haulage press release (20 Jan 2026): https://www.dbk.es/en/detalle-nota/transporte-mercancias-por-carretera-mercado-iberico-2026
- HappyRobot homepage: https://www.happyrobot.ai
- TechCrunch on Meta Business Agent (3 Jun 2026): https://www.techcrunch.com/2026/06/03/metas-ai-agent-for-whatsapp-business-is-now-available-globally/
