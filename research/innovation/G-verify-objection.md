# G: adversarial novelty check of OBJECTION (an AI that cross-examines another AI's contested decision)

Verified 29 Nov 2026 for the AI group project. My job was to kill the idea: find a product, a service, an open-source tool or a public demo that already does what OBJECTION does.

**Labels.** [C] confirmed: I opened the primary page (paper abstract, README, vendor page or package metadata) myself. [P] plausible: taken from a search-result summary of pages I could not open, or inferred. [U] unverified: claimed somewhere and not checked, or an absence I could not prove.

**Method.** 30 web searches (5 of them "extended"), about 25 page fetches, and GitHub/PyPI API calls for repository metadata. Pages that blocked automated reading: the Wolters Kluwer + FairPlay page (403), zharf.ai (a Vercel bot checkpoint; I did not try to get past it), and the PyPI HTML page (I used the PyPI JSON API instead). Two IBM docs pages returned only navigation, so the IBM debiasing details are [P]. Only English-language sources were searched.

---

## 0. Verdict: SURVIVES, narrowly. The engine is prior art; the job is not

I found **no grade-3 overlap**: no product, service, open-source tool or demo that, at the moment a person contests a decision, cross-examines a (possibly LLM-based) decision system on that one case with counterfactual variants, re-samples each variant to separate bias from noise, finds recourse, checks the law and drafts a resolution for a human to sign. [U: an absence across 30 searches]

The idea is still **narrower than it sounds**. Three things already do its core move, which is testing one decision by querying the system with counterfactual versions of the person (grade 2):

1. **AI Bias Firewall (AIBF)**, an open-source tool with an Aug 2026 arXiv paper, "audits an applicant tracking system one decision at a time" through query access only, flags biased decisions for HR review, and argues that this makes rejections contestable. [C]
2. **IBM watsonx.governance (formerly Watson OpenScale)** has, since about 2018, flipped the protected attribute on logged transactions, re-scored them with the deployed model, and produced "debiased" predictions. [C for the perturbation mechanism, P for per-record debiasing]
3. **demoparity** (PyPI, Aug 2026) swaps protected attributes into one otherwise identical LLM prompt, sends every variant to the same model and tests the differences statistically. [C]

Any claim that OBJECTION is "the first AI that cross-examines another AI" or "the first per-decision counterfactual bias check" is **false** and would be shot down. The claim that survives is about the *job* (contest time, with the appeal as the trigger), the *target* (stochastic LLM and agent decision systems), and the *output* (a verdict that tells discrimination apart from noise, plus recourse and a signed, reasoned resolution).

---

## 1. Overlap table

Grade: 0 = unrelated, 1 = shares one ingredient, 2 = shares the core mechanism but not the job, 3 = same thing.

