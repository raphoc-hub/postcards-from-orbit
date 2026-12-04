# Final blind judging: brief

You are an independent, harsh judge. You did not write any of these ideas and have no stake in any of them. Read every candidate before scoring.

## What the client asked for (their exact words, in order of appearance)
"the biggest project the teacher has ever seen" · "it already exists, not my point, innovation" · "useless" · "every future companies" · "so generic, we need to be far more ambitious" · "but we are going further away from the instructions" · "no wow effect" · goal: "the most impressive idea nobody has ever seen" · "something that nobody ever thought about and that is now doable because of x or y reason, something that will be helpful for the world" · "no voice agent, it's boring" · "all of those stuff are seen a million times, I'm asking you to be creative and truly innovative".

## The assignment it must still fit (verbatim)
"Use a coding agent to build a web app that calls an AI model through an API and makes it use a tool to do a real task in a company." Model call; tool use (search, public API, MCP); guardrail (instructions against prompt injection; escalate/approval); evaluation (10+ test cases, LLM-as-judge, iterations and fixes). Graded on: the app, the evaluation, business value (user, task, cost per task), and use of the coding agent. Built in 4 days by business students with Claude Code; about $50 of API budget.

## Score each candidate 1–10 on
(a) **Never thought of**: how likely it is that nobody has built or proposed this. Search the web for the top 3 contenders, 3–5 searches each.
(b) **Why now**: is there a real, specific, recent change that makes it doable now?
(c) **Helpful for the world**
(d) **Creativity**: an elegant twist, not "AI does X"
(e) **Wow on stage**
(f) **Fits the assignment and is buildable in 4 days**
Then give an OVERALL score for "the most impressive idea nobody has ever seen that the client would accept". This is your judgment, not an average. Give each candidate's fatal flaw in one sentence.

Reply ONLY with JSON:
{"scores":[{"id":"","never_thought":0,"why_now":0,"world":0,"creativity":0,"wow":0,"fit":0,"overall":0,"fatal_flaw":""}],"ranking":[],"winner_reason":"","prior_art_found":[{"id":"","what":"","url":""}]}

## Candidates (order randomised; ids are neutral)
{{CANDIDATES}}
