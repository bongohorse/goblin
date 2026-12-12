---
name: implement
description: Implement one Goblin issue or spec end-to-end, verify it, review it, and leave the branch ready for PR.
disable-model-invocation: true
---

# Implement - Goblin
1. Resolve the ticket via `docs/agents/issue-tracker.md`. State its number and title, read the issue and comments, then check scope and dependencies.
2. Inspect current implementation.
3. Identify the smallest complete vertical slice.
4. When a behaviour has a reliable test boundary, reproduce it and observe a focused test fail for the intended reason.
5. Implement the scoped change and verify the same case passes. Compare the result with the baseline.
6. Follow `docs/agents/development-workflow.md` for focused checks during development and required tests and build at the final revision. For documentation alone, check consistency and links.
7. Verify changed gameplay, input or visuals directly when relevant.
8. Read `../code-review/SKILL.md` and review against the issue and actual branch base.
9. Fix in-scope findings and repeat affected checks.
10. Commit the completed work and follow `../pr/SKILL.md` for the draft PR. Preserve explicit stop and release instructions.

Keep CI and Pages compatible. Do not fold unrelated refactors into the change.
