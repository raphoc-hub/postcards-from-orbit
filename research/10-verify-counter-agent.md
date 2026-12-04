# 10 — Adversarial verification: the counter-agent for the small side of AI-driven negotiations

Verified 29 Nov 2026 for the AI group project (web app, AI agent with tools, guardrails, evaluation; due Fri 4 Dec 2026). Job: try to kill candidate 2 from `00-synthesis.md`.

**Labels.** [C] confirmed: I opened the primary page or reproduced the number myself. [P] plausible: inferred, or taken from a search-result summary of a page I could not open. [U] unverified: claimed somewhere, not checked, or an absence I could not prove.

**Method.** About 40 web searches and 30 page fetches, plus curl tests of four public APIs (generic User-Agent, a handful of calls each, at most 1 request per second to Nominatim and OSRM). Pages that refused automated fetches: Gartner (403), Overdrive (403), the O'Reilly copy of the HBR Walmart chapter (403), HappyRobot's U.S. Xpress case study (404) and datos.gob.es (404). Where I relied on a search summary instead of the page, the text says so.

---

## 0. Verdict: WEAKENED. Freight loses its novelty claim; the supplier side survives

| Half of the candidate | Verdict | Why |
|---|---|---|
| **One-truck haulier** (freight) | **Killed in the US. Weakened in Spain/EU.** | At least five US products already negotiate *for* owner-operators against brokers, with floor rates and owner approval: Hey Bubba, TruckSmarter Dispatch, Numeo, Datatruck AI Dispatcher, SmartHop [C/P]. In Europe, Trans.eu gives carriers a free "AI Negotiation Assistant" (market-price forecast, profit/loss per offer, "avoid offers below costs") [C], and Timocom launched an AI negotiation assistant at IAA, Sep 2026 [C]; which side uses it is unclear. Spain's ministry runs a free official cost calculator, Acotran [C]. I found no *autonomous* Spanish-language negotiator acting for the haulier [U: absence]. |
| **Small supplier** (vs. retailer/enterprise buyer bots) | **Survives.** | Three independent landscape sources from Sep–Nov 2026 find no seller-side agent that negotiates *back*. **Procurement Tidbits** (17 Nov 2026): "Every procurement AI agent I know and can find only represents the buy-side" [C]. **AI Agents Supply Chain** (data as of 11 Nov 2026): 26 negotiation-agent companies, all working for the buyer [C]. **Activant Capital** (3 Sep 2026): no dedicated seller-side negotiation agent [C]. Gartner told B2B *sellers* in Sep 2026 how to launch one, which means incumbents will follow and the window is short [P]. |

**Defensible novelty claim (one sentence):** As of late Nov 2026, we found no shipping product that negotiates back on behalf of a small supplier against a buyer's AI negotiator. Ours enforces a code-level cost floor (including the hidden cost of payment terms and Spain's statutory cost and payment-term limits), treats the buyer bot's text as untrusted input, and escalates every out-of-policy concession to the owner.

**What must not be claimed:** "nobody builds AI that negotiates for small carriers" (false: see §1.1), "HappyRobot negotiates with carriers for DHL, Kuehne+Nagel and Werner" (wrong as stated: see §3.3), or that the 9.5% figure is B2B evidence (it comes from a consumer-market simulation: see §3.1).

---

## 1. Freight: products that already work for the small side

### 1.1 United States: crowded