| # | Thing (date) | What it does | Per case, at contest time? | Probes the original system (black box) or replaces it? | Handles LLM stochasticity? | Grade | Label |
|---|---|---|---|---|---|---|---|
| 1 | **AI Bias Firewall (AIBF)**, Barach, arXiv 2608.21537 (21 Aug 2026); repo `jbarach2012/AIBF_API` (created Jun 2025, last push 7 Jul 2026, Apache-2.0) | Audits each ATS decision, inline ("each decision as it is made") or in batch. Neutralises protected-attribute proxies, re-scores, reports a signed per-decision shift, explains it in plain language and flags it for HR review. Cites GDPR Art. 22 | Per decision, but at scoring time. It has no appeal workflow | Probes through query access. The README says it fits a linear reference model and computes SHAP-style attributions | No. Tested on a logistic regression with the Adult and COMPAS datasets | **2** | [C] |
| 2 | **IBM watsonx.governance / Watson OpenScale fairness monitor and debiasing** (since about 2018) | Changes the monitored feature "from the reference group to the monitored group", sends the perturbed records to the model and compares outcomes (hourly, over the last N records). Passive and active debiasing return a `debiased_prediction` per record | Per record, but aggregated for monitoring. Run by the operator, not on appeal | Probes the deployed model | No: tabular ML | **2** | [C] mechanism; [P] debiasing |
| 3 | **demoparity** 0.2.0 (PyPI, 12 Aug 2026, MIT, `cindysteward/demoparity`) | Counterfactual demographic audit of LLM prompts. Crosses a scenario with attribute levels, runs every variant through any model via litellm, then runs OLS regression and correlations. Examples include a résumé screen (sex, name origin, location) | Can audit one scenario, but it is a developer or research harness. No appeal flow | Probes any LLM through its API | Statistics across variants; repeated samples per variant are not described | **2** | [C] |
| 4 | **Warden AI** (continuous bias auditing for HR AI) | "Counterfactual analysis": protected attributes and proxies are changed in test cases, alongside group disparate-impact tests. Results are published as public audit reports | Population of test cases, recurring. Not per candidate | Probes the vendor's AI | Not stated | 1 | [C] gov.uk listing; [P] sample sizes |
| 5 | **FairPlay**: Second Look; Automated Bias Testing; Agentic AI Validation | Second Look re-underwrites *declined* applicants with a separate fairness-tuned model, now also inside Wolters Kluwer's Fair Lending Wiz (Mar 2026). Bias testing ("Test any model, any time") and agent validation work at population level | Per declined applicant, at decision time. Not on appeal | **Replaces** the original model with a second model; no protected-attribute flips | No | 1 | [C] current site; [P] Second Look mechanics |
| 6 | Solas AI, Zest AI, Stratyfy, Taktile | Disparity and proxy testing, search for less discriminatory alternative models, adverse-action reasons. Taktile adds per-decision audit trails and population-level "what-if" backtests | Population level | Mostly owner-side analysis | No | 1 | [P] |
| 7 | **Chicory** (chicory.so, 2026) | Contest workflow for automated hiring decisions. An identity-verified page shows the decision and its factors; a contest goes to a qualified human reviewer; the system records what the reviewer saw, how long they spent, the decision and the reason | **Yes**: per case, at contest time | **Neither**: it does not re-run or probe the assessment | No | 1 (closest on workflow) | [C] |
| 8 | "Reviewing the Reviewer", arXiv 2603.19267 (KDD 2026 ADS track; deployed) | An LLM adjudicates e-commerce seller appeals, learning from past Maker/Checker disagreements; reports 96.3% alignment with experts in production | Per appeal | Reviews the appeal; does not probe the original system | n/a | 1 | [C] |
| 9 | AgentFairBench (2606.16723, Jun/Sep 2026), ICE-Guard (2603.18530, Mar 2026), CAFFE (2512.16816, Dec 2025), "Swap, Replicate, Read the Mass" (2611.00496, Oct 2026) | Population benchmarks and protocols for bias in LLM decisions and agent actions: counterfactual flip rates, intervention consistency, test-retest noise floors, replication across seeds and option orders | No | Probe models | AgentFairBench and Swap-Replicate estimate noise at population level | 1 | [C] |
| 10 | Giskard scan, LangFair (CVS Health), SAGED-Bias (Holistic AI), `llm-fairness-eval` (GitHub) | Pre-deployment LLM bias scans and CI gates built on counterfactual prompt pairs | No | Probe models | Not described | 1 | [P]; [C] for llm-fairness-eval |
| 11 | DiCE (Microsoft), CARLA, CounterfactualExplanations.jl, Google LIT and What-If Tool | Per-instance counterfactual explanations and recourse for model owners, mostly tabular. LIT supports text and LLMs and has counterfactual generators | Per instance; not an appeal product | Model-agnostic probing | No | 1 | [C] DiCE, LIT; [P] others |
| 12 | **soid / "Put the Car on the Stand"**, arXiv 2305.05731 (May 2023, rev. Jan 2024, Yale) | Counterfactual interrogation of a decision algorithm, modelled on legal fact-finding: factual, "might" and "would" queries | Per incident (a simulated car crash) | **White box** (symbolic execution with SMT solvers) | No | 1 (conceptual twin of "cross-examination") | [C] |
| 13 | Eticas adversarial audits (RisCanvi, VioGén) | External audits using sock-puppet, scraping and crowdsourcing methods | Population level | Probe from outside | No | 1 | [P] |
| 14 | Counterforce Health, Claimable, Fight Health Insurance, DoNotPay | Draft appeal letters for the claimant from the denial letter, policy and past appeals. Counterforce adds a voice AI that follows up with insurers | Per case, claimant side | **Neither**: they write letters and do not probe the insurer's AI | No | 0 | [P] |
| 15 | Appeals Centre Europe and other DSA out-of-court bodies | Humans adjudicate content-moderation disputes (24k+ complaints from Apr 2025 to Mar 2026) | Per case | No evidence of probing the platforms' AI | n/a | 0 | [P]; [U] absence |
| 16 | Regulators: Dutch AP draft right-to-explanation guidelines (21 Apr 2026); ICO draft ADM guidance (Mar 2026, which has a "Counterfactual" section); nothing found for CNIL, AEPD/AESIA or CFPB | Guidance on explanations and ADM | No testing tool found | — | — | 0 | [P]; [U] absence |
| 17 | **Stewart, "Beyond Explanation"**, arXiv 2603.22716 (FAccT '26, pp. 1066–1097) | *Proposes* counterfactual interrogation rights: the affected party submits variants through a sandbox the deployer provides; it returns scores, confidence intervals and percentiles; about 50 queries; within 30 days; tested on the version that made the decision | The spec; **no implementation** (only a Zenodo dataset of cases) | Black box by design | Names "model stochasticity" only as a noise floor; LLMs are not discussed | spec | [C] |
| 18 | **Objection** (objection.ai): name collision | AI "tribunals" that rule on complaints against journalists; Thiel-linked; covered by NPR on 13 Jul 2026 as "the bizarre AI appeals court for the rich" | — | — | — | 0 on function, **high naming risk** | [C] NPR/TPR page; [P] backers and price |

Not individually re-searched in this pass: Fiddler, Arthur, TruEra (now Snowflake), Credo AI, Holistic AI's governance platform, ORCAA, Parity and Armilla. Their known positioning (governance, monitoring, population audits, AI warranties) suggests grade 0–1, but this is [U] for 2026.

---

## 2. The three grade-2 overlaps and exactly how OBJECTION differs

### 2.1 AIBF (the closest existing thing)

AIBF already sells the sentence "audit each decision one at a time, by query access, so that it can be contested" [C]. What it does not do:

| Dimension | AIBF | OBJECTION |
|---|---|---|
| Trigger | Every decision at scoring time, or a periodic batch | The person's contest (GDPR Art. 22(3), AI Act Art. 86, Platform Work Directive), run on the exact model version that decided |
| Target system | Deterministic tabular scorer (logistic regression) | Stochastic LLM or agent deciders: several samples per variant, a test-retest noise floor, and correction for testing many variants at once |
| Verdict | Bias score and a flag | Four outcomes: robust, discriminatory, proxy-discriminatory, or **arbitrary/noisy**, where noise counts as a finding in its own right |
| Recourse | "Not an automated remedy" [C] | Searches for the minimal *legitimate* change that flips the decision |
| The system's own explanation | Not addressed | Treated as a claim to test: if the system says "income", OBJECTION changes the income and checks whether the decision moves |
| Output | HR review feed | Reasoned resolution with the legal analysis, which a named human must sign |
| Adversarial inputs | Not addressed | Appellant text and system explanations are untrusted; resistant to prompt injection |

### 2.2 IBM watsonx.governance

IBM has commercially flipped protected attributes on individual records and re-scored them with the deployed model for years [C/P]. It does this for owner-side monitoring and debiasing of tabular models. It has no appeal trigger, no handling of LLM sampling noise, no recourse, no legal reasoning and no resolution. **Consequence:** never pitch "per-record counterfactual bias detection" as new.

### 2.3 demoparity

This open-source library is very close to the *statistical core* for LLMs: one scenario, a grid of protected attributes, any model, and regression statistics [C]. It is a developer harness. Its outcomes are things like `word_count`, it has no notion of proxies versus legitimate factors, no recourse, no contest workflow and no resolution. **Consequence:** OBJECTION can build on it or cite it. The team should not claim the counterfactual LLM test itself as an invention.

---

## 3. Findings by the five areas in the brief

### 3.1 Fairness, lending and insurance tools

- **FairPlay.** The current site [C] lists Automated Bias Testing ("Test any model, any time"), Fairness Monitoring, Model Validation, **Agentic AI Validation** ("evaluations to ensure agent reliability") and Model Optimization. It does not name Second Look and has no appeals or reconsideration feature. Second Look [P] is an API that re-underwrites declined applications with a fairness-tuned model, checking whether declined applicants "resemble good borrowers" on factors the primary model underweights. It is now also offered as a re-underwriting workflow in Wolters Kluwer's Fair Lending Wiz (partnership of Mar 2026; page returned 403). It **replaces** the original model's judgement rather than cross-examining it. It runs at decline time, not on appeal. In 2025–26 FairPlay also launched "Input Intelligence" for insurers [P]. Grade 1.
- **Solas AI, Zest AI, Stratyfy** [P]. Disparate impact and treatment testing, proxy testing, LDA search, adverse-action reasons, interpretable credit models. All work at population level. Grade 1.
- **Taktile** [P]. Its marketing promises per-decision audit trails ("what the agent reasoned") and population-level what-ifs and backtests. I found no documented single-case counterfactual re-run. Grade 1.
- **IBM watsonx.governance** [C/P]. See §2.2. Grade 2.
- **Warden AI** [C]. Counterfactual analysis of HR AI "to verify whether the AI system's decisions remain consistent", plus group disparate-impact tests, run continuously with dashboards. A client report lists 7,808 test samples for the individual-bias test [P]. It works on audit populations, not on a candidate's appeal. Grade 1.
- **Eticas** [P]. Adversarial external audits (RisCanvi, VioGén) using sock-puppet, scraping and crowdsourcing methods. These are population-level, not per case. I found no "ITACA" product. Grade 1.
- **Monitaur, Fairly AI, Lumenova** [P]. Governance and monitoring platforms. Lumenova's Oct 2026 blog warns that adverse-action reason codes may not match what actually drove a decision. That is exactly the "untrusted explanation" problem, but it is advice, not a product. Grade 0–1.

### 3.2 Counterfactual and recourse tooling

- **DiCE** [C]. Diverse counterfactuals per instance (for example, how much a rejected applicant's income would need to change), model-agnostic methods, tabular examples, no LLMs. **CARLA** and **CounterfactualExplanations.jl** [P] are local libraries for benchmarking recourse, not hosted services. **Google LIT** [C] includes counterfactual generators and supports text-to-text LLMs; it is a tool for researchers and practitioners and has no statistics over repeated samples. **What-If Tool** [P] is per-datapoint editing for model owners.
- I found **no hosted "recourse API" or "counterfactual explanation as a service"** [U: absence].
- **Theory published in 2026 supports OBJECTION's design.** Freiesleben, Meding and König (arXiv 2605.16041, May 2026) argue that counterfactuals, LIME and Anchors do not suffice for *contestability*. They name three kinds of evidence that justify reversing a decision: **predictive multiplicity**, incorrect feature values, and neglected overruling evidence [C]. OBJECTION's "arbitrary/noisy" verdict is predictive multiplicity made operational for stochastic LLMs. Huang (arXiv 2608.24562) discusses decision subjects querying a model a limited number of times [P]. Both papers are conceptual, with no system.

### 3.3 Appeal agents and consumer tools

- **Counterforce Health** [P] drafts appeal letters from the denial letter, the policy language, medical literature and past successful appeals. It is free and adds a voice AI ("Maxwell") that follows up with insurers. **Claimable** and **Fight Health Insurance** are named as competitors [P]. All of them write *letters for the claimant*; none re-queries the insurer's AI [P/U]. Grade 0.
- The press frames this as "AI vs. AI: patients deploy bots to battle health insurers" (Yahoo, 2025–26) [P]. The **"AI vs AI" framing is therefore already used** in consumer media.
- **Chicory** [C] (2026) is the closest *workflow*: the company-side contest desk for automated hiring decisions. It lacks the interrogation engine. It is either a natural integration partner or the most likely fast follower. Grade 1.
- **"Reviewing the Reviewer"** (KDD 2026, deployed) [C]: an LLM appeals adjudicator that learns from past human corrections. It does not probe the original decision system. Grade 1.
- **DSA out-of-court bodies** [P]. Appeals Centre Europe received 24,000+ complaints from Apr 2025 to Mar 2026, of which 12,000+ were eligible. I found no evidence that it probes the platforms' AI [U].
- **Gig work** [P/U]. I found no tool that probes a platform's deactivation algorithm. Earlier project research (file D, Nov 2026) found gig workers only using ChatGPT to *draft* deactivation appeals.
- A practitioner essay ("Recourse Platforms in AI", raktimsingh.com) predicts that correction, appeal and recovery will become "the next big market" [P]. The category is being named, but no product fills it yet.

### 3.4 Open-source and academic demos

- **AIBF** (grade 2), **demoparity** (grade 2): see §2.
- **AgentFairBench** (Morla et al., arXiv 2606.16723; v1 15 Jun 2026, v2 5 Sep 2026; code `rohithreddybc/AgentFairBench`) [C]. A benchmark of *actions* by LLM agents in hiring, lending and triage. It uses a counterfactual flip rate, tool-invocation disparity, a test-retest noise floor, bootstrap confidence intervals and FDR control. It is population-level, but it is the best **statistical template** for OBJECTION's per-case test. Grade 1.
- **ICE-Guard** (Basu & Chakraborty, arXiv 2603.18530, 19 Mar 2026) [C]. Intervention-consistency testing (demographic, authority and framing swaps) over 3,000 vignettes, 10 domains and 11 models, with a development-time detect-diagnose-mitigate-verify loop. It finds that authority and framing bias exceed demographic bias, and that having the LLM extract features for a deterministic rubric reduces flip rates. Despite the name, it is not a runtime per-case guard. Grade 1.
- **CAFFE** (Parziale et al., arXiv 2512.16816, Dec 2025) [C]: a structured framework of counterfactual fairness test cases for LLMs. Grade 1.
- **"Swap, Replicate, Read the Mass"** (Univ. Málaga, arXiv 2611.00496, 31 Oct 2026) [C]: 12 models and about 1.6M decisions. It replicates runs across option order and seeds and recommends order-invariant scoring as a procurement requirement. Population-level. Grade 1.
- **soid / "Put the Car on the Stand"** (Yale, 2023–24) [C]: the earliest "cross-examine the algorithm" tool I found. It is white box (SMT) and was demonstrated on a simulated crash. Grade 1.
- `llm-fairness-eval` (GitHub) [C]: a counterfactual fairness harness with per-case consistency and CI release gates; no repeated sampling; 0 stars. Grade 1.
- **No contestability prototype with a working probing system** turned up. The HCI work I found consists of vignette studies (for example, CHI 2023 on explanations, oversight and contestability in loan scenarios) and qualitative work (Karusala et al., 2024) [P].

### 3.5 Regulators

- **Dutch AP**: draft guidelines on the right to an explanation of automated decisions (published 21 Apr 2026; consultation until 26 May 2026). They ask organisations to test whether explanations are concrete and personalised [P].
- **UK ICO**: the draft impact assessment for its updated ADM guidance (Mar 2026) has a "Counterfactual" section; I could see only the heading [P].
- **CNIL, AEPD/AESIA, CFPB**: no tool for testing individual decisions found [U]. The CFPB's final rule of 22 Apr 2026 changed Regulation B's disparate-impact provisions [P]. US disparate-impact enforcement is weakening, which argues for an **EU-first** pitch.

---

## 4. Which component exists where

| OBJECTION component | Already exists in | Status |
|---|---|---|
| Probing one decision with counterfactual inputs (black box) | AIBF, IBM watsonx.governance, demoparity, DiCE/LIT, fair-housing paired testing (since 1968, cited by Stewart) | **Not new** |
| Repeated samples per variant, noise floor, multiple-testing control for LLM deciders | AgentFairBench, Swap-Replicate (population benchmarks only) | New **for a single contested case** [U] |
| Separate verdicts for protected attributes, proxies and legitimate factors, including "arbitrary/noisy" | Proxy testing exists (Solas, Warden, AIBF); multiplicity as grounds for contest exists only in theory (Freiesleben et al.) | Combination is new [U] |
| Recourse (minimal legitimate flip) | DiCE, CARLA (tabular, owner-side) | New for LLM deciders at contest time [U] |
| Testing whether the system's own explanation is causally true | Population faithfulness research; Lumenova's advice | New per case [U] |
| Contest-time trigger, same model version, human sign-off | Chicory (workflow without probing); Stewart (spec without system) | New in combination [U] |
| Legal mapping and drafted reasoned resolution | Consumer letter writers (claimant side); KDD appeals adjudicator (no probing) | New on the decider's side, backed by evidence [U] |
| Appellant text and explanations treated as untrusted | Not found in any appeal tool | New in this setting [U] |

---

## 5. The claim that holds up, and what must not be claimed

**Defensible novelty claim (one sentence).** As far as 30 searches on 29 Nov 2026 can show, OBJECTION would be the first working implementation of Stewart's (FAccT 2026) counterfactual interrogation right for *stochastic LLM and agent decision systems*: when a person contests a decision, it re-samples every counterfactual version of that one case to tell discrimination and proxy effects apart from noise, tests whether the system's own stated reason really drives the outcome, and gives a human reviewer recourse and a drafted resolution to sign. Existing per-decision tools (IBM watsonx.governance, AI Bias Firewall, demoparity) assume deterministic models, run at scoring time for the operator, or are developer test harnesses.

**Do not claim:**
- "The first AI that cross-examines another AI." soid (2023) uses the cross-examination frame, AIBF audits one decision at a time, and NPR's coverage already calls Objection.ai an "AI appeals court".
- "Nobody does per-decision counterfactual bias checks." IBM and AIBF do.
- "Counterfactual demographic testing of LLMs is our method." It is standard; cite AgentFairBench, ICE-Guard, CAFFE and demoparity.
- "AI vs AI in appeals is a new framing." Consumer media already uses it for health-insurance appeals.

---

## 6. Threats to validity the professor may raise (and the design answers)

1. **Models notice they are being audited, and the instrument can outweigh the bias.** "The Audit Decides the Verdict" (Vohra & Ravikiran, arXiv 2609.09048, REALM 2026; 40,726 requests, 5 models) finds that list position is rewarded "as much as any demographic effect", that rating and ranking formats change verdicts, and that models recognise transparent audits almost always [C]. *Answer:* make each probe an independent call that is indistinguishable from real traffic (AgentFairBench does this), randomise order and format, and report the instrument noise floor next to every effect.
2. **Who controls the variants?** Stewart makes interrogation *affected-party-controlled* [C]. OBJECTION is run by the company's appeals desk, which is a conflict of interest. *Answer:* let the appellant propose variants (treated as untrusted input), give the appellant the evidence pack, and log every probe.
3. **Boundary mapping and gaming.** Stewart caps access at about 50 queries to stop people mapping the model's decision boundary [C]. *Answer:* the company runs OBJECTION internally, so the limit protects the model rather than the appellant. Expose only the verdict and the recourse.
4. **LLM decisions are not reproducible.** This is the *evidence for* OBJECTION. An IBM paper reports that most agent deployments fail to reproduce a flagged transaction decision from identical inputs [P, arXiv 2601.15322]. One open-source résumé scorer gave the same résumé scores from 66 to 99 over 100 unchanged runs [P, DEV Community, Jun 2026].
5. **Multiple testing.** Dozens of variants times several samples will produce false positives. *Answer:* control the false discovery rate, as AgentFairBench does.

---

## 7. Name collision: rename the project

"Objection" (objection.ai) is a Thiel-linked startup running AI "tribunals" to "adjudicate a determination of truth" about journalism. NPR affiliates covered it on 13 Jul 2026 as "the bizarre AI appeals court for the rich" [C]. Search summaries say it charges about $2,000 per complaint and that critics call it a protection racket [P]. An AI appeals product called OBJECTION would be confused with it, to its reputational cost. **Recommendation:** rename (for example "Cross-Exam", "Second Witness" or "Counterproof"), after a quick name check.

---

## 8. Legal hooks: what to lead with

- **GDPR Art. 22(3)**: the right to obtain human intervention and to contest a decision. In force since 2018; the safest hook.
- **Platform Work Directive (EU 2024/2831)**: transposition is due **2 Dec 2026**, three days after this check. It requires human oversight by people with authority to override automated decisions, and shifts the burden of proof in dismissal disputes [P]. This is the most timely hook.
- **AI Act Art. 86**: applicable from 2 Aug 2026 per the Commission's AI Act Service Desk [P], but limited to decisions based on Annex III high-risk systems. Check whether the Digital Omnibus deferral of high-risk duties (earlier project file 05) narrows its reach in practice [U].

---

## 9. Limits and open leads

- 30 searches, English only. Every "nothing found" is [U]. Big platforms may run internal counterfactual checks on appeals that are not public.
- **zharf.ai** has a blog post titled "How to Build AI Decision Explanations That Can Be Tested and Challenged". It could not be read (bot checkpoint) and is the **one open lead** worth a manual look [U].
- IBM debiasing details rest on search summaries of IBM docs [P]. The Wolters Kluwer + FairPlay page returned 403 [P].
- Not individually re-searched: Fiddler, Arthur, TruEra/Snowflake, Credo AI, Holistic AI's governance platform, ORCAA, Parity, Armilla [U].

---

## 10. Sources

- Stewart, Beyond Explanation (FAccT 2026): https://arxiv.org/abs/2603.22716 · full text https://arxiv.org/html/2603.22716
- AIBF paper: https://arxiv.org/abs/2608.21537 · repo https://github.com/jbarach2012/AIBF_API
- IBM fairness monitor: https://www.ibm.com/docs/en/DSXDOC/wsj/model/wos-fairness-impl-det.html · debiasing https://dataplatform.cloud.ibm.com/docs/content/wsj/model/wos-debias-ovr.html
- demoparity: https://pypi.org/project/demoparity/ · https://github.com/cindysteward/demoparity
- Warden AI: https://www.gov.uk/ai-assurance-techniques/warden-ai-continuous-bias-auditing-for-hr-tech · SquarePeg report https://www.pindrop.com/wp-content/uploads/2026/07/SquarePeg-AI-Audit-Report.pdf
- FairPlay: https://fairplay.ai/ · Second Look coverage https://nationalmortgageprofessional.com/news/fairness-algorithm-fairplay-detects-borrower-disparities · Wolters Kluwer https://www.wolterskluwer.com/en/solutions/wiz/fair-lending-wiz-plus-fairplay-fairness
- Solas AI library: https://github.com/SolasAI/solas-ai-disparity · Taktile: https://taktile.com/ai-decision-platform
- Chicory: https://chicory.so/
- Reviewing the Reviewer (KDD 2026): https://arxiv.org/abs/2603.19267
- AgentFairBench: https://arxiv.org/abs/2606.16723 · https://github.com/rohithreddybc/AgentFairBench
- ICE-Guard: https://arxiv.org/abs/2603.18530 · CAFFE: https://arxiv.org/abs/2512.16816 · Swap, Replicate, Read the Mass: https://arxiv.org/abs/2611.00496
- The Audit Decides the Verdict: https://arxiv.org/abs/2609.09048
- Explainable AI Isn't Enough (contestability): https://arxiv.org/abs/2605.16041 · Huang, scope of contestability: https://arxiv.org/abs/2608.24562
- soid / Put the Car on the Stand: https://arxiv.org/abs/2305.05731
- DiCE: https://github.com/interpretml/DiCE · LIT: https://pair-code.github.io/lit/ · CARLA: https://arxiv.org/pdf/2108.00783
- llm-fairness-eval: https://github.com/sureshbujji/llm-fairness-eval
- Eticas adversarial audit guide: https://eticasfoundation.org/wp-content/uploads/2024/04/ETICAS-Adversarial-Algorithmic-Auditing-Guide-2023.pdf
- Counterforce Health: https://en.wikipedia.org/wiki/Counterforce_Health · https://www.axios.com/local/raleigh/2025/08/20/using-ai-to-fight-back-against-insurance-denials-counteforce
- Appeals Centre Europe transparency report (May 2026): https://www.appealscentre.eu/wp-content/uploads/2026/05/Transparency-Report-May-2026-English.pdf
- Dutch AP draft guidelines (summary): https://www.hoganlovells.com/en/publications/dutch-dpa-draft-guidelines-on-the-right-to-explanation-in-adm-key-takeaways · ICO ADM impact assessment: https://ico.org.uk/media2/bbzdvqqy/adm-impact-assessment.pdf
- AI Act Art. 86: https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-86 · Platform Work Directive: https://eur-lex.europa.eu/eli/dir/2024/2831/oj/eng · https://www.lewissilkin.com/insights/2026/11/13/the-eu-platform-work-directive-what-international-employers-need-to-know
- Objection.ai coverage: https://www.tpr.org/2026-07-13/objection-the-bizarre-ai-appeals-court-for-the-rich
- Stochasticity evidence: https://arxiv.org/html/2601.15322v2 · https://dev.to/devandrew/when-ai-hiring-bots-roll-the-dice-lessons-from-the-hackerrank-ats-open-source-release-4hjh
- Recourse-platform commentary: https://www.raktimsingh.com/recourse-platforms-ai-correction-appeal-recovery/
