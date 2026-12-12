---
name: threejs-qa-release
description: Verify Beat your Goblin in real browser states and keep CI/GitHub Pages release-ready with production builds, mobile checks, console checks and deployment evidence.
---

# Three.js QA Release - Goblin

Prove the player-facing build works, not just that source code compiles.

## Focused QA

Select checks matching the change:
- game starts
- main pointer/touch interaction works
- changed tool works
- objective/score state updates
- reset/retry works
- UI fits desktop and mobile landscape
- no new relevant console errors/warnings
- production build passes

## Full release pass

1. Run `npm run build`.
2. Verify Vite base-path behaviour for GitHub Pages.
3. Check the production build rather than dev mode only.
4. Exercise start -> active play -> interaction -> round end -> retry.
5. Check desktop and mobile landscape.
6. Check browser console/network failures.
7. Check repeated resets for object/resource growth.
8. Review bundle/large assets when new runtime assets were added.
9. Verify GitHub Actions CI.
10. For an authorized deployment, verify the deployed revision and live URL. Report local build, CI and live evidence separately.

## Graphics evidence

Use `../threejs-visual-validation/SKILL.md` for visual changes. Identify the viewport and gameplay states before capture and keep failed cases in the report. Reuse existing browser scripts. For motion changes inspect a short unpaused sequence through approach, contact and recovery. Check feet, joint handoffs and timing of any effects against the contact frame.

## Audio evidence

When audio changed verify:
- unlock after user gesture
- correct event trigger
- mute/volume behaviour
- pause/restart cleanup
- no repeated duplicate loops
- no decode/load errors

## Release rule

A green build is necessary but not sufficient for gameplay changes. Report what was actually exercised.
