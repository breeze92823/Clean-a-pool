import { ACESFilmicToneMapping, Clock, Group, PCFSoftShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { CAMERA, graphicsPreset, RENDER } from './config.js'
import * as bloxity from './bloxity.js'
import * as analytics from './analytics.js'
import { install as installInput, onKey } from './input.js'
import { installTouch } from './touch.js'
import { createPlayerBody, interpolate as interpolatePlayer, player, resetPlayer, respawn } from './player.js'
import { setCameraSensitivity, syncYawToPlayer, update as updateCamera } from './camera.js'
import { onModeChanged, toggleMode } from './modes.js'
import { bodyCount, initPhysics, stepPhysics } from './physics.js'
import { createLighting } from './lighting.js'
import { createWorld } from './world.js'
import { createLobby } from './lobby/index.js'
import { createLevel } from './level/index.js'
import { onChange as onSaveChange, state as saveState } from './lobby/state.js'
import { connect as connectServer, identify, net, send, sendPose } from './net.js'
import { cloudReady } from './cloudsave.js'
import { createPostFx } from './postfx.js'
import { setNeonBloom } from './propkit.js'
import { buildDefaultCharacter } from './avatar/character.js'
import { applyProportions } from './avatar/loader.js'
import { buildLook, disposeLook } from './avatar/look.js'
import { setVolume } from './lobby/audio.js'
import { createPlatform } from './platform.js'
import { disposeAnimator, makeAnimator } from './avatar/animator.js'

// Boot order: Bloxity SDK -> renderer -> Rapier (async wasm) -> ground + sky + lighting,
// player body -> avatar (async, swaps in when ready) -> loop. The SDK is optional at every step.
let lighting = null
let renderer = null
let postfx = null
let lobby = null

// Settings come from the portal's settings menu (or their defaults offline).
function applySetting(key, value) {
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'master_volume') setVolume('master', value)
  else if (key === 'music_volume') setVolume('music', value)
  else if (key === 'fullscreen') bloxity.requestFullscreen(value)
  else if (key === 'graphics_quality' && renderer) {
    const next = graphicsPreset(value)
    renderer.shadowMap.enabled = next.shadows
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, next.dpr))
    lighting?.setShadows(next)
    postfx?.configure(next)
    setNeonBloom(next.bloom)
    lobby?.setBloom(next.bloom)
    postfx?.setSize(window.innerWidth, window.innerHeight)
  }
}
bloxity.onSetting(applySetting)
bloxity.init()
// GameAnalytics waits for Bloxity sign-in (its user id) without holding up the boot.
void analytics.init()
analytics.setClass(saveState.cls)
onSaveChange(() => analytics.setClass(saveState.cls))

// --- Renderer ---------------------------------------------------------------
const preset = graphicsPreset(bloxity.settings.graphics_quality)
renderer = new WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = RENDER.exposure
renderer.shadowMap.enabled = preset.shadows
renderer.shadowMap.type = PCFSoftShadowMap
renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr))
document.body.appendChild(renderer.domElement)
installInput(() => {
  analytics.menuOpened()
  bloxity.showMenu()
}, renderer.domElement) // Esc opens the portal menu

const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
postfx = createPostFx(renderer, scene, camera)
postfx.configure(preset)

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight)
  postfx.setSize(window.innerWidth, window.innerHeight)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  lobby?.resize(window.innerWidth, window.innerHeight, renderer.getPixelRatio())
}
window.addEventListener('resize', resize)
resize()

for (const key of Object.keys(bloxity.settings)) applySetting(key, bloxity.settings[key])

// --- Physics + ground + sky --------------------------------------------------
bloxity.loadingStep('Starting physics')
await initPhysics()

lighting = createLighting(scene, renderer, preset)
const beforeLobby = new Set(scene.children) // everything added from here (sea, clouds, plaza) hides in a pool level
const world = createWorld(scene) // the sea and clouds beyond the city
bloxity.loadingStep('Building the plaza')
lobby = createLobby({ scene, camera, renderer, lighting, preset })
lobby.setBloom(preset.bloom)
// The pool level lives far from the plaza; the plaza's objects hide while it runs.
const lobbyObjects = scene.children.filter((o) => !beforeLobby.has(o))
const level = createLevel({ scene, camera, renderer, preset, lobby, lobbyObjects, lighting })
// Where the player is when they open the Esc menu (analytics Menu:Open / Menu:Resume).
// A new player's first job is 'FTUE': analytics names it by the tutorial step they reached.
analytics.setPlace(() => {
  if (!level.cutscene?.playing && !level.active) return 'Lobby'
  if (!saveState.tutorialDone) return 'FTUE'
  return level.cutscene?.playing ? 'Intro' : `Job:${level.phase || 'start'}`
})
lobby.onLaunch = (job, done) => level.start(job, done)
resize()
createPlayerBody()
syncYawToPlayer()

// --- Player avatar ----------------------------------------------------------
// The Bloxity base rig (player.glb; procedural fallback if it fails), dressed
// with the signed-in player's equipped cosmetics and body proportions. It
// rebuilds on customizer edits and sign-in/out.
const playerGroup = new Group()
scene.add(playerGroup)
let avatar = null
let animator = null
let generation = 0
let avatarReady = false
const platform = createPlatform({ player, playerGroup, lobby })

function setAvatar(next) {
  if (avatar) playerGroup.remove(avatar)
  disposeAnimator(animator)
  disposeLook(avatar)
  platform.emote.bind(next)
  avatar = next
  playerGroup.add(avatar)
  animator = makeAnimator(avatar)
}

