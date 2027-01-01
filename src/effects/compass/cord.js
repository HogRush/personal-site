import * as T from '@@ASSET:assets/vendor/three.js@@'
import { studio } from './studio-20270101.js?v=20270101-texture2'

const PITCH_MIN = -0.42
const PITCH_MAX = 0.72
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Builds the pendant once and renders the pose owned by gesture.js. Input is
// deliberately not bound here: gesture.js runs from the moment compass.js
// executes, so the first drag/key press is never lost while Three.js and the
// model are still loading.
export async function mount(button, initial) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.38, 1.38, 2.76, -2.76, 0.1, 20)
  camera.position.z = 7
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setSize(228, 456, false)
  const obj = await studio(scene, true)
  obj.lid.visible = true
  obj.rotor.rotation.z = 0.73
  let opening = 0
  const anchor = new T.Vector3()
  const eye = new T.Mesh(
    new T.TorusGeometry(0.095, 0.035, 10, 32),
    new T.MeshStandardMaterial({ color: 9987384, metalness: 0.55 }),
  )
  eye.position.set(0, 1.05, -0.18)
  obj.root.add(eye)
  const cap = obj.lid.children[0]
  const face = obj.rotor.children[0].clone()
  face.position.z = 0.39
  face.scale.setScalar(0.83)
  face.rotation.z = 0.35
  cap.add(face)
  const gold = new T.MeshStandardMaterial({
    color: 14262354,
    metalness: 0.72,
    roughness: 0.32,
  })
  const rim = new T.Mesh(new T.TorusGeometry(0.636, 0.034, 10, 80), gold)
  rim.position.z = 0.39
  cap.add(rim)
  const bezel = new T.Mesh(
    new T.CylinderGeometry(0.635, 0.67, 0.172, 64),
    gold,
  )
  bezel.rotation.x = Math.PI / 2
  bezel.position.z = 0.3
  cap.add(bezel)
  const stud = new T.Mesh(new T.SphereGeometry(0.14, 24, 16), gold)
  stud.position.z = 0.4
  cap.add(stud)
  function tether() {
    anchor.copy(eye.position).applyMatrix4(obj.root.matrixWorld)
    button.attachCord(anchor.x, anchor.y)
  }
  function draw(force = false, state = initial) {
    const pitch = clamp(state?.pitch || 0, PITCH_MIN, PITCH_MAX)
    const yaw = state?.yaw || 0
    const swing = state?.swing || 0
    const roll = state?.roll || 0
    const rx = -0.14 + pitch - 0.23 * opening
    const ry = 0.14 + yaw - 0.1 * opening
    const rz = -0.025 + roll * (1 - opening)
    obj.root.rotation.set(rx, ry, rz, 'YXZ')
    obj.root.position.y = -0.87 * opening
    button.style.rotate = swing + 'rad'
    if (force || draw.rx !== rx || draw.ry !== ry || draw.rz !== rz) {
      renderer.render(scene, camera)
      tether()
      draw.rx = rx
      draw.ry = ry
      draw.rz = rz
    }
  }
  // Compile before the first visible frame so the shader work does not land
  // as one long task on the interaction that triggered the load.
  try { await renderer.compileAsync?.(scene, camera) } catch {}
  draw(true, initial)
  button.setAttribute('aria-label', '随机探索项目，拖动或用方向键旋转罗盘')
  button.title = '点击随机探索项目 · 拖动甩转'
  const still = button.querySelector('.still')
  if (still) still.replaceWith(renderer.domElement)
  else button.appendChild(renderer.domElement)
  return {
    obj,
    pose(state) { draw(false, state) },
    render(open, angle, state) {
      opening = open
      obj.lid.rotation.x = -1.92 * open
      obj.rotor.rotation.z = angle
      draw(true, state)
    },
  }
}