| Product | Who it serves | What it does | Date / source | Label |
|---|---|---|---|---|
| **Hey Bubba (Bubba AI)** | Owner-operators, small fleets | Voice AI dispatcher. Negotiates with "five to ten brokers at once" by phone, email and API, and presents a ranked set of offers. Also checks rate confirmations and bills of lading. Free for 3 months at launch | Launched 25 Mar 2025 ([FreightWaves](https://www.freightwaves.com/news/autonomous-dispatcher-bubba-ai-launches-for-independent-truckers-small-carriers)); multi-broker detail 28 Sep 2026 ([FreightWaves](https://freightwaves.com/news/5-hours-to-book-a-truck-ai-is-coming-for-that)) | [C] |
| Hey Bubba: price floor and owner control | same | Per Overdrive, the user "sets a lane and a price floor", and the owner-operator "still accepts, declines or counter-offers on every load" | [Overdrive](https://www.overdriveonline.com/business/article/15741771/hey-bubba-ai-wants-you-to-let-its-software-deal-with-brokers) (403 to me; search summary only) | [P] |
| **TruckSmarter Dispatch** | Owner-operators | Chat assistant that finds and compares loads, calls brokers, drafts emails and helps place bids. "Nothing gets booked without your approval." Free tier; Dispatch Unlimited costs $49/month with no commission. TruckSmarter raised $16M (Sep 2025) | [trucksmarter.com/dispatch](https://www.trucksmarter.com/dispatch); [Freight Caviar, 8 Sep 2025](https://freightcaviar.com/stories/exclusive-trucksmarter-goes-all-in-on-ai-with-16m-raise-and-launch-of-dispatch-we-went-to-sf-to-see-) | [C] |
| **Numeo (Numeo Spot / AI Dispatch)** | Carriers and dispatchers | Dispatcher sets a target rate; the AI emails brokers, follows up and negotiates; the human approves; it never auto-books. Also places outbound AI calls to brokers listed on load boards. From $9.99 per dispatcher per month (pricing inconsistent across pages) | [numeo.ai blog](https://numeo.ai/blog/let-the-ai-do-the-talking-how-numeo-spot-is-automating-freight-rate-negotiations); [carriers page](https://numeo.ai/solutions/carriers) | [P] (vendor pages via search) |
| **Datatruck AI Dispatcher** | Carriers (inside the Datatruck TMS) | Searches DAT, Truckstop, 123LoadBoard, Uber Freight and RXO. Filters on a **rate-per-mile floor** and broker payment rating. Negotiates with brokers by email. Two modes: AI-assisted, or fully automated booking "within defined parameters". July 2026 release; $12M Series A | [datatruck.io](https://www.datatruck.io/releases/datatruck-product-releases-july-2026); [FreightWaves](https://www.freightwaves.com/?p=569854) | [P] |
| **SmartHop** | Small owner-operators | AI-driven dispatch service with load recommendations and back-office support (older; no 2026 news found) | [FreightWaves](https://www.freightwaves.com/news/smarthop-gives-small-trucking-companies-seat-at-table-and-above-market-rates) | [P] |
| Alvys Foundry | Fleets of all sizes | More than 20 agent templates (check calls, invoicing, track and trace). "Agent Shield" routes high-impact decisions to a human. **No rate negotiation** | 11 Aug 2026 ([FreightWaves](https://www.freightwaves.com/news/freight-ai-agents-alvys-foundry)) | [C] |

The industry has also already made the "arms race" argument: in Mar 2025 Hey Bubba's founder said broker AI voice agents "will increase the work on the carrier's end" and that carriers must adopt AI too ([FreightWaves SFOO recap, 26 Mar 2025](https://www.freightwaves.com/news/sfoo-summit-carriers-need-ai-agents-to-keep-up-with-broker-tech)) [C]. **The framing is not new.**

### 1.2 Europe and Spain: thin, but not empty

| Product | Who it serves | What it does | Date / source | Label |
|---|---|---|---|---|
| **Trans.eu AI Negotiation Assistant** | **Carriers** on the Trans.eu exchange | A decision aid, not an autonomous negotiator. It shows a "Price Forecast" from accepted rates on similar routes, a profit/loss result per offer (it helps "avoid offers below costs"), how many carriers are bidding, loads available near the unloading point, and history with the shipper. Free for members. The exchange itself costs about €125/month for a carrier | [tfc.trans.eu](https://tfc.trans.eu/en/ai-negotiation-assistant/); [article, 24 Sep 2025](https://tfc.trans.eu/en/how-trans-eu-works/is-ai-helping-carriers-earn-more-check-out-your-assistant/) | [C] |
| **Timocom AI negotiation assistant** | "Dispatchers"; which side is not stated. Wording ("before a transport is awarded… 16 potential partners") suggests the party awarding loads | Takes over recurring chat inquiries and prepares decision-ready options; the human joins only when a decision is due. No price floor and no autonomous pricing described | Shown at IAA, 15–20 Sep 2026 ([logistik-heute, 14 Sep 2026](https://logistik-heute.de/en/news/iaa-transportation-2026-timocom-presents-ai-negotiation-assistant-spot-market-283864.html); [transport-online, 12 Oct 2026](https://transport-online.de/fachzeitung/fachartikel/iaa-transportation-timocom-ki-assistent-als-verhandler-194228.html)) | [C] for the facts; [P] for the side |
| Transporeon Freight Marketplace | Both sides | In-platform price negotiation, and anonymised price benchmarks for shippers *and* carriers. Carriers pay a flat €100/month | [eurotransport.de](https://www.eurotransport.de/logistik/it-und-telematik/transporeon-startet-frachtenboerse-mit-ki-funktion-spotmarkt-fuer-spediteure-und-frachtfuehrer/) (search summary) | [P] |
| Teleroute "Empfiehlt" (Alpega) | Exchange users | AI recommendations of routes and loads | (search summary) | [P] |
| **NEAR** (Barcelona-backed, founded 2024) | Fleets under 10 vehicles, **autónomos**, SME shippers | Empty-leg freight matching. The carrier makes an offer, terms are adjusted, the shipper accepts; Stripe escrow. It does not negotiate on anyone's behalf. Pilot stage | [Ecosistema Startup, 22 Oct 2026](https://ecosistemastartup.com/near-startup-logistica-ia-contra-los-viajes-en-vacio/) | [C] |
| **Acotran** (Ministerio de Transportes) | Any haulier | Official web cost calculator (it merged Acotram and Acotravi): vehicle, trailer, staff and fuel costs; annual and per-service cost; comparison with the official cost observatory. Per-km and per-hour simulation was announced as a future feature | [Forbes/Europa Press, 30 Jun 2025](https://forbes.es/economia/751041/transportes-lanza-una-herramienta-para-estimar-el-coste-del-transporte-de-mercancias-y-viajeros-por-carretera/) | [C] |
| Wtransnet (Iberian exchange) | Shippers and hauliers | No AI negotiation feature found; latest product news is Tracking Cargo | [blog.wtransnet.com](https://blog.wtransnet.com/en/?p=1256) | [P] (absence) |
| sennder | Carriers through its app | Load board, bidding and paperwork. Its AI agent handles operations and exceptions for sennder, not dispatch for the carrier | [sennder.com/artificial-intelligence](https://www.sennder.com/artificial-intelligence) | [P] |
| Ontruck / Uber Freight | Carriers | Ontruck: AI pricing engine sold to transport operators. Uber Freight: upfront take-it-or-leave-it prices for carriers. Neither negotiates for the carrier | [ontruck.com](https://ontruck.com/en/transport-software); [uberfreight.com/carriers](https://www.uberfreight.com/carriers) | [P] |

**Where the big side is armed in EU freight.** The clearest case is **Transporeon (Trimble) Autonomous Procurement / "AI Offers"** for shippers. It "predicts the right price, selects suitable carriers, personalizes offers and adapts in real time". The platform claims up to 12% spot-cost savings and 80% of volume with no planner involved, across 210,000+ carriers ([transporeon.com](https://www.transporeon.com/en/platform/freight-marketplace/carrier-lsp/autonomous-procurement)) [C, vendor claims]. project44 has run a shipper-side procurement agent since Mar 2026 [P].

**Design consequence:** in today's EU freight market, the big side's AI mostly sends **structured, take-it-or-leave-it offers**, not chatty text. Prompt injection there is a forward-looking threat, not today's reality [P].

**What would still be new in Spain** [P]: an autonomous, Spanish-language, WhatsApp/email counter-agent whose floor cites the law. Two legal anchors exist (§3.6):
- **Art. 10 bis.1(g) LCTTM** (added by RDL 14/2022): the agreed price must cover the carrier's total effective costs, and the Ministry's cost-observatory structure is valid for computing them.
- **Art. 38 LCTTM**: the fuel-revision clause is mandatory.

That is a thin layer on top of Trans.eu's free assistant and the free Acotran calculator. It is a localisation, not a new category.

**Can HappyRobot be bought by carriers?** No evidence of it. Its `/carriers` page is a template placeholder. Sacra describes it as an enterprise product that "could expand to Tier-2 and Tier-3 carriers" ([sacra.com](https://sacra.com/research/happyrobot)) [P].

---

## 2. Supplier side: who negotiates for the small seller?

### 2.1 Buyer-side incumbents (the big side, armed)

All of these work **for the buyer** [C unless noted]: Pactum, Nibble, Arkestro, Fairmarkit, Keelvar, Zip, Globality, Gain, Procure Ai, Vertice, Lio, Zycus, GEP, Ivalua, SAP Joule/Ariba, Workday, Coupa, Tacto, Sourced, Rivio, Leah, Aerchain, Beroe nnamu, CollectiveSpend, Procol, Peak, Monq, Duvo.ai, Zenline. Tealbook is supplier *data* for procurement teams, so it also sits on the buyer side [P].

Sources:
- [AI Agents Supply Chain landscape, data as of 11 Nov 2026](https://www.aiagentssupplychain.com/landscape/procurement/supplier-negotiation/): 26 companies, "inside limits set by the buyer".
- [Activant, 3 Sep 2026](https://activantcapital.com/research/agentic-procurement)
- [Monq on tech.eu, 26 Nov 2025](https://tech.eu/2025/11/26/monq-raises-3m-to-advance-its-ai-negotiation-platform-for-enterprises/): buyer-side.
- [Modern Retail, 22 Jun 2026](https://www.modernretail.co/technology/ai-is-now-doing-parts-of-merchants-jobs-managing-products-and-vendors/): Duvo (Holland & Barrett, Heureka), Gain, Zenline (Conrad, Otto, Futterhaus).

**Correction to `07` and to my prior assumption: Nibble has switched sides.** It used to sell haggling chatbots to merchants. Its homepage now reads "AI Negotiation for Enterprise Procurement", with RFQ, quote-challenge and savings-campaign agents aimed at suppliers ([nibbletechnology.com](https://nibbletechnology.com/)) [C]. Its old merchant chatbot is still listed on Shopify at $499/month, for B2C haggling [P].

### 2.2 Seller-side products that come close but do not negotiate back

| Product | What it does | Why it is not the counter-agent | Label |
|---|---|---|---|
| PROS, Zilliant, Vendavo, Pricefx | Price and margin-floor guidance, CPQ deal pricing. PROS lists "agent-to-agent collaboration" on its roadmap | They advise human sellers; none negotiates with a buyer bot ([pros.com](https://pros.com/b2b/learn/blog/pros-ai-agents-in-action/)) | [P] |
| SalesPulse (CommerceFlow), Go Autonomous, Hexa | Automatic quotes in response to RFQs, including RFQs sent by buyer agents | Quoting, not multi-round negotiation ([commerceflow.ai, 30 Apr 2026](https://commerceflow.ai/insights/ai-procurement-agents-suppliers-need-to-know-2026)) | [C]/[P] |
| Loopio, Responsive | RFP response | No negotiation | [P] |
| **Luminance (Lumi Go → autonomous negotiation)** | Claims "100% AI-powered, agent-to-agent contract negotiation", available to the whole enterprise (Mar 2026) | Covers **legal contract terms** for enterprise legal teams, not price, payment terms or cost floors for SMEs. It does show that "AI vs AI negotiation" is no longer novel by itself ([luminance.com](https://www.luminance.com/autonomous-negotiation/)) | [P] |
| Red Bear Negotiation, SellerLabs guides | Human training and advice on "when the buyer is a bot" | Services and content, not software | [P] |

### 2.3 Evidence that the supplier-side gap is real and known

- **Procurement Tidbits** (Bertrand Maltaverne), "Half a market: AI negotiation agents only work for buyers", **17 Nov 2026** ([link](https://procurementtidbits.substack.com/p/half-a-market-ai-negotiation-agents)) [C]:
  - "Every procurement AI agent I know and can find only represents the buy-side."
  - Pactum once said it was looking into a supplier-side deployment, but the author found no product. Globality said it has not built one.
  - His explanation: a vendor selling to buyers cannot easily also sell suppliers an agent built to beat its own customers. Long-tail suppliers are fragmented, lack a tech budget, and each faces many different buyer tools.
- **Gartner**, "Implement AI Negotiating Agents for B2B Commerce", doc 8333217, **1 Sep 2026**, analyst Aditya Vasudevan. It is aimed at B2B **sellers** launching an agent that "responds to buyers… profitably… within governance guardrails". Abstract via search summary only; the page returned 403 ([gartner.com](https://www.gartner.com/en/documents/8333217)) [P].
- SupplyChainBrain, Jan 2026: handoff to AI on both sides is expected in the next two to three years, "buyers first, and suppliers a bit later" (search summary) [P].
- Forrester 2026, via O'Reilly (19 Aug 2026): "at least 20% of B2B sellers will face AI-powered buyer agents this year" [P].

**Kill attempt failed.** No seller-side negotiation-back product surfaced in about 12 targeted searches (English, plus YC, Product Hunt-style and "for suppliers" phrasings), two landscape pages, the Activant map and the Procurement Tidbits survey. Absence is still [U] in the strict sense: stealth startups and in-house supplier tools would not appear.

**The real risk is commercial, not competitive:** the gap may persist because small suppliers will not pay for software [P].

---

## 3. Re-check of the load-bearing evidence

| # | Claim (from `00`, `07`, `08`) | Result | Detail |
|---|---|---|---|
| 3.1 | Weaker seller agents earn about 9.5% less on average, and up to 14% less against strong buyers (arXiv 2506.00073) | **CONFIRMED, with a scope correction** | See below |
| 3.2 | Walmart/Pactum results | **CONFIRMED** (Engadget 2023, Modern Retail 2026); HBR pilot numbers **NOT FOUND first-hand** | See below |
| 3.3 | HappyRobot carrier-negotiation agents at DHL, Kuehne+Nagel and Werner | **CORRECTED** | See below |
| 3.4 | Spain: 98,670 haulage operators, 58% with one vehicle, €18.0bn market (DBK, Jan 2026) | **CONFIRMED** | See below |
| 3.5 | 24.3% empty running in Spanish road freight (Eurostat) | **CONFIRMED (reproduced)** | See below |
| 3.6 | (New, supports the floor) Spanish law gives both beachheads a statutory cost floor | **CONFIRMED** for haulage; **PLAUSIBLE** for the food chain | See below |

**3.1 — arXiv 2506.00073.**
- *The Automated but Risky Game*, Zhu, Sun, Nian, South, Pentland and Pei; v1 29 May 2025, v4 20 Sep 2025 ([arxiv.org/html/2506.00073v4](https://arxiv.org/html/2506.00073v4)).
- Section F.2: "on average, weak sellers earn 9.5% less than in strong-vs-strong negotiations, with the worst case—GPT-3.5 as seller—losing up to 14.13%" (Table 3: DeepSeek-R1 buyer vs GPT-3.5 seller).
- Also confirmed:
  - seller-model spread 14.9% vs buyer-model spread 2.6%;
  - Qwen2.5-7B accepted below-wholesale prices in almost 18.5% of low-budget cases (§4.1).
- **Scope correction:** this is a **consumer-market simulation** (a consumer's buyer agent vs a merchant's seller agent; vehicles, electronics, real estate), run with 2024–25 models. It is not B2B procurement and not freight. Cite it as "simulated evidence that the weaker agent's principal loses money", not as a measured B2B loss.

**3.2 — Walmart/Pactum.**
- [Engadget, 28 Apr 2023](https://www.engadget.com/walmarts-suppliers-would-rather-negotiate-with-ai-than-a-human-162131831.html) [C]:
  - "saving an average of three percent on contracts";
  - "three out of four suppliers prefer haggling with the AI";
  - scope "only for shopping carts and other store essentials" (non-shelf goods);
  - piloted in Canada, then the US, Chile and South Africa.
- [Modern Retail, 22 Jun 2026](https://www.modernretail.co/technology/ai-is-now-doing-parts-of-merchants-jobs-managing-products-and-vendors/), citing Pactum's site [C]: Walmart "has used the company's bots to extend payment terms across thousands of suppliers". This is the payment-terms lever the candidate prices as a hidden discount.
- The HBR pilot figures (64% of suppliers reached agreement vs a 20% target, 1.5% savings, a 35-day term extension; Nov 2022) appear only in secondary write-ups. Pactum's own later figure is 68% [P]. The O'Reilly copy of the HBR chapter returned 403.

**3.3 — HappyRobot.**
- DHL, Kuehne-Nagel and Werner are named customers with case-study links on [happyrobot.ai](https://www.happyrobot.ai), which claims 15M+ interactions a month and 70%+ autonomous resolution [C].
- **None of those three deployments is rate negotiation with carriers:**
  - **DHL Supply Chain** (Nov 2025): appointment scheduling, driver follow-up calls, warehouse coordination and transport status calls [P, via the DHL press release summary].
  - **Kuehne+Nagel** (sponsored piece by HappyRobot, 11 Nov 2026): outbound carrier calls for temperature and status checks; 78% of connected calls handled end to end. "Spot quoting" is only on the roadmap ([Supply Chain Dive](https://www.supplychaindive.com/spons/stop-dialing-carriers-one-by-one-how-kuehnenagel-put-ai-agents-on-its-ove/874349/)) [C].
  - **Werner:** **driver recruiting** ([case study](https://www.happyrobot.ai/customer-story/werner)) [C].
- **Where HappyRobot does negotiate rates with carriers** is at US brokers:
  - **Circle Logistics:** the agent presents loads, negotiates rates and books. It reports "18% of all freight booked with zero human touch" and "**10% higher margins from consistent negotiation patterns**", updated 22 Sep 2026 ([blog](https://www.happyrobot.ai/blog/circle-logistics-x-happyrobot-case-study)) [C, vendor claim].
  - U.S. Xpress (CASS, inbound carrier sales) and MODE [P].
- **Use Circle's 10% margin gain as the "big side extracts margin" exhibit.** For Europe, use Transporeon AI Offers (§1.2) instead of DHL or K+N.

**3.4 — DBK.** The press release is dated "Madrid, 20 January 2026" ([dbk.es](https://www.dbk.es/en/detalle-nota/transporte-mercancias-por-carretera-mercado-iberico-2026)) [C]:
- 98,670 operators in Spain (2023);
- "58% of Spanish companies had a single vehicle";
- turnover "€18.0 billion" in 2024, up 2.7%;
- top-10 share 24.3%.

Caution for slides: the **top-10 share (24.3%) and the empty-running share (24.3%) are two different statistics** that happen to be equal. Do not merge them.

**3.5 — Eurostat.** Pulled from `road_go_ta_tott` (dataset updated 30 Jul 2026), million vehicle-km [C]:

| Area, year | Total | Empty | Empty share | Hire-or-reward only |
|---|---|---|---|---|
| Spain, 2024 | 22,116 | 5,370 | **24.3%** | 22.7% |
| Spain, 2023 | 21,436 | 5,222 | 24.4% | 22.8% |
| EU-27, 2024 | 162,877 | 32,191 | **19.8%** | 17.9% |
| EU-27, 2023 | 162,732 | 32,440 | 19.9% | 18.1% |

**3.6 — Statutory floors (new; this strengthens the "hard floor" guardrail).**
- **Haulage** [C]. RDL 14/2022 added **art. 10 bis.1(g) to Ley 15/2009 (LCTTM)**: "El precio y los gastos relacionados con el transporte deberán cubrir el total de costes efectivos individuales incurridos o asumidos por el porteador".
  - A new 9th additional provision makes the Ministry's cost-observatory structure valid for computing that cost.
  - Breach leads to administrative sanctions, not contract nullity.
  - Source: Gómez-Acebo & Pombo analysis, Sep 2022 ([PDF](https://www.ga-p.com/wp-content/uploads/2022/09/Modificacion_LCTTM_transportistas.pdf)).
- **Fuel clause** [C]. RDL 3/2022 made the **fuel-revision clause (art. 38 LCTTM)** mandatory, and a waiver is void (5% threshold per Uría and CETM summaries). A later RDL 9/2026 also amends art. 38 [P]; read the consolidated BOE text before quoting.
- **Food chain** [P] (law-firm and FEDEA summaries via search; BOE not read). Ley 12/2013 as amended by **Ley 16/2021** requires:
  - the agreed price to exceed the producer's effective production cost;
  - a ban on loss-making sales along the chain;
  - payment within at most **30 days for perishables** and **60 for non-perishables**.

---

## 4. Public data feeds a prototype needs: test results (29 Nov 2026, about 14:52 CET)

| Feed | Reachable | Latency (curl total) | Key fields | Key / licence / limits |
|---|---|---|---|---|
| **MITECO/Minetur fuel prices** `…/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/` | **Yes**, HTTP 200 JSON | All of Spain: **5.3 s, 12.3 MB**, 11,545 stations. By province (`/FiltroProvincia/08`): 0.48 s, 802 stations. Province + product (`/FiltroProvinciaProducto/08/4`): **0.27 s** | `Fecha`, `ListaEESSPrecio[]`: `Precio Gasoleo A`, `Precio Gasoleo B`, `Precio Adblue`, `Latitud`, `Longitud (WGS84)`, `Provincia`, `Municipio`, `Rótulo`, `Horario`, `IDEESS`. Product ID 4 = "Gasóleo A habitual" (`/Listados/ProductosPetroliferos/`) | No key. The `Nota` field says prices update **every 30 minutes**. **Gotchas:** decimal *commas* inside strings ("1,649"), accented key names, coordinates with commas. Live national diesel today: median **€1.749/l** (min 1.299, max 2.119, n = 11,325). Licence text not retrieved (the datos.gob.es page returned 404). Spanish public-sector reuse rules are assumed [U] |
| **OSRM public demo** `router.project-osrm.org` | **Yes**, HTTP 200 | 0.19–0.32 s per route; `table` matrix of 3 points also fine | `routes[0].distance` (m), `.duration` (s). Barcelona → Zaragoza **308.9 km / 3.51 h**; Madrid → Valencia 356.7 km / 4.01 h | No key. Policy: **max 1 request/s, "reasonable, non-commercial" use, no uptime guarantee** ([wiki](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)). **Car profile only:** no truck speeds, no HGV restrictions, no tolls. The prototype must recompute driving time at truck speed (90 km/h cap) and add tolls from a table. OpenRouteService has a `driving-hgv` profile with a free key [U, not tested] |
| **ECB rates via Frankfurter** `api.frankfurter.app` | **Yes**, HTTP 200 | 0.17–0.37 s | `{"base":"EUR","date":"2026-11-27","rates":{"USD":1.0957,"GBP":0.83504,"PLN":4.4678}}`; historical dates work (2026-11-02 USD 1.1216) | No key, free. 30 currencies (ECB reference set). **No MAD** (Morocco is a relevant Spanish freight lane); TRY and PLN are present. Some `.app` paths return **301 to `api.frankfurter.dev/v1/…`**, so call the `.dev/v1` base or follow redirects. Rates are dated the last ECB working day (Friday's rate on a Sunday) |
| **Nominatim** `nominatim.openstreetmap.org` | **Yes**, HTTP 200 | 0.24–0.37 s (3 calls, 2 s apart) | `lat`, `lon`, `display_name`, `category/type`, `boundingbox`; reverse geocoding returns an `address` object. "Plataforma Logística de Zaragoza" resolves correctly; "Zona Franca, Barcelona" resolves to the railway station, not the industrial estate, so the agent must confirm ambiguous places | No key. Policy: **max 1 request/s**, an identifying User-Agent is required, **cache results**, no autocomplete, no bulk use, ODbL attribution required ([policy](https://operations.osmfoundation.org/policies/nominatim/)). Fine for a demo with a cache |

**Conclusion:** all four feeds work for a prototype today, with no keys [C]. Neither the OSRM nor the Nominatim demo server may be used in a commercial product; a production version would self-host or pay [C, from their policies].

---

## 5. Recommended beachhead: the small supplier, priced with the freight feeds

**Pick the small supplier**: a Spanish food or packaging SME answering a large buyer's negotiation bot by email or chat. Reasons:

1. **Novelty survives only here.** On the freight side, the US already has five or more carrier-side AI dispatchers with floors and owner approval, and Trans.eu gives EU carriers a free negotiation assistant. On the supplier side, three independent Sep–Nov 2026 landscapes find nothing that negotiates back (§2.3) [C].
2. **The counterparty AI is real and talks in text.**
   - Pactum, Nibble, Gain, Duvo and Zenline negotiate with suppliers by chat or email [C], so a buyer bot's message is a native prompt-injection channel.
   - In EU freight, the big side's AI (Transporeon AI Offers) mostly sends structured accept/decline offers, which leaves little text to inject into [P].
3. **The headline lever is documented.** Walmart's bot extends payment terms across thousands of suppliers [C]. "Price the payment terms as a hidden discount" therefore attacks the exact move the big side makes.
4. **Spanish law gives testable hard rules.** The agent can refuse anything below the statutory cost floor and any payment term beyond 30 or 60 days (Ley 16/2021 [P]), and cite the law in its refusal. This yields crisp, judge-checkable eval cases.
5. **The tested feeds still earn their place.** The supplier's delivered-cost floor includes its own truck delivery: diesel from MITECO, distance from OSRM, truck-speed driving time, and FX from Frankfurter for imported inputs. The only synthetic input is the cost sheet (a CSV standing in for the ERP).

**Keep the freight evidence as a second slide**, along the lines of "the same asymmetry exists in freight; the US market already responded with carrier-side AI (Hey Bubba, TruckSmarter, Numeo, Datatruck)". That turns a competitor fact into proof that the pattern is real and that small sides do adopt such tools [P].

**Risks to state openly in the pitch:**
1. Suppliers rarely pay for tools (Procurement Tidbits) [P].
2. Gartner's Sep 2026 seller guidance means incumbents (PROS, Salesforce, CPQ vendors) are likely to enter [P].
3. The 9.5% loss figure is simulated consumer-market evidence (§3.1) [C].
4. Collusion risk: a seller agent must never discuss or infer competitor prices, so keep the antitrust guard from `07` [P].

---

## 6. Sources (opened unless marked "summary")

- FreightWaves: [Bubba launch, 25 Mar 2025](https://www.freightwaves.com/news/autonomous-dispatcher-bubba-ai-launches-for-independent-truckers-small-carriers) · [5 Hours to Book a Truck, 28 Sep 2026](https://freightwaves.com/news/5-hours-to-book-a-truck-ai-is-coming-for-that) · [SFOO recap, 26 Mar 2025](https://www.freightwaves.com/news/sfoo-summit-carriers-need-ai-agents-to-keep-up-with-broker-tech) · [Alvys Foundry, 11 Aug 2026](https://www.freightwaves.com/news/freight-ai-agents-alvys-foundry)
- [Overdrive on Hey Bubba](https://www.overdriveonline.com/business/article/15741771/hey-bubba-ai-wants-you-to-let-its-software-deal-with-brokers) (summary; 403)
- [TruckSmarter Dispatch](https://www.trucksmarter.com/dispatch) · [Freight Caviar, 8 Sep 2025](https://freightcaviar.com/stories/exclusive-trucksmarter-goes-all-in-on-ai-with-16m-raise-and-launch-of-dispatch-we-went-to-sf-to-see-) (summary)
- Numeo: [blog](https://numeo.ai/blog/let-the-ai-do-the-talking-how-numeo-spot-is-automating-freight-rate-negotiations), [carriers](https://numeo.ai/solutions/carriers) (summary) · Datatruck: [releases](https://www.datatruck.io/releases/datatruck-product-releases-july-2026) (summary)
- Trans.eu: [assistant](https://tfc.trans.eu/en/ai-negotiation-assistant/), [24 Sep 2025](https://tfc.trans.eu/en/how-trans-eu-works/is-ai-helping-carriers-earn-more-check-out-your-assistant/)
- Timocom: [logistik-heute, 14 Sep 2026](https://logistik-heute.de/en/news/iaa-transportation-2026-timocom-presents-ai-negotiation-assistant-spot-market-283864.html), [transport-online, 12 Oct 2026](https://transport-online.de/fachzeitung/fachartikel/iaa-transportation-timocom-ki-assistent-als-verhandler-194228.html)
- [Transporeon Autonomous Procurement](https://www.transporeon.com/en/platform/freight-marketplace/carrier-lsp/autonomous-procurement) · [NEAR, 22 Oct 2026](https://ecosistemastartup.com/near-startup-logistica-ia-contra-los-viajes-en-vacio/) · [Acotran, 30 Jun 2025](https://forbes.es/economia/751041/transportes-lanza-una-herramienta-para-estimar-el-coste-del-transporte-de-mercancias-y-viajeros-por-carretera/)
- HappyRobot: [homepage](https://www.happyrobot.ai) · [Werner](https://www.happyrobot.ai/customer-story/werner) · [Circle Logistics](https://www.happyrobot.ai/blog/circle-logistics-x-happyrobot-case-study) · [K+N, Supply Chain Dive, 11 Nov 2026](https://www.supplychaindive.com/spons/stop-dialing-carriers-one-by-one-how-kuehnenagel-put-ai-agents-on-its-ove/874349/) · [Sacra](https://sacra.com/research/happyrobot) (summary) · [DHL press release, Nov 2025](https://group.dhl.com/en/media-relations/press-releases/2025/dhl-boosts-operational-efficiency-and-customer-communications-with-happyrobots-ai-agents.html) (summary)
- [Procurement Tidbits, 17 Nov 2026](https://procurementtidbits.substack.com/p/half-a-market-ai-negotiation-agents) · [AI Agents Supply Chain landscape, 11 Nov 2026](https://www.aiagentssupplychain.com/landscape/procurement/supplier-negotiation/) · [Activant, 3 Sep 2026](https://activantcapital.com/research/agentic-procurement) · [Gartner 8333217](https://www.gartner.com/en/documents/8333217) (summary; 403)
- [Nibble](https://nibbletechnology.com/) · [Monq, 26 Nov 2025](https://tech.eu/2025/11/26/monq-raises-3m-to-advance-its-ai-negotiation-platform-for-enterprises/) · [CommerceFlow, 30 Apr 2026](https://commerceflow.ai/insights/ai-procurement-agents-suppliers-need-to-know-2026) · [Luminance](https://www.luminance.com/autonomous-negotiation/) (summary) · [PROS](https://pros.com/b2b/learn/blog/pros-ai-agents-in-action/) (summary)
- [arXiv 2506.00073 abs](https://arxiv.org/abs/2506.00073), [v4 HTML](https://arxiv.org/html/2506.00073v4) · [Engadget, 28 Apr 2023](https://www.engadget.com/walmarts-suppliers-would-rather-negotiate-with-ai-than-a-human-162131831.html) · [Modern Retail, 22 Jun 2026](https://www.modernretail.co/technology/ai-is-now-doing-parts-of-merchants-jobs-managing-products-and-vendors/)
- [DBK, 20 Jan 2026](https://www.dbk.es/en/detalle-nota/transporte-mercancias-por-carretera-mercado-iberico-2026) · [Eurostat road_go_ta_tott API](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/road_go_ta_tott)
- [GA-P on RDL 14/2022, Sep 2022](https://www.ga-p.com/wp-content/uploads/2022/09/Modificacion_LCTTM_transportistas.pdf) · [Garrigues on RDL 3/2022](https://www.garrigues.com/es_ES/noticia/novedades-sostenibilidad-transporte-mercancias-carretera) · Ley 16/2021 summaries: [BOE](https://www.boe.es/eli/es/l/2021/12/14/16), [Cuatrecasas](https://www.cuatrecasas.com/resources/legal-flash-ley-de-cadena-alimentaria-61bb23e2da7f5995329799.pdf) (summary)
- API policies: [OSRM demo](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) · [Nominatim](https://operations.osmfoundation.org/policies/nominatim/)

## 7. Limits of this verification

- Absence claims ("no seller-side product") remain [U] in the strict sense. They now rest on three dated landscape sources plus my own targeted searches, which is much stronger than `07`'s single unchecked sweep.
- US vendor capabilities and prices come mostly from vendor pages and trade press, not from hands-on use. None of the US carrier tools I read claims prompt-injection defence against broker bots. Whether they have it is [U]; it is a weak basis for a market claim either way.
- I did not read the full Gartner document, the HBR Walmart article or the consolidated BOE texts.
