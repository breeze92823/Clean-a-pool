// Lobby character bits: the santa hat (also worn by the intro cutscene cast)
// and the player's own pet, which floats along behind them. The lobby has no
// bot players; only real players (remotePlayers.js) walk the plaza.
import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'
import { itemModel } from './items.js'

// Red hat with a white band and bobble, in rig units on the head bone.
const HAT = {}
export function santaHat(model) {
  const neck = model.nodes?.Neck1
  if (!neck) return
  HAT.red ||= new MeshStandardMaterial({ color: '#d81f2a', roughness: 0.8 })
  HAT.white ||= new MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 })
  HAT.cone ||= new ConeGeometry(0.95, 1.7, 12)
  HAT.band ||= new CylinderGeometry(1.0, 1.0, 0.4, 14)
  HAT.ball ||= new SphereGeometry(0.3, 8, 6)
  const hat = new Group()
  hat.position.set(0, 1.75, -0.05)
  hat.rotation.set(-0.25, 0, 0.15)
  const cone = new Mesh(HAT.cone, HAT.red)
  cone.position.y = 0.95
  const band = new Mesh(HAT.band, HAT.white)
  band.position.y = 0.1
  const ball = new Mesh(HAT.ball, HAT.white)
  ball.position.set(0, 1.8, 0)
  hat.add(cone, band, ball)
  neck.add(hat)
}

// The local player's pet: floats behind and beside them with a little bob.
export function createPlayerPet(scene) {
  let model = null
  let id = null
  const pos = { x: 0, y: 0, z: 0 }
  return {
    set(next) {
      if (next === id) return
      if (model) scene.remove(model)
      id = next
      model = next ? itemModel(next, { baked: true }) : null
      if (model) {
        model.scale.setScalar(0.9)
        scene.add(model)
      }
    },
    update(dt, t, p, facing) {
      if (!model) return
      const bx = p.x - Math.sin(facing) * 1.6 + Math.cos(facing) * 1.0
      const bz = p.z - Math.cos(facing) * 1.6 - Math.sin(facing) * 1.0
      const k = Math.min(1, dt * 5)
      pos.x += (bx - pos.x) * k
      pos.z += (bz - pos.z) * k
      pos.y += (p.y + 0.42 + Math.sin(t * 3) * 0.05 - pos.y) * k
      model.position.set(pos.x, pos.y, pos.z)
      model.rotation.y = facing - Math.PI / 2
    },
  }
}
