# Gameplay-first development policy

**Status:** current game-product development rule (2026-10-08). Applies to new gameplay proposals and agent decisions. The scientific Standing Lab contracts and historical results remain unchanged.

## Product goal

Beat your Goblin is a responsive, entertaining browser game, **not** a requirement to simulate a fully physical or self-learning humanoid. The first playable loop from [Masterplan #11](https://github.com/bongohorse/goblin/issues/11) is: **upright Goblin → player grabs/pushes → Goblin sways/falls → reacts → gets up**. Build the smallest representative, interruptible, repeatable playable slice before generalising to walk, run, jump, crawl, climb, parkour or autonomous decisions.

Prefer the **least complicated reliable implementation** that yields good player feedback and fits the target device. Consider authored animation, procedural poses, IK, controlled root motion, bounded balance assists, collision-aware transitions, a simpler character controller, true dynamic Rapier reactions and ordinary state-machine/utility AI. Reinforcement learning and full active-ragdoll control are **options**, not mandatory production architecture. Never require server GPUs or online learning for gameplay.

## Two distinct success claims

| Lane | May use | What success means |
| --- | --- | --- |
| **Scientific physics research** (e.g. #30/#31/#60/#87) | Only the actuators, supports, colliders and techniques explicitly permitted by its frozen protocol | Versioned physical evidence meeting *all* scoped acceptance criteria. A 60-second non-foot-contact-free run alone is not full acceptance if support, drift, force or performance criteria fail. No hidden anchors, transform corrections, kinematic substitutions, or tuned test loopholes. |
| **Gameplay / proof-of-fun prototype** | Clearly identified animation, IK, bounded world or pose assistance, kinematic states, authored transitions, and physical interactions | Player-observable, reliable, interruptible behavior, plausible contacts, acceptable frame times and repeatable user testing. This is **not** evidence of unassisted Standing. |

**Label the mode and any gameplay assistance** in debugging, PR descriptions, measurements and reports. A gameplay pass must never be reported as a scientific Standing pass. Do not change archived run data, numerical research thresholds, issue budgets, experiment stops or research branch scope to accommodate a game prototype.

## Current implementation

The normal build contains two playable entries sharing the [15-body rig](goblin-rig-contract.md). The timed arena (`src/main.js`) retains dynamic physics. The [Living Goblin prototype](../../src/living/goblin.js) runs in its own empty clearing at `/living/`. Its controller uses the following handoff for rig v1, with procedural poses and leg IK. It uses no imported clips or joint motors.

| State | Owner and transition |
| --- | --- |
| Standing | Procedural local joint rotations place the soles on the plane. Rapier position-based kinematics follow the next pose at 60 Hz. Eyes lead the head. The neck hinge adds up to 0.18 rad of pitch for tracking. A visual child of the spherical head turns up to 0.32 rad sideways and eases back to centre during a fall. |
| Walking | [Footwork](../../src/living/footwork.js) chooses an approach after the greeting and a retreat after a nudge or get-up. [Leg IK](../../src/living/motion.js) solves two 40 cm segments per leg against alternating ankle targets. The steps take 21 ticks forward and 16 backward. The controller places the feet on the level plane and banks the upper body over the support side. |
| Dodging | A fresh pointer approach or tap beside the face can trigger a short lateral hop after closing a live stride. The 1.65 s cooldown and lateral limits apply only to assisted movement. A direct grab interrupts immediately, including in flight. |
| Press or tap | [Balance](../../src/living/contact.js) counts each press once. The goblin flinches and braces, then takes a 24 cm catch step if there is room. Load decays between taps. Releasing while overloaded triggers a dynamic fall with a point impulse. Irritation lasts longer than the load and encourages a fresh approach. Caution after a fall takes priority. |
| Sideways pull | A predominantly horizontal pull of at least 11 cm can start one sidestep per press. The leading foot steps out, then the trailing foot closes the stance. Each boot can rock around its planted edge. The pelvis moves up to 28 cm in 28 ticks. Only the distance already covered in the direction of the pull counts toward saving the stance. |
| Grip | The camera stays still during contact. A remaining displacement of 28–35 cm in the drag plane overcomes the standing pose, depending on irritation. All bodies switch to dynamic with their current poses and velocities. ContactGrab attaches at the original local point on the moving part. Free hands reach toward that point. Holding prevents recovery. Drag release uses the existing throw logic. |
| Falling | Rapier controls the same bodies, colliders and joints with two extra solver iterations on the torso's island. [Reflexes](../../src/living/reflexes.js) use head velocity and body tilt to aim the hands, resist neck flexion and damp residual limb swing low to the ground. Hand forces peak at 26 N and neck torque at 4 N·m. Each impulse has an equal and opposite reaction on the torso. The reach fades within 0.92 s of activation. Recovery requires floor contact and 0.42 s of quiet motion. |
| Preparing to rise | Before switching to kinematics, [recovery](../../src/living/recovery.js) saves the settled pelvis, relative joint rotations, torso orientation and last Rapier floor impulses on both hands. The larger normal impulse selects the support arm. A tie, including two unloaded hands, selects the lower hand. |
| Rising | The assisted turn starts from the front, back, left or right side. The selected hand replants within reach. Arm and leg IK keep that palm and the opposite boot still for about 0.35 s. The second boot comes in as the palm releases. Both feet stay planted during the final push. This is geometric support during kinematic motion. Only the preceding dynamic phase supplies measured loads. |
| Interruption | Recovery takes 1.95 s plus up to 0.32 s to unwind a large rotation. A light tap lets the rise continue. A 12 cm pull interrupts it at the current pose and velocity. Only a completed rise increments the counter and starts eight seconds of caution. |
| Reset | Cancel the grip, restore the initial kinematic pose, zero velocities and clear memory and the counter. Pause retains the pose and cancels input. |

After each recovery the new landing site anchors the next movement. The assisted range extends 0.96 m forward, 0.72 m back and 0.74 m to either side. The camera holds this reference during steps, follows partway sideways on narrow screens and tracks the released ragdoll. The read-only `livingDiagnostics()` snapshot reports `movement` during standing and `recovery` during rising, including the route, support arm, first boot, progress and saved hand impulses. Check both support contact and grip velocity with `node --test tests/living-goblin.test.js`.

Three.js reads the body transforms. Eye, brow and mouth animation stays local to the head. This scene has an infinite level floor with distant decorative scenery. Its recovery assumes free space around the body. Before reusing it in the arena, check clearance against obstacles and define how moving props interrupt assisted poses. The historical [Playground](goblin-playground.md) has its own controller.

The Standing Lab builds a separate world from `docs/research/standing-lab/baseline-config.json` and may use `NativePoseHold`. Shared body IDs/counts do not prove transfer: arm bind poses/anchors differ from the arena, and motor experiments have their own solver/controller configuration. Any transfer requires explicit compatibility checks for the scoped solution.

## Implementation boundaries

- **One owner per transform per state.** Document who owns animation bones, root/body poses, rigid bodies, velocities, colliders and joint motors during idle/upright, grab/drag, impact, ragdoll fall, get-up and return to locomotion. Three.js must not silently overwrite a Rapier-owned dynamic body; use an explicit tested handoff for assisted/kinematic states.
- **Preserve player influence.** Hits, grabbing and obstruction must cause understandable interruption/deflection. Avoid a visually animated character that ignores forces, ghost collision, phasing through props, abrupt velocity loss or hard resets disguised as recovery. A game assist can be deliberate but not unbounded or unexplained.
- **Isolate unknowns first.** Investigate unproven low-level physics behavior in a small dedicated Lab. Prototype assisted or animated *gameplay behavior* in a small separate controlled scene when the strict physical Standing gate is not met. Avoid debugging unresolved mechanics only inside a busy arena. Use the same relevant rig/body IDs and existing physics code when feasible; do not accidentally build a second engine.
- **Feature order is not a physics theorem.** Standing is our first research topic and upright gameplay is our first playable state. Fully dynamic Standing acceptance is **not an unconditional prerequisite** for gameplay get-up, walking, running or jumping prototypes. Each still needs its own collision, transition, interruption and game QA checks.
- **Performance is a release constraint.** Use Masterplan #11's initial 60 FPS desktop/suitable mobile and 30 FPS weaker-profile goals as targets to verify, not accomplishments. Measure actual frame-time distribution, CPU physics, render cost, memory, worst-case interactions and native browser/visibility behavior on agreed target devices. Keep a fallback or simplify an expensive feature.
- **Bounded iteration.** Define one small user-visible outcome, a failure case, a deterministic regression where possible and a human playtest prompt; decide keep/simplify/stop based on measured value. Do not construct a universal learned-controller framework before proving the first playful interaction loop.

## Research and release governance

Read [Physics Labs](labs.md) for scientific work and [outcome-driven workflow](../agents/development-workflow.md) for checks. Current research tasks keep their exact independent instructions; this document does not start, alter, merge or stop #87 or any other frozen study. See [#88](https://github.com/bongohorse/goblin/issues/88) for the review-first visual Lab and product-architecture evaluation; the review is not approval to implement that Lab's proposed features. Propose ticket/contract updates explicitly before altering existing gated research.
