import { ArenaResolution } from '../render/ArenaResolution';
import { NightLights } from '../render/NightLights';
import { Scene, Vector3 } from 'three';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { SoulOutlinePass } from '../render/SoulOutlinePass';
import { areAllies, CombatWorld } from '../combat/CombatWorld';
import { testHit } from '../combat/debugHits';
import { DUMMY_UI, DummyPresenter } from '../combat/dummy/DummyPresenter';
import { ArenaHorde, SPAWN_LIMIT } from '../combat/enemies/ArenaHorde';
import { RattlesnakeJake } from '../combat/enemies/rattlesnake-jake/RattlesnakeJake';
import { RattlesnakeJakeView } from '../combat/enemies/rattlesnake-jake/RattlesnakeJakeView';
import { GnasherPack } from '../combat/enemies/gnasher/GnasherPack';
import { BreakerCutscene } from '../combat/enemies/gnasher/giant/BreakerCutscene';
import { BloodSpawnView } from '../combat/enemies/gnasher/giant/BloodSpawnView';
import { GnasherView } from '../combat/enemies/gnasher/GnasherView';
import { HordeView } from '../combat/enemies/HordeView';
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
import type { InputFrame } from '../input/actions';
import { InputManager } from '../input/InputManager';
import { PlayOverlay } from '../input/PlayOverlay';
import { LobbyClient, lobbyUrl } from '../multiplayer/LobbyClient';
import { LobbyEffects } from '../multiplayer/LobbyEffects';
import { SharedPractice } from '../multiplayer/SharedPractice';
import type { PracticeCommand } from '../multiplayer/dummyProtocol';
import { RemoteFighters } from '../multiplayer/RemoteFighters';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { Environment } from '../render/Environment';
import { Renderer } from '../render/Renderer';
import { GameHud } from '../ui/GameHud';
import { renderPortrait } from '../ui/portrait';
import { BiteOverlay } from '../vfx/BiteOverlay';
import { ExplosionFlash } from '../vfx/ExplosionFlash';
import { rattlesnakeJakeFx } from '../vfx/RattlesnakeJakeFx';
import { Gore } from '../vfx/Gore';
import { HitSparks } from '../vfx/HitSparks';
import { ProjectileView } from '../vfx/ProjectileView';
import { WebSplats } from '../vfx/WebSplats';
import { AnchorRegistry } from '../world/AnchorRegistry';
import { buildLevel } from '../world/buildLevel';
import { createColosseum } from '../world/colosseum/colosseum';
import { ARENA_TARGETS, OPPONENTS, SPAWN } from '../world/colosseum/layout';
import { closeDistance } from '../world/colosseum/pursuit';
import { zoneAt } from '../world/colosseum/zones';
import { urbanSandbox } from '../world/levels/urbanSandbox';
import { EventBus } from './EventBus';
import type { GameEvents } from './events';
import { GameLoop } from './GameLoop';
import { Roster } from './roster';

