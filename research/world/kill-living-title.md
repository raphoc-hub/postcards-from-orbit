# Kill attempt: LIVING TITLE (an adversarial AI evidence court for informal possession claims)

Hostile review, 29 Nov 2026, for the AI group project. My job was to kill the concept in `inventor-primitives.md` §0–§5 on four fronts: novelty, money, ethics and law, and 4-day feasibility.

**Labels.** [C] confirmed: I opened the primary page or ran the request myself. [P] plausible: from a search-result summary of a page I did not open, from my own arithmetic on sourced numbers, or from general legal knowledge. [U] unverified: an absence I could not prove, or a claim nobody has checked.

**Method.** 50 web searches (all "standard" mode; English, Spanish and one in Portuguese), 16 page fetches (12 succeeded; DePilot on Devpost returned 403, the FIG 2026 abstract link 404, Función Pública a certificate error, and the Senate's server refused the connection), and 14 HTTP requests to public imagery endpoints with a generic User-Agent (10 to Esri Wayback, 3 to Earth Search, 1 to Microsoft Planetary Computer). No personal data went into any query.

---

## 0. Verdicts in one table

| Front | Verdict | Why, in one line |
|---|---|---|
| 1. Novelty | **WEAKENED** | The adversarial advocate-versus-adversary court on land claims is still unfound, but the "bank lends against the informal home" loop is being built right now by DigiDeeds and Lightstone (South Africa, Oct 2026), and an orchestrated forensic-plus-geospatial land investigator with a risk score already exists as a hackathon project (TitleTrust, Kenya, May 2026). |
| 2. Business model | **KILLED as written** | 100% of the per-lender revenue ($457k) depends on proof turning into mortgage credit, and the evidence says it rarely does: India's SVAMITVA issued about 3 crore property cards and only 11,147 loans were made against them. Agency fees alone come to about $17M for the whole Colombian backlog. The only named buyer (Colombia's land agency, the ANT) got a new government in August, which announced a 90-day freeze on land delivery and titling. |
| 3. Ethics and law | **WEAKENED, with red lines that kill the conflict-zone use** | Imagery measures occupation, not right. In Colombia the person who visibly occupied a plot for years may be the person who displaced its owner. Many informal rural plots have no registry record; those are presumed public land (*baldíos*) and cannot be acquired by possession at all. Where possession does count (Ley 1561 of 2012), a judge decides after a mandatory site inspection. |
| 4. Feasibility in 4 days | **SURVIVES, with two fixes** | Free, keyless historical imagery works (I fetched tiles and capture dates for a Colombian point). The concept's own cost estimate, though, breaks the ~$50 budget by 2–2.5x before any debugging, and the demo needs a real coordinate where the capture dates bracket the change. |

**The single most important change** (detail in §6): point the adversary at protecting the absent party, and sell a pre-signature dispossession audit to the land agency instead of a lendable probability to banks.

---

## 1. Novelty

### 1.1 Overlap table

Grade: 0 = unrelated, 1 = shares one ingredient, 2 = shares the core mechanism or the business model but not the whole thing, 3 = the same thing.

