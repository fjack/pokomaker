import * as T from 'three'
import { hash } from './world'

// Unit meshes shared by the object palette and the garden renderer.
export function organic(kind: string) {
  const tree = kind === 'crown',
    pine = kind === 'pine',
    blade = kind === 'blade'
  const geometry =
    kind === 'trunk'
      ? new T.CylinderGeometry(0.385, 0.53, 1, 10, 2)
      : pine
        ? new T.ConeGeometry(0.5, 1, 32, 5)
        : new T.SphereGeometry(0.5, tree ? 18 : blade ? 6 : 8, tree ? 13 : blade ? 5 : 5)
  const attr = geometry.attributes.position,
    colors: number[] = []
  for (let i = 0; i < attr.count; i++) {
    let x = attr.getX(i),
      y = attr.getY(i),
      z = attr.getZ(i)
    const t = y + 0.5,
      a = Math.atan2(z, x),
      wave = Math.sin(12 * a + y * 4),
      fold = Math.cos(a * 8)
    let v = 0.89 + t * 0.15
    if (tree) {
      const n = Math.sin(16 * x) * Math.cos(14 * z) * Math.cos(19 * y)
      const bump = 1 + 0.028 * n + 0.031 * Math.sin(15 * a) * Math.sin(t * Math.PI)
      x *= bump
      z *= bump
      y += n * 0.018
      const band = Math.sin(26 * y + wave * 0.9)
      v = 0.52 + 0.5 * t + 0.06 * n + 0.055 * band
    } else if (pine) {
      x *= 1 + 0.12 * fold
      z *= 1 + 0.12 * fold
      y += Math.pow(1 - t, 3) * (0.105 * fold + 0.025 * wave)
      v = 0.62 + 0.4 * Math.sin(t * 2.7) + 0.06 * fold
    } else if (blade) {
      const width = 1.3 - t
      x *= width
      z = z * width + 0.31 * t * t
      v = 0.38 + t * 0.85
    } else if (kind === 'trunk') {
      v = 0.84 + 0.13 * fold
    }
    attr.setXYZ(i, x, y, z)
    if (tree || pine || blade) colors.push(v * (0.55 + 0.7 * t), v, v * (1.4 - t * 0.78))
    else colors.push(v, v, v)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
export function contactMaterial() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!,
    grad = g.createRadialGradient(32, 32, 1, 32, 32, 32)
  grad.addColorStop(0, 'rgba(32,36,69,.43)')
  grad.addColorStop(0.55, 'rgba(37,40,74,.24)')
  grad.addColorStop(1, 'rgba(49,43,88,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
}
export function softPaint(name: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = 'white'
  g.fillRect(0, 0, 128, 128)
  if (name === 'crown') {
    // Overlapping, scalloped leaves follow the latitude of the crown.
    const grad = g.createLinearGradient(0, 0, 0, 128)
    grad.addColorStop(0, '#ffffb0')
    grad.addColorStop(0.42, '#d4f8ad')
    grad.addColorStop(0.74, '#7ac5b8')
    grad.addColorStop(1, '#4e95ba')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    for (let j = 8; j >= 1; j--)
      for (let i = -1; i <= 22; i++) {
        const x = i * 6.4 + (j % 2) * 3,
          y = j * 13 + hash(i, j) * 5
        g.fillStyle = '#12465e44'
        g.beginPath()
        g.ellipse(x, y + 2, 4, 8, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = grad
        g.beginPath()
        g.ellipse(x, y, 4, 8, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = 'rgba(255,255,230,' + hash(i + 7, j) * 0.19 + ')'
        g.beginPath()
        g.ellipse(x, y, 4, 8, 0, 0, Math.PI * 2)
        g.fill()
      }
  } else if (name === 'trunk') {
    for (let i = 0; i < 20; i++) {
      g.strokeStyle = i % 2 ? '#69472170' : '#b5957377'
      g.lineWidth = 3 + hash(i, 2) * 6
      g.beginPath()
      g.moveTo(i * 7, 0)
      g.quadraticCurveTo(i * 7 + 4, 73, i * 7 - 2, 128)
      g.stroke()
    }
  } else {
    const pond = name === 'pond'
    for (let j = 0; j < 88; j++) {
      const x = hash(22, j) * 128,
        y = hash(j, 22) * 128
      g.fillStyle = pond ? '#87cceb22' : '#918f5617'
      g.beginPath()
      g.ellipse(x, y, hash(j, 7) * 7 + 1, pond ? 1 : hash(j, 8) * 5 + 1, 0, 0, Math.PI * 2)
      g.fill()
    }
    if (name === 'loam') {
      for (let i = 0; i < 9; i++) {
        g.fillStyle = '#c5987219'
        g.beginPath()
        g.moveTo(i * 16, 126)
        g.lineTo(i * 16 + 9, hash(i, 6) * 93)
        g.lineTo(i * 16 + 14, 126)
        g.fill()
      }
    }
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// Lightweight procedural sky. The cloud bands stay at the horizon when orbiting.
export function makeSky() {
  const sky = new T.Mesh(
    new T.SphereGeometry(124, 28, 18),
    new T.ShaderMaterial({
      uniforms: {
        horizon: { value: new T.Color() },
        zenith: { value: new T.Color() },
        cloud: { value: new T.Color() },
        night: { value: 0 },
      },
      side: T.BackSide,
      depthWrite: false,
      depthTest: true,
      vertexShader: `varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 horizon,zenith,cloud; uniform float night; varying vec3 dir;
    float rnd(vec2 uv){return fract(sin(dot(uv,vec2(235.2,372.5)))*4868.774);}
    void main(){
     vec3 n=normalize(dir);
     float band=smoothstep(-.07,.74,n.y);
     vec3 base=mix(horizon,zenith,band);
     if(n.y>0.0){
      vec2 uv=vec2(atan(n.x,n.z)*2.546479,n.y*4.4);
      uv.x+=8.;
      vec2 id=floor(uv);
      vec2 v=(fract(uv)-vec2(.5,.44+.16*rnd(id)));
      float p=min(length((v+vec2(.14,.0))*vec2(.85,1.5))-.19,length((v-vec2(.16,.01))*vec2(1.,1.9))-.26);
      p=min(p,length((v-vec2(.0,.072))*vec2(.9,1.2))-.246);
      float m=(1.-smoothstep(-.012,.012,p))*step(.44,rnd(id))*smoothstep(0.,.08,n.y);
      base=mix(base,cloud*(.84+.16*smoothstep(-.09,-.04,v.y)),m);
      vec2 sky=uv*34.;
      base+=night*step(.987,rnd(floor(sky)))*smoothstep(.08,.3,n.y)*(1.-smoothstep(.025,.17,distance(fract(sky),vec2(.5))));
     }
     gl_FragColor=vec4(base,1.);
     #include <colorspace_fragment>
    }`,
    }),
  )
  sky.renderOrder = -4
  sky.frustumCulled = false
  return sky
}