/** Composition root: the only module that knows about everything. */
export class Game {
  private readonly loop: GameLoop;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement, training = false) {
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
      colosseum: !training,
      graphics: training ? undefined : {
        night: false, fogDensity: 0.0012, maxPixelRatio: 1, sunAzimuth: 122, sunElevation: 52,
        sunIntensity: 2.6, ambientIntensity: 1.7,
      },
    });
    if (debugUrl) store.reset('debug', 'showHud'); // ?debug=1 wins over a stored "hidden"
    window.addEventListener('pagehide', () => store.flush());

    const renderer = new Renderer(canvas, tuning.graphics);
    const scene = new Scene();
    const nightLights = new NightLights(scene, events);
    const scenery = training ? scene : new Scene();
    if (!training) scene.add(scenery);
    const environment = new Environment(scene, tuning.graphics, training ? undefined : {
      sun: 0xbcdcff, fill: 0x8299bc, zenith: 0x08122a, horizonCool: 0x1b3053, horizonWarm: 0x45618c,
      moonElevation: 52, // Align the moon with the arena's baked shadows.
    }, training ? undefined : {
      sun: 0xffd299, fill: 0xffedd1, zenith: 0x5699c1, horizonCool: 0xf3d4a4, horizonWarm: 0xffe7af,
    }, scenery);
    const physics = new PhysicsWorld();
    const anchors = new AnchorRegistry();
    const level = training ? urbanSandbox() : null;
    const arena = training ? null : createColosseum(scenery, physics, anchors, renderer.webgl, nightLights);
    if (level) buildLevel(level, scene, physics, anchors);
    const debugDraw = new DebugDraw(scene, tuning.debug);
    const input = new InputManager(canvas, tuning.input, events);
    const fighters = listFighters();
    const lobbyEndpoint = training ? lobbyUrl() : null;
    const remotes = lobbyEndpoint ? new RemoteFighters(scene, physics, tuning.vfx, fighters) : null;
    const fighterChoices = fighters.map((f) => ({
      id: f.id,
      name: f.displayName,
      tier: f.tier,
      accent: f.ui.accent,
      accent2: f.ui.accent2,
      portraitBackground: f.ui.portrait.background,
    }));

    const combat = new CombatWorld(tuning.combat, events);
    const projectiles = new Projectiles(physics, combat, events);
    const remoteShots = remotes ? new Projectiles(physics, combat, events) : undefined;
    const worldEffects = new EventBus<GameEvents>();
    events.on('combat:hit', (hit) => worldEffects.emit('combat:hit', hit));
    events.on('combat:impact', (impact) => worldEffects.emit('combat:impact', impact));
    events.on('combat:explosion', (explosion) => worldEffects.emit('combat:explosion', explosion));
    const spawnYaw = level ? (level.spawn.yawDeg * Math.PI) / 180 : 0;
    const spawn = { position: new Vector3(...(level?.spawn.position ?? SPAWN)), yaw: spawnYaw };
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
    scene.add(renderer.select.subject, ...fighter.visuals);
    renderer.select.subject.add(presenter.root);

    const camera = new ThirdPersonCamera(renderer.camera, tuning.camera, physics, {
      runSpeed: () => fighter.motor.tuning.ground.runSpeed,
      transitionTime: () => fighter.motor.tuning.slide.slideTransitionTime,
      selectionHeight: () => def.ui.selectionHeight,
      height: (profile) => {
        const body = fighter.motor.body;
        return profile === 'low' ? body.lowHeight : body.standingHeight;
      },
      scale: () => fighter.cameraScale(),
      shift: () => fighter.cameraShift(),
    });
    camera.reset(spawnYaw);
    events.on('movement:landed', ({ impactSpeed }) => camera.land(impactSpeed));

    const spawns = level ?? ARENA_TARGETS;
    const dummy = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events, spawns.trainingDummy!,
      { id: 'dummy', teamId: 'practice-opposition' },
    );
    combat.add(dummy);
    const dummyPresenter = new DummyPresenter(dummy, tuning.vfx, worldEffects);
    const runner = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events, spawns.circlingDummy!,
      { id: 'circling-dummy', teamId: dummy.teamId, displayName: 'Moving dummy' },
    );
    combat.add(runner);
    const runnerPresenter = new DummyPresenter(runner, tuning.vfx, worldEffects, 0xffad83);
    // Local practice only. The large dummy stays out of shared lobbies.
    const big = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events, spawns.bigDummy!,
      { id: 'big-dummy', teamId: dummy.teamId, displayName: 'Big dummy' },
    );
    combat.add(big);
    const bigPresenter = new DummyPresenter(big, tuning.vfx, worldEffects, 0xc9a2ff);
    events.on('training:resetDummy', () => big.reset());
    const ally = new TrainingDummy(
      physics, fighter.motor.baseTuning.collision, tuning.combat, events,
      arena ? ARENA_TARGETS.ally : { position: [89, 0, 3], yawDeg: -90 },
      { id: 'training-ally', teamId: playerIdentity.teamId, displayName: 'Training ally' },
    );
    ally.setEnabled(false);
    const allyPresenter = new DummyPresenter(ally, tuning.vfx, worldEffects, 0x91dbff);
    scene.add(dummyPresenter.root, runnerPresenter.root, bigPresenter.root);
    let bigPresent = true;
    events.on('combat:reset', (reset) => worldEffects.emit('combat:reset', reset));
    let allyEnabled = false;
    let outline: SoulOutlinePass | null = null;
    // The brawlers are local opponents. Shared lobbies keep their synchronized practice targets.
    const random = mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]!);
    const enemies = (arena ? OPPONENTS : CRAWLER_SPAWNS).map((position, i) => {
      const body = new TrainingDummy(physics, fighter.motor.baseTuning.collision, tuning.combat, events,
        { position, yawDeg: arena ? 180 : -90, ...CRAWLER_SIZE },
        { id: 'brawler-' + i, teamId: dummy.teamId, displayName: 'Crawler' });
      body.setEnabled(false);
      return new BrawlerView(new Brawler(body, physics, combat, tuning.combat, random, arena ? closeDistance : undefined));
    });
    const swarm = new Swarm(enemies.map(view => view.enemy));
    const horde = arena ? new ArenaHorde(combat, physics, tuning.combat, random) : null;
    const resolution = horde ? new ArenaResolution(renderer.webgl.getContext() as WebGL2RenderingContext) : null;
    const hordeView = horde ? new HordeView() : null;
    if (hordeView) {
      hordeView.resize(0, SPAWN_LIMIT);
      scene.add(hordeView.root);
    }
    const pack = arena ? new GnasherPack(combat, events, tuning.gnashers, tuning.combat, random) : null;
    const packView = pack ? new GnasherView() : null;
    let cutscene: BreakerCutscene | undefined;
    const bloodView = pack ? new BloodSpawnView() : null;
    const gore = pack ? new Gore(tuning.vfx, events) : null;
    const bites = pack ? new BiteOverlay({
      events, localId: fighter.id, pile: () => pack.pile,
      bearingOf: (id) => {
        const from = combat.get(id)?.position;
        if (!from) return null;
        const { x, z } = fighter.position;
        return camera.yaw - Math.atan2(x - from.x, z - from.z);
      },
    }) : null;
    const jake = arena ? new RattlesnakeJake(combat, events, physics, tuning.jake, random) : null;
    const jakeView = jake ? new RattlesnakeJakeView() : null;
    const carry = (delta: Vector3): void => { fighter.motor.character.move(delta, false, false); };
    if (jakeView && gore) {
      scene.add(jakeView.root);
      rattlesnakeJakeFx(gore, events, {
        shake: (size) => camera.rattle(size),
        freeze: (seconds) => loop.freeze(seconds),
        block: (x, y, z) => jakeView.block(x, y, z),
        distance: (x, z) => Math.hypot(x - fighter.position.x, z - fighter.position.z),
      });
    }
    if (packView && gore && bites && bloodView) scene.add(packView.root, gore.root, bites.mesh, bloodView.root);
    let lastFreeze = -Infinity;
    events.on('gnasher:kills', ({ count }) => {
      const t = tuning.gnashers;
      if (fighter.motor.simTime - lastFreeze < t.freezeGap) return;
      lastFreeze = fighter.motor.simTime;
      camera.rattle(Math.min(t.shakeMax, t.killShake + t.shakePerKill * (count - 1)));
      loop.freeze(Math.min(t.freezeMax, t.killFreeze + t.freezePerKill * (count - 1)));
    });
    const spawnKeys = [
      ['training.spawnSmall', 2], ['training.spawnMedium', 5], ['training.spawnLarge', 10],
    ] as const;
    let fighting = false; // original crawler squad
    let restartHorde = false;
    const resetEnemies = () => {
      swarm.reset();
      restartHorde = true;
    };
    // The Colosseum always loads empty, even if the horde was on when it was last closed.
    if (arena) store.set('combat', 'enemies', false);
    events.on('training:toggleEnemies', () => {
      store.set('combat', 'enemies', !tuning.combat.enemies);
      restartHorde = true;
    });
    events.on('training:resetDummy', resetEnemies);
    events.on('combat:reset', ({ target }) => {
      if (target === playerIdentity.id) resetEnemies();
    });
    const updateEnemies = (dt: number, frame: InputFrame) => {
      const soloEnemies = tuning.combat.enemies && !remotes?.hasPlayers;
      const useHorde = soloEnemies && !!arena && tuning.combat.arenaEnemies === 'Horde';
      const enabled = soloEnemies && !useHorde;
      if (horde && hordeView) {
        const count = useHorde ? Number(tuning.combat.hordeSize) : 0;
        const resized = count !== horde.base;
        if (resized || restartHorde) {
          horde.reset(count);
          pack?.clear();
          jake?.clear();
          arena?.arrival.reset();
          gore?.clear();
        }
        if (resized) hordeView.resize(count, SPAWN_LIMIT);
        restartHorde = false;
        for (const [action, scale] of spawnKeys) {
          if (input.locked && frame.button(action).pressed) horde.spawn(scale, fighter, frame.cameraYaw);
        }
        if (input.locked) horde.tick(dt, fighter);
      }
      if (pack && input.locked) {
        if (frame.button('training.spawnPack').pressed) pack.spawn(fighter);
        pack.tick(dt, fighter, frame.cameraYaw);
        if (!pack.blood.grab) arena?.arrival.tick(dt, pack.blood.breakerKills);
      }
      if (jake && input.locked) {
        if (frame.button('training.spawnJake').pressed) jake.spawn(fighter);
        jake.tick(dt, fighter, !!arena?.arrival.landed, carry);
      }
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
    events.on('combat:hit', ({ target, damage }) => {
      // A crowd takes hits by the dozen; the pack shakes the view once per wave of kills instead.
      if (!target.startsWith('gnasher')) camera.hitShake(damage);
    });
    events.on('camera:shake', ({ damage }) => camera.hitShake(damage));
    events.on('camera:lookTurn', ({ yaw, pitch, delay, time, at, lift }) =>
      camera.lookTurn(yaw, pitch, delay, time, at, lift));

    presenter.update(fighter.motor.interpolate(1), 1); // into its idle pose, for the portrait
    const portraitById = new Map<string, string | null>();
    for (const candidate of fighters) {
      if (candidate.id === def.id && !candidate.ui.portrait.customPose) {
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
        id: big.id, name: big.displayName, local: false, tag: 'BIG', ui: DUMMY_UI,
        portrait: dummyPortrait,
        percent: () => big.percent,
        status: (out) => big.statusTags(out),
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
    const createGameHud = (clockStart = 0): GameHud => new GameHud(ui, {
      clockStart,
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
      hordeSize: () => (horde?.alive ?? 0) + (pack?.alive ?? 0) + (pack?.blood.breakers.length ?? 0),
      pile: () => pack?.pile ?? 0,
      boss: () => jake?.status() ?? null,
      hordeZone: () => horde?.members.length ? zoneAt(fighter.position) + 1 : 0,
      onTarget: () => fighter.aim.target !== null,
      project: (x, y, z) => {
        projected.set(x, y, z).project(renderer.camera);
        if (projected.z > 1) return null;
        return { x: projected.x * 0.5 + 0.5, y: 0.5 - projected.y * 0.5 };
      },
    });
    let gameHud = createGameHud();
    /** The HUD form being shown; a change rebuilds the HUD, as a fighter switch does. One with no look of its own doesn't. */
    const formShown = (): string | null => {
      const form = fighter.form();
      return form && def.forms?.[form] ? form : null;
    };
    let shownForm = formShown();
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
          (horde?.members.length ? `Horde ${horde.alive} · ` : '') +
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

    const setAllyEnabled = (enabled: boolean): void => {
      if (allyEnabled === enabled) return;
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
    const practice = new SharedPractice(
      [dummy, runner, ally], combat, () => allyEnabled, setAllyEnabled,
    );
    const lobby = lobbyEndpoint && remotes && remoteShots
      ? new LobbyClient(ui, lobbyEndpoint, remotes, practice,
        new LobbyEffects(events, worldEffects, projectiles, remoteShots, remotes))
      : null;
    const practiceCommand = (command: PracticeCommand): void => {
      if (lobby) lobby.practiceCommand(command);
      else practice.apply(command);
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
        combat: [
          {
            label: () => 'Hit dummy',
            run: () => testHit(combat, dummy, fighter.motor.position, tuning.combat),
          },
          { label: () => 'Set dummy to 100 %', run: () => (dummy.percent = 100) },
          {
            label: () => allyEnabled ? 'Remove training ally' : 'Enable training ally',
            run: () => practiceCommand({ type: 'toggleAlly' }),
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
      for (const visual of previousFighter.visuals) scene.remove(visual);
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
      shownForm = formShown();
      presenter = def.createPresenter({ def, events, tuning: fighter.motor.baseTuning, store });
      renderer.select.subject.add(presenter.root);
      for (const visual of fighter.visuals) scene.add(visual);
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

    const exitMatch = () => {
      events.emit('debug:respawn');
      if (!remotes?.hasPlayers) events.emit('training:resetDummy');
    };
    overlay = new PlayOverlay(ui, input, storage, characterChoices, def.id, pickFighter, exitMatch,
      arena ? 'the Colosseum' : undefined);
    if (arena) overlay.addArenaModes(store, tuning.combat);
    characterWheel = new CharacterWheel(
      ui, input, events, characterChoices, def.id, pickFighter,
      (open) => overlay.setWheelOpen(open),
    );
    rebuildDebugHud();

    loop = new GameLoop(tuning.debug, {
      suspended: () => overlay.suspended && !remotes?.hasPlayers,
      beginFrame: (frameDt) => {
        input.beginFrame();
        if (!pack?.blood.grab && !arena?.arrival.playing) camera.applyLook(input.mouseDelta.x, input.mouseDelta.y, frameDt);
      },
      fixedUpdate: (dt) => {
        const frame = input.sampleTick(camera.yaw, camera.pitch, camera.aimPosition);
        if (arena?.arrival.playing && pack && !restartHorde) {
          if (input.locked) arena.arrival.tick(dt, pack.blood.breakerKills);
          return;
        }
        // The struggle owns jump until release. Keep the arena frozen in the close-up.
        if (pack?.blood.grab && !restartHorde) {
          if (remotes?.hasPlayers) {
            physics.flushEdits();
            physics.step();
            remoteShots?.tick(dt);
          }
          if (input.locked) pack.blood.tick(dt, fighter, frame.cameraYaw, frame.button('jump').pressed);
          return;
        }
        physics.flushEdits();
        if (remotes) physics.step();
        combat.tickEffects(dt);
        fighter.fixedUpdate(frame, dt);
        practice.tick(dt);
        const solo = !remotes?.hasPlayers;
        if (bigPresent !== solo) {
          bigPresent = solo;
          big.setEnabled(solo);
          if (solo) {
            combat.add(big);
            scene.add(bigPresenter.root);
          } else {
            combat.remove(big);
            scene.remove(bigPresenter.root);
            outline?.untrack(bigPresenter.root);
          }
        }
        if (solo) {
          const effects = combat.effectsFor(big.id);
          big.tick(dt, effects.root > 0, effects.slow);
        }
        updateEnemies(dt, frame);
        projectiles.tick(dt);
        remoteShots?.tick(dt);
        telemetry.sample(fighter.motor.snapshot, fighter.motor.simTime);
      },
      render: (alpha, frameDt) => {
        lobby?.publish(def.id, fighter.form(), fighter.motor.snapshot, fighter.radius, fighter.height);
        remotes?.update(frameDt);
        const revealing = arena?.arrival.playing && !characterWheel.open && !restartHorde;
        ui.classList.toggle('golb-arrival', !!revealing);
        if (arena && revealing) {
          cutscene?.hide();
          arena.arrival.frame(renderer.camera.aspect);
          environment.update(arena.arrival.camera);
          arena.update(tuning.graphics.night, frameDt, fighter.position, false);
          renderer.render(scenery, null, (webgl) => webgl.render(scenery, arena.arrival.camera));
          return;
        }
        if (pack?.blood.grab && !characterWheel.open && !restartHorde) {
          cutscene ??= new BreakerCutscene(ui);
          cutscene.update(pack.blood.grab, def, renderer.camera.aspect);
          renderer.render(cutscene.scene, null, cutscene.draw);
          return;
        }
        cutscene?.hide();
        const snap = fighter.motor.interpolate(alpha);
        camera.update(snap, frameDt, characterWheel.open);
        presenter.update(snap, frameDt, camera.selectionBlend);
        if (debugDraw.on('anchors')) {
          for (const anchor of anchors.all) debugDraw.cross(anchor.position, 0.6, 0x555566);
        }
        for (const module of fighter.abilityModules) {
          module.present?.({ snapshot: snap, presenter, alpha }, frameDt);
        }
        if (fighting) for (const view of enemies) view.update(alpha, frameDt);
        dummyPresenter.update(alpha, frameDt, snap.position);
        runnerPresenter.update(alpha, frameDt, snap.position);
        if (bigPresent) bigPresenter.update(alpha, frameDt, snap.position);
        if (allyEnabled) allyPresenter.update(alpha, frameDt, snap.position);
        sparks.update(frameDt);
        nightLights.begin(tuning.graphics.night, snap.position, frameDt, combat);
        shots.update(alpha, nightLights);
        splats.update(frameDt);
        blasts.update(frameDt);
        if (fighting) for (const view of enemies) view.protectCamera(renderer.camera.position, snap.position);
        if (horde && hordeView) {
          hordeView.update(horde.members, renderer.camera, snap.position, alpha, tuning.graphics.night);
        }
        if (jake) jakeView?.update(jake, alpha, frameDt, tuning.graphics.night);
        if (pack && packView && gore && bites) {
          packView.update(pack.members, pack.souls, renderer.camera, alpha, frameDt, tuning.graphics.night);
          bloodView?.update(pack.blood, renderer.camera, tuning.graphics.night, tuning.vfx.goreAmount > 0);
          gore.update(frameDt, renderer.camera, !!pack.blood.forming);
          bites.update(frameDt);
        }
        environment.update(renderer.camera);
        drawMotorDebug(debugDraw, fighter, snap);
        debugDraw.flush();
        hud.update(frameDt, loop.stats);
        if (formShown() !== shownForm) {
          shownForm = formShown();
          const { clockStart } = gameHud;
          gameHud.dispose();
          gameHud = createGameHud(clockStart);
          gameHud.setPanelOpen(panelOpen);
          rebuildDebugHud();
        }
        gameHud.update(frameDt);
        graph.update(frameDt);
        if (arena) {
          arena.update(tuning.graphics.night, frameDt, snap.position, !!horde?.members.length);
          arena.shadow(snap.position);
          arena.shadow(dummyPresenter.root.position);
          arena.shadow(runnerPresenter.root.position);
          arena.shadow(bigPresenter.root.position, ARENA_TARGETS.bigDummy.scale);
          if (allyEnabled) arena.shadow(allyPresenter.root.position);
          if (fighting) for (const view of enemies) arena.shadow(view.root.position, 4.2);
        }
        nightLights.finish();
        renderer.render(scene, camera.backdropOffset);
        if (!camera.backdropOffset && fighter.revealsCombatants) {
          outline ??= new SoulOutlinePass();
          if (fighting) for (const view of enemies) {
            outline.track(view.root);
            outline.classify(view.root, 'enemy', fighter.revealFill(view.enemy.body));
          }
          if (bigPresent) {
            outline.track(bigPresenter.root);
            outline.classify(bigPresenter.root, 'enemy', fighter.revealFill(big));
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
        if (resolution) {
          const adaptive = tuning.graphics.adaptiveResolution && tuning.graphics.quality === 'auto'
            && !!(horde?.members.length || pack?.members.length || bloodView?.root.visible || jake?.alive) && input.locked && !camera.backdropOffset;
          renderer.renderScale = resolution.sample(frameDt, adaptive);
        }
      },
    });
    this.loop = loop;
    panel = createTuningPanel(pickFighter, debugUrl && training);

    events.on('debug:respawn', () => {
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