| # | Thing (date) | What it does | Overlap with LIVING TITLE | Grade | Label |
|---|---|---|---|---|---|
| 1 | **DigiDeeds**, South Africa (app launched Mar 2026; TechCentral, 26 Oct 2026) https://techcentral.co.za/digideeds-jaco-carstens-informal-homes-data/287662/ | Gives free "DigiDeeds" for homes outside the deeds registry. Each records ownership of the structure and the right to occupy it, but not the land. Verification is an ID selfie and barcode, a GPS pin checked against GIS, a photo, and confirmations from **seven neighbours**. A graph database flags bad actors, and a 0–100 "stability indicator" scores each home. **Three of the largest banks and the three main credit bureaus have bought the data to test it.** A DigiDeed "can be pledged to a lender as security through cession". 6,600+ members; target 125k in 12 months; breakeven at 500k | Same payer and same loop: community witness plus score plus lender. It has no imagery history, no document forensics, no adversary and no AI arbiter, so it is cheaper and simpler | **2** | [C] |
| 2 | **Lightstone**, South Africa (Business Day, 9 Oct 2026) https://www.businessday.co.za/companies/2026-10-09-lightstone-targets-formalisation-of-60-of-property-ownership-records/ | South Africa's main property-data incumbent. It aims to formalise the ~60% of ownership records that sit outside the deeds registry, over about 20 years, using aerial and satellite imagery and **building footprints tracked year over year**. Its automated valuation model has run with Absa since 2006 and is said to save banks about R250m a year. Stated goal: "establish that the property belongs to someone and determine its value" so that lenders can lend | A "Sky Witness" for lenders, run by a firm that is already wired into the banks | **2** | [C] |
| 3 | **E-DEED**, South Africa (Jan–Feb 2026) | AI, satellite and blockchain valuation certificates for township homes within 24 hours, each linked to an NFT. Founders claim 97–98% accuracy; insurance is "in development" | It values a home. It does not establish who has possessed it, or since when | 1–2 | [P] (as the inventor found) |
| 4 | **TitleTrust**, Kenya (Google Gemini 3 hackathon; post dated 20 May 2026) https://dev.to/wolfof420street/i-built-an-ai-land-fraud-detector-for-kenya-heres-the-full-engineering-story-4n5 | An orchestrator ("MarathonLoop") runs a **ForensicEngine**, which reads the title deed, registry history, mutation form and sale agreement and flags impossible date sequences (for example a discharge dated before its charge), alongside a **GeospatialEngine** (GPS trace against parcel geometry, riparian buffers). It outputs a risk score (e.g. "91 CRITICAL"), escalates to the user, and keeps an investigation log for a Land Control Board | The Paper Witness, the Sky Witness, the orchestration, the score and the escalation, built by a hackathon team. It has no advocate or adversary, no calibrated probability, no informal possession and no lender | **2** (mechanism) | [C] |
| 5 | **Landeed Terra**, India (launched Jun 2026; YC-backed) | An AI layer over 773M land records. Banks and NBFCs call its API for AI-made or lawyer-signed title search reports to speed up property-backed lending. Lawyer-signed report: ₹4,999–9,999 (Telangana) | Per-dossier evidence sold to lenders, which is the concept's $15 "dossier pull" line. Formal records only | 2 (business model) | [P] |
| 6 | **SatSure** SatSource and Sage, India | Farm reports for banks: verified boundaries, land use and **six seasons of cropping history**. Claims field verification costs down by up to 80%, and 4M farmer loans run through Sage (2023 deck). HDFC, ICICI and Kotak are clients and investors | The Sky Witness for lenders, at scale, on farmland | 2 (Sky Witness only) | [P] |
| 7 | **India's use of historical imagery as proof of a settlement's age** (SSRC Just Tech, 5 Feb 2025) https://just-tech.ssrc.org/articles/seeing-settlements-from-space/ | Mumbai, Delhi, Pune and Bhubaneswar use archived imagery to apply cut-off dates for resettlement eligibility. Courts (*Vikalp Welfare Society*, 2023) have used images to dispute occupiers' claims, and Forest Rights Act claims have been rejected the same way | The Sky Witness already exists as state practice, and it is used **against** residents | 2 (function) | [C] |
| 8 | Meridia, Ghana (ex-Landmapp, 2015) | Affordable plot documentation (FarmSeal, HomeSeal) with customary authorities. Now sells Meridia Verify (Oct 2024): per-farm EUDR risk scores. SGS chose it as its EUDR technology partner (Sep 2026) | Plot-level evidence plus a score, sold B2B. No adversarial adjudication | 1 | [P] |
| 9 | Medici Land Governance | Systematic titling and paperless transfers in Africa (Zambia; a Liberia pilot of up to 1,000 parcels). Now builds AI-native land records for DuPage County, IL and Jefferson County, CO: "The Recorder or Clerk remains the authority" | AI for land records with a human authority. No possession adjudication | 1 | [P] |
| 10 | Cadasta Foundation | An Esri-based platform for documenting land rights (1M+ people). No AI adjudication found | Documentation only | 1 | [P] |
| 11 | Bitland, Ghana (2014; ICO 2016) | Blockchain land titles. A 2019 assessment says it never delivered its objectives | Storage, not truth (the inventor's own point) | 1 | [P] |
| 12 | Colombian state AI: IGAC **Col_Smart** (AI and automatic change detection for the multipurpose cadastre), DNP AI for cadastre updates, and a **URT** AI tool that reads restitution rulings (Mar 2024); Uniandes AI plus satellite in support of Decree 148/2020 | The state is building its own AI for cadastre and restitution | Not adjudication, but a procurement competitor for the same buyer | 1 | [P] |
| 13 | AAA-ICDR **AI Arbitrator** (3 Nov 2025) | Drafts awards in documents-only construction arbitrations; a human arbitrator reviews and issues the binding award | The "AI court plus human signature" pattern, in another domain | 1 | [P] |
| 14 | Brazil's remote-sensing titling (the Terra Legal law allows remote inspection up to four fiscal modules; a decree extended it; MP 910 of 2019) | Titling based on satellite inspection instead of a field visit | The policy twin of the Sky Witness. Environmentalists called it a safe-conduct for *grilagem* (land grabbing) | 1 (and the key ethics precedent) | [P] |
| 15 | Bold, Argentina | Turns Earth-observation data into credit intelligence for Latin American lenders (BBVA Argentina) | Sky Witness for credit, on farms | 1 | [P] |
| 16 | Research: PROClaim and ACAL (2026); **EarthRecord** (arXiv 2611.12934, 6 Nov 2026: 12 multimodal agents on four decades of Landsat, MODIS, VIIRS and Sentinel-2); KhatianDoc (arXiv 2609.03597, Sep 2026) | Courtroom-style multi-agent verification; agents doing land-change analysis; MLLMs reading land records | The method has roots, and the two 2026 benchmarks are warnings for feasibility (§4) | 1 | [C] for EarthRecord and KhatianDoc |
| 17 | Proposals: Victoria (Australia) LSB AI-enabled ODR for low-value land disputes; Bihar's AI committee for land disputes; LandScope (Devfolio: AI and NFTs for boundaries and ownership) | Proposals and hackathon projects | One ingredient each | 1 | [P] |
| 18 | Name check: "Living Title" | No exact company or product found. Title App (HOM DAO) sells a "title monitoring subscription", close to the "living" monitoring line | Low naming risk | — | [U] (one search) |

### 1.2 What survives, and the claims to drop

**Survives** [U, an absence across 50 searches]: nobody was found combining (a) per-claim **advocate-versus-adversary** agents with (b) independent witnesses covering imagery history, document forensics, registries and neighbours, (c) a statutory hard stop for restitution, displacement and ethnic territories, and (d) a probability for a human officer to sign.

**Drop these claims, or they will be shot down on stage:**
- "The first AI that lets a bank lend against an informal home." DigiDeeds already sells neighbour-verified informal home data to banks and bureaus, and Lightstone is building imagery-based informal-ownership intelligence for lenders. Both date from Oct 2026.
- "The first AI land investigator." TitleTrust already does it on title fraud.
- "Satellite history as proof of possession is new." It is routine in Indian cities and courts, and it is used against residents.
- "Never solved because investigators were expensive." Rwanda regularised about 11.4M parcels for roughly $6 each through community-based systematic adjudication. The binding constraint is procedure and politics, not investigator cost (§2).

---

## 2. Business model: is the money real?

### 2.1 The revenue sits almost entirely on the weakest link

The concept's worked example of one lender customer ($360k from dossier pulls, $75k from origination, $22k from monitoring, total $457k) is **100% lender-side**. Agency fees in Colombia total about $17M across the entire remaining backlog (490k cases × $35, the concept's own arithmetic) [C on its numbers]. So the "financially super solid" claim rests on proof turning into collateralised credit. The evidence says that link is weak:

