---
name: handoff
description: Produce a compact continuation note so another agent can resume Goblin work without rereading the whole conversation.
disable-model-invocation: true
---

# Handoff - Goblin
When a file is requested, use the OS temporary directory by default (`$TMPDIR` or `/tmp`, `%TEMP%` on Windows). For a restart or durable handoff, use a persistent user-approved location and give the exact path. Verify that required evidence survives the restart.

Include only:
- current goal
- issue/PR links
- branch/commit when known
- finished work
- remaining work
- exact passing/failing evidence
- decisions and constraints
- next recommended action
- suggested repo-local skills

Reference existing artifacts instead of duplicating them. Never include secrets.
