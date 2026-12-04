# Kill attempt 2: LIVING TITLE repositioned for the EU Deforestation Regulation

Hostile review, 29 Nov 2026. Target: `CONCEPT.md` (the EUDR version: an adversarial agent court that decides, plot by plot, whether a supplier's land use complies with producing-country law on land-use rights, third-party rights and FPIC, sold to EU operators and traders). Four fronts: novelty, the law, money, and 4-day feasibility. The first kill-test (bank-lending version) is `kill-living-title.md`; this one does not repeat it.

**Labels.** [C] confirmed: I opened the primary page or text, or ran the request myself. [P] plausible: from a search-result summary or a secondary page, or my arithmetic on sourced numbers. [U] unverified: an absence I could not prove. [A] assumption, flagged where used.

**Method.** 46 web searches ("standard" mode, English, no personal data). 26 page fetches: 18 succeeded, including 5 PDFs that came back as binary and whose text I extracted locally (the Spanish Official Journal edition of guidance C/2026/3896, FAQ version 5, COM(2026) 191, the EFI Community of Practice legality case studies, and AidEnvironment's 2026 report); 8 failed (EUR-Lex rendered empty three times, Devpost 403, EarthDoc 403, SGS 403, IISD 403, a LiveEO URL 404). About 21 HTTP requests to four public geodata endpoints with a generic User-Agent.

**Language note.** EUR-Lex refused automated access, so the guidance passages below are my English renderings of the Spanish OJ edition (served by the BOE mirror of the Official Journal). Section numbers are the guidance's own.

---

## 0. Verdicts in one table

| Front | Verdict | Why, in one line |
|---|---|---|
| 1. Novelty | **WEAKENED** | Plot-level EUDR legality checking with AI and a human gate already exists: LiveEO TradeAware with CMS lawyers, TraceX's agentic AI layer, SGS with Meridia, and a hackathon "EUDR Copilot" that gives each plot a three-way verdict on tenure and FPIC. What is still unfound is the adversarial court itself (blind witnesses, an advocate for absent rights-holders, an abstaining arbiter). |
| 2. The law | **KILLED as worded; survives if narrowed** | The Commission's guidance (OJ C, 20 Jul 2026) says that where an initial screen shows negligible risk, operators should not be required to collect legal documentation for each plot or individual property titles, and that a title is not required at all where national law does not require one. Depth is required only on higher-risk chains, where each document's reliability, including the likelihood it was forged, must be tested. |
| 3. Money | **WEAKENED; per-plot-for-every-plot pricing KILLED** | Traders and downstream operators no longer do due diligence. About half of importers source from low-risk countries and need no risk assessment. The market prices plot coverage at about €1 per plot per year with unlimited plots, and the Commission's whole-EUDR budget is about €10k a year per standard-risk importer. A payer survives only for the flagged tail. |
| 4. Feasibility in 4 days | **SURVIVES** | The WDPA (UNEP-WCMC) and Brazil's FUNAI Indigenous-lands service answered keyless point queries tonight. LandMark through GFW needs a free API key, but a 546 MB GeoParquet mirror is keyless. WDPA's non-commercial licence matters only for a commercial product. |

**The single most important change** (detail in §6): re-scope from "an AI court for every plot" to **the escalation court for the plots a triage flags**, whose output is the file a competent authority actually asks for: the documented path from initial screening to a reasoned legality conclusion. Sell it per escalated case to verifiers, and as a plug-in to the platforms.

---

## 1. Novelty

### 1.1 Overlap table

Grade: 0 = unrelated, 1 = shares one ingredient, 2 = shares the core mechanism or the business model but not the whole thing, 3 = the same thing.

| # | Thing (date) | What it does | Overlap with LIVING TITLE | Grade | Label |
|---|---|---|---|---|---|
| 1 | **LiveEO TradeAware + CMS** (live; also sold as an SAP partner app) https://www.live-eo.com/eudr ; pricing https://www.live-eo.com/tradeaware-pricing | Legality checks are built in: suppliers upload land titles and permits against legality questions, which the buyer reviews. Enterprise adds legal review by CMS lawyers ("local legal experts in 80+ countries"). LiveEO's own page says navigating foreign land titles is not something AI can do alone. Professional costs €3,990 a year for 5 suppliers, **unlimited plots** and 50 statements; extra suppliers cost €15 a month each | The same buyer and the same task (land-title legality evidence), with human legal review. No adversary, no forensics, no reasoning about Indigenous overlaps described | **2** | [C] |
| 2 | **EUDR Copilot** (Devpost hackathon project, 2026) https://devpost.com/software/eudr-copilot | Gives each plot one of three verdicts: ready to declare, human review, or blocked. Keeps a per-plot legality checklist on tenure, land use, labour and FPIC as dated declarations, each with a SHA-256 fingerprint of the supporting document. Uses a Whisp satellite adapter and a GPT-5.6 advisor; parts were built with Claude Code | The same three-way per-plot triage with a human gate, on the same legality domains. No court, no isolated witnesses, no forensics. **Closer than Snitch**, which the concept names as the closest | **2** | [P] (search summary; the page returned 403) |
| 3 | **TraceX "Agentic AI for EUDR"** (page dated 23 Nov 2026) https://tracextech.com/eudr-compliance-agentic-ai/ | An agentic layer reads supplier emails and every attachment (with OCR), extracts fields including "land legality papers" (per its onboarding pages), checks polygons against the JRC and Hansen datasets, cross-checks certificates against issuing-body registries where APIs exist, and drafts the statement. A compliance manager approves it, then it is filed to TRACES automatically. Priced per supplier: €40–50 (the page does not make clear whether monthly or yearly) plus a €5–7k set-up fee [P] | Agents plus human approval on EUDR legality documents, from a vendor that already sells to importers. No land-rights adjudication, no adversary | **2** | [C] page; [P] price |
| 4 | **SGS selects Meridia** (22–23 Sep 2026) https://www.sgs.com/en/news/2026/09/sgs-selects-meridia-as-technology-partner-for-eudr-verification | SGS's EUDR verification covers legality evidence, with Meridia supplying first-mile geospatial data. SGS's readiness service reviews land-tenure evidence such as ownership, concessions and customary rights. Meridia (formerly Landmapp) has documented smallholder land since 2015 and sells per-farm EUDR risk scores | The incumbent human service for exactly this check, sold through the certification-body channel the concept names as a buyer | **2** | [P] |
| 5 | **Koltiva KoltiTrace** https://www.koltiva.com/latin-america | "Legality Verification": validates plot legality by overlaying official national or global maps of land approved for cultivation. Its farm surveys include land legality | The Registry witness, sold as a product feature | 1–2 | [P] |
| 6 | **osapiens HUB for EUDR** https://osapiens.com/eudr | Legality assessment against the EUDR and local rules, using country and industry indexes, certificates and questionnaires. Methodology built with its legal partner Cattwyk. Human-in-the-loop review for high-risk deforestation cases | Legality scoring and a human gate, without plot-level adjudication | 1–2 | [P] |
| 7 | **Sourcemap** https://www.sourcemap.com/eudr | A "legality scan" of suppliers against all EUDR risk categories. Its webinar material names FPIC and land-use rights | Supplier-level legality screening | 1–2 | [P] |
| 8 | **Snitch** (HackQuest) https://hackquest.io/projects/Snitch | One AI agent challenges exporter claims ("adversarial verification") against Global Forest Watch alerts, GLEIF identifiers and OFAC and EU sanctions lists. A human compliance officer approves; attestations on a testnet revoke themselves when evidence changes. No land rights | The adversarial framing, the human gate and the "living" revocation | 1–2 | [C] |
| 9 | **AidEnvironment Compliance Checker** (2026) https://aidenvironment.org/?p=8405 ; report https://aidenvironment.org/wp-content/uploads/2026/06/EUDR-compliance-report-2026_30-June-2026.pdf | An NGO dashboard linking 228 documented cases (2022–2025, mostly soy and cattle) to EU importers: 936 potential non-compliance events. Land grabbing appears in 16% of cases, overlapping land claims in 11%, land-title irregularities in 6%, threats to Indigenous Peoples and local communities in 6%. It uses FUNAI and protected-area layers | The "absent party" already has advocates: NGOs that can file substantiated concerns (Art. 31) | 1 | [C] |
| 10 | DISS-CO "EUDR Compliance & Legality Module" (b2match listing, Jan 2026) | Says it uses AI "to verify legality". Marketing copy only | One claim | 1 | [P] |
| 11 | GFW Pro https://pro-news.globalforestwatch.org/news-events/how-gfw-pro-supports-eudr-compliance | Free. Uses the WDPA as a context layer; GFW's Data API also hosts LandMark and FUNAI layers | Free overlap data | 1 | [P] |
| 12 | Preferred by Nature Sourcing Hub https://www.preferredbynature.org/due-diligence-knowledge-hub | Free country-level legality risk assessments in 70+ countries, plus a due-diligence toolkit | Country level, not plot level | 1 | [P] |
| 13 | **EFI Legality Due Diligence Navigator** and its country tools (cocoa in Côte d'Ivoire, Ghana and Cameroon; coffee, cocoa and palm in Colombia and Honduras; Peru) https://efi.int/article/legality-due-diligence-navigator | Free maps of the national laws and the recommended verification steps for each | The rulebook the agents would need, already free | 1 | [C] |
| 14 | Commission repositories of relevant legislation and of certification schemes (planned before Dec 2026), COM(2026) 191 | Free and official | The Clerk's rulebook, also free | 1 | [C] |
| 15 | Rainforest Alliance (EUDR services at no extra cost to certified partners); Fairtrade (free deforestation risk analyses for cooperatives; its Sept 2026 note says its standards are not a full legal verification) | Certification channels | Certifiers giving away the adjacent service | 1 | [P] |
| 16 | SAP Green Token (traceability; legality comes through the LiveEO partner app); Oracle (no native module found; integration via TraceX) | ERP channel | Bundling route for incumbents | 1 | [P] |
| 17 | Enveritas, Satelligence | Deforestation and land-cover maps; no tenure product found | — | 0–1 | [P] |
| 18 | Trase | Its maker SEI says it cannot be used as a compliance tool | — | 0 | [P] |
| 19 | Research: ComplianceAgent (arXiv 2610.27347, Canadian and Quebec law); a 2026 Tampere master's thesis on multi-agent EUDR data exchange; a 2026 EAGE conceptual paper on orchestrator-worker LLMs for due-diligence statements (abstract only) | Multi-agent compliance designs | The method has roots; none touches land rights | 1 | [P] |
| 20 | Farmforce | No EUDR legality material found | — | — | [U] |

### 1.2 What survives, and the claims to drop

**Survives** [U, an absence across 46 searches]: nobody was found combining (a) isolated evidence witnesses, (b) an advocate for the supplier against an advocate for absent rights-holders, (c) an arbiter that combines likelihood ratios and can abstain, and (d) document forensics aimed at the guidance's own forgery-likelihood test, applied to EUDR land-rights legality.

**Drop these claims, or they will be shot down:**
- "The existing EUDR tools check deforestation, not who has the right to the land." LiveEO (with CMS), TraceX, Koltiva, osapiens, Sourcemap and SGS with Meridia all sell legality checks, and EUDR Copilot triages tenure and FPIC per plot.
- "The closest is Snitch." EUDR Copilot is closer.
- "No tool adjudicates plot-level land-rights legality." Keep only the narrower claim: no adversarial multi-agent court with an absent-party advocate.

---

## 2. What the law actually requires

### 2.1 The obligations, article by article

| Provision | What it requires | Label |
|---|---|---|
| Art. 3(b) | Products must be produced in accordance with the relevant legislation of the country of production. Being deforestation-free, being legal, and being covered by a statement or simplified declaration are three separate conditions, and each must hold | [C] (guidance §6) |
| Art. 2(40) | "Relevant legislation" means laws on the legal status of the area of production: (a) land-use rights, (b) environment, (c) forest rules, (d) third parties' rights, (e) labour, (f) human rights under international law, (g) FPIC, including as set out in UNDRIP, (h) tax, anti-corruption, trade and customs. Guidance §6(a): only laws on the legal status of the production area count; third parties' rights include tenure and use rights affected by production, and the traditional land-use rights of Indigenous Peoples and local communities | [C] |
| Art. 9(1)(h) | "Adequately conclusive and verifiable" information that the products were produced legally, including any arrangement conferring the right to use the area | [P] wording via secondary sources; [C] via guidance §6(b) |
| Art. 10 | Risk assessment against the Art. 10(2) criteria, which include the presence of Indigenous Peoples, consultation and cooperation in good faith with them, and duly reasoned claims they make. Guidance §4(a): where inputs come from several sources or geolocations, risk is assessed for each source or geolocation | [C] guidance; [P] criteria list |
| Art. 11 | Mitigation, unless the risk is negligible | [C] |
| Art. 13 | Simplified due diligence for low-risk countries: the Art. 9 information is still collected, but Arts 10 and 11 apply only if the operator learns of a risk | [C] (guidance §4(e)) |
| Art. 4a (Regulation (EU) 2025/2650) | Micro and small primary operators, who by definition source from low-risk countries, file a one-off simplified declaration and may give a postal address instead of geolocation | [C] (guidance §4(c)) |
| Art. 5 (Regulation (EU) 2025/2650) | Downstream operators and traders do not exercise due diligence, do not file statements and need not check upstream due diligence. They collect and keep supplier and customer identities. Non-SMEs must register, and must verify that due diligence was exercised when substantiated concerns arise | [C] (guidance §4(d)) |
| Art. 16 | Competent authorities check at least 1%, 3% and 9% of operators sourcing from low-, standard- and high-risk origins | [P] |
| **Art. 25(2), the penalties** | Member States must set fines whose **maximum is at least 4% of total annual Union-wide turnover** (FAQ v5, Q10.2), plus confiscation of products and of revenues, temporary exclusion (up to 12 months) from public procurement and public funding, a temporary ban on placing products on the market, and loss of simplified due diligence. Ireland's draft: up to €10m or 4% of turnover, and up to 3 years' imprisonment [P]. The German cabinet approved a draft bill with criminal offences on 12 Aug 2026 [P] | [C] FAQ |
| Dates and reviews | 30 Dec 2026 for large and medium operators; 30 Jun 2027 for micro and small ones [C]. A 12 Nov 2026 Addleshaw Goddard briefing still counts down to 30 Dec 2026 [P]. COM(2026) 191 (4 May 2026) proposes no further amendments to the basic act [C]. The first general review has moved to 30 Jun 2030 [P] | as marked |

### 2.2 Guidance C/2026/3896 (OJ C, 20 Jul 2026) on legality

Rendered in English from the Spanish edition; paraphrased closely.
- **§6(b), proportionality.** The nature and extent of the information depends on the supply chain, the area and the country. Operators may use a wide range of credible sources that, taken together, support a reasoned conclusion that production was legal. They must be able to explain both the presence of some documents and the absence of others.
- **§6(b), the key passage.** Comprehensive evidence collection should be prioritised where an initial review shows a higher risk of illegality. Where it shows negligible risk, operators **should not be required** to collect comprehensive legal documentation **for each plot of land**, to obtain specific documents such as **individual property titles**, or to compile exhaustive lists of laws.
- **§6(b), titles.** Whether a land title or other documentation of a use arrangement is needed depends on national law. **If national law does not require a title to produce and sell agricultural products, the EUDR does not require one** either. FAQ v5, Q1.10, says the same, and adds that operators must still verify there is no risk of illegality.
- **§6(b), evidence types.** Official documents and permits; contracts, including agreements with Indigenous Peoples or local communities; certification information; court decisions; impact assessments, management plans and audit reports. Optionally: company policies, producer self-declarations, social-responsibility agreements with third-party rights-holders, and **specific reports on property rights, claims and rights conflicts**.
- **§6(b), verification.** All information must be analysed and verified. The operator checks whether the documents are consistent with one another and with other information, what exactly each one proves, which system it rests on, and its reliability and validity, meaning **the likelihood that it was forged or illegally issued**. Operators take reasonable steps to ensure authenticity, scaled to the situation in the country, and weigh corruption risk (for example with Transparency International's index). Where corruption is high, documents may be presumed unreliable and extra checks may be needed: third-party verification, independent audits, or forensic methods for tracking the products. That last item concerns product tracing (origin testing), not document forensics; the document test is the forgery-likelihood check above.
- **§6(a).** The Commission plans a repository of relevant legislation by December 2026.
- **§10.** Certification supports due diligence but does not replace it. Not all schemes cover legality, so operators should check which legality requirements a scheme covers. A register of schemes will be created.

### 2.3 Country benchmarking shrinks demand

- Implementing Regulation (EU) 2025/1093 (22 May 2025) rates 140 countries low risk and 4 high risk (Belarus, North Korea, Myanmar, Russia). The remaining ~50 are standard risk by default [P].
- **Low risk** includes all EU and EEA states, the US, Canada, China, India, **Vietnam**, **Thailand**, Laos, **Ghana**, **Papua New Guinea**, Kenya, Uruguay, Chile, Ukraine and Australia [P: Compliance Gate's list; Ghana corroborated by IISD and CZAPP, Laos by the EEAS].
- **Standard risk** includes Brazil, Indonesia, Malaysia, Côte d'Ivoire, Colombia, Peru, Ecuador, Cameroon, Nigeria, Ethiopia, Uganda, Honduras, Guatemala, Paraguay, Argentina, Tanzania and Mexico [P].
- **Effect on demand.** The Commission's cost model treats **51% of importing operators** as low-risk sourcers [C]. Ghana (a top-three cocoa producer), Vietnam (the second-largest coffee producer, and a major rubber producer), Papua New Guinea (palm oil), Thailand (rubber) and India need no Art. 10–11 assessment unless red flags appear. IISD: half of the 20 most EUDR-exposed countries are rated low risk [P].
- A 2026 benchmarking review was announced; I found no adopted revision [U].
- **The caveat that cuts the other way.** In the 2025 dry runs, authorities said the country classification is based on deforestation, not on legality indicators. They expect audits "in all risky regions", though not on all farmers, and expect checks of plot proximity to protected areas, Indigenous areas and watercourses (Mayer Brown, 5 Jun 2026) [C].

### 2.4 What this does to the concept

1. **The opening premise is wrong as worded.** For standard-risk origins, risk is assessed per plot or source. Proof of land rights for every plot is not required.
2. **"Nobody can, because half the farmers have no title" misreads the law.** A missing title is not illegal where national law allows farming without one. IISD's finding that only 31% of 333 smallholders in 16 countries report clear land documentation describes a data gap, not automatically a breach. The concept's own guardrail ("missing paperwork is not evidence of guilt") **is** the law, so make it the premise.
3. **The real legal hook is narrower, and better.** On higher-risk chains the operator must test each document's reliability, including how likely it is to be forged, weigh corruption, consider reported claims and rights conflicts, and reach a reasoned conclusion. That is the work of the Paper witness, the Registry witness and the Absent-party advocate. The EFI case studies (29 Jun 2026) show the authority's question in practice: how the operator moved from an initial screen to a reasoned conclusion. One example: plots overlapping Native Customary Rights claims in Sabah that were "not formally surveyed or adjudicated", where the supplier holds a lease but has no information on the claims [C].
4. **A design bug in the hard stops.** "Overlap with a recognised Indigenous territory means automatic referral" will flag Indigenous producers' own crops (for example coffee grown inside Colombian *resguardos*). Ivorian law also admits some farms and enclaves inside classified forests (EFI case 1) [C]. A hard stop must ask whether the claimant is the rights-holder or holds the arrangement, not just test the geometry.
5. **Penalty wording.** Not "fines of at least 4%". The maximum fine a Member State sets must be at least 4% of Union-wide turnover (§2.1).
6. **The payer.** Traders are out (Art. 5 as amended).

**Law verdict: KILLED as worded; survives if narrowed to the higher-risk tail.**

---

## 3. Money

### 3.1 Who pays now

- Only operators that place products on the market first (importers, and EU producers) exercise due diligence. After the scope changes there are about **275,000 unique importing operators** (COM(2026) 191) [C].
- **The Commission's cost model** (COM(2026) 191, §5.1) puts recurring costs at €8.1bn a year under the 2023 text and **€2.0bn a year** after simplification. The method multiplies the number of actors by a flat average cost: **€10,000 per company** at the central value (range €1k–15k) for standard- or high-risk sourcing, **half that for low-risk sourcing**, **€500** for micro and small primary operators, and 5% of the initial cost for downstream actors. It then takes 10.7% off for annual statements and 6.8% for horizontal exemptions. The costs cover dedicated staff, system maintenance, data collation and analysis, and in some cases third-party audits and surveys. One-off costs and capital spending are excluded [C].
- **The share spent on legality versus deforestation and geolocation is not published.** The model has no breakdown by component [C, an absence in the method]. An illustration only: about 135,000 standard-risk importers (49% of 275,000) × €10k ≈ €1.35bn of all-in due-diligence cost. If legality were 20–30% of that effort [A], it would be about €0.27–0.40bn a year. Most of that is internal staff time, reliance on certification and free tools, not software anyone buys. The slice an AI could address (deep legality checks on flagged plots only) is a fraction of it.

### 3.2 Competitors' prices

| Offer | Price | Legality included? | Label |
|---|---|---|---|
| LiveEO TradeAware Professional | €3,990 a year: 5 suppliers, unlimited plots, 50 statements; +€15 per supplier per month, up to 20 | Document checks the buyer reviews; the Enterprise plan (price on request) adds CMS legal review | [C] |
| TraceX | €40–50 per supplier (monthly or yearly is unclear on the page) plus a €5–7k set-up fee | AI extraction, then human approval | [P] |
| Rainforest Alliance | No extra cost to certified partners | Supporting information only | [P] |
| Fairtrade | Deforestation risk analyses free for cooperatives | Not a full legal verification, by its own account | [P] |
| GFW Pro; Preferred by Nature Sourcing Hub; EFI country tools; Commission repositories | Free | Context, country-level risk, rulebooks | [P]/[C] |
| SGS with Meridia | Priced to scope; no public figure | Land-tenure evidence, including customary rights | [P] |
| Field benchmarks | One commentary cites about €400 per farmer for translation and verification, and 40–60 hours of documentation per farmer [P, low reliability]. A South Centre analyst puts total compliance at €740–2,000 per smallholder per year [P]. I found no sourced cost of a land-tenure field visit per farm [U] | — | as marked |

### 3.3 The concept's pricing, checked

- In EFI case 1, a German chocolate maker sources through cooperatives from **about 3,000 smallholders** [C]. On LiveEO Professional that is **about €1.3 per plot per year**, legality-document workflow included [C, arithmetic]. A LIVING TITLE dossier for all 3,000 plots at even $5 each comes to $15k a year, more than the Commission's central estimate of €10k for a company's entire EUDR budget. **Pricing every plot is dead.**
- **Pricing per escalated case works.** Suppose a triage flags 3–10% of plots [A]; AidEnvironment's 11% rate of overlapping claims comes from an NGO-selected, Brazil-heavy sample, so treat it as a ceiling. That gives 90–300 cases at €30–60 each, or **€2.7k–18k a year** for such an operator. That is plausible next to field visits, and an AI cost under $2 per dossier (the concept's estimate, unchecked [U]) leaves a margin.

### 3.4 Commercial risks, ranked

1. **Low-risk benchmarking and simplified due diligence** remove risk assessment for about half of importers and for key origins: Ghanaian cocoa, Vietnamese coffee and Papua New Guinean palm oil [C/P].
2. **The guidance endorses triage.** Negligible-risk chains need no deep per-plot documentation, so demand concentrates in the tail [C].
3. **Bundling.** Legality is already a feature in LiveEO (also inside SAP), TraceX, osapiens, Sourcemap and Koltiva. Certifiers own the verifier channel: SGS with Meridia, and Rainforest Alliance for free [C/P].
4. **Liability stays with the operator**, whatever intermediary it uses (FAQ v5, Q1.10) [C]. Buyers want a named law firm or certifier behind a legality conclusion, which is why LiveEO sells CMS review. So the AI court sells better as a certifier's engine than as a standalone verdict.
5. **Data licences.** The WDPA is for non-commercial use only; commercial users go through IBAT [P]. Esri Wayback needs a licence (from the first kill-test) [P]. LandMark is CC BY-SA 4.0 behind a registration form [C].
6. **Timing.** Systems are being bought before 30 Dec 2026, so a newcomer arrives after the procurement cycle [P].
7. **Policy risk is low.** The Commission declined to reopen the text in May 2026 [C], and the general review is due in 2030 [P]. The 2026 benchmarking review could move countries either way [U]. Stakeholders lobbied for a "zero-risk" category (COM(2026) 191, §3.2.3) [C].
8. **Enforcement is light.** Authorities must check only 3% of operators sourcing from standard-risk countries [P], which caps what operators will pay for premium evidence.

**Money verdict: WEAKENED, and per-plot-for-every-plot pricing is KILLED.** Two kinds of payer survive. The first is large importers and traders sourcing from standard-risk origins: cocoa from Côte d'Ivoire, Cameroon and Nigeria; coffee from Brazil, Colombia, Ethiopia, Uganda, Honduras and Peru; palm oil from Indonesia and Malaysia; soy and cattle from Brazil. The second is verifiers and certifiers that need scalable desk review of the flagged tail.

---

## 4. Feasibility in 4 days

### 4.1 Endpoint tests (run 29 Nov 2026, generic User-Agent)

| Endpoint | Test | Result | Label |
|---|---|---|---|
| UNEP-WCMC World Database on Protected and Conserved Areas, ArcGIS MapServer (`data-gis.unep-wcmc.org/server/rest/services/ProtectedSites/The_World_Database_of_Protected_Areas/MapServer`), layers 0 (points) and 1 (polygons); data credited November 2026 | Point query at 5.60 N, 7.10 W; an envelope query; a control point | HTTP 200, **no key**, about 0.2 s. Three hits: Parc national de Taï (national park, IUCN II, 1972), the Taï World Heritage Site (1982), and the Taï–N'Zo complex. Control point in Abidjan: no hits. Envelope queries work | [C] |
| FUNAI GeoServer WFS, Brazil's Indigenous lands (layer `Funai:tis_poligonais`) | CQL `INTERSECTS` point queries | **No key.** Hits for Yanomami (9.66 M ha, regularised) and Parque do Xingu. Control point at Sorriso, in Mato Grosso's soy belt: no hits | [C] |
| GFW Data API, dataset `landmark_indigenous_and_community_lands` v202411 | Query endpoint | HTTP 403, "missing valid API key". The dataset list and metadata are keyless | [C] |
| LandMark v202509 mirror on Source Cooperative (public S3) | HEAD request | HTTP 200, a **546 MB GeoParquet** of 124,616 polygons of Indigenous and community lands, with byte-range support; PMTiles also available. The mirror labels it CC BY 4.0, but the official LandMark download is **CC BY-SA 4.0** behind a form | [C] |
| Protected Planet API | — | Token required; non-commercial use only | [P] |

### 4.2 What this means for the build

- The Registry witness's MCP server is a day's work. The WDPA and FUNAI work keyless today. LandMark needs either a free GFW key (the team creates the account) or a one-time local index of the GeoParquet.
- The hard parts are still the planted dossiers and their ground truth, above all **unregistered claims that no data layer shows**, such as the Sabah customary-rights claims "not formally surveyed or adjudicated" (EFI case 2). That is exactly where the Absent-party advocate must work, from NGO reports, court decisions and grievance logs: the evidence types the guidance itself lists.
- The first kill-test's budget warning still applies.

**Feasibility verdict: SURVIVES.**

---

## 5. The closest prior art, with URLs

1. LiveEO TradeAware with CMS legal review: https://www.live-eo.com/eudr
2. EUDR Copilot (per-plot verdicts on tenure and FPIC with a human-review outcome): https://devpost.com/software/eudr-copilot
3. TraceX "Agentic AI for EUDR": https://tracextech.com/eudr-compliance-agentic-ai/
4. SGS with Meridia (EUDR verification including legality evidence): https://www.sgs.com/en/news/2026/09/sgs-selects-meridia-as-technology-partner-for-eudr-verification
5. Koltiva legality verification by map overlay: https://www.koltiva.com/latin-america
6. Snitch (adversarial single agent with a human gate): https://hackquest.io/projects/Snitch
7. AidEnvironment Compliance Checker (NGO evidence for absent parties): https://aidenvironment.org/?p=8405

---

## 6. The single most important change

**Re-scope from "an AI court for every plot" to "the escalation court for the plots a triage flags", and make its output the document a competent authority asks for: the reasoned path from initial screening to a legality conclusion under Art. 9(1)(h) and guidance §6(b).**

Concretely:
- **Stage 0, for every plot (cheap and deterministic).** Check the origin's risk rating; overlap and proximity with the WDPA, FUNAI or LandMark and national layers; the corruption index of the area; and any hit on a substantiated concern or NGO report. Most plots leave here as "negligible risk, no deep collection needed", with the reasoning logged, since the guidance asks operators to explain the absence of documents.
- **Stage 1, only for flagged plots: the court.** Blind witnesses, the advocate against the Absent-party advocate, and the arbiter. The Paper witness runs the guidance's four checks: consistency, what each document proves, which system issued it, and how likely it is to be forged or illegally issued. The Absent-party advocate searches the evidence types the guidance lists for unregistered rights: customary-rights claims like Sabah's, customary holders, co-heirs.
- **Output.** Clear, field visit or exclude, together with the reasoned-conclusion file. Priced per escalated case and sold to verifiers (SGS, Control Union, Preferred by Nature), and as a plug-in to LiveEO, TraceX or osapiens.

**Why this one change answers every front:**
- **Law.** The premise becomes exactly what the guidance requires: proportionate collection, with depth and a document-reliability test on the risky tail.
- **Money.** The product is priced per flagged case instead of competing per plot with SaaS at €1 a plot, and the verifier channel carries the liability.
- **Novelty.** None of the competitors argues for the absent rights-holder, and splitting triage from the court is a clean claim about mechanism.
- **Ethics.** The hard stop becomes a referral that asks who holds the right, so Indigenous producers are not excluded for farming their own land.
- **Stage.** The new line: *"Half these farmers have no title, and under the EUDR that's legal. LIVING TITLE finds the few plots where someone else's right is at stake, and argues for them."*

---

## 7. Sources (beyond those in the tables)

- Guidance C/2026/3896, OJ C 20 Jul 2026 (Spanish edition via the BOE mirror of the OJ): https://www.boe.es/doue/2026/3896/Z00001-00033.pdf ; EUR-Lex: https://eur-lex.europa.eu/eli/C/2026/3896/oj
- FAQ version 5 (April 2026): https://transition-pathways.europa.eu/system/files/media/document/2026-08/FAQ-UPDATE-5th-Iteration-EN.pdf
- COM(2026) 191, simplification review (4 May 2026): https://www.cdep.ro/afaceri_europene/CE/2026/COM_2026_191_1_EN_ACT_part1_v2.pdf
- FoodNavigator on €8.1bn to €2.0bn: https://www.foodnavigator.com/Article/2026/07/17/eudr-spending-cost-centre-or-investment/
- EFI Community of Practice legality case studies (29 Jun 2026): https://efi.int/sites/default/files/2026-06/eudr-cop-case_studies_legality_due_diligence.pdf
- Mayer Brown, dry-run insights (5 Jun 2026): https://www.mayerbrown.com/en/insights/publications/2026/06/are-companies-ready-for-eudr-enforcement-dry-run-insights
- U4 Helpdesk Answer 2025:33 on land-corruption risks (12 Dec 2025): https://www.u4.no/publications/land-corruption-risks-in-the-implementation-of-the-eu-regulation-on-deforestation-free-products-eudr/fullversion
- Benchmarking: https://cms.law/en/int/publication/european-union-deforestation-regulation/the-eudr-benchmarking-list-is-here-and-comes-as-a-surprise ; https://www.compliancegate.com/eudr-country-risk-classification/ ; https://www.iisd.org/articles/deep-dive/european-union-deforestation-regulation-uneven-impact ; https://www.czapp.com/analyst-insights/eudr-benchmarking-puts-pressure-on-cocoa-trade/
- Penalties and national law: https://fashionunited.com/news/business/companies-that-fail-to-meet-irelands-deforestation-regulations-could-be-fined-up-to-10-million-euros/2026100575002 ; https://www.gvw.com/en/news/blog/detail/eu-deforestation-regulation-national-implementing-legislation-sets-out-criminal-offences-and-fines
- Dates and reviews: https://www.addleshawgoddard.com/en/insights/insights-briefings/2026/retail-consumer/eu-deforestation-regulation-final-countdown-to-application-30-december-2026/ ; https://woodcentral.com.au/brussels-holds-the-line-on-eudr-text-rules-out-a-third-rewrite/
- Smallholder land documentation: https://www.iisd.org/publications/report/smallholders-european-union-deforestation-regulation
- Pricing: https://www.live-eo.com/tradeaware-pricing ; https://tracextech.com/eudr-compliance-software-importers/
- Licences: https://www.protectedplanet.net/c/terms-and-conditions ; https://landmarkmap.org/data-methods/access-data ; https://source.coop/cboettig/indigenous
- Vendors (marketing pages): https://osapiens.com/eudr ; https://www.sourcemap.com/eudr ; https://www.koltiva.com/eudrcompliance ; https://www.rainforest-alliance.org/business/certification/how-the-rainforest-alliance-supports-eudr-compliance-from-farm-to-retailer/ ; https://www.sap.com/mena/products/scm/partners/liveeo-gmbh-tradeaware-satellitebased-supply-chain-monitoring-for-eudr-compliance.html