| Evidence | What it shows | Label |
|---|---|---|
| **SVAMITVA** (India): 11,147 loans worth ₹1,713 crore disbursed against property cards (Rajya Sabha written reply, 5 Aug 2026) https://www.newkerala.com/news/a/330-lakh-villages-mapped-under-svamitva-scheme-rs-193.htm, against roughly 3 crore (Jan 2026 government figure) to 3.14 crore (IIM Ahmedabad evaluation) cards issued | A **state-issued** record, drone-surveyed and accepted by banks, has backed loans for about 0.04% of the cards issued. The IIM study does find credit uptake about 6.5% higher, so proof helps at the margin, but it does not create a mortgage market | [C] loans; [P] card count; ratio computed |
| Galiani and Schargrodsky (Argentina, urban titling natural experiment) | Credit effects "modest". The IDB's summary: title is "necessary but not sufficient" for credit | [P] |
| Field and Torero (Peru) | "No evidence" that legal property rights improved access to formal credit (IDB summary). In Lima, Calderón found no link between registration and private bank lending | [P] |
| Colombia: Finagro's FAG guarantee covers up to 80% of a small producer's loan precisely so that people **without mortgageable assets** can borrow (from Banco Agrario or a private bank) | The lender's real substitute for property collateral already exists and is state-backed | [P] (secondary source) |
| Colombia: a mortgage needs a registered title (folio de matrícula). Plots adjudicated from public land cannot be split below the family farm unit (UAF), and cannot pass to a buyer whose holdings would then exceed a UAF (Ley 160 of 1994, art. 72). *Patrimonio de familia* homes cannot be seized except by the bank that financed them | A "probability of possession" is not collateral; a bank cannot foreclose on 0.94, and the pool of buyers for repossessed adjudicated land is legally narrowed | [P] |
| Colombia: a restitution ruling orders the registry to cancel liens, limitations, tenancy titles, leases, *falsa tradición* and precautionary measures registered after the dispossession, plus third-party real rights debated in the process (**Ley 1448 of 2011, art. 91, literals d and n**) | A loan made against a plot later restituted can lose its security. This is a direct liability for the lender line | [C] |