setAvatar(buildDefaultCharacter()) // visible immediately; replaced once the rig loads

async function loadAvatar() {
  // The SDK fires twice per change (optimistic + confirmed); only the newest load may land.
  const mine = ++generation
  try {
    const equipped = bloxity.getEquippedAvatar() // guests customise too
    const group = await buildLook({
      equipped,
      proportions: bloxity.getProportions(),
      skinTextureUrl: bloxity.getSkinTextureUrl(),
      outfitKey: equipped ? bloxity.getOutfitKey() : '',
    })
    if (mine !== generation) return disposeLook(group)
    setAvatar(group)
    shareLook(equipped)
  } finally {
    if (mine === generation) avatarReady = true
  }
}

// Our Bloxity look for the other players (server roster `avatar`, drawn by lobby/remotePlayers.js).
let look = ''
function shareLook(equipped) {
  const json = equipped ? JSON.stringify({ equipped, proportions: bloxity.getProportions(), skin: bloxity.getSkinTextureUrl() || '' }) : ''
  look = json.length <= 3000 ? json : ''
  send('setAvatar', { avatar: look })
  identify() // Boxity's verified copy of the look, re-read by the server
}

let signedIn = null
bloxity.subscribeAuth((s) => {
  const now = !!s.user
  if (now !== signedIn) {
    signedIn = now
    loadAvatar() // also runs once at start to swap in the real rig
    identify() // the game server learns the new identity (no-op while offline)
  }
})
bloxity.onAvatarChanged(loadAvatar)
bloxity.onProportionsChanged(() => {
  if (!avatar.userData.custom) applyProportions(avatar, bloxity.getProportions()) // a custom character has no sliders
})
// In a pool level a respawn puts you back on the deck, not on the plaza.
const respawnHere = () => (level.active ? level.respawn() : respawn())
bloxity.onRespawnRequest(respawnHere)

// --- Game server: optional (offline play keeps working), retried in the background ---
connectServer(() => ({
  pose: { x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.facing, speed: 0 },
  avatar: look,
}))

// --- Modes + keys --------------------------------------------------------------
onModeChanged((mode) => {
  playerGroup.visible = mode !== 'player' // first person: you are the camera
})
onKey('KeyV', toggleMode)
onKey('KeyN', () => lighting.toggleDayNight())
onKey('KeyR', respawnHere)
installTouch({ mode: toggleMode, day: () => lighting.toggleDayNight(), respawn: respawnHere })

// --- Loop -------------------------------------------------------------------
const clock = new Clock()
let shownLoading = true
let readySince = 0

// Which of the screens declared to Boxity is showing (it puts banners around it).
function screenName() {
  if (level.results) return 'results'
  if (lobby.hud.isOpen()) return 'panel'
  if (!level.active && lobby.mineParty()?.phase === 'forming') return 'lobby'
  return 'gameplay'
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1) // clamp huge frames (tab switch, breakpoint)
  const elapsed = clock.elapsedTime
  if (platform.paused) return // an ad break: nothing moves until it is over

  stepPhysics(dt) // runs the player controller + world at the fixed rate, interpolates bodies
  interpolatePlayer()

  const p = player.renderPosition
  playerGroup.position.set(p.x, p.y, p.z)
  playerGroup.rotation.y = player.facing
  sendPose(p.x, p.y, p.z, player.facing, Math.hypot(player.velocity.x, player.velocity.z), level.action)
  animator?.update(dt, {
    grounded: player.grounded,
    speed: Math.hypot(player.velocity.x, player.velocity.z),
    verticalVelocity: player.velocity.y,
    turn: 0,
  })
  platform.update(screenName())

  const cutscene = level.cutscene.playing // the intro owns the camera while it runs
  if (cutscene) level.cutscene.update(dt, elapsed)
  else updateCamera(camera, dt)
  world.update(dt, elapsed)
  lobby.update(dt, elapsed)
  level.update(dt, elapsed)
  lighting.update(dt, cutscene ? level.cutscene.focus : playerGroup.position)
  postfx.render()

  // Loading ends once the scene has drawn and the avatar has had its chance (max ~5 s).
  if (shownLoading) {
    readySince += dt
    if (avatarReady || readySince > 5) {
      shownLoading = false
      bloxity.notifyFirstFrame()
    }
  }
})

window.addEventListener('beforeunload', bloxity.teardown)

// Everyone starts in the plaza and leaves it by their own team pick (a depot party pad); a new
// player's first job then opens with the intro cutscene (level/index.js). Point them to the pads,
// once the server save has said whether they are new.
Promise.all([cloudReady(15000), new Promise((r) => setTimeout(r, 1500))]).then(() => {
  if (!saveState.tutorialDone) analytics.ftue('Loaded')
  if (!saveState.tutorialDone && !level.active && !lobby.mineParty()) lobby.hud.toast('Step on a party pad at the depot to start your first job!', '#7dd8ff')
})

// Dev-only console hook, e.g. __game.teleport(-24, 0, 6, Math.PI / 2)
if (import.meta.env.DEV) {
  const teleport = (x, y, z, facing = player.facing) => {
    resetPlayer({ x, y, z }, facing)
    syncYawToPlayer()
  }
  window.__game = { player, scene, renderer, camera, postfx, bodies: bodyCount, toggleMode, teleport, lobby, net, level }
}
