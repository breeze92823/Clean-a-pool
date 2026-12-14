// One player's whole Boxity look on a character: a custom character (its own GLB) when one is
// worn, else the base rig dressed by the platform character kit when Boxity has it switched on,
// else the manual cosmetics loader. Used for our own avatar and every remote player's.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as bloxity from '../bloxity.js'
import { PLAYER_DIMS, RIG_HEIGHT } from '../config.js'
import { loadBaseCharacter } from './character.js'
import { applyProportions, attachEquippedAccessories } from './loader.js'

const loader = new GLTFLoader()
const characters = new Map() // glbUrl -> promise (loaded once, cloned per player)

async function loadCustom(url) {
  let request = characters.get(url)
  if (!request) characters.set(url, (request = loader.loadAsync(url)))
  const gltf = await request
  const root = cloneSkeleton(gltf.scene)
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.frustumCulled = false
  })
  root.animations = []
  root.nodes = {}
  root.traverse((o) => {
    if (o.name) root.nodes[o.name] = o
  })
  root.scale.setScalar(PLAYER_DIMS.height / RIG_HEIGHT) // same units as player.glb; no body sliders
  root.userData.custom = true
  return root
}

export async function buildLook({ equipped, proportions, skinTextureUrl, outfitKey, remote = false } = {}) {
  if (equipped?.characterId) {
    try {
      const character = await bloxity.getCharacter(remote ? equipped : null)
      if (character?.glbUrl) return await loadCustom(character.glbUrl)
    } catch (err) {
      console.warn('[look] custom character failed, using the regular avatar', err)
    }
  }
  const model = await loadBaseCharacter()
  if (outfitKey) {
    const kit = await bloxity.dressKit(model, outfitKey)
    if (kit) model.userData.kit = kit
  }
  if (!model.userData.kit) await attachEquippedAccessories(model, equipped, { skinTextureUrl })
  applyProportions(model, proportions)
  return model
}

// Call before throwing a model away.
export function disposeLook(model) {
  try {
    model?.userData.kit?.dispose()
  } catch {
    // Going away anyway.
  }
}