### 2.2 What comparable services cost per parcel

| Benchmark | Cost | Label |
|---|---|---|
| Rwanda land tenure regularisation (11.4M of about 11.5M parcels demarcated in under 3 years) | US$5.47–6.48 (DFID Evidence on Demand), under US$6 (World Bank), US$8 (JICA-RI) per parcel | [P] |
| India SVAMITVA (drones, GIS, CORS) | ₹566.23 crore estimated total cost (2021) ÷ about 3 crore cards ≈ **₹19, roughly US$0.2 per card** | [P] (2021 budget estimate; state costs excluded) |
| Colombia, USAID Land for Prosperity mass parcel sweep | **COP 1,080,376 per parcel** in Puerto Lleras (about US$270 at an assumed COP 4,000/US$), down 72% from the former agency's COP 3,802,639 baseline (about US$950) | [P] (USAID-affiliated site) |
| India lender-side title diligence | Landeed lawyer-signed report ₹4,999–9,999 (about US$57–114); Squareyards title search ₹1,500 (about US$17) | [P] |
| Title insurance (US) | About 0.25–1% of the purchase price. On a US$5,000 informal home that is a US$12–50 premium, so the "insurer commission" line is pennies | [P]; computed |
| Meridia Verify | No public per-farm price; sold B2B, with subsidised access through Rabo Foundation | [P] |

**Reading.** At $35 a case, LIVING TITLE is cheap against Colombia's ~$270–950 per parcel, but it replaces only the desk-review slice. The law still requires a cadastral authority's certified plan and a **mandatory judicial inspection with an expert** (Ley 1561, arts. 11 and 15) [C], and in the ANT's procedure field data collection still happens. Systematic programmes (Rwanda, SVAMITVA, Colombia's own *barrido predial*, the sweep run under its rural property plans, the POSPR) are far cheaper per parcel than demand-driven, one-claim-at-a-time cases: in Colombia alone, USAID's sweep cut the cost per parcel by 72% against the old agency's baseline. That is why the field moved to sweeps [P]. A **per-claim** product sells into the procedure the field has been abandoning.

### 2.3 Commercial risks, ranked

1. **The named buyer just changed hands and froze the task.** Abelardo de la Espriella took office on 7 Aug 2026. Lina María Garrido was named ANT director (Decree 1149, 10 Aug 2026). On 13 Aug, Agriculture Minister Indalecio Dangond announced a **90-day suspension of land delivery and titling** over alleged irregularities, with 100 ANT properties (worth over COP 110,000 million) under review [P]. Whether titling has resumed since mid-November is unknown [U]. The previous government's own numbers are contested: its transition report shows only 98,148 ha with definitive registration against the 1.5M ha Land Fund goal, about 7% (Agronegocios, 31 Jul 2026) [C]. That figure concerns land distribution, not formalisation; La Silla Vacía puts formalisation at 38% of a 3.97M ha goal at 30 Jun 2026 [P].
2. **Government procurement plus home-grown AI.** IGAC (Col_Smart), DNP and URT are building their own AI tools [P]. Public procurement in Colombia runs on SECOP cycles [P], and a new administration resets priorities.
3. **Liability with no way to price it.** A wrong formalisation on restitution land can be annulled, the lender's lien cancelled (art. 91), and the state exposed. The "calibration moat" needs outcome data (reversals, defaults) that do not exist at launch, so an insurer cannot price the risk either.
4. **Collateral that is hard to enforce.** Small Colombian loans run on FAG guarantees, not mortgages. Protected family homes and restrictions on adjudicated public land limit foreclosure. Repossessing homes in informal settlements is politically fraught [P].
5. **Free-to-user competitors.** DigiDeeds gives the record away and monetises the data, which undercuts a $15 pull [C].
6. **Donor money.** USAID's Land for Prosperity was a major funder of Colombian formalisation; whether that stream survived 2025 is unverified [U].

**Money verdict.** A determination fee paid by agencies is real but small, slow and politically exposed. The lender, monitoring and insurance lines, which carry the "financially super solid" claim, rest on a titling-to-credit effect the evidence does not support, on collateral Colombian law shields, and on a lien a restitution judge can cancel. **KILLED as written.**

