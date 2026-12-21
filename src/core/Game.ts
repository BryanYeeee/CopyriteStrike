import { Scene, Vector3 } from 'three';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { SoulOutlinePass } from '../render/SoulOutlinePass';
import { areAllies, CombatWorld } from '../combat/CombatWorld';
import { testHit } from '../combat/debugHits';
import { DUMMY_UI, DummyPresenter } from '../combat/dummy/DummyPresenter';
import { Swarm } from '../combat/enemies/Swarm';
import { Brawler, CRAWLER_SIZE, CRAWLER_SPAWNS } from '../combat/enemies/Brawler';
import { BrawlerView } from '../combat/enemies/BrawlerView';
import { mulberry32 } from '../world/levelKit';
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
import { LobbyEffects } from '../multiplayer/LobbyEffects';
import { SharedPractice } from '../multiplayer/SharedPractice';
import type { PracticeCommand } from '../multiplayer/dummyProtocol';
import { RemoteFighters } from '../multiplayer/RemoteFighters';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VALLEY_NIGHT } from '../render/atmosphere';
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
import type { createApproach } from '../world/exploration/approach';
import type { LevelData } from '../world/levelTypes';
import { urbanSandbox } from '../world/levels/urbanSandbox';
import { EventBus } from './EventBus';
import type { GameEvents } from './events';
import { GameLoop } from './GameLoop';
import { Roster } from './roster';

