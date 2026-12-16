import { Scene, Vector3 } from 'three';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { SoulOutlinePass } from '../render/SoulOutlinePass';
import { areAllies, CombatWorld } from '../combat/CombatWorld';
import { testHit } from '../combat/debugHits';
import { DUMMY_UI, DummyPresenter } from '../combat/dummy/DummyPresenter';
import { TrainingDummy } from '../combat/dummy/TrainingDummy';
import { Projectiles } from '../combat/Projectiles';
import { registerCommonSections } from '../config/sections';
import { browserStorage } from '../config/storage';
import { TuningStore } from '../config/TuningStore';
import { DebugDraw } from '../debug/DebugDraw';
import { Hud } from '../debug/Hud';
import { drawMotorDebug } from '../debug/motorDebug';
import { movementReadout } from '../debug/movementReadout';
import { SpeedGraph } from '../debug/SpeedGraph';
import { Telemetry } from '../debug/Telemetry';
import { TuningPanel } from '../debug/panel/TuningPanel';
import { Fighter } from '../fighters/createFighter';
import { findFighter, listFighters } from '../fighters/registry';
import { STORAGE_KEYS } from './constants';
import { DEFAULT_BINDINGS, keyLabel } from '../input/bindings';
import { CharacterWheel } from '../input/CharacterWheel';
import { InputManager } from '../input/InputManager';
import { PlayOverlay } from '../input/PlayOverlay';
import { LobbyClient, lobbyUrl } from '../multiplayer/LobbyClient';
import { RemoteFighters } from '../multiplayer/RemoteFighters';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { Environment } from '../render/Environment';
import { Renderer } from '../render/Renderer';
import { GameHud } from '../ui/GameHud';
import { renderPortrait } from '../ui/portrait';
import { ExplosionFlash } from '../vfx/ExplosionFlash';
import { HitSparks } from '../vfx/HitSparks';
import { ProjectileView } from '../vfx/ProjectileView';
import { WebSplats } from '../vfx/WebSplats';
import { AnchorRegistry } from '../world/AnchorRegistry';
import { buildLevel } from '../world/buildLevel';
import { urbanSandbox } from '../world/levels/urbanSandbox';
import { EventBus } from './EventBus';
import type { GameEvents } from './events';
import { GameLoop } from './GameLoop';
import { Roster } from './roster';

/** Composition root: the only module that knows about everything. */
export class Game {
  private readonly loop: GameLoop;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    const url = new URLSearchParams(window.location.search);
    const debugUrl = url.get('debug') === '1';
    const events = new EventBus<GameEvents>();
    const storage = browserStorage();
    let selectedFighter: string | null = null;
    try {
      selectedFighter = storage?.getItem(STORAGE_KEYS.selectedFighter) ?? null;
    } catch (error) {
      console.warn('Could not read the selected fighter from browser storage', error);
    }
    let def = findFighter(selectedFighter);
    const store = new TuningStore({ storage, events });
    const tuning = registerCommonSections(store, { debugUrl });
    if (debugUrl) store.reset('debug', 'showHud'); // ?debug=1 wins over a stored "hidden"
    window.addEventListener('pagehide', () => store.flush());

    const renderer = new Renderer(canvas, tuning.graphics);
    const scene = new Scene();
    const environment = new Environment(scene, tuning.graphics);
    const physics = new PhysicsWorld();
    const anchors = new AnchorRegistry();
    const level = urbanSandbox();
    buildLevel(level, scene, physics, anchors);
    const debugDraw = new DebugDraw(scene, tuning.debug);
    const input = new InputManager(canvas, tuning.input, events);
    const fighters = listFighters();
    const lobbyEndpoint = lobbyUrl();
    const remotes = lobbyEndpoint ? new RemoteFighters(scene, fighters) : null;
    const lobby = remotes && lobbyEndpoint
      ? new LobbyClient(ui, lobbyEndpoint, remotes)
      : null;
    const fighterChoices = fighters.map((f) => ({
      id: f.id,
      name: f.displayName,
      tier: f.tier,
      accent: f.ui.accent,
      accent2: f.ui.accent2,
    }));