---

## 3. Ethics and law

### 3.1 The legal weight of an AI probability in Colombia

| Point | What the law says | Effect on LIVING TITLE | Label |
|---|---|---|---|
| Who decides under Ley 1561 of 2012 | A **judicial** "proceso verbal especial" before the Juez Civil Municipal (arts. 5 and 8) | The officer in the demo is not the decider for private-land possession; a judge is | [C] |
| What must be proven | Possession that is "pública, pacífica e ininterrumpida": 5 years (regular) or 10 (irregular) for rural plots up to one UAF (art. 3); urban plots up to 250 minimum wages in cadastral value (art. 4) | P(possession since year Y) maps onto one element only | [C] |
| Exclusions (art. 6) | No baldíos or imprescriptible land; no plot under restitution or in the dispossessed-land register; no protected areas, high-risk zones, Indigenous reserves or Afro-Colombian collective lands; **no plot in a zone declared at imminent risk of forced displacement unless the possessor appears in the displacement report**; no illicit use | The concept's hard stops are already statutory, which supports them but means they are not novel | [C] |
| Mandatory steps | The judge must consult the POT, displacement committees, the land agency, IGAC, the Fiscalía and the dispossessed-land register (art. 12), and **must inspect the property with an expert** (art. 15). The claimant attaches the registry certificate, evidence of possession and a certified plan (art. 11) | AI output enters at most as "evidence of possession" (art. 11b), weighed by a judge after a site visit | [C] |
| Land without a registry record | Presumed **baldío** and imprescriptible, so it cannot be acquired by possession (T-488/2014; SU-288/2022; CGP art. 375.4); only ANT adjudication with eligibility tests applies | For every informal plot on presumed public land, a "possession probability" is legally irrelevant | [P] |
| The ANT's single procedure (Decree-Law 902/2017) | An opposition moves the case to a judge (arts. 46–47) | Contested cases, the interesting ones, leave the agency | [P] |
| AI in adjudication | Constitutional Court **T-323/2024**: a judge may use generative AI, but it cannot replace the judge, and transparency and accountability apply. The Judicature Council was ordered to issue guidelines | The design's "human signs" gate is necessary but not sufficient; the reasoning must be the human's | [P] |
| AI statute | No AI law yet. Bills 025/2026C, 065/2026S and 138/2026S are pending, with risk tiers, impact assessments and human oversight; credit is a named high-risk area | Lender use would likely be high-risk once a law passes | [P] |
| Victims' burden of proof | Ley 1448 art. 5 sends burden of proof to art. 78, which reverses it in the victim's favour (cited in T-102/2026) | An engine that rewards visible occupation runs against the statutory presumption | [C] art. 5 cross-reference; [P] content |

### 3.2 Red lines (each one kills a specific use)

1. **Never turn years of visible occupation into a possession score in conflict-affected areas.** Imagery shows who occupied a plot, not by what right. Since the displacement, the occupant may be the person who displaced the owner, or a "second occupant", a figure Ley 1448 does not expressly regulate (T-315/2016) [P]. The register hard stop only catches claims that were filed, and victims' pending requests are themselves litigated (T-207/2026) [P].
2. **Never output a possession probability on land with no registry history.** It is presumed public land (§3.1).
3. **Never call the number "calibrated" before outcome data exist.** Google's Open Buildings temporal presence values are explicitly **uncalibrated** [C]. In EarthRecord, when one satellite's data were altered, about half of the agents' correct answers followed the alteration [C]. A "0.94" on screen invites automation bias in an officer and a lender.
4. **Never award possession to one person where a spouse or co-heirs hold rights.** Ley 1900 of 2018 makes rural women a priority for adjudications. A World Bank annex notes that Colombian collection forms often have no field for a second titleholder [P]. Possession by one heir in an unsettled estate is not exclusive ownership [P].
5. **Never let the output be the decision**, and never deploy a claimant-facing portal without anti-impersonation measures. The ANT warned in Feb 2026 of fake officials charging up to COP 2M in 25 departments [P].

### 3.3 How land grabbers would game it

- **Manufacture the sky evidence:** occupy, clear and build quickly. Rural invasions were reported in Magdalena, Cesar, Sucre and Casanare in Feb 2026 [P]. The "roof appears in 2018" timelapse rewards whoever builds first.
- **Split the land among front men** to stay under the UAF cap. Imazon's critique of Brazil's remote-sensing titling describes exactly this use of straw owners [P].
- **Coerce the neighbours.** A collusion check that catches identical wording does not catch testimony coerced in different words. Javeriana Cali counted 57 incidents of threats and dispossession against land beneficiaries between 2023 and Jul 2026 [P].
- **Exploit the archive gaps.** Wayback capture dates are irregular (§4), so an adversary who knows the archive can time occupation between captures.

