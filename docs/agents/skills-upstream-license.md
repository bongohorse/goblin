# Upstream Skills Attribution

The repo-local skills in `.agents/skills/` include adapted material from the following MIT-licensed projects.

## Matt Pocock Skills

Source:
https://github.com/mattpocock/skills

The 2026-12-12 review compared [v1.3.1 with v1.3.2](https://github.com/mattpocock/skills/compare/v1.3.1...v1.3.2)
at commit `d1478fcb140db0b93c0c8df17bcfd311844749d0`. It adapts the changes
to review, bug reproduction, implementation, ticket dependencies, research,
decision questions and handoffs. The earlier `pr`, `retro` and `domain-modeling`
adaptations retain the [v1.3.1 baseline](https://github.com/mattpocock/skills/tree/v1.3.1/skills/engineering).
Goblin adaptations preserve research gates, draft PRs, local skill loading,
meaningful regression checks and user-requested retrospectives/orchestration.
The `pr` visual-summary concept also credits Dex Horthy / Humanlayer's
`show-me`: https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md
No additional upstream helper skills or global configuration are installed.

MIT License

Copyright (c) 2026 Matt Pocock

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE.

## Three.js Awesome Graphics Agent Skills

Source:
https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills

The 2026-12-12 review covers [changes since the October import period](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/compare/d1cb23dcce6ea8ee4a60f6159daeb79d4b511dba...9384ecd3073733427b21748eb07d10b288142392).
Goblin uses the camera scale, mesh winding, material filtering, shadow,
render-pass and temporal validation guidance relevant to the compact arena.

MIT License

Copyright (c) 2026 Scott Sun

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE.

## Three.js Game Skills

Source:
https://github.com/majidmanzarpour/threejs-game-skills

The 2026-12-12 review covers [changes since the October import period](https://github.com/majidmanzarpour/threejs-game-skills/compare/8286774b22a2566bf894dbc825825c16921866af...def2d5b2525bde4cfc1a4f4be33049f7a09c60c9).
The local skills adapt sibling discovery, shared gameplay feedback events,
rendering diagnostics and unpaused motion checks to the existing Goblin tools.

MIT License

Copyright (c) 2026 Majid Manzarpour

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE.

## WebGPU Claude Skill (conceptual reference)

Source:
https://github.com/dgreenheck/webgpu-claude-skill

The upstream README states that the project is MIT-licensed, but no standalone
`LICENSE` file was present when this repository was checked on 2026-10-02.
The Goblin skills derived from this reference were therefore rewritten from
scratch for this project rather than copied verbatim. They use the upstream
project only as a conceptual/topic reference for WebGPU, TSL, compute, device
limits and device-loss concerns.

## Rapier official repository

Source:
https://github.com/dimforge/rapier

License: Apache License 2.0
Copyright 2020 Sébastien Crozet

The Goblin Rapier skills are project-specific summaries and operating rules derived from the public Rapier JavaScript/TypeScript documentation, examples, changelog and source interfaces. They are not copies of Rapier implementation code.

Upstream master may describe APIs newer than the version installed by this project, so each skill requires explicit installed-version compatibility checks before implementation.

## Three.js official repository

Source:
https://github.com/mrdoob/three.js

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

The Goblin Three.js core skills are project-specific summaries and operating
rules derived from official Three.js docs, manual pages, examples and source.
The upstream `dev` branch is not assumed to be API-identical to the installed
release; compatibility must be checked before using dev-only APIs.
