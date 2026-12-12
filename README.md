# Beat your Goblin

Three.js + Rapier browser physics prototype. Masterplan: [#11](https://github.com/bongohorse/goblin/issues/11).

**Product direction:** [Gameplay first](docs/development/gameplay-first.md) — reliable, fun local real-time behavior may use labelled animation, IK and physics assistance. [Scientific Standing Labs](docs/development/labs.md) retain strict unassisted evidence rules and separate acceptance.

Use Node 26.15.0 to match CI. The supported range is `>=26.15.0 <27`.

```sh
npm ci
npm test
npm run build
npm run dev
```

VS Code / Windows / separate devcontainer setup: [Development guide](docs/development/vscode.md).

Development: http://localhost:5174/ · Preview: http://localhost:4174/.

## Living Goblin

Open [Living Goblin](http://localhost:5174/living/) or select **Try Living Goblin** on the start screen. Give him a little space. He waves and walks toward you. Move the pointer close to one cheek or tap just beside his face to make him dodge. Use **Nudge** and watch him back away. If you give him time he comes closer again.

Move the mouse around him. His eyes lead and his head follows. Tap a body part once and watch him flinch and step back to catch himself. Hold with a small movement and he braces. A few pokes can make him stand his ground and come closer. Tap rapidly to overwhelm his balance, or pull firmly and release to throw. After a fall he guards his face and retreats from the spot where he landed.

Try pulling slowly sideways. He steps with the pull and brings his other foot in. Move the same distance quickly and you can catch him mid-step. Lift him by the head and watch his hands reach for your grip. When you let go, he tries to break his fall.

Watch how he gets up after landing on his side. He braces on one hand, plants the opposite boot, then brings the other leg in. A light tap lets him finish. You can grab him again at any point with a firm pull.

This standalone prototype combines assisted poses and get-up with dynamic Rapier falls. The original timed sandbox is still available from **Start game**. See [motion ownership](docs/development/gameplay-first.md#current-implementation). Append `?debug` to the new route for read-only `window.livingDiagnostics()` snapshots.

## Browser checks

Production browser regression checks (including two 60-second idle checks in parallel):

```sh
npx playwright install chromium
npm run build
npm run test:living
npm run test:browser
```

The browser test serves the build itself under `/goblin/`. Optional
`GOBLIN_CHROMIUM_EXECUTABLE` selects an installed Chromium binary;
`GOBLIN_SOFTWARE_BROWSER=1` selects SwiftShader with separate Chromium processes for the desktop and mobile contexts.
`GOBLIN_IDLE_MS=2000` shortens only the idle check for focused development runs;
use the default full duration for acceptance. Screenshots default to the OS temporary directory and
can be redirected with `GOBLIN_DESKTOP_SCREENSHOT`/`GOBLIN_MOBILE_SCREENSHOT`.

Append `?debug` to inspect read-only `window.goblinDiagnostics()` snapshots.
See [G0 evidence and remaining device checks](docs/qa/g0.md).