### 3.4 What responsible-AI and land-rights experts would say

- Krishnan (SSRC, 2025): satellite imagery is presumed truthful and uncontestable but is not, and it should not serve as definitive proof of possession, least of all when residents cannot examine it [C].
- A 2026 special issue on African land digitalisation (Burkina Faso, Cameroon, Ghana, Kenya, Mali): digital systems favour statutory, individualised, market-oriented rights over customary ones [P].
- Thomson Reuters Foundation and Land Portal: digital mapping can shut out women and older people [P]. Global Voices (Apr 2026): AI tools can become "forces of land expulsion" for small farmers without transparency [P].
- The pitch line **"An AI court that tries to prove you don't own your home"** is the exact posture these critics describe. A land-rights expert in the room will hear it as "the state's AI against squatters".

**Ethics and law verdict: WEAKENED.** It survives as decision support on private land with a registry record, outside conflict zones, with a judge deciding. It dies as a lendable probability, on presumed public land, or in restitution zones.

---

## 4. Feasibility in 4 days

### 4.1 Imagery endpoint tests (run 29 Nov 2026, generic User-Agent)

Test point: Altos de Cazucá, Soacha (an informal settlement next to Bogotá), 4.5850 N, 74.1800 W; Web Mercator tile z17, row 63864, column 38527.

| Endpoint | Result | Label |
|---|---|---|
| Esri Wayback config (`s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json`) | HTTP 200, no key: **199 releases from 2014-02-20 to 2026-11-18** | [C] |
| Wayback tiles (`wayback.maptiles.arcgis.com/.../tile/{release}/17/63864/38527`) | The 2014-02-20 release served a 256 px JPEG directly. The releases I requested for 2017, 2020, 2023 and 2026 each returned **HTTP 301 to an earlier release**: 2016-12-20, 2019-04-03, 2022-08-31 and 2026-08-05 respectively. Following one redirect returned a JPEG whose hash differs from the 2014 tile. Because Wayback stores a tile only in the release where it changed, this points to at least five distinct images at this spot, and the redirects double as a free change log | [C] redirects and hashes; [P] the five-image inference |
| Wayback metadata (`metadata.maptiles.arcgis.com/.../World_Imagery_Metadata_{yyyy_rnn}/MapServer/6/query`) | 2014 release: captured **2006-02-11**, QuickBird, 0.6 m. 2026-08 release: captured **2024-01-29**, WorldView-3, 0.3 m (credited "Vantor"). Capture dates reach back before 2014, but they are irregular and the newest is about two years old | [C] |
| Sentinel-2 via Earth Search STAC (AWS, no account) | No L1C or L2A scenes at the point for 2015–16; the earliest L2A scene returned is **2017-02-03**. On the first results page (136 scenes, more pages exist): 2017 had 38 scenes, 4 under 20% cloud; 2018 had 98, 5 under 20% cloud | [C] |
| Sentinel-2 via Planetary Computer STAC (no account to search) | L2A from **2015-12-11**. 2016: 31 scenes, **none** under 20% cloud, 9 under 40% | [C] |
| Google Open Buildings 2.5D Temporal (Earth Engine catalogue) | Annual 2016–2023, 4 m effective resolution (0.5 m rasters), covers Latin America and the Caribbean. Access through Earth Engine **or direct download from Google Cloud Storage via a Colab notebook**. CC-BY 4.0 or ODbL. Presence values are uncalibrated | [C]; coverage of the chosen Colombian point [P] |

**What this means for the build.**
- A dated high-resolution timelapse (2006 → 2024) is free and keyless for a prototype, and Wayback's 301 redirects and metadata layer make a "when did this tile change" tool easy to write as an MCP tool. Commercial use falls under Esri's Master License Agreement, so a real product needs a licence [P].
- Sentinel-2 at 10 m cannot resolve one small roof (a 10 m pixel is 100 m²) [P]. It suits cultivation and land-cover history for rural plots. In the Andes, clear scenes are scarce: zero under 20% cloud for all of 2016 at the test point.
- Mock registries, synthetic contracts with anachronisms and a restitution-register stub are ordinary work for a coding agent in a day [P].

### 4.2 Two problems the plan does not yet solve