    const combat = new CombatWorld(tuning.combat, events);
    const projectiles = new Projectiles(physics, combat, events);
    const spawnYaw = (level.spawn.yawDeg * Math.PI) / 180;
    const spawn = { position: new Vector3(...level.spawn.position), yaw: spawnYaw };
    const fighterServices = {
      store, physics, anchors, events, debug: debugDraw, input: tuning.input,
      combat, combatTuning: tuning.combat, projectiles, vfx: tuning.vfx,
    };
    const playerIdentity = { id: 'player', teamId: 'player' };
    let fighter = new Fighter(
      def,
      fighterServices,
      spawn,
      playerIdentity,
    );
    combat.add(fighter);
    let presenter = def.createPresenter({ def, events, tuning: fighter.motor.baseTuning, store });
    scene.add(presenter.root, ...fighter.visuals);

    const camera = new ThirdPersonCamera(renderer.camera, tuning.camera, physics, {
      runSpeed: () => fighter.motor.tuning.ground.runSpeed,
      transitionTime: () => fighter.motor.tuning.slide.slideTransitionTime,
      height: (profile) => {
        const body = fighter.motor.body;
        return profile === 'low' ? body.lowHeight : body.standingHeight;
      },
      scale: () => fighter.cameraScale(),
      shift: () => fighter.cameraShift(),
    });
    camera.reset(spawnYaw);
    events.on('movement:landed', ({ impactSpeed }) => camera.land(impactSpeed));

