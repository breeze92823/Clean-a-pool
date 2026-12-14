// Plaza districts: each Franchise Level shows the plaza in a district's look (lobby/data.js
// DISTRICTS, config.js DISTRICT_LOOK): its sky, snowfall on/off and repainted shared materials.
// Nothing is rebuilt: the baked plaza shares cached materials (kit.js), so a repaint is a few colour
// changes, which keeps it free on phones.
import { DISTRICT_LOOK, TIME_OF_DAY } from '../config.js'
import { districtFor } from './data.js'
import { recolorMats } from './kit.js'

const look = (level) => DISTRICT_LOOK[districtFor(level).id] || DISTRICT_LOOK.winter

// The plaza's sky for a Franchise Level (the pool level puts it back on its way out).
export const plazaMoods = (level) => {
  const l = look(level)
  return l.sky ? { day: l.sky, night: TIME_OF_DAY.night } : TIME_OF_DAY
}

let shown = null
// Applies the district for `level` (once per change). snow: the lobby's snowfall; skyNow: also set
// the sky (false while a pool level owns it).
export function applyDistrict(level, { lighting, snow, scene, skyNow = true }) {
  const id = districtFor(level).id
  const l = look(level)
  if (snow) snow.points.material.visible = l.snow !== false
  if (shown === id) return false
  shown = id
  recolorMats(l.recolor || {})
  scene?.getObjectByName('plazaFloor')?.material.color.set(l.floor || '#ffffff')
  if (skyNow) lighting.setMoods(plazaMoods(level))
  return true
}