1. **The budget.** By the concept's own estimate of $2.5–3 per case, 14 cases × 3 iterations = 42 runs = **$105–126** before the LLM judge and any debugging, against about $50 [C arithmetic on the concept's numbers]. Fix it by putting witnesses on Haiku and the adversary on Sonnet, using one arbiter sample with extra samples only on borderline cases, caching the case record, and running v2 and v3 on the hard subset only.
2. **The demo coordinate.** The stage moment ("bare earth until 2018, then a roof") needs a real place where capture dates bracket the change. Wayback metadata makes this a 2–4 hour search [P]. Use a non-residential change (a warehouse or public works), so real families' homes are not cast as "squatters" or "forgers" on stage.

**Model risks to test early.** EarthRecord shows agents struggle when the answer needs mapping from the imagery itself [C]. KhatianDoc shows multimodal LLMs scoring zero on 39.3% of questions about handwritten Bengali land records [C]. Spanish typed and handwritten contracts are easier, but the Paper Witness's anachronism claims must come from deterministic tools (ID formats, municipality names, stamp formats by year), not from the model's memory.

**Feasibility verdict: SURVIVES**, once the evaluation is re-costed and the coordinate is chosen on day 1.

---

## 5. The closest prior art (short list with URLs)

1. DigiDeeds (lender-facing informal home records, neighbour-verified, score sold to banks and bureaus): https://techcentral.co.za/digideeds-jaco-carstens-informal-homes-data/287662/
2. Lightstone (imagery-based formalisation of the ~60% of records outside the registry, for lenders): https://www.businessday.co.za/companies/2026-10-09-lightstone-targets-formalisation-of-60-of-property-ownership-records/
3. TitleTrust (an orchestrated forensic and geospatial land-fraud investigator with a risk score): https://dev.to/wolfof420street/i-built-an-ai-land-fraud-detector-for-kenya-heres-the-full-engineering-story-4n5
4. Historical imagery as proof of a settlement's age in India: https://just-tech.ssrc.org/articles/seeing-settlements-from-space/
5. Landeed Terra (AI title diligence for property-backed lending): https://www.landeed.com/banks-and-nbfcs
6. SatSure (satellite farm verification for banks): https://www.satsure.co/?p=2572
7. E-DEED (AI and satellite valuation certificates): https://www.bizcommunity.com/article/ai-and-blockchain-make-property-dreams-a-reality-in-south-africa-738482a

---

## 6. The single most important change

**Point the adversary at protecting the absent party, and sell a pre-signature dispossession audit to the land agency instead of a lendable probability to banks.**

Concretely, the court keeps its witnesses, guardian and arbiter, but the adversary's client becomes **the person who is not in the room**: the family displaced in 2003, the wife whose name is not on the paper, the co-heirs, the collective territory. Its job is to find any reason the file must not be signed yet. The output is no longer P(possession). It is a reasoned audit attached to the officer's or judge's file, with three outcomes: clear to proceed, field visit needed, or refer to restitution. Banks leave the pitch; they can use signed titles later.