    const dummy = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events, level.trainingDummy!,
      { id: 'dummy', teamId: 'practice-opposition' },
    );
    combat.add(dummy);
    const dummyPresenter = new DummyPresenter(dummy, tuning.vfx, events);
    const runner = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events, level.circlingDummy!,
      { id: 'circling-dummy', teamId: dummy.teamId, displayName: 'Moving dummy' },
    );
    combat.add(runner);
    const runnerPresenter = new DummyPresenter(runner, tuning.vfx, events, 0xffad83);
    const ally = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events,
      { position: [89, 0, 3], yawDeg: -90 },
      { id: 'training-ally', teamId: playerIdentity.teamId, displayName: 'Training ally' },
    );
    ally.setEnabled(false);
    const allyPresenter = new DummyPresenter(ally, tuning.vfx, events, 0x91dbff);
    let allyEnabled = false;
    let outline: SoulOutlinePass | null = null;
    const sparks = new HitSparks(tuning.vfx, events);
    const shots = new ProjectileView(projectiles, tuning.vfx);
    const splats = new WebSplats(tuning.vfx, events, (kind) => projectiles.splats(kind));
    const blasts = new ExplosionFlash(tuning.vfx, events);
    scene.add(dummyPresenter.root, runnerPresenter.root, sparks.mesh, shots.root, splats.mesh, blasts.mesh);
    events.on('combat:hit', ({ damage }) => camera.hitShake(damage));
    events.on('training:resetDummy', () => {
      dummy.reset();
      runner.reset();
      if (allyEnabled) ally.reset();
    });

    presenter.update(fighter.motor.interpolate(1), 1); // into its idle pose, for the portrait
    const portraitById = new Map<string, string | null>();
    for (const candidate of fighters) {
      if (candidate.id === def.id) {
        portraitById.set(
          candidate.id,
          renderPortrait(renderer.webgl, presenter.root, candidate.ui.portrait, candidate.ui.accent),
        );
        continue;
      }
      const subject = candidate.createPortraitSubject(candidate.body.standingHeight);
      try {
        portraitById.set(
          candidate.id,
          renderPortrait(
            renderer.webgl, subject.root, candidate.ui.portrait, candidate.ui.accent,
          ),
        );
      } finally {
        subject.dispose();
      }
    }
    // The other looks a fighter can take (George as a dinosaur), by `${fighter id}:${form}`.
    const portraitByForm = new Map<string, string | null>();
    for (const candidate of fighters) {
      for (const [form, look] of Object.entries(candidate.forms ?? {})) {
        const subject = look.createPortraitSubject(candidate.body.standingHeight);
        try {
          portraitByForm.set(
            `${candidate.id}:${form}`,
            renderPortrait(renderer.webgl, subject.root, look.ui.portrait, look.ui.accent),
          );
        } finally {
          subject.dispose();
        }
      }
    }
    const portraitNow = (): string | null => {
      const form = fighter.form();
      return (form && portraitByForm.get(`${def.id}:${form}`)) || portraitById.get(def.id) || null;
    };
    const dummyPortrait = renderPortrait(
      renderer.webgl, dummyPresenter.root, DUMMY_UI.portrait, DUMMY_UI.accent,
    );
    const characterChoices = fighterChoices.map((choice) => ({
      ...choice,
      portrait: portraitById.get(choice.id) ?? null,
    }));
    const projected = new Vector3();
    const createRoster = (): Roster => {
      const roster = new Roster();
      roster.add({
        id: fighter.id, name: def.displayName, local: true, tag: 'P1', ui: fighter.ui,
        portrait: portraitNow(),
        percent: () => fighter.percent,
        status: (out) => fighter.statusTags(out),
      });
      roster.add({
        id: dummy.id, name: dummy.displayName, local: false, tag: 'TRAINING', ui: DUMMY_UI,
        portrait: dummyPortrait,
        percent: () => dummy.percent,
        status: (out) => dummy.statusTags(out),
      });
      roster.add({
        id: runner.id, name: runner.displayName, local: false, tag: 'MOVING', ui: DUMMY_UI,
        portrait: dummyPortrait,
        percent: () => runner.percent,
        status: (out) => runner.statusTags(out),
      });
      if (allyEnabled) roster.add({
        id: ally.id, name: ally.displayName, local: false, tag: 'ALLY', ui: DUMMY_UI,
        portrait: dummyPortrait,
        percent: () => ally.percent,
        status: (out) => ally.statusTags(out),
      });
      return roster;
    };
    const createGameHud = (): GameHud => new GameHud(ui, {
      events,
      tuning: tuning.combat,
      ui: tuning.ui,
      roster: createRoster(),
      theme: () => fighter.hudTheme(),
      slots: (['d1', 'd2', 'd3', 'd4'] as const).map((slot) => ({
        key: keyLabel(DEFAULT_BINDINGS[`ability.${slot}`][0]!),
        icon: fighter.abilityIcon(slot),
        status: () => fighter.abilityStatus(slot),
      })),
      mouse: {
        held: (action) => input.isHeld(action),
        alternate: (action) => keyLabel(DEFAULT_BINDINGS[action][1] ?? ''),
        status: (slot) => fighter.abilityStatus(slot),
        icon: (slot) => fighter.abilityIcon(slot),
      },
      keys: {
        label: (action) => keyLabel(DEFAULT_BINDINGS[action][0]!),
        held: (action) => input.isHeld(action),
        hint: (action) => fighter.controlHint(action),
        pips: () => fighter.jumpPips(),
        meter: () => fighter.jumpMeter(),
      },
      simTime: () => fighter.motor.simTime,
      onTarget: () => fighter.aim.target !== null,
      project: (x, y, z) => {
        projected.set(x, y, z).project(renderer.camera);
        if (projected.z > 1) return null;
        return { x: projected.x * 0.5 + 0.5, y: 0.5 - projected.y * 0.5 };
      },
    });
    let gameHud = createGameHud();
    /** The HUD form being shown; a change rebuilds the HUD, as a fighter switch does. */
    let shownForm = fighter.form();
    const telemetry = new Telemetry();
    telemetry.listen(events);
    let overlay!: PlayOverlay;
    let characterWheel!: CharacterWheel;
    let panel: TuningPanel | null = null;
    let panelOpen = false;
    let hud: Hud;
    let graph: SpeedGraph;
    let loop!: GameLoop;

    const rebuildDebugHud = (): void => {
      hud = new Hud(gameHud.region('top-right'), tuning.debug, () => {
        const { calls, triangles } = renderer.webgl.info.render;
        return (
          `scale ${tuning.debug.timeScale.toFixed(2)} · draws ${calls}` +
          ` · tris ${(triangles / 1000).toFixed(1)}k\n${movementReadout(fighter, telemetry)}`
        );
      });
      graph = new SpeedGraph(hud.panel, tuning.debug, telemetry, {
        get runSpeed() {
          return fighter.motor.tuning.ground.runSpeed;
        },
        get sprintSpeed() {
          return fighter.motor.tuning.ground.sprintSpeed;
        },
      });
    };

    const createTuningPanel = (
      onPickFighter: (id: string) => boolean,
      forceOpen: boolean,
    ): TuningPanel => new TuningPanel(ui, store, {
      fighter: def.id,
      fighters: fighterChoices,
      onPickFighter,
      storage,
      forceOpen,
      actions: {
        combat: [
          {
            label: () => 'Hit dummy',
            run: () => testHit(combat, dummy, fighter.motor.position, tuning.combat),
          },
          { label: () => 'Set dummy to 100 %', run: () => (dummy.percent = 100) },
          {
            label: () => allyEnabled ? 'Remove training ally' : 'Enable training ally',
            run: () => {
              allyEnabled = !allyEnabled;
              if (allyEnabled) {
                ally.setEnabled(true);
                combat.add(ally);
                ally.reset();
                scene.add(allyPresenter.root);
              } else {
                combat.remove(ally);
                ally.setEnabled(false);
                scene.remove(allyPresenter.root);
                outline?.untrack(allyPresenter.root);
              }
              gameHud.dispose();
              gameHud = createGameHud();
              gameHud.setPanelOpen(panelOpen);
              rebuildDebugHud();
            },
          },
          {
            label: () => 'Injure training ally',
            run: () => { if (allyEnabled) ally.percent = 50; },
          },
          {
            label: () => 'Hit player',
            run: () => testHit(combat, fighter, dummy.position, tuning.combat),
          },
          { label: () => 'Reset dummies (P)', run: () => events.emit('training:resetDummy') },
        ],
        debug: [
          { label: () => (loop.paused ? 'Resume' : 'Pause'), run: () => loop.togglePause() },
          { label: () => 'Step 1 tick', run: () => loop.stepOnce() },
          { label: () => 'Respawn (F4)', run: () => events.emit('debug:respawn') },
        ],
      },
      onVisibilityChange: (visible) => {
        panelOpen = visible;
        if (visible) input.releaseLock();
        overlay.setPanelOpen(visible);
        gameHud.setPanelOpen(visible);
      },
    });

    let pickFighter: (id: string) => boolean;
    pickFighter = (id: string): boolean => {
      const nextDef = fighters.find((candidate) => candidate.id === id);
      if (!nextDef) {
        console.error(`Could not switch fighters: unknown fighter "${id}"`);
        return false;
      }
      if (nextDef.id === def.id) return true;
      if (!storage) {
        console.error('Could not switch fighters: browser storage is unavailable');
        return false;
      }

      const switchSpawn = { position: fighter.motor.position.clone(), yaw: fighter.motor.facingYaw };
      const nextFighter = new Fighter(nextDef, fighterServices, switchSpawn, playerIdentity);
      const nextPresenter = nextDef.createPresenter({
        def: nextDef, events, tuning: nextFighter.motor.baseTuning, store,
      });
      try {
        storage.setItem(STORAGE_KEYS.selectedFighter, nextDef.id);
      } catch (error) {
        nextPresenter.dispose();
        nextFighter.dispose();
        store.unregisterOwner(nextDef.id);
        console.error('Could not save the selected fighter', error);
        return false;
      }

      outline?.dispose();
      outline = null;
      const previousDef = def;
      const previousFighter = fighter;
      const previousPresenter = presenter;
      scene.remove(previousPresenter.root, ...previousFighter.visuals);
      previousPresenter.dispose();
      previousFighter.dispose();
      store.unregisterOwner(previousDef.id);

      input.resetForFighterSwitch();
      projectiles.clear();
      dummy.reset();
      runner.reset();
      if (allyEnabled) ally.reset();
      telemetry.reset();

      def = nextDef;
      fighter = nextFighter;
      combat.add(fighter);
      shownForm = fighter.form();
      presenter = nextPresenter;
      scene.add(presenter.root, ...fighter.visuals);
      presenter.update(fighter.motor.interpolate(1), 1);
      camera.reset(switchSpawn.yaw);
      overlay.setCurrentFighter(def.id);
      characterWheel.setCurrentFighter(def.id);

      gameHud.dispose();
      gameHud = createGameHud();
      gameHud.setPanelOpen(panelOpen);
      rebuildDebugHud();
      panel?.dispose();
      panel = createTuningPanel(pickFighter, false);
      return true;
    };

    overlay = new PlayOverlay(ui, input, storage, characterChoices, def.id, pickFighter);
    characterWheel = new CharacterWheel(
      ui, input, events, characterChoices, def.id, pickFighter,
      (open) => overlay.setWheelOpen(open),
    );
    rebuildDebugHud();

    loop = new GameLoop(tuning.debug, {
      beginFrame: (frameDt) => {
        input.beginFrame();
        camera.applyLook(input.mouseDelta.x, input.mouseDelta.y, frameDt);
      },
      fixedUpdate: (dt) => {
        const frame = input.sampleTick(camera.yaw, camera.pitch, renderer.camera.position);
        physics.flushEdits();
        combat.tickEffects(dt);
        fighter.fixedUpdate(frame, dt);
        dummy.tick(dt, combat.effectsFor(dummy.id).root > 0);
        const runnerEffects = combat.effectsFor(runner.id);
        runner.tick(dt, runnerEffects.root > 0, runnerEffects.slow);
        if (allyEnabled) ally.tick(dt, combat.effectsFor(ally.id).root > 0);
        projectiles.tick(dt);
        telemetry.sample(fighter.motor.snapshot, fighter.motor.simTime);
      },
      render: (alpha, frameDt) => {
        const snap = fighter.motor.interpolate(alpha);
        presenter.update(snap, frameDt);
        lobby?.publish(def.id, fighter.form(), fighter.motor.snapshot);
        remotes?.update(frameDt);
        if (debugDraw.on('anchors')) {
          for (const anchor of anchors.all) debugDraw.cross(anchor.position, 0.6, 0x555566);
        }
        for (const module of fighter.abilityModules) {
          module.present?.({ snapshot: snap, presenter, alpha }, frameDt);
        }
        dummyPresenter.update(alpha, frameDt, snap.position);
        runnerPresenter.update(alpha, frameDt, snap.position);
        if (allyEnabled) allyPresenter.update(alpha, frameDt, snap.position);
        sparks.update(frameDt);
        shots.update(alpha);
        splats.update(frameDt);
        blasts.update(frameDt);
        camera.update(snap, frameDt);
        environment.update(renderer.camera);
        drawMotorDebug(debugDraw, fighter, snap);
        debugDraw.flush();
        hud.update(frameDt, loop.stats);
        if (fighter.form() !== shownForm) {
          shownForm = fighter.form();
          gameHud.dispose();
          gameHud = createGameHud();
          gameHud.setPanelOpen(panelOpen);
          rebuildDebugHud();
        }
        gameHud.update(frameDt);
        graph.update(frameDt);
        renderer.render(scene);
        if (fighter.revealsCombatants) {
          outline ??= new SoulOutlinePass();
          outline.track(runnerPresenter.root);
          outline.classify(runnerPresenter.root, 'enemy');
          outline.track(dummyPresenter.root);
          outline.classify(dummyPresenter.root, areAllies(fighter, dummy) ? 'ally' : 'enemy', fighter.revealFill(dummy));
          if (allyEnabled) {
            outline.track(allyPresenter.root);
            outline.classify(allyPresenter.root, areAllies(fighter, ally) ? 'ally' : 'enemy', fighter.revealFill(ally));
          }
          outline.render(renderer.webgl, renderer.camera);
        }
      },
    });
    this.loop = loop;
    panel = createTuningPanel(pickFighter, debugUrl);

    events.on('debug:respawn', () => {
      fighter.respawn();
      camera.reset(spawnYaw);
    });
    events.on('debug:togglePanel', () => panel?.toggle());
    events.on('debug:toggleHud', () => store.set('debug', 'showHud', !tuning.debug.showHud));
    events.on('debug:toggleDraw', () => store.set('debug', 'drawEnabled', !tuning.debug.drawEnabled));
  }

  start(): void {
    this.loop.start();
  }
}
