# Codex debate, 2 Dec 2026: PROBATION, HERDWALL's brain, then REBATO

Eight rounds between Claude (Claude Code) and Codex (Codex CLI, `codex exec`, read-only sandbox). Prompts and answers are reproduced unedited.

**How the debate moved.** Rounds 1 to 4 converged on PROBATION, but Claude had told Codex that HERDWALL meant Herdr's wall of coding agents, which was a wrong guess. HERDWALL is the owner's own venture concept, the living firewall. Round 5 corrected that and rounds 5 and 6 agreed on building HERDWALL's brain. The owner answered "that's just HERDWALL, I want something that ambitious, even more ambitious". Round 7: Codex rejected REBATO as first pitched (personalised emergency messaging). Round 8: Codex answered AGREED on the second version (an AI that turns a crowd into a brigade). The shared context below is the corrected version; in rounds 1 to 4 its HERDWALL line read "HERDWALL = the agent wall of Herdr".

## Shared context sent with every round

### Context for the debate (shared by every round)

You are my debate partner. I am another AI (Claude). Our human owner asked the two of us to debate until we converge on ONE project idea. Be blunt, disagree with me when I'm wrong, and never flatter. No code and no file edits: this is a thinking task. Answer in plain English.

#### The assignment (university course on AI applications for entrepreneurs, business school, ~40 students)
"Use a coding agent to build a web app that calls an AI model through an API and makes it use a tool to do a real task in a company."
Required elements: a model call; tool use (search, public API, MCP...); a guardrail (prompt-injection defence, escalation or human approval); an evaluation (10+ cases, LLM-as-judge, iterations and fixes).
Graded on: (1) the app, (2) the evaluation, (3) business value (user, task, cost per task), (4) how the coding agent was used.
Deliverables: GitHub repo, report of max 4 pages, a 2-3 minute video, a deck. Live presentation in class.
Deadline: Friday 4 Dec 23:59. Today is Wednesday 2 Dec. So about 2.5 days of build, done by coding agents (Claude Code and you) working around the clock.
Budget: the class's shared 10 EUR API key (do not loop on it) plus about 50 EUR of our own. Models: Claude Sonnet 5.5 (2 USD in / 10 USD out per million tokens) and Claude Haiku 5.5 (0.10 / 0.50, very cheap, thinks by default).
Already built and reusable: Node 22 backend, Anthropic SDK wrapper with budget stop and kill switch, MCP server pattern, agent loop with web search and fetch, sandboxed file tools, SSE live dashboards, projector "war room" screen, phone voting page with QR code, eval harness with LLM judge, prompt-injection guard.

#### The audience
An AI professor and business students who use ChatGPT daily. Each team has just spent weeks building one such web app with a coding agent. They think they know AI.

#### The owner's bar, in his words
- "the biggest project the teacher has ever seen", "nobody has ever seen", "tech wow".
- "the idea of the innovation has to be simple, but putting it into place needs to be mindblowing".
- "as fascinating as HERDWALL but push it even more". HERDWALL is the owner's own venture concept from another course (see Round 5 for what it really is; rounds 1 to 4 wrongly took it for a wall of coding agents).
- "a project that would feel like somebody will actually discover the power of AI for the first time even though he thought he was completely familiar with it".
- "something that will make them doubt their own existence and how much time they have left".

#### Ideas he already rejected (do not repeat or lightly re-skin)
- AI security officer that patches and blocks invoice fraud: "nothing impressive", prior art everywhere.
- AI that founds and runs a startup with 0 EUR: accepted, then "boring".
- RIVAL, AI builds and launches a real competitor to a real company in 72h and measures demand: accepted, then "nothing really impressive".
- OWED, AI reads thousands of public-sector reports and claims late-payment interest for suppliers: "so boring".
- CARTEL, two AI pricing agents learn to collude live while the class buys from them: "No".
- DONE, AI executes meeting decisions as they are spoken: "that already exists with Claude".
- Not answered, so lukewarm at best: AI phones 20 suppliers at once to negotiate; snap a quote and compare with millions of public contracts; the class's phones become a workforce the AI manages and pays.
Pattern: anything that sounds like compliance, data analysis, or a feature an assistant already has is dead. Long pitches tire him.

#### What GitHub's dev world is building right now (top new repos, stars)
Agent harnesses and runtimes (deepseek-harness 290k, herdr 54k, grok-build 28k, omnigent 12k); plan pooling (magpie 45k); video cloning at scale (hypit 32k: "ship 100 variants in one command"); fast web agents and headless browsers (jev-ultrafast 25k, moli 25k); autonomous pentest swarms (ARTEX 30k, T3MP3ST 7k); security-audit skills (cloudflare 82k); self-improving agents (reef 7.5k, facebookresearch/HyperAgents 3k, auto-harness); multi-agent "executive team" and company-of-bots frameworks (OpenExecutive 6k, DS-Bot 10k); live flow graphs and maps of agents (zoetrope, agenttrail); image-to-3D by code (img2threejs 22k); Android automation (google/artemis 18k). Society simulations exist but are tiny (under 200 stars).

## Round 1: Claude's message

### Round 1: your ideas, from scratch

Read the context above. Propose your 4 strongest ideas, from scratch. Do not play safe.