Why this one change answers every front:
- **Money.** The buyer exists today and wants exactly this: the new government froze titling over irregularities and is reviewing 100 properties [P]. Multilateral-funded cadastre and titling programmes (World Bank US$100M and IDB US$50M for Colombia's multipurpose cadastre) carry safeguard obligations [P]. Pricing becomes per file inside an existing procedure, with no dependence on the titling-to-credit link that §2.1 shows is weak.
- **Law.** An audit flag needs no legal weight. The officer or judge still decides, consistent with T-323/2024 and the inspection in Ley 1561 art. 15.
- **Ethics.** It inverts the dispossession risk. Evidence of occupation becomes a reason to look for the displaced, not a reward for the occupant.
- **Novelty.** None of DigiDeeds, Lightstone, E-DEED, TitleTrust or Landeed argues for absent parties.
- **Stage.** The same timelapse gets a sharper twist: the roof appears in 2018, the sealed register shows a family displaced from the plot in 2003, and the court stops the title. The new line: *"Before the state signs your land away, an AI court argues for the family that isn't in the room."*

The trade-off is honest: the "$10 trillion of dead capital" story shrinks to a land-governance story. But the dead-capital half is the half that dies on the evidence, so nothing that would have survived is lost.

---

## 7. Sources used (beyond those in the tables)

- Rwanda costs: https://www.gov.uk/dfid-research-outputs/rwanda-land-tenure-regularisation-case-study ; https://www.theigc.org/wp-content/uploads/2019/03/Land-tenure-regularisation-the-case-of-Rwanda-March19-FINAL.pdf
- SVAMITVA cost (2021 parliamentary answer): https://rsdebate.nic.in/bitstream/123456789/716850/1/PQ_253_19032021_U2824_p394_p394.pdf ; cards: https://www.lokmattimes.com/technology/svamitva-scheme-enables-nearly-3-crore-property-cards-in-over-184-lakh-villages-govt-2/amp ; https://theprint.in/india/svamitva-maps-3-3l-villages-unlocks-rs-135l-cr-in-rural-land-value-study-showcased-at-wb-meet/2919054/
- USAID Land for Prosperity cost per parcel: https://land-links.org/project/land-for-prosperity-activity
- Titling and credit: https://www.iadb.org/en/news/property-rights-poor ; https://econpapers.repec.org/paper/idbovewps/0705.htm ; https://www.lincolninst.edu/publications/articles/mystery-credit/
- FAG guarantee: https://colombiatramita.co/bancario-financiero/credito-banco-agrario/
- Ley 1561 of 2012 (Procuraduría copy): https://apps.procuraduria.gov.co/gd_1952/docs/l1561012.htm
- Ley 1448 of 2011 (art. 91): https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=43043
- T-323/2024: https://www.corteconstitucional.gov.co/relatoria/2024/T-323-24.htm ; SU-288/2022: https://www.corteconstitucional.gov.co/relatoria/2022/su288-22.htm ; T-407/2017 (on T-488/2014): https://www.corteconstitucional.gov.co/relatoria/2017/t-407-17.htm ; T-102/2026: https://www.corteconstitucional.gov.co/relatoria/2026/T-102-26.htm ; T-207/2026: https://www.corteconstitucional.gov.co/relatoria/2026/T-207-26.htm
- Colombia AI bills: https://www.asuntoslegales.com.co/analisis/ivan-dario-marrugo-4092298/colombia-sin-ley-de-ia-la-ultima-legislatura-de-este-congreso-arranca-con-una-deuda-pendiente-4186611 ; https://oecd.ai/en/dashboards/policy-initiatives/artificial-intelligence-bill-in-colombia
- ANT and government change: https://www.larepublica.co/economia/lina-maria-garrido-fue-nombrada-directora-de-la-agencia-nacional-de-tierras-4455836 ; https://www.minuto60.com/politica/ministerio-agricultura-suspendera-entrega-tierras/13480 ; https://www.agronegocios.co/agricultura/minagricultura-revisa-100-predios-de-la-ant-con-presuntas-irregularidades-millonarias-4523265 ; https://www.agronegocios.co/agricultura/tras-empalme-se-conocio-que-la-ant-solo-formalizo-7-de-las-hectareas-que-prometio-4448395
- Invasions, threats and fraud: https://www.infobae.com/colombia/2026/03/02/presidente-de-fedegan-alerto-sobre-presuntas-invasiones-ilegales-advirtio-que-la-ant-podria-expropiar-tierras/ ; https://www.javerianacali.edu.co/sites/default/files/2026-07/contrareformismo_agrario.pdf ; https://www.infobae.com/colombia/2026/02/04/alerta-por-estafa-masiva-en-la-ant-mafias-de-falsos-funcionarios-cobran-hasta-2-millones-a-campesinos-por-tramites-gratuitos/
- Brazil remote titling: https://www.folhavitoria.com.br/economia/governo-dara-escritura-a-ocupacoes-na-amazonia-apos-vistoria-a-distancia/ ; https://www.nationalgeographicbrasil.com/meio-ambiente/2019/12/mudanca-na-regularizacao-fundiaria-pode-estimular-grilagem-diz-pesquisadora
- Women's land rights (World Bank annex): https://documents1.worldbank.org/curated/en/783321527706349941/pdf/Anexo-tematico-II-Sobre-derechos-de-las-mujeres-a-la-tierra.pdf
- Expert views: https://data.landportal.info/es/node/88273 ; https://globalvoices.org/2026/04/23/between-the-algorithmisation-of-territories-and-the-monoculture-of-data-are-there-paths-towards-ai-that-respect-rights-and-life/
- Benchmarks: https://arxiv.org/abs/2611.12934 ; https://arxiv.org/abs/2609.03597 ; https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings-temporal_v1
- AAA AI Arbitrator: https://www.adr.org/news-and-insights/ai-arbitrator-faq/
- Colombian state AI: https://www.portafolio.co/economia/gobierno/igac-lanza-col-smart-la-tecnologia-que-transformara-el-catastro-multiproposito-en-colombia-629754 ; https://www.rtvcnoticias.com/colombia/unidad-de-restitucion-de-tierras-se-apoyara-en-la-inteligencia-artificial-para-ayudar
- Esri terms: https://community.esri.com/t5/arcgis-image-server-questions/arcgis-online-basemap-imagery-licensing/m-p/257788
