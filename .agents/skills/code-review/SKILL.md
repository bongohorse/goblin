---
name: code-review
description: Review Goblin changes or a PR against both the originating issue and project quality risks such as physics, input, mobile layout, build and Pages.
---

# Code Review - Goblin
Use the actual PR base, including the parent branch for a stacked change. Record the base commit and reviewed head. Include working tree changes when reviewing unfinished work.

## Spec
Follow `docs/agents/issue-tracker.md`. Trace the issue through the PR and commit references, read its comments and compare each acceptance criterion with the diff and evidence. Flag partial behaviour, scope creep and contradictions.

## Engineering
Find the standards that apply to changed paths, including nested AGENTS.md files, CONTRIBUTING.md and CODING_STANDARDS.md when present. Review the project workflow and relevant contracts. Distinguish documented violations from engineering risks.

Check especially:
- runtime errors and unsafe assumptions
- Three.js lifecycle/resource leaks
- Rapier body/joint creation, cleanup and reset
- pointer/touch parity
- mobile landscape regressions
- camera clipping/visibility
- unbounded spawned physics objects
- stale debug code
- Pages relative-path breakage
- CI/build regressions
- unnecessary duplication/blast radius

Run relevant checks. At minimum for code changes: `npm run build`.
For gameplay changes, verify the changed behaviour too.

Output `## Spec` and `## Engineering`. Include severity, location and reason. Do not invent findings.