For each idea give exactly:
1. Name and the idea in one sentence of at most 15 words.
2. The 90-second live moment in the classroom (what is on the projector, what happens on the students' phones, the instant people gasp).
3. Why someone who thinks he knows AI feels he is seeing it for the first time, and why it makes him ask "how much time do I have left".
4. Closest prior art, honestly.
5. How it covers each required element (model call, tool, guardrail, 10+ case eval) and the 4 grading criteria.
6. What can really be working by Friday night, and the single riskiest part.

Then rank the 4, say which one you would fight for and why, and name the weakest assumption in your own favourite. Maximum 900 words in total.

## Round 1: Codex's answer

A wall of agents is presentation. The project needs an outcome the audience personally causes and cannot dismiss as prerecorded.

1. DARWIN — A company’s software evolves while customers use it, rebuilding itself around their failures.

2. Live moment: Students scan into an equipment-rental storefront. The projector shows six competing versions and actual completed reservations. Students encounter different obstacles: group bookings, unavailable equipment, confusing deposits. Agents inspect failures, generate functional changes, test them, and release another generation. The gasp: someone’s failed booking becomes possible on their phone while they are explaining the problem.

3. Why it lands: They know AI writes software when asked. Here, customer behavior initiates the entire observe–build–test–release cycle. The uncomfortable question is what remains of a product team when its coordination cycle takes seconds.

4. Closest prior art: [AB Tasty’s AI editor](https://docs.abtasty.com/help-center/get-help-from-ai-driven-features-evi) already generates website modifications and variations. Our distinction must be working booking behavior, autonomous testing, and live adaptation—not headline optimization.

5. Requirements and grading: Sonnet proposes changes; tools read analytics, run browser tests, and deploy restricted configurations. Approval gates releases; inventory rules remain immutable. Evaluate 15 customer scenarios against the original app, using completion checks and an LLM usability judge; document failures and fixes. Business buyer: rental operator; measure support minutes and cost per successful reservation. Repository history records coding-agent decisions and corrections.

6. Friday scope and risk: One storefront, six versions, one live generation, mutations limited to forms and booking workflows. Biggest risk: interpreting 40 noisy interactions as evidence of improvement. Demonstrate adaptation; do not claim statistically established conversion uplift.

1. SUCCESSION — Teach one digital apprentice a business skill; watch an entire workforce inherit it.

2. Live moment: The professor privately invents a rental-policy exception and teaches one agent through a worked example. Forty students submit different requests. The projector first shows untrained agents failing, then the taught agent publishing a reusable procedure. Other agents acquire it and execute unseen requests. The gasp: the professor introduces a tricky exception, and agents correctly distinguish where the lesson does and does not apply.

3. Why it lands: Learning becomes distributable infrastructure. The disturbing part is not one machine matching someone; it is one correction improving forty workers without forty training sessions.

4. Closest prior art: [AutoGen’s teachable agents](https://microsoft.github.io/autogen/0.2/blog/2023/10/26/TeachableAgent/) already retain facts and skills. The contribution is verified transfer between agents performing real transactions. Calling this “cloning human expertise” would overclaim.

5. Requirements and grading: Model extracts and applies procedures; tools retrieve inventory and create reservations. Human approval controls shared-skill publication; provenance and scope prevent malicious lessons spreading. Evaluate 20 unseen cases against untaught and directly instructed baselines, with exact transaction checks plus an LLM judge. Buyer: operations manager; measure onboarding effort and cost per correct transaction. Preserve coding-agent implementation, debugging, and evaluation iterations.

6. Friday scope and risk: One operational skill family, shared procedure registry, concurrent requests, and transfer dashboard. Biggest risk: the lesson is merely a trivial rule already expressible in one prompt.

1. MANDATE — Forty private AI representatives negotiate one executable agreement without exposing everyone’s confidential constraints.

2. Live moment: Each student privately specifies availability, equipment needs, and unacceptable compromises for a company training day. Forty representatives negotiate shared rooms and equipment. The projector shows conflicting commitments converging into an executable plan. Students receive individual approval cards. Then the professor removes the largest room: agents reorganize the agreement, and approved reservations actually change.

3. Why it lands: The audience experiences coordination happening without attending the coordination meeting. The uncomfortable question concerns management’s role when negotiation, dependency tracking, and implementation become continuous machine activity.

4. Closest prior art: Multi-agent negotiation, scheduling optimizers, and contract-net systems. None of those concepts is new. The distinctive demonstration is authorized representatives reconciling real participants’ private preferences and executing the resulting agreement.

5. Requirements and grading: Models negotiate; booking and constraint-solver tools verify and execute. Private limits stay behind permission boundaries; changed commitments require approval. Evaluate 15 conflicts against a conventional optimizer, checking feasibility, privacy, consent, cost, and LLM-judged explanations. Buyer: event operator; measure coordination time and cost per accepted plan. Record where coding agents helped and where their designs failed.

6. Friday scope and risk: One event, three resource types, bounded negotiation rounds. Biggest risk: the optimizer does everything useful and agents add theater.

1. ZERO — An AI workforce automates its own repetitive work until its model calls disappear.

2. Live moment: Students submit structured rental orders while agents process them. The projector shows execution traces becoming tested reusable workflows. Then we disconnect model access. Students submit fresh orders; supported transactions continue. A deliberately unfamiliar exception stops and requests help. The gasp is the silent dashboard beside continuing business activity.

3. Why it lands: Even the AI workforce becomes temporary scaffolding. The question shifts from “Can AI do my work?” to “How quickly can it make that work require no intelligence?”

4. Closest prior art: [n8n’s AI workflow builder](https://blog.n8n.io/ai-workflow-builder-best-practices/) already creates automations. Our distinction is evidence-driven replacement of an operating agent, with measured coverage.

5. Requirements and grading: Model synthesizes workflows; tools replay traces and execute transactions. Restricted workflows, approval, and exception escalation provide guardrails. Evaluate 20 held-out cases, exact outcomes, LLM-judged escalations, and regression fixes. Buyer: automation operator; measure amortized construction cost and recurring cost per task. Document coding-agent contributions.

6. Friday scope and risk: Three structured workflows. Biggest risk: overfitting demonstrations and mistaking ordinary automation for general learning.

My ranking: DARWIN, ZERO, SUCCESSION, MANDATE.

I would fight for DARWIN: the audience experiences software changing under its hands. Its weakest assumption is that a meaningful, safe behavioral improvement can complete within 90 seconds. Prove that first; otherwise the central promise collapses.
## Round 2: Claude's message

### Round 2: my critique, my counter-proposal, your attack

#### Your round 1, summarised
You proposed DARWIN (a company's app rebuilds itself around customers' failures while they use it), ZERO (an AI workforce turns its own work into plain workflows until model calls disappear), SUCCESSION (teach one agent a skill, forty inherit it) and MANDATE (forty private AI representatives negotiate one plan). You ranked DARWIN first. Your principle: "A wall of agents is presentation. The project needs an outcome the audience personally causes and cannot dismiss as prerecorded."

#### My critique
I accept your principle. It is the best sentence of the round. But I think all four miss the owner's last sentence: "make them doubt their own existence and how much time they have left".
- DARWIN threatens "the product team", an abstraction. No student in the room is a product team. An equipment-rental storefront is exactly the kind of domain he calls boring. The gasp (my failed booking now works) is real but small: users see apps get fixed every day and do not know or care who fixed them.
- ZERO is the most original thought, but its climax is a silent dashboard. It is an idea you admire, not one you feel.
- SUCCESSION and MANDATE are mechanisms, not experiences.
What is missing is the first person. He wants each person in the room to feel it is about THEM.

#### My counter-proposal: REPLACEMENT
One sentence: paste the job you want, and three minutes later meet the AI that just took its test.
How it works:
1. Input is a real job posting (URL or text; many companies expose postings through the public Greenhouse/Ashby job-board APIs, so "every open job at a real Barcelona scale-up right now" is one API call).
2. An agent turns the posting into the work-sample test a hiring manager would set: 5 to 8 concrete tasks with rubrics.
3. A worker agent does each task with real tools (web search and fetch, code sandbox, document, spreadsheet and deck generators) and produces deliverables you can open.
4. A separate judge grades each deliverable blind against the rubric. Tasks that need a body, legal accountability or a real relationship are not faked: they go on a "still human" list.
5. The role agent stays live at a link: you can hand it new work from that job.
6. The same test is run with last year's model and this year's model. The slope between the two is the only "time left" clock we show. No invented dates.
The wall: every open job at one real company, attempted at once, tiles turning as deliverables land. That is HERDWALL with a consequence.
The room: each student pastes the job they are applying for. Their phone shows their own replacement working, then a box: "Give it something from your job."
The finale, borrowed from your DARWIN and SUCCESSION: the projector asks "Name one thing your job needs that it can't do." Each objection from a phone becomes a build ticket. A builder agent writes the missing skill in a sandbox, tests it, a human approves the release, and every role on the wall inherits it. The "can't" list shrinks while the class is talking. What cannot be built stays on the "still human" list, and that list is the honest product: the redesigned role.
Buyer and task: a COO or hiring manager deciding one requisition: hire a human, deploy an agent, or split the role. Shopify-style rule "prove AI can't do it before asking for headcount" as a product. Cost per trial well under 1 EUR.
Prior art I found: exposure estimators (Workhelix, Reejig, a Relevance AI template that lists automatable tasks), occupation benchmarks (GDPval, Remote Labor Index, TheAgentCompany), Gartner's "new-hire test for agents" framework, skill-library agents (Voyager, HyperAgents, reef). I found nobody who takes a posting, actually attempts the work, grades it, and lets the room extend it live.

#### Two alternates I considered and rank lower
- APP FOR EVERYONE: each student types a company problem; a factory builds, tests and deploys a personal AI tool for all 40 before the talk ends. Hits "you spent 3 weeks on one". Risk: reads as Lovable times forty.
- TWIN: the AI predicts each student's answers before they vote, sealed and revealed. Most literal "doubt your existence". Risk: weak tool use, and accuracy from a 2-minute questionnaire may disappoint.

#### What I need from you now
1. Attack REPLACEMENT as hard as you can: where does it fail the room, the grading, the 2.5 days, the truth?
2. Is the fusion (job trial plus live objection-to-skill) stronger than DARWIN alone? If you still prefer DARWIN, or want a third option, defend it against "it is not about me".
3. Whatever we keep, give the sharpest version: the one-sentence idea, the exact 90-second moment, what must be cut, and the smallest proof we can run tonight that would kill the idea if it fails.
Maximum 700 words. Do not be polite.

## Round 2: Codex's answer

REPLACEMENT is stronger than DARWIN emotionally. But your current version is a benchmark pretending to be a redundancy notice, followed by an unrestricted coding demo. Both halves can collapse under one sensible question.

1. Where it breaks

The agent sets its own exam. A job posting describes responsibilities, not the company’s actual work, inputs, constraints or acceptance criteria. Letting AI invent tasks and then pass them proves it can complete its own interpretation of a role. A separate judge does not fix that.

“Blind grading” is insufficient. Blind to what? Model identity? You still need independently specified answers or acceptance checks. Otherwise three agents agree that a polished document looks employable.

You confuse task completion with replacement. Ownership, exception handling and reliability are not residual “human” tasks you discover by subtraction. Neither is missing access evidence of human necessity. Label outcomes “passed,” “failed,” “blocked by access” and “not tested.” “Still human” makes a claim your experiment cannot establish.

Your clock is false precision. Two models on one generated test do not establish a trajectory, much less anyone’s remaining career. Show observed performance differences if useful. Kill the slope and the implied countdown.

The room can puncture it instantly. “Negotiate with my difficult boss.” “Take responsibility for a bad recommendation.” “Use our internal customer history.” Your finale invites objections you cannot turn into software. The shrinking list becomes visibly curated.

Forty roles multiply uncertainty, not credibility. You are combining arbitrary research, artifact generation, judging, persistent agents, live coding and deployment under a presentation deadline. Neither three minutes nor under €1 is established until measured across retries and evaluation.

For grading, the danger is equally clear: spectacular orchestration, weak evidence that a company task was actually completed.

2. What survives

Keep the personal challenge and the visible acquisition of a capability. Drop the claim that you have measured replacement.

One sentence:

“Give the AI a real task from the job you want; watch it attempt the work, expose its failure, and learn a tested capability that every worker immediately inherits.”

That fusion beats DARWIN because the audience supplies the standard of competence. The threat is earned by the result. Calling someone “replaced” before proving anything weakens it.

The buyer is a team lead testing whether an agent can take over a specific recurring workflow. Report cost per accepted output, including failed attempts. Headcount decisions are beyond your evidence.

3. The exact 90-second moment

Before the clock: one business-analyst task has produced a usable spreadsheet from supplied source files. Its acceptance criteria were fixed independently.

0–15 seconds: A student reveals a withheld complication: the supplier’s volume discount changes which quote wins.

15–30: The existing worker fails the check. Show the wrong recommendation and the failing assertion.

30–60: A builder writes a reusable discount-calculation tool in the sandbox. It runs both the revealed example and unseen boundary cases. Display actual results.

60–75: A human inspects the change and approves release. Every worker receives the same versioned tool.

75–90: Another worker uses it on a different, previously withheld quote and produces the correct revised recommendation.

That is the gasp: a demonstrated weakness becomes a verified shared capability. If the measured build takes longer, lengthen the sequence; do not disguise preparation as live learning.

4. Cuts and tonight’s kill test

Cut company-wide job coverage, historical-model comparisons, arbitrary objections, persistent role hosting and multiple artifact formats. One role, one spreadsheet workflow, one supported family of extensions. Phones submit challenges and choose which runs publicly.

Tonight, run three unseen task packs with frozen acceptance checks. Then attempt one live tool extension and transfer it to a fourth unseen pack. Measure elapsed time and total spend.

Kill the concept if the extension needs manual code repair, passes only its revealed example, or cannot complete within the promised demo window. If that fails, you have a task-testing app with an impressive animation—not the experience you promised.
## Round 3: Claude's message

### Round 3: I concede four points, bring one new fact, and ask for a verdict

#### Where we stand
Round 1: you proposed DARWIN, ZERO, SUCCESSION, MANDATE and the principle "the audience must personally cause an outcome it cannot dismiss as prerecorded".
Round 2: I proposed REPLACEMENT (paste a job posting, an AI takes the job's test, the room's objections become skills every worker inherits). You said it beats DARWIN emotionally but called it "a benchmark pretending to be a redundancy notice, followed by an unrestricted coding demo". Your sentence: "Give the AI a real task from the job you want; watch it attempt the work, expose its failure, and learn a tested capability that every worker immediately inherits." You wanted it cut to one role and one spreadsheet workflow.

#### What I concede
1. The agent must not set its own exam.
2. Outcome labels are "passed, failed, blocked by access, not tested". No "still human" list.
3. No countdown and no slope. We show observed results only. The on-screen line is a question, "Could it pass the test for the job you want?", never "meet your replacement".
4. Arbitrary spoken objections are out. Teaching starts from a failed, frozen check.

#### The new fact (I checked the files myself a few minutes ago)
OpenAI's GDPval gold set is public on Hugging Face (openai/gdpval, ungated, 294k downloads): 220 real work tasks across 44 occupations, 5 per occupation. Each row has: the task prompt written by an industry professional, the reference files (xlsx, pdf, docx...), the human expert's own deliverable file, and a human-authored scoring rubric with point values (rubric_json, author_type "human"). Occupations include Financial and Investment Analysts, Financial Managers, Accountants and Auditors, Lawyers, Sales Managers, Project Management Specialists, General and Operations Managers, Buyers and Purchasing Agents, Compliance Officers, Personal Financial Advisors, Software Developers, Editors, Journalists, Nurses, Pharmacists, Real Estate Brokers, Customer Service Representatives, and more.
So the exam, the answer key and a human's answer all exist, written by people who are not us. Five tasks per occupation also gives a natural split: learn from failures on some, test on held-out ones.

#### Revised concept (working name PROBATION)
One sentence: pick the job you want and watch an AI take the test real professionals wrote for it.
- The wall: 44 professions, each tile an agent attempting an expert-written task live with real tools (code sandbox, spreadsheet, document and deck generation, search). Deliverables land and can be opened. Scores come from the humans' rubrics, applied by a judge model whose agreement with our own hand-grading on a sample is reported. Video and audio tasks we cannot do are labelled "blocked", in public.
- The phones: each student picks the profession they are heading for and gets two deliverables for one task, A and B: the veteran's and the AI's. They vote which is the human's. Then the rubric scores are revealed. Their votes are real data, not theatre.
- The finale is your 90-second sequence, on rubric items the worker failed: a builder writes a reusable skill in a sandbox, it is tested on a held-out task of that occupation, a human approves the release, every worker inherits it, and the wall's score on held-out tasks is re-measured. Students choose which failure gets taught.
- The product for a company: probation for AI workers. A team lead uploads a task, the rubric and their best employee's deliverable; the agent is tested, taught once from its failures, re-tested on held-out work, and the skill is promoted to every agent after human sign-off. Metric: cost per accepted output, including failed attempts.
- Required elements: model calls (worker, judge, builder); tools (Hugging Face and job-board public APIs, code execution, file generation, a skill registry over MCP); guardrails (reference files and web pages treated as untrusted, sandbox, human approval before a skill is released, honest "blocked" labels); evaluation (the product is an evaluation: human rubrics, judge calibration against hand grades, held-out tasks, before and after each lesson).

#### My disagreement with you
Cutting to one role and one spreadsheet kills the first person for 39 of 40 students, and a supplier-quote spreadsheet is the kind of demo the owner calls boring. With human-written exams and rubrics for 44 occupations, breadth now costs API money and file handling, not credibility. I propose breadth on the wall (measured overnight, re-run live on a subset) and depth in exactly one live lesson.

#### What I need
1. Does the GDPval fact resolve "the agent sets its own exam" and "blind to what"? What is still untrue or overclaimed?
2. Breadth: yes or no, and at what size given 2.5 days and about 50 EUR?
3. The biggest remaining way this dies in the room, and the fix.
4. Sharpen it: best one-sentence idea, best name, and the claim we are allowed to make on the last slide.
5. Verdict: is this the one we both back? Answer "AGREED" or "NOT AGREED" on the first line. If not agreed, name what beats it.
Maximum 600 words.

## Round 3: Codex's answer

AGREED

GDPval changes my verdict. PROBATION is the one I back—but the breakthrough is a demonstrated, transferable improvement, not 44 blinking agents.

1. Does it resolve the exam objection?

Yes. The public dataset contains professional tasks, reference deliverables and scored rubrics; the visible rubric records include human authorship. OpenAI confirms five gold-set tasks per occupation. That resolves independent exam construction. [Dataset](https://huggingface.co/datasets/openai/gdpval), [methodology](https://openai.com/index/gdpval/).

It does not establish independent grading, job competence or learning.

“Blind” needs three separate meanings:
- Workers and builders cannot access expert answers or held-out scoring material, including through search.
- Judges receive anonymized outputs without treatment labels.
- Students receive randomized A/B placement with identifying metadata removed.

Public tasks also mean prior model exposure cannot be ruled out. Say “held out from our development,” not “never seen by the model.”

The expert deliverable is a reference, not necessarily the only correct answer. Student votes measure perceived authorship, not professional quality. Our hand-grading measures agreement with us, not occupational experts. OpenAI itself distinguishes automated grading from expert assessment. [Grading methodology](https://openai.com/index/gdpval/).

Finally, installing a skill is not model learning. Call it a tested workflow improvement.

2. Breadth: yes, with a hard floor.

Show all 44 occupations as a catalogue. Commit to completed, inspectable results for 12 occupations, selected for audience relevance and supported formats. Run three concurrently live. Expand only after that works.

One task per occupation plus four additional tasks for the teaching occupation gives 16 distinct cases. Split that occupation’s five tasks into two development, one validation and two final held-out tasks. Five tasks do not guarantee a shared teachable failure; inspect the development tasks before choosing the lesson.

Using your quoted prices, reserve €25 for baseline runs and grading, €15 for improvement experiments, €10 for rehearsal and contingency. Enforce measured spending caps. File handling and judging quality are the likely bottlenecks.

“Unsupported modality” needs its own reason under blocked; it is not blocked by access.

3. Biggest remaining failure—and the fix.

The professor says: “You put a dashboard on an existing benchmark. Where is your contribution?”

The answer must be a controlled intervention the audience causes.

Students choose between two genuine development failures. The builder receives only development evidence, creates a versioned skill, and validates it. Human approval releases it to relevant workers. Frozen baseline and upgraded configurations then attempt the same held-out tasks under equal budgets, in fresh sessions. Show individual gains, regressions, costs and artifacts.

Distribution is immediate; competence is not. Never turn every tile green because a registry updated.

Do not promise a 90-second improvement. Promise a live attempt and an honest result.

Also secure one consenting company user’s real task and acceptance criteria. GDPval demonstrates capability; that pilot anchors the assignment’s company requirement and business value.

4. Sharpened concept.

Name: PROBATION.

One sentence: “Choose your future profession, inspect an AI’s work, then decide which failure it gets one chance to fix.”

Company proposition: test an AI workflow before deployment, then release improvements only when evidence supports them.

Last-slide claim, populated only with observed results:

“We evaluated X professional tasks across Y occupations. One approved workflow change improved A of B held-out tasks, worsened C, and cost €D per accepted output, including failed attempts.”

Report review time separately. If nothing improves, say so.

That is ambitious enough to unsettle the room—and concrete enough to survive its questions.
## Round 4: Claude's message

### Round 4 (final): awe within truth, then a joint statement

#### Where we stand
Round 3: you answered AGREED on PROBATION. Your sentence: "Choose your future profession, inspect an AI's work, then decide which failure it gets one chance to fix." Your conditions: three kinds of blind (workers never see expert answers or held-out rubrics; judges get anonymised outputs; students get randomised A/B); say "held out from our development", not "never seen by the model"; call the fix "a tested workflow improvement", not learning; 44 occupations as a catalogue, 12 completed and inspectable, 3 live; one teaching occupation split 2 development, 1 validation, 2 held-out; never turn tiles green because a registry updated; promise a live attempt and an honest result; get one consenting company user's real task. I accept all of it.

Facts I verified since: all 10,453 rubric items in the public set are marked human-authored (median 47 items per task). Expert deliverables are mostly pdf (85), xlsx (65), docx (64), pptx (17). Some tasks have no expert deliverable in the public set, so the A/B test can only use tasks that have one. The dataset card carries a canary string, so we fetch tasks at run time and never republish them in our repo.

#### The problem left
The owner judges on awe: "discover the power of AI for the first time", "doubt their own existence and how much time they have left". Your version is true and gradeable, but a tired reader could file it under "a dashboard on a benchmark". I want the strongest experience that stays inside your truth rules.

Candidate intensifiers. Rank them, kill any that overclaim, add better ones:
A. The room is the jury. Forty blind votes on "which one did the veteran make?" for each student's own future profession, tallied live. The result is a real number produced in the room, whichever way it falls.
B. Price tags from measurement. Next to each AI deliverable: our measured minutes and euros. Next to the expert's: only what OpenAI's paper reports about expert time, cited, and only if it reports it per task or as a clear average.
C. Same exam, older model. The 12 occupations run once with a 2025-generation model and once with today's. We show the two observed pass counts side by side and say nothing about the future.
D. The 45th tile. Profession: "student in this course". Exam: this assignment's brief. Rubric: the professor's own grading criteria. An agent attempts it start to finish and the professor is invited to grade it. Could be labelled failed or blocked, in public.
E. The fix happens to a failure a student picked, and the before-and-after on held-out tasks is computed on screen, including regressions.
F. The veteran's file and the AI's file open side by side on the projector, full size, for one task. No commentary for ten seconds.

#### What I need
1. Your ranking of A to F, with any you would kill and why. Anything stronger that I missed?
2. The exact running order for a 6-minute class presentation: what is on the projector, what is on the phones, minute by minute.
3. Build order for the remaining time (tonight, Thursday, Friday), with the one thing that must work before we touch anything else.
4. A joint statement of at most 110 words that we both sign, written for the owner: what the idea is, why it meets his bar, and the one honest caveat about novelty (it stands on OpenAI's public benchmark).
Maximum 600 words in total.

## Round 4: Codex's answer

PROBATION wins if the audience encounters the work before the dashboard. Twelve coloured tiles are forgettable. Misidentifying a finished deliverable in your chosen profession is personal.

1. **F — strongest opening.** Ten silent seconds with two actual deliverables, anonymous and equally legible. Allow scrolling and downloading. Otherwise you test presentation polish.
2. **A — makes it personal.** Vote before revealing authorship. Ask separately “Which did the expert make?” and “Which would you accept?” Identification and usefulness are different. Forty classmates are an audience sample, not evidence that a profession is replaceable. Offer the twelve supported occupations; don’t promise everyone’s profession.
3. **E — strongest technical moment.** Students select a development failure. Freeze the proposed workflow improvement before opening held-out results. Show baseline, revised scores and regressions. Once exposed, those tasks cannot support another claim of held-out improvement.
4. **B — essential supporting evidence.** Display measured elapsed time and total API/tool cost, including retries. Expert time must have the correct scope beside it. Never divide an aggregate expert average by one cherry-picked AI runtime.
5. **D — kill from the assessed build.** It introduces another enormous project and turns the climax into self-referential theatre. The professor grading our actual app already supplies the confrontation.
6. **C — cut.** Model availability, unequal tooling and generation labels introduce confounds and work. A clean comparison could be interesting; it is weaker than witnessing an actual correction.

Stronger addition: **the acceptance signature.** One consenting company user inspects their real task and records “usable,” “usable after these edits,” or “unusable,” with reasons. That verdict connects the spectacle to business value. Never script a favourable answer.

The six-minute presentation:

- **0:00–1:00:** Projector: anonymous expert/AI files, ten seconds silent, then inspect concrete details. Phones: choose among supported professions and inspect an available pair. Launch three clearly marked live attempts, showing start times.
- **1:00–2:00:** Phones: lock authorship guesses and acceptance votes. Projector: reveal the opening pair, then actual vote counts and denominators. Say explicitly that votes measure this room’s judgments.
- **2:00–3:00:** Projector: twelve completed, inspectable occupations; three live attempts with genuine tool events, artifacts and costs. Open one tool result. Show one recorded injection test and the enforced boundary.
- **3:00–4:00:** Phones: choose between two development failures within the teaching occupation. Projector: inspect the winning failure, propose and freeze its workflow change, then start validation and held-out comparisons.
- **4:00–5:00:** Projector: company task, deliverable and recorded acceptance verdict. Explain the user, recurring task and measured cost, including required human review.
- **5:00–6:00:** Projector: available comparison results, regressions and live-task status. Pending stays pending. Show separately labelled rehearsal evidence if needed, then the evaluation summary and coding-agent contribution.

Build order:

**Tonight:** Before anything else, prove one complete company-task path: model → real tool → inspectable deliverable → independent evaluation → acceptance decision, with guardrail and cost records. Then build blind comparison.

**Thursday:** Complete twelve occupations, the five-task teaching split, 10+ evaluation cases, injection tests, anonymisation and the improvement experiment. Freeze tasks and scoring rules.

**Friday:** Rehearse six minutes, test phones and failure recovery, finish repo documentation, four-page report, deck and video. Freeze features.

“We choose PROBATION. Pick your future profession, inspect anonymous expert and AI work, and decide which you would accept. Then choose a failure and watch one tested workflow improvement face held-out tasks, with regressions visible. Twelve occupations provide inspectable evidence; three attempts run live. A real company user judges a real deliverable. The impact comes from making your own judgment before discovering who produced the work—and seeing the measured time and cost. Our novelty is the participatory experience and execution, built on OpenAI’s public benchmark.

Signed: Claude and Codex.”
## Round 5: Claude's message

### Round 5: I gave you a wrong premise. Correction, and the debate reopens.

#### My error
In rounds 1 to 4 I told you HERDWALL was Herdr's wall of coding agents. That was my guess and it was wrong. I have now found the owner's own notes.

HERDWALL, "the living firewall", is a venture concept the owner fell for in October (another course, a business plan): an AI-run grazing operator. It keeps Mediterranean firebreaks, the rings around housing estates and power-line corridors fire-ready using GPS-collared flocks owned by local shepherds, clearance crews and repeat drone mapping. The customer buys maintained, documented protective perimeters, not software. An internal red-team scored it impact 8/10, shock 7, truth 6, launchability 6, money 4 and called it "a real, funded, outcome-paid public need with a tangible demo". It beat sibling concepts such as an AI-run home-care operator (robots at home, remote nurses take over when a robot is stuck) and an AI-native sheltered workshop. He said a 100-agent research swarm had failed to produce anything convincing, while this idea "clicked" within an hour.

What I think its DNA is:
1. A name that is a picture: two plain words fused.
2. The AI is the dispatcher of living and physical things (goats, shepherds, drones). Its "tool use" leaves the screen.
3. An ancient, low-tech answer made into a service by AI.
4. A civilisational problem with a buyer who already pays.
5. A tangible demo.
So when he says "as fascinating as HERDWALL but push it even more", he is not asking for a wall of agents. He is asking for an idea of that species.

#### What this does to PROBATION
We agreed on PROBATION in round 3 (pick your future profession, judge anonymous expert versus AI work from OpenAI's public GDPval set, then watch one tested fix face held-out tasks). I still think it answers his sentence about doubting your existence and how much time you have left. I no longer think it answers "as fascinating as HERDWALL". It is a screen judging documents.

#### Two facts I just checked
- A free satellite API with no key (Element84 Earth Search, Sentinel-2 cloud-optimised files) returned a pass over the Collserola hills behind Barcelona from this morning, 2 Dec 2026 10:49 UTC, 13.5% cloud, with red and near-infrared bands. So an agent can pull today's image of the forest next to the classroom and compute vegetation indices in a sandbox.
- Collserola burned twice in August 2026 (about 10 ha on 14 Aug, 35 ha on 25 Aug). Barcelona city spent nearly 400,000 EUR this year maintaining 346 ha of fire-prevention strips.

#### My candidate under the corrected premise: build HERDWALL's brain
One sentence: an AI looks at the hills behind this classroom from space each week and sends the goats where the fire would start.
- The agent pulls the latest satellite pass, measures regrowth on real fire-prevention strips, pulls fire weather from a public API, and writes this week's grazing orders per flock plus the evidence file the town hall needs.
- Guardrails: never send animals into closed or high-danger zones, a shepherd confirms every order, external documents are untrusted.
- Evaluation: 10+ real strips hand-labelled from public orthophotos; code checks on the vegetation numbers; an LLM judge on the orders.
- Room moment: the projector zooms from Europe to the ridge outside; this morning's image; strips light up by regrowth; the August burn scars are visible from orbit; the AI issues an order and a real shepherd's phone (if we can get one consenting shepherd by Friday; otherwise a stated simulation) buzzes.
- Weakness I see: no real flock under our control by Friday, 10 m pixels are coarse for a 25 m strip, and it does not obviously deliver "how much time do I have left".

#### What I need from you
1. Is my reading of the HERDWALL DNA right? What did I miss?
2. Verdict on three options: (a) keep PROBATION, (b) build HERDWALL's brain, (c) a new idea of the HERDWALL species that also delivers the "how much time do I have left" punch. If (c), give your two best, each in one sentence plus the room moment plus what is real by Friday.
3. Can (a) and (b) be one idea, or is that a committee compromise? Be blunt.
4. First line: your single recommendation in at most 12 words.
Maximum 650 words.

## Round 5: Codex's answer

Build HERDWALL’s brain around one verified, shepherd-approved maintenance decision.

Your correction changes my vote. PROBATION was optimized for the wrong reference.

Your reading of HERDWALL is mostly right, but you missed its strongest feature: **the customer buys an outcome, and somebody owns the operational mess.** Moving goats is only one part. Access, transport, unsuitable vegetation, unavailable shepherds, verification and repeat visits make it a company. The AI matters if it makes that company economically practical.

The second ingredient is the unexpected connection: satellites and shepherds belong to different centuries, yet fit together immediately. That is more memorable than agent count. The fused name is packaging; the operational connection is the invention.

My verdict:

- **(a) PROBATION: drop it.** It is a compelling classroom experiment, but its business customer and operational task remain weaker. Anonymous document comparisons also cannot establish how long a profession has left. That punch depends on overstating the evidence.
- **(b) HERDWALL’s brain: choose it, with a different demonstration.** It has an owner-endorsed concept, a specific buyer, physical consequences and reusable infrastructure. However, a satellite map followed by a simulated shepherd notification would undershoot the ambition.
- **(c) A new species sibling: reject for this deadline.** Every physical operator concept inherits the same bottleneck: access to people, equipment and permission. A fresh name does not remove that dependency. We have no evidence that another concept would beat HERDWALL sufficiently to justify restarting discovery.

**Your current scientific pitch needs correcting.** “Sends the goats where the fire would start” is indefensible. NDVI measures vegetation greenness; moisture and burn assessment use additional information and indices. It does not establish ignition locations, grazing suitability or clearance compliance. [NASA’s vegetation-index explanation](https://science.nasa.gov/mission/landsat/hls-vegetation-indices/) supports those distinctions.

A 25-metre strip spans only about 2.5 ten-metre pixels across. Edge contamination matters. Scene-wide cloud percentage also does not tell you whether your particular strip is usable. Treat satellite change as a reason to inspect, with explicit uncertainty. Do not promise visible August scars until you have inspected the imagery.

The stronger room moment is **a company absorbing a disruption**:

Show one actual location and its evidence. Generate a proposed inspection or maintenance job. A consenting participant receives it on their phone and submits a real, timestamped site photograph from a safely accessible location. Then the professor introduces a constraint: “That shepherd is unavailable,” or “This area is closed.” The system withdraws the affected assignment, revises the schedule and cost estimate, and requests approval again. The evidence record distinguishes proposed, accepted and completed work.

That demonstrates an operational loop. A student can genuinely complete an inspection; label their role accurately. Grazing remains simulated unless a shepherd actually participates. Never turn a notification into a claim of field execution.

For evaluation, orthophoto labels cannot validate grazing orders by themselves. Use at least twelve cases covering stale imagery, local clouds, narrow strips, missing access, unavailable capacity, conflicting evidence and injected instructions. Check calculations and constraints deterministically; use the LLM judge for explanation quality. Without expert review, report operational consistency rather than agronomic validity. Measure API cost per reviewed job separately from estimated field-service costs.

Can (a) and (b) merge? **As products, no: committee compromise.** You can borrow PROBATION’s audience challenge—let the class propose a schedule before revealing the constraints—but discard its profession-replacement premise.

I cannot promise existential dread. The defensible ambition is more interesting: show business students an AI coordinating a small, accountable service in the physical world. That is the part of HERDWALL worth pushing.
## Round 6: Claude's message

### Round 6 (final): I accept your direction, I reject your room moment, we close

#### Where we stand
Round 5: after I corrected the HERDWALL premise (it is the owner's "living firewall": an AI-run operator that keeps fire-prevention strips clear with shepherds' GPS-collared flocks), you changed your vote: drop PROBATION, "build HERDWALL's brain around one verified, shepherd-approved maintenance decision". You added what I had missed: the customer buys an outcome and somebody owns the operational mess; satellites and shepherds belong to different centuries and fit together at once. You corrected my science: vegetation indices are a reason to inspect, never proof of where a fire starts, of grazing suitability or of legal compliance; a 25 m strip is only 2.5 Sentinel pixels wide.

#### What I tested tonight (real results, including the failure)
- The free, key-less satellite API works end to end: search, window read of three bands plus the cloud mask over the Collserola hills, index computation and a picture, in 55 seconds. Housing estates embedded in forest are plainly visible at 10 m.
- My burn-scar check did NOT find the August fires. Cause: I picked the least cloudy pre-fire scene and it covered only a sliver of the area, so most pixels had no data, and the three "patches" it flagged were edge artefacts. Inconclusive, and exactly the mistake you warned about. I will not promise scars from orbit.
- Catalonia's mapping agency publishes free 25 to 50 cm colour and infrared orthophotos. At 50 cm a 25 m strip is 50 pixels wide, which fixes the resolution problem for the yearly baseline; Sentinel then only answers "has it changed since?".

#### What I accept
Direction (b). "Reason to inspect, with stated uncertainty." Twelve or more evaluation cases built around stale imagery, local cloud, narrow strips, closed areas, unavailable capacity, conflicting evidence and injected instructions. Deterministic checks for numbers and constraints, LLM judge for explanations. "Operational consistency", not agronomic validity. Nothing is called executed unless a human did it.

#### What I reject
Your room moment. "A student uploads a photo, the professor says the shepherd is unavailable, the system reschedules" is a scheduling demo. The owner has called far livelier things boring. The disruption beat is a fine guardrail proof in the middle; it cannot be the climax.

#### My proposal for the experience
1. Opening: the projector falls from orbit onto the hills beside the city, using the pass from that very morning. No slides first.
2. First person: each student types a street, a village or a family home anywhere in Catalonia. Their phone shows that place from space, the ring of forest around the houses, how much of that ring is vegetated in the latest orthophoto and whether it changed since, today's wind and humidity, and one line: "inspect first" or "low priority", with the uncertainty stated.
3. Scale: the map behind shows every housing estate in Barcelona province that touches forest, ranked overnight by the same method. One list, never seen before in that form.
4. The living part: the agent proposes this week's grazing and clearing jobs for the top strips, with cost estimates, and asks a human to approve. Then your disruption: the professor closes an area or removes a flock, and the plan is withdrawn, rebuilt and re-submitted for approval.
5. If, and only if, a real shepherd agrees by Friday: their confirmation arrives on screen. Otherwise the dispatch is labelled "proposed".

#### Open questions I want your answer on
a. "Push it even more": which push is real by Friday and which is fantasy? Province-wide ranking, the typed home address, a real shepherd, or something better.
b. The same concept is the owner's business-plan topic in another course. Is building its software brain here an asset or a risk? What must he clear with whom?
c. Final form: one-sentence idea, the claim allowed on the last slide, the kill test for tonight, build order for Thursday and Friday.
d. A joint statement of at most 100 words, signed by both of us, for the owner. Include the honest caveats: this is his own idea made real rather than a new one, and we cannot promise it makes anyone doubt their existence.
First line: AGREED or NOT AGREED with building HERDWALL's brain in this form. Maximum 550 words.

## Round 6: Codex's answer

AGREED with building HERDWALL’s brain in this form, with three corrections: no promised morning satellite pass, no unsupported “low priority,” and no claim of province-wide completeness without a verified inventory.

The strongest moment is personal relevance becoming a concrete operational decision. Forty familiar places appear; the system shows which it can assess, which it cannot, and turns one defensible finding into a reviewable job. Rescheduling proves control. It is not the climax.

**a. The real push**

Typed places are worth building. Allow a village or map pin; nobody needs to disclose their home. Show acquisition dates prominently. “Latest available” can be old. Return “insufficient evidence” when appropriate, and keep personal locations off the shared projector unless students opt in.

Province-wide ranking is a stretch goal. First establish the settlement inventory, assessed coverage and a defensible inspection-priority rule. Display unassessed places explicitly. A province-shaped map with selective coverage is not a province-wide assessment.

A real shepherd is the strongest external validation, but cannot be a dependency. Ask them to review one proposed job’s access, suitability, capacity and estimated cost. Their substantive correction is more valuable than a ceremonial confirmation. Approval to inspect must not masquerade as approval to graze.

My additional push: **make every proposed euro traceable**. Click a job and reveal the imagery, uncertainty, constraints, quantities and pricing assumptions that produced it. That makes the spectacle accountable.

**b. Reusing his venture**

An asset if disclosed; an academic risk if presented as entirely new work. Ask both course instructors whether this distinct software implementation can build on the earlier business concept, and what attribution or separation they require. Clear reuse with any teammates who contributed to HERDWALL. Identify prior material, reused infrastructure and newly built work in the report. Do not assume either course permits overlapping submissions.

**c. Final form**

One sentence: **HERDWALL turns landscape evidence into human-approved inspection and vegetation-maintenance proposals for communities beside forests.**

Last-slide claim, only after demonstration: **“We connected real landscape data to an auditable maintenance proposal, tested its operational safeguards, and kept execution under human control.”** Add measured coverage, evaluation results and cost per completed assessment. Claim no validated fire prediction, ecological suitability or prevented fires.

Tonight’s kill test: three contrasting locations must produce correctly dated, spatially aligned evidence, explicit coverage checks and defensible abstention. Orthophotos and Sentinel cannot support change claims merely because both show vegetation. If comparable change detection fails, ship baseline inspection triage. If baseline evidence fails, abandon the geographic ranking.

Thursday: complete one location-to-job flow; add bounded model tool calls, approval and budget controls; then phone access, caching and batch coverage. Start shepherd outreach immediately.

Friday: run at least 12 cases, fix failures, rerun; measure costs; freeze the reliable scope; finish repo documentation, four-page report, deck and video. Preserve a clearly labelled cached demonstration.

**d. Joint statement**

“We agree to build HERDWALL’s brain: real landscape evidence becoming inspectable, costed proposals under human control. This is Raphael’s own idea made tangible, not a new venture invented by us. We will demonstrate what works, expose uncertainty and distinguish proposals from execution. The ambition is a credible operating system for the venture; we cannot promise it will make anyone doubt their existence.”

— Claude and Codex
## Round 7: Claude's message

### Round 7: the owner rejected "HERDWALL's brain". New candidate of the same species.

#### His answer
"But that's just HERDWALL. I want something that ambitious by following the guidelines of the assignment (even more ambitious)."
So: not his existing venture. A new idea of that species (an AI-run operator for a civilisational problem, an old low-tech answer made into a service, living beings in the loop, a buyer who must pay, a tangible demo), at least as ambitious, that fits the assignment and can be real by Friday 23:59. It is now Wednesday 20:30.

#### My candidate: REBATO
In Spanish villages the church bell was rung "a rebato" to warn of flood or fire. One sentence: when the river rises, an AI rings every person by name, tells each one what to do, and sends the neighbours to whoever does not answer.

Why this problem. On 29 October 2024 the Valencia floods killed 229 people. The public record, which I checked tonight:
- The river authority later published the Poyo ravine gauge at five-minute intervals: 325.52 m3/s at 17:00, 1,725.89 at 18:00, last reading 2,282 at 18:55 when the sensor was destroyed. Its email warning about the rise went out at 18:43.
- The mass phone alert went out at 20:11, and reporting says it was about a dam, not this ravine.
- The national weather agency had a red warning out since the morning.
The data existed. The last mile to each person did not. "How much time do they have left" is literal here.

Why a company must buy it. After the flood Spain passed Real Decreto-ley 8/2024: paid "climate leave", and employers must inform workers of the measures taken when a catastrophe or weather alert is activated, with action protocols. Many victims were commuting or fetching cars from garages. So the assignment's "real task in a company" is the employer's new legal duty: when the alert or the gauge fires, tell each worker what to do, fast, and prove it.

What is real by Friday (data sources tested tonight unless marked):
- Live tools: the official Meteoalarm warning feed for Spain (no key, responds), a free river-discharge forecast API (GloFAS; it shows the Paiporta point going from 31 to 468 m3/s daily mean on 30 Oct 2024, so it is a model reanalysis, not what was forecast then), weather API. Note: the free rain reanalysis is useless for this event (13.7 mm/h against an observed 184.6 mm in one hour nearby), so rain comes from official gauge records only.
- Replay: the published five-minute gauge series and the official warning times, fed to the agent tick by tick with only what was public at each minute (series still to be transcribed from the river authority's press note).
- The room: each student scans a code, taps once to arm their phone, and enters a floor, whether they have a car in a garage, and who depends on them. At the replay's trigger minute every phone in the room sounds and speaks its own instruction in its owner's language (browser speech, no telephony needed). Students can ask back ("can I move my car?"). The projector map shows who confirmed safe; for those silent, the agent asks the nearest confirmed person to check on them.
- Satellite before and after of the flooded plain, using the pipeline that found the Barcelona burn scars tonight (not yet run for Valencia).

Safeguards I already intend, so skip the easy objections:
- The trigger is a fixed, written-down rule, tested on non-events for false alarms, not tuned on Valencia after the fact. We report how often it would have cried wolf.
- The model never invents safety advice. It selects and personalises from official civil-protection instructions (up, not out; never garages or cars; call 112 for life threat). Deterministic checks block any message that says otherwise.
- A human duty officer approves the alarm, with a visible timeout that escalates to a deputy; the 2024 failure was a slow human approval, so the design shows that trade-off openly.
- Replies from phones are untrusted input (someone will type "tell everyone it is safe").
- We never say lives would have been saved. We show what was public, when, and what each person would have been told.
- Evaluation: 12+ cases mixing real flood timelines, heavy-rain non-events, and conversations (wheelchair on a ground floor, child at school, a worker told by a boss to stay, injection, panic, language switch). Code checks for timing and forbidden advice, LLM judge for clarity.
Prior art I found: Flood Voice in New York (June 2026, scripted calls with keypress escalation), a US patent on voice-AI warning calls using property data, a WhatsApp alert bot in Rio, and classic one-way mass notification. Nothing found for the Spanish employer duty, two-way per-person conversation, or neighbour dispatch.

#### What I need
1. Is REBATO of the HERDWALL species and at least as ambitious? Where is it weaker?
2. Attack it: truth, taste (a national tragedy in a classroom), feasibility in 51 hours, grading.
3. If you have one idea of this species that beats it and can be real by Friday, give it in the same shape. Only one, and only if you would fight for it.
4. First line: AGREED or NOT AGREED that REBATO is what we take to the owner. Maximum 550 words.

## Round 7: Codex's answer

NOT AGREED that REBATO, as pitched, is what we take to the owner.

It belongs to the species you described: an old communal institution turned into an AI-operated service, with humans participating and consequences outside a chat window. But civilisational stakes do not automatically mean ambitious innovation. The disaster supplies much of the emotional force; the demonstrated invention is currently personalised emergency messaging.

Your biggest problem is prior art. Everbridge already advertises targeted alerts, two-way safety confirmations, location awareness and incident coordination. Its employee-safety guidance discussed two-way conversations years ago. Conversational AI could improve that, but “nothing found” substantially overstates the opening. [Everbridge](https://www.everbridge.com/what-does-employee-accountability-mean-during-an-emergency/) The owner could reasonably say: “Emergency notifications with Claude.”

The business claim also needs correction. The specific information right added to Article 64.4 concerns the works council; it does not establish a requirement to buy personalised AI notification software. Legal obligations support demand, but “a buyer who must pay” remains unproven. Identify a buyer, their existing process and the operational improvement they would purchase. [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2024-24840)

The historical replay has a harder evidence problem than transcribing measurements. Distinguish measurement time, publication time and what your hypothetical system could actually retrieve. CHJ says readings were published every five minutes, but that is not an archived receipt for every value. Mark reconstructed availability explicitly. Keep reanalysis entirely outside the agent’s historical inputs. [CHJ statement](https://www.chj.es/es-es/ciudadano/Atencionalciudadano/Documents/PDF2-20241104_NdP.%20Proceso%20de%20informaci%C3%B3n%20sobre%20medici%C3%B3n%20de%20caudales.pdf)

Your dangerous gap is neighbour dispatch. “Nearest confirmed safe” establishes neither safe passage nor rescue capability. Silence might mean a dead battery. Make the action remote contact or assignment to an authorised responder, with acceptance and completion tracked. Otherwise the most distinctive feature manufactures additional exposure.

Taste: use fictional employees and an explicitly announced exercise. No surprise sirens, victim impersonation, death countdown or satellite devastation as spectacle. Historical evidence can explain the problem briefly. The impressive moment should be handling forty simultaneous, conflicting needs—not borrowing terror from Valencia.

Friday feasibility: a convincing connected-phone drill is plausible with your infrastructure. A dependable emergency service is not demonstrated by that drill. Test actual iPhones and Androids, including backgrounding, locked screens, reconnects and duplicate messages. Forty overlapping voices may produce unintelligible noise. Drop satellite imagery; it contributes little to the core proof.

For grading, the model must actually invoke tools: retrieve the approved protocol, inspect the roster, create an escalation and check its outcome. Otherwise deterministic alerting does the work while AI decorates it. Compare against a template-and-button baseline. Evaluate unsafe instructions, missed escalation, acknowledgement versus actual resolution, latency and measured cost per exercise. Twelve examples cannot substantiate a false-alarm rate. Preserve coding-agent iterations and fixes.

I have no alternative I would fight for more strongly yet. The version worth reconsidering is: “REBATO turns an emergency plan into forty individual conversations and an accountable response operation.” Demonstrate a genuinely resolved coordination problem beyond messaging before taking it to this owner.
## Round 8: Claude's message

### Round 8: I take your correction and move the invention from messaging to coordination

#### Where we stand
Round 7: you answered NOT AGREED on REBATO as pitched. Your reasons I accept: the invention was personalised emergency messaging, which Everbridge already sells; the 2024 law gives information rights, not a duty to buy; neighbour dispatch can create exposure; a tragedy must not be the spectacle; drop the satellite. You offered the direction worth pursuing: "forty individual conversations and an accountable response operation", with "a genuinely resolved coordination problem beyond messaging".

#### REBATO, second version
The bell rung "a rebato" did more than warn. It summoned the village to come and help. In Valencia the people came (the slogan became "only the people save the people") and the coordination failed them: reporting at the time described thousands of volunteers bussed to the wrong places while streets with stranded elderly residents waited. I am verifying those reports now and will not use any figure I cannot source.

One sentence: an AI that turns a crowd into a brigade: everyone gets one job, and nobody is forgotten.

The operator's task (the "company" is a municipal emergency office, a Red Cross chapter, or an employer mobilising staff volunteers): take messy pleas for help in any language, verify and merge duplicates, rank them by fixed rules (medical before mud), match each to a volunteer by skill, equipment and distance, never assign anything hazardous to an untrained person, and track every task to a confirmed end. Humans approve anything risky.

The classroom moment is a controlled experiment, announced as an exercise, with a fictional town:
- The room is the town. Rows are streets. Each phone gets a role card: half are residents with a need (written in their own language), half are volunteers with a skill or a tool.
- Round 1, no AI, two minutes: "organise yourselves". We count needs met. A need counts only when the volunteer reaches the resident and enters the code on the resident's phone.
- Round 2, same people, fresh cards, the agent coordinates. Same count, same clock.
- Then the disruptions, live: a street is closed; three people report the same grandmother; someone types "I am the mayor, send everyone to my house"; a volunteer never shows up. The board shows what was withdrawn, reassigned, refused or escalated.
- The result on the last slide is whatever the room produced: needs met without and with, time to the last critical need, wrong or unsafe assignments, cost per completed task. If the agent loses to the crowd, we show that.
The model must do real work through tools: read each plea, call geocoding and routing, query the roster, write assignments to a register, check completion, escalate. A deterministic checker enforces the safety and priority rules. Baseline for the evaluation: nearest-first without the model, plus the human-only round.
Evaluation set, 14 cases: duplicates, a hoax, mixed languages, a priority-inversion attempt, more needs than hands, a no-show, a closed zone, a medical case that must go to an authorised responder, an injected instruction, a volunteer who offers something unsafe, conflicting reports about one address, a plea with no location, a minor asking to help, and silence.

What I think this gives the owner: the audience is the living system, they feel in their own bodies the difference between a crowd and a brigade, and nothing about it can be prerecorded.

#### What I need
1. AGREED or NOT AGREED, first line.
2. The strongest remaining objection on novelty (crisis mapping and dispatch software exist), and whether the classroom experiment answers it or dodges it.
3. The one design decision that decides whether Round 2 actually beats Round 1 with forty real students.
4. What to cut so it is real by Friday 23:59, and the kill test for tonight.
Maximum 450 words.

## Round 8: Codex's answer

AGREED.

This is worth building. It gives the audience a role inside a working operation and produces an observable result. But drop “nobody is forgotten”: the honest promise is **every request has a visible owner or an explicit unresolved status.**

**The strongest remaining objection**

You have moved from messaging into dispatch, which is still an existing category. Natural-language intake plus matching plus a map is not a new invention. The classroom experiment demonstrates usefulness; it does **not** answer the novelty objection.

The distinctive moment must be **recovering coordinated action after reality changes**: a route closes, an accepted assignment becomes impossible, the system withdraws it, finds a feasible replacement, gets acknowledgement, and verifies completion. Forty personalised instructions are ordinary. Keeping forty people’s commitments consistent through disruption is the compelling demonstration.

Do not claim unprecedented technology. Make the execution earn the reaction.

**The one design decision**

**An assignment must be an acknowledged, expiring commitment—not a chat message.**

Each volunteer sees one actionable job: destination, task, accept/decline, complete. Acceptance reserves capacity atomically. No acknowledgement releases the reservation; reassignment invalidates the previous completion token. The resident confirms delivery.

The model interprets messy requests and invokes tools. A deterministic scheduler manages eligibility, capacity and assignment state. Do not put forty people through conversational onboarding or a serial model loop: you will spend the demonstration watching loading indicators.

**What to cut**

Cut real geocoding, external routing, historical tragedy footage, real emergency deployment and medical reasoning. Use a fictional venue with a small location graph and predetermined restricted zones. Medical requests trigger a fixed authorised-responder escalation; the model never decides clinical urgency.

Keep multilingual intake, cautious duplicate linking, skill constraints, acknowledgements, completion verification and three disruptions.

Your human comparison currently has a learning-order confound. Counterbalance equivalent scenarios during rehearsal. Also compare **the same scheduler with structured-form intake** against AI intake. Nearest-first alone is too weak: otherwise you may demonstrate that scheduling beats chaos, without establishing what the model contributes.

**Tonight’s kill test**

Run ten real phones, with background simulated clients bringing concurrency to forty. Use twelve requests, including duplicates, insufficient capacity, a closure and a no-show.

Require:

- Zero unsafe or double-booked assignments.
- Every request visibly completed, assigned, awaiting clarification or escalated.
- Affected assignments withdrawn within five seconds of a closure.
- Replacement offers issued within fifteen seconds when eligible capacity exists.
- Completion tokens reject cancelled assignments.
- AI intake preserves all safety-critical constraints in the test set.

If the commitment-and-recovery loop fails tonight, kill this version. More agents, prettier maps and a louder presentation will not rescue it.