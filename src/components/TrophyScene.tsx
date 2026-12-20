'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Trophée du Dard d'Or en 3D : une mascotte en or (singe gêné ou phoque satisfait) sur un socle en marbre.
 * three.js est chargé après l'affichage de la page : le reste de l'accueil ne l'attend pas.
 * Sans WebGL, rien ne s'affiche (le décor CSS suffit). Mouvement réduit : une image fixe.
 */
export function TrophyScene({ className, sparkles = true, onReady }: { className?: string; /** Ses propres paillettes ; à couper quand `GoldDust` en met déjà sur tout l'écran. */ sparkles?: boolean; /** Première image dessinée (jamais appelé sans WebGL). */ onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const onReadyRef = useRef(onReady)
  useEffect(() => { onReadyRef.current = onReady })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let cleanup = () => {}
    let cancelled = false

    void (async () => {
      const THREE = await import('three')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      if (cancelled) return

      let renderer: import('three').WebGLRenderer
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
      } catch {
        return // pas de WebGL : on garde l'accueil sans 3D
      }
      const mobile = window.matchMedia('(pointer: coarse)').matches
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.1
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      renderer.domElement.style.display = 'block'
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = envMap

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
      camera.position.set(0, 2.3, 8.6)
      camera.lookAt(0, 2.0, 0)

      const gold = new THREE.MeshStandardMaterial({ color: 0xf2c260, metalness: 1, roughness: 0.26 })
      const goldDark = new THREE.MeshStandardMaterial({ color: 0xc99a3e, metalness: 1, roughness: 0.35 })
      const goldLight = new THREE.MeshStandardMaterial({ color: 0xffe3a0, metalness: 1, roughness: 0.18 })
      const onyx = new THREE.MeshStandardMaterial({ color: 0x1a0f0a, metalness: 0.4, roughness: 0.2 })
      const marble = new THREE.MeshStandardMaterial({ color: 0x0d0a0a, metalness: 0.2, roughness: 0.25 })
      const roseGold = new THREE.MeshStandardMaterial({ color: 0xf0b98f, metalness: 1, roughness: 0.3 })
      const enamel = new THREE.MeshStandardMaterial({ color: 0xfaf6ee, metalness: 0, roughness: 0.15 })

      const trophy = new THREE.Group()
      scene.add(trophy)
      const add = (mesh: import('three').Mesh, parent: import('three').Object3D = trophy) => {
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
      }
      const sphere = new THREE.SphereGeometry(1, 48, 32)
      /** Ellipsoïde : la sphère unité étirée (rayons rx, ry, rz) et placée. */
      const blob = (mat: import('three').Material, parent: import('three').Object3D, [rx, ry, rz]: number[], [x, y, z]: number[]) => {
        const m = add(new THREE.Mesh(sphere, mat), parent)
        m.scale.set(rx, ry, rz)
        m.position.set(x, y, z)
        return m
      }

      // Socle : marbre noir et anneaux dorés
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.45, 64), marble)).position.y = 0.225
      const ring1 = add(new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.04, 16, 96), gold))
      ring1.rotation.x = Math.PI / 2
      ring1.position.y = 0.45
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.35, 64), marble)).position.y = 0.625
      const ring2 = add(new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.03, 16, 96), gold))
      ring2.rotation.x = Math.PI / 2
      ring2.position.y = 0.8
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.12, 64), goldDark)).position.y = 0.86

      // Mascotte : le singe gêné par défaut, le phoque avec ?mascotte=phoque
      const mascot = new URLSearchParams(window.location.search).get('mascotte') === 'phoque' ? 'phoque' : 'singe'
      if (mascot === 'phoque') {
        // Le phoque satisfait, tout en or : grosse tête, corps en goutte qui s'affine, il lévite sur sa queue
        const seal = new THREE.Group()
        seal.position.y = 0.92
        seal.scale.setScalar(1.1)
        trophy.add(seal)
        const bodyProfile = new THREE.SplineCurve(
          [[0, 0.26], [0.07, 0.3], [0.16, 0.5], [0.27, 0.8], [0.38, 1.1], [0.48, 1.4], [0.54, 1.65], [0.55, 1.8], [0.5, 1.95], [0.4, 2.05], [0, 2.1]]
            .map(([r, y]) => new THREE.Vector2(r, y)),
        ).getPoints(64)
        add(new THREE.Mesh(new THREE.LatheGeometry(bodyProfile, 64), gold), seal)
        for (const side of [-1, 1]) {
          // Queue en fourche posée sur le socle (pointes vers l'extérieur et vers le bas)
          const tail = blob(gold, seal, [0.32, 0.08, 0.15], [side * 0.22, 0.18, 0])
          tail.rotation.z = -side * 0.6
          // Petites nageoires avant, collées au corps
          const flipper = blob(gold, seal, [0.1, 0.32, 0.18], [side * 0.55, 1.38, 0.1])
          flipper.rotation.set(-0.25, 0, side * 0.5)
        }

        // La tête du meme : ronde, penchée, yeux plissés de bonheur, grosses joues moustachues
        const head = new THREE.Group()
        head.position.y = 2.2
        head.rotation.z = 0.12 // tête penchée, immobile
        seal.add(head)
        blob(gold, head, [0.62, 0.56, 0.58], [0, 0, 0])
        blob(gold, head, [0.16, 0.1, 0.13], [0, -0.33, 0.42]) // menton
        for (const side of [-1, 1]) {
          blob(gold, head, [0.25, 0.2, 0.2], [side * 0.16, -0.15, 0.46]) // joues moustachues
          // Points des moustaches sur les joues
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
              const d = blob(onyx, head, [0.016, 0.016, 0.016], [side * (0.13 + c * 0.07), -0.08 - r * 0.07, 0])
              // Collé à la surface de la joue
              const dx = (d.position.x - side * 0.16) / 0.25
              const dy = (d.position.y + 0.15) / 0.2
              d.position.z = 0.46 + 0.2 * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) + 0.005
            }
          }
          // Yeux plissés : arcs ∩ qui tombent vers l'extérieur
          const eye = add(new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.019, 10, 32, Math.PI), onyx), head)
          eye.position.set(side * 0.26, 0.17, 0.49)
          eye.rotation.set(-0.25, side * 0.5, -side * 0.22)
          // Moustaches
          for (let k = -1; k <= 1; k++) {
            const g = new THREE.Group()
            g.position.set(side * 0.33, -0.15 + k * 0.06, 0.52)
            g.rotation.set(0, -side * 0.3, side * k * 0.2)
            head.add(g)
            const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), goldLight), g)
            w.rotation.z = Math.PI / 2
            w.position.x = side * 0.25
          }
        }
        blob(onyx, head, [0.15, 0.095, 0.08], [0, 0.03, 0.63]) // grosse truffe
        const smile = add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 24, Math.PI), onyx), head)
        smile.position.set(0, -0.31, 0.53)
        smile.rotation.z = Math.PI
      } else {
        // Le singe gêné du meme, en buste : fourrure en or, visage en or rose, yeux en émail qui regardent de côté
        const monkey = new THREE.Group()
        monkey.position.y = 0.92
        monkey.scale.setScalar(1.3)
        trophy.add(monkey)
        // Buste : larges épaules en chemise, la tête posée directement dessus
        const bustProfile = new THREE.SplineCurve(
          [[0, 0], [0.6, 0], [0.78, 0.12], [0.82, 0.3], [0.72, 0.5], [0.48, 0.63], [0.3, 0.7], [0, 0.74]]
            .map(([r, y]) => new THREE.Vector2(r, y)),
        ).getPoints(48)
        const bust = add(new THREE.Mesh(new THREE.LatheGeometry(bustProfile, 64), goldDark), monkey)
        bust.scale.z = 0.62 // épaules plus larges que profondes

        // La tête, tournée vers la gauche ; immobile
        const head = new THREE.Group()
        head.position.y = 1.18
        head.rotation.y = -0.4
        monkey.add(head)
        blob(gold, head, [0.64, 0.6, 0.6], [0, 0, 0]) // fourrure
        for (const side of [-1, 1]) {
          const ear = blob(roseGold, head, [0.16, 0.19, 0.07], [side * 0.63, 0.02, -0.02])
          ear.rotation.y = side * 1.2
          blob(roseGold, head, [0.23, 0.26, 0.16], [side * 0.18, 0.08, 0.47]) // tour des yeux
          // Yeux en émail, pupilles tout à gauche : en tournant, il nous regarde en coin
          blob(enamel, head, [0.13, 0.14, 0.08], [side * 0.18, 0.1, 0.6])
          blob(onyx, head, [0.045, 0.05, 0.03], [side * 0.18 - 0.08, 0.1, 0.67])
        }
        blob(roseGold, head, [0.4, 0.28, 0.22], [0, -0.18, 0.44]) // museau
        blob(onyx, head, [0.075, 0.055, 0.05], [0.02, -0.07, 0.66]) // nez
        // Bouche plate, un peu de travers
        const mouth = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.2, 4, 8), onyx), head)
        mouth.rotation.z = Math.PI / 2 - 0.08
        mouth.position.set(0.02, -0.28, 0.64)
      }

      // Projecteur chaud au-dessus, contre-jours rouges (rebond du velours)
      const spot = new THREE.SpotLight(0xffe2a8, 180, 30, Math.PI / 9, 0.45, 1.6)
      spot.position.set(0, 9, 3)
      spot.target = trophy
      spot.castShadow = true
      spot.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024)
      scene.add(spot)
      const rimL = new THREE.PointLight(0xff3b4f, 18, 12)
      rimL.position.set(-3, 2.5, -1.5)
      const rimR = new THREE.PointLight(0xff6a3d, 12, 12)
      rimR.position.set(3, 2, -2)
      scene.add(rimL, rimR, new THREE.AmbientLight(0x3a0a12, 0.6))
      const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.ShadowMaterial({ opacity: 0.45 }))
      floor.rotation.x = -Math.PI / 2
      floor.receiveShadow = true
      scene.add(floor)

      // Paillettes dorées qui montent
      const N = !sparkles ? 0 : mobile ? 160 : 260
      const pos = new Float32Array(N * 3)
      const speed = new Float32Array(N)
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 5
        pos[i * 3 + 1] = Math.random() * 5.5
        pos[i * 3 + 2] = (Math.random() - 0.5) * 3
        speed[i] = 0.15 + Math.random() * 0.35
      }
      const sparkGeo = new THREE.BufferGeometry()
      sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const sparkMat = new THREE.PointsMaterial({ color: 0xffd98a, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
      if (N > 0) scene.add(new THREE.Points(sparkGeo, sparkMat))

      const resize = () => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        // En portrait étroit, on recule pour garder le trophée entier.
        camera.position.z = camera.aspect < 0.75 ? 8.6 / Math.max(camera.aspect / 0.75, 0.6) : 8.6
        camera.updateProjectionMatrix()
      }
      const ro = new ResizeObserver(resize)
      ro.observe(el)
      resize()

      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      let prev = performance.now()
      let first = true
      const frame = (now: number) => {
        const dt = Math.min((now - prev) / 1000, 0.05)
        prev = now
        if (!still) {
          trophy.rotation.y += dt * 0.45
          // La tête se dandine, l'air ravi
          const p = sparkGeo.attributes.position.array as Float32Array
          for (let i = 0; i < N; i++) {
            p[i * 3 + 1] += dt * speed[i]
            if (p[i * 3 + 1] > 5.5) p[i * 3 + 1] = 0
          }
          sparkGeo.attributes.position.needsUpdate = true
        }
        renderer.render(scene, camera)
        if (first) {
          first = false
          setReady(true)
          onReadyRef.current?.()
        }
      }
      if (still) {
        trophy.rotation.y = 0.35
        frame(performance.now())
      } else {
        renderer.setAnimationLoop(frame) // s'arrête tout seul quand l'onglet est masqué
      }

      cleanup = () => {
        renderer.setAnimationLoop(null)
        ro.disconnect()
        scene.traverse((o) => {
          const m = o as import('three').Mesh
          m.geometry?.dispose()
        })
        for (const mat of [gold, goldDark, goldLight, onyx, roseGold, enamel, marble, sparkMat, floor.material]) mat.dispose()
        envMap.dispose()
        pmrem.dispose()
        renderer.dispose()
        renderer.domElement.remove()
      }
      if (cancelled) cleanup() // démonté pendant la construction
    })()

    return () => {
      cancelled = true
      cleanup()
    }
  }, [sparkles])

  return (
    <div
      ref={host}
      aria-hidden
      className={`transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'} ${className ?? ''}`}
    />
  )
}
