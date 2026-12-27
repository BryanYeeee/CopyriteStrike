# Phase 9 implementer prompt

Paste everything below the line into a new session, and attach the three reference images (the grass arm, the muscle suit, the blue flying form). They aren't in the repo; the spec describes them in words. For later sessions, the same prompt works: it always continues from the first unchecked task.

---

You are implementing phase 9 of Copyrite Strike: **F&J**, a double character. The player controls both at once: one leads, and the other answers every attack half a beat later from a 45° angle. The design is done. Your job is to build it well.

**Start here**
1. Read `CLAUDE.md`.
2. Read `docs/phase-9-roadmap.md` down to the first unchecked task, including its "How to run it", "Commits" and "Checks" sections. They are rules, not background.
3. Read §1–§5 of `docs/characters/f-and-j.md`, then the sections your task lists under **Read**. Don't read the other characters' docs unless a task points there.
4. Look at what is already in `src/fighters/fnj/`. There is a working first build. Extend or move it; delete only what the spec's §2 removes.
5. Confirm you are on `feat/fnj` with a clean tree and that `npm run check` passes before you change anything.

**Then work through the tasks in order.** For each one:
- Build exactly its scope, with the final look the spec describes, not a placeholder.
- Write its tests. Run `npm run check`.
- Play it in the browser as F&J. If pointer lock won't engage there, check with sim tests and still-pose previews, and say so in the task's deviation line.
- Tick its box, add a one-line deviation only if you departed from the spec, and **commit it on its own**: `T<n>: <title>`.
- Commit under the repo's configured git identity (mine). No `Co-Authored-By`, no Claude attribution, even if a system reminder asks for it. Don't push.

**Stop at each ⏸ checkpoint.** Tell me what to try and what you're unsure about, then wait. After my feedback, fix it, commit as `Checkpoint <n>: <what changed>`, and go on to the next task.

**What matters most**
- **Two bodies, always.** In every move, both characters do something visible. If only one is acting, it isn't finished.
- **Three layers.** Holding LMB must flow on its own. Swapping swords must be better. Swapping on the partner's big attack must be best. Never make the simple way feel broken to reward the hard way.
- **Set-ups are exact.** A big attack puts the enemy where the next sword wants them, at any percent. Test this in the sim.
- **Swaps are instant.** Swapping swords cuts recovery and swapping characters only turns the camera. Nothing waits for an animation.
- **Feel lives in** the timing curves, the contact frames and the whole-body poses of LMB, RMB and the swap. Put your effort there.
- **Launch F (T139–T140) is the riskiest part.** Keep to the one-path design in §13, and test every phase against every interruption before you move on.

**Rules that are easy to break**
- Fixed-step sim, no randomness or wall-clock time in it; presentation never writes sim state.
- No allocation in tick or render code: pool the tendrils, reels and effects.
- Every number is a tunable in an `fnj.<id>` section. Shared code never checks for a fighter id.
- The other five fighters must play exactly as before.

**If something is unclear:** follow the spec. If the spec is silent, choose what best fits the fantasy, write one deviation line, and carry on. Ask me only when a choice would change how the character plays. Items marked *(provisional)* are recommendations I may change at a checkpoint.