/** Composition root: the only module that knows about everything. */
export class Game {
  private readonly loop: GameLoop;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement, approach?: typeof createApproach) {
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
    const tuning = registerCommonSections(store, {
      debugUrl,
      graphics: approach ? {
        night: true, fogDensity: 0.00025, maxPixelRatio: 1, sunAzimuth: 91.5, sunElevation: 24,
        sunIntensity: 2.25, ambientIntensity: 1.65,
      } : undefined,
    });
    if (debugUrl) store.reset('debug', 'showHud'); // ?debug=1 wins over a stored "hidden"
    window.addEventListener('pagehide', () => store.flush());

    const renderer = new Renderer(canvas, tuning.graphics);
    const scene = new Scene();
    const environment = new Environment(scene, tuning.graphics, approach ? VALLEY_NIGHT : undefined);
    const physics = new PhysicsWorld();
    const anchors = new AnchorRegistry();
    const world = approach?.(scene, physics, anchors);
    const level = world ? null : urbanSandbox();
    if (level) buildLevel(level, scene, physics, anchors);
    const debugDraw = new DebugDraw(scene, tuning.debug);
    const input = new InputManager(canvas, tuning.input, events);
    const fighters = listFighters();
    const lobbyEndpoint = world ? null : lobbyUrl();
    const remotes = lobbyEndpoint ? new RemoteFighters(scene, physics, tuning.vfx, fighters) : null;
    const fighterChoices = fighters.map((f) => ({
      id: f.id,
      name: f.displayName,
      tier: f.tier,
      accent: f.ui.accent,
      accent2: f.ui.accent2,
    }));

    const combat = new CombatWorld(tuning.combat, events);
    const projectiles = new Projectiles(physics, combat, events);
    const remoteShots = remotes ? new Projectiles(physics, combat, events) : undefined;
    const worldEffects = new EventBus<GameEvents>();
    events.on('combat:hit', (hit) => worldEffects.emit('combat:hit', hit));
    events.on('combat:impact', (impact) => worldEffects.emit('combat:impact', impact));
    events.on('combat:explosion', (explosion) => worldEffects.emit('combat:explosion', explosion));
    const spawnYaw = level ? (level.spawn.yawDeg * Math.PI) / 180 : -Math.PI / 2;
    const spawn = { position: level ? new Vector3(...level.spawn.position) : new Vector3(), yaw: spawnYaw };
    const fighterServices = {
      store, physics, anchors, events, debug: debugDraw, input: tuning.input,
      combat, combatTuning: tuning.combat, projectiles, vfx: tuning.vfx, onFall: world?.respawn,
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
    scene.add(renderer.select.subject, ...fighter.visuals);
    renderer.select.subject.add(presenter.root);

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

    const createTargets = (level: LevelData) => {
      const dummy = new TrainingDummy(
        physics, fighter.motor.baseTuning.collision, tuning.combat, events, level.trainingDummy!,
        { id: 'dummy', teamId: 'practice-opposition' },
      );
      combat.add(dummy);
      const dummyPresenter = new DummyPresenter(dummy, tuning.vfx, worldEffects);
      const runner = new TrainingDummy(
        physics, fighter.motor.baseTuning.collision, tuning.combat, events, level.circlingDummy!,
        { id: 'circling-dummy', teamId: dummy.teamId, displayName: 'Moving dummy' },
      );
      combat.add(runner);
      const runnerPresenter = new DummyPresenter(runner, tuning.vfx, worldEffects, 0xffad83);
      const ally = new TrainingDummy(
        physics, fighter.motor.baseTuning.collision, tuning.combat, events,
        { position: [89, 0, 3], yawDeg: -90 },
        { id: 'training-ally', teamId: playerIdentity.teamId, displayName: 'Training ally' },
      );
      ally.setEnabled(false);
      const allyPresenter = new DummyPresenter(ally, tuning.vfx, worldEffects, 0x91dbff);
      scene.add(dummyPresenter.root, runnerPresenter.root);
      return { dummy, dummyPresenter, runner, runnerPresenter, ally, allyPresenter };
    };
    const targets = level ? createTargets(level) : null;
    events.on('combat:reset', (reset) => worldEffects.emit('combat:reset', reset));
    let allyEnabled = false;
    let outline: SoulOutlinePass | null = null;
    // The brawlers are local opponents. Shared lobbies keep their synchronized practice targets.
    const random = mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]!);
    const enemies = targets ? CRAWLER_SPAWNS.map((position, i) => {
      const body = new TrainingDummy(physics, fighter.motor.baseTuning.collision, tuning.combat, events,
        { position, yawDeg: -90, ...CRAWLER_SIZE },
        { id: 'brawler-' + i, teamId: targets.dummy.teamId, displayName: 'Crawler' });
      body.setEnabled(false);
      return new BrawlerView(new Brawler(body, physics, combat, tuning.combat, random));
    }) : [];
    const swarm = new Swarm(enemies.map(view => view.enemy));
    let fighting = false;
    const resetEnemies = () => {
      swarm.reset();
    };
    events.on('training:resetDummy', resetEnemies);
    events.on('combat:reset', ({ target }) => {
      if (target === playerIdentity.id) resetEnemies();
    });
    const updateEnemies = (dt: number) => {
      const enabled = !!targets && tuning.combat.enemies && !remotes?.hasPlayers;
      if (enabled !== fighting) {
        fighting = enabled;
        if (enabled) swarm.reset();
        for (const view of enemies) {
          const { body } = view.enemy;
          body.setEnabled(enabled);
          if (enabled) {
            combat.add(body);
            scene.add(view.root);
          } else {
            combat.remove(body);
            scene.remove(view.root);
            outline?.untrack(view.root);
          }
        }
      }
      if (!fighting || !input.locked) return;
      swarm.tick(dt, fighter);
    };
    const sparks = new HitSparks(tuning.vfx, worldEffects);
    const shots = new ProjectileView(projectiles, tuning.vfx, remoteShots);
    const splats = new WebSplats(tuning.vfx, worldEffects, (kind) => projectiles.splats(kind));
    const blasts = new ExplosionFlash(tuning.vfx, worldEffects);
    scene.add(sparks.mesh, shots.root, splats.mesh, blasts.mesh);
    events.on('combat:hit', ({ damage }) => camera.hitShake(damage));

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
    const dummyPortrait = targets ? renderPortrait(
      renderer.webgl, targets.dummyPresenter.root, DUMMY_UI.portrait, DUMMY_UI.accent,
    ) : null;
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
      if (!targets) return roster;
      const { dummy, runner, ally } = targets;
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
          ` · tris ${(triangles / 1000).toFixed(1)}k\n${movementReadout(fighter, telemetry)}` +
          (world ? `\n${world.stats.readout}` : '')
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

    const setAllyEnabled = (enabled: boolean): void => {
      if (!targets || allyEnabled === enabled) return;
      const { ally, allyPresenter } = targets;
      allyEnabled = enabled;
      ally.setEnabled(enabled);
      if (enabled) {
        combat.add(ally);
        ally.reset();
        scene.add(allyPresenter.root);
      } else {
        combat.remove(ally);
        scene.remove(allyPresenter.root);
        outline?.untrack(allyPresenter.root);
      }
      gameHud.dispose();
      gameHud = createGameHud();
      gameHud.setPanelOpen(panelOpen);
      rebuildDebugHud();
    };
    const practice = targets ? new SharedPractice(
      [targets.dummy, targets.runner, targets.ally], combat, () => allyEnabled, setAllyEnabled,
    ) : null;
    const lobby = practice && lobbyEndpoint && remotes && remoteShots
      ? new LobbyClient(ui, lobbyEndpoint, remotes, practice,
        new LobbyEffects(events, worldEffects, projectiles, remoteShots, remotes))
      : null;
    const practiceCommand = (command: PracticeCommand): void => {
      if (lobby) lobby.practiceCommand(command);
      else practice?.apply(command);
    };
    events.on('training:resetDummy', () => practiceCommand({ type: 'reset' }));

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
        combat: targets ? [
          {
            label: () => 'Hit dummy',
            run: () => testHit(combat, targets.dummy, fighter.motor.position, tuning.combat),
          },
          { label: () => 'Set dummy to 100 %', run: () => (targets.dummy.percent = 100) },
          {
            label: () => allyEnabled ? 'Remove training ally' : 'Enable training ally',
            run: () => practiceCommand({ type: 'toggleAlly' }),
          },
          {
            label: () => 'Injure training ally',
            run: () => { if (allyEnabled) targets.ally.percent = 50; },
          },
          {
            label: () => 'Hit player',
            run: () => testHit(combat, fighter, targets.dummy.position, tuning.combat),
          },
          { label: () => 'Reset dummies (P)', run: () => events.emit('training:resetDummy') },
        ] : [],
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
      const switchSpawn = { position: fighter.motor.position.clone(), yaw: fighter.motor.facingYaw };
      try {
        storage?.setItem(STORAGE_KEYS.selectedFighter, nextDef.id);
      } catch (error) {
        console.warn('Could not save the selected fighter', error);
      }

      outline?.dispose();
      outline = null;
      const previousDef = def;
      const previousFighter = fighter;
      const previousPresenter = presenter;
      renderer.select.subject.remove(previousPresenter.root);
      scene.remove(...previousFighter.visuals);
      previousPresenter.dispose();
      previousFighter.dispose();
      store.unregisterOwner(previousDef.id);

      input.resetForFighterSwitch();
      telemetry.reset();

      lobby?.fighterChanged();
      def = nextDef;
      fighter = new Fighter(def, fighterServices, spawn, playerIdentity);
      fighter.percent = previousFighter.percent;
      fighter.motor.reset(switchSpawn.position, switchSpawn.yaw);
      combat.add(fighter);
      shownForm = fighter.form();
      presenter = def.createPresenter({ def, events, tuning: fighter.motor.baseTuning, store });
      renderer.select.subject.add(presenter.root);
      scene.add(...fighter.visuals);
      presenter.update(fighter.motor.interpolate(1), 1);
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

    overlay = new PlayOverlay(ui, input, storage, characterChoices, def.id, pickFighter, world ? 'Gondor' : undefined);
    characterWheel = new CharacterWheel(
      ui, input, events, characterChoices, def.id, pickFighter,
      (open) => overlay.setWheelOpen(open),
    );
    rebuildDebugHud();

    const beforeMove = new Vector3();
    if (world) {
      window.addEventListener('keydown', event => {
        if (event.repeat || panelOpen || characterWheel.open) return;
        if (event.code === 'KeyR') world.travel.retry();
        if (event.code === 'KeyX') world.travel.cancel();
        if (event.code === 'KeyT' && input.locked) world.jump(fighter.position);
      });
    }
    loop = new GameLoop(tuning.debug, {
      beginFrame: (frameDt) => {
        if (world) {
          const arrival = world.update(fighter.position, frameDt, tuning.graphics.night);
          if (arrival) {
            spawn.position.copy(arrival);
            fighter.respawn();
            camera.reset(spawnYaw);
          }
          if (world.travel.failed && input.locked) input.releaseLock();
          overlay.setWorldStatus(world.travel.failed ? 'Terrain unavailable. Press R to retry.' : '');
        }
        input.beginFrame();
        camera.applyLook(input.mouseDelta.x, input.mouseDelta.y, frameDt);
      },
      fixedUpdate: (dt) => {
        if (world?.travel.pending) return;
        const frame = input.sampleTick(camera.yaw, camera.pitch, camera.aimPosition);
        physics.flushEdits();
        if (remotes) physics.step();
        combat.tickEffects(dt);
        if (world) beforeMove.copy(fighter.position);
        fighter.fixedUpdate(frame, dt);
        if (world && !world.travel.canCross(beforeMove, fighter.position, fighter.radius)) {
          fighter.motor.teleport(beforeMove);
        }
        practice?.tick(dt);
        updateEnemies(dt);
        projectiles.tick(dt);
        remoteShots?.tick(dt);
        telemetry.sample(fighter.motor.snapshot, fighter.motor.simTime);
      },
      render: (alpha, frameDt) => {
        if (world && !world.ready) return;
        const snap = fighter.motor.interpolate(alpha);
        presenter.update(snap, frameDt);
        lobby?.publish(def.id, fighter.form(), fighter.motor.snapshot, fighter.radius, fighter.height);
        remotes?.update(frameDt);
        if (debugDraw.on('anchors')) {
          for (const anchor of anchors.all) debugDraw.cross(anchor.position, 0.6, 0x555566);
        }
        for (const module of fighter.abilityModules) {
          module.present?.({ snapshot: snap, presenter, alpha }, frameDt);
        }
        if (fighting) for (const view of enemies) view.update(alpha, frameDt);
        targets?.dummyPresenter.update(alpha, frameDt, snap.position);
        targets?.runnerPresenter.update(alpha, frameDt, snap.position);
        if (allyEnabled) targets?.allyPresenter.update(alpha, frameDt, snap.position);
        sparks.update(frameDt);
        shots.update(alpha);
        splats.update(frameDt);
        blasts.update(frameDt);
        camera.update(snap, frameDt, characterWheel.open);
        if (fighting) for (const view of enemies) view.protectCamera(renderer.camera.position, snap.position);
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
        renderer.render(scene, camera.backdropOffset, world?.render);
        if (world && tuning.debug.showHud) world.stats.sample(world.travel, physics, frameDt);
        if (targets && !camera.backdropOffset && fighter.revealsCombatants) {
          const { dummy, dummyPresenter, runnerPresenter, ally, allyPresenter } = targets;
          outline ??= new SoulOutlinePass();
          if (fighting) for (const view of enemies) {
            outline.track(view.root);
            outline.classify(view.root, 'enemy', fighter.revealFill(view.enemy.body));
          }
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
    panel = createTuningPanel(pickFighter, debugUrl && !world);

    events.on('debug:respawn', () => {
      if (world) return world.respawn();
      fighter.respawn();
      camera.reset(spawnYaw);
    });
    events.on('graphics:toggleNight', () => store.set('graphics', 'night', !tuning.graphics.night));
    events.on('debug:togglePanel', () => panel?.toggle());
    events.on('debug:toggleHud', () => store.set('debug', 'showHud', !tuning.debug.showHud));
    events.on('debug:toggleDraw', () => store.set('debug', 'drawEnabled', !tuning.debug.drawEnabled));
  }

  start(): void {
    this.loop.start();
  }
}
