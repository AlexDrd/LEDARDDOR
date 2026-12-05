'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Trophée du Dard d'Or en 3D (dard en or planté dans un socle en marbre, projecteur, paillettes).
 * three.js est chargé après l'affichage de la page : le reste de l'accueil ne l'attend pas.
 * Sans WebGL, rien ne s'affiche (le décor CSS suffit). Mouvement réduit : une image fixe.
 */
export function TrophyScene({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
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
      camera.position.set(0, 2.5, 10)
      camera.lookAt(0, 2.25, 0)

      const gold = new THREE.MeshStandardMaterial({ color: 0xf2c260, metalness: 1, roughness: 0.22 })
      const goldDark = new THREE.MeshStandardMaterial({ color: 0xc99a3e, metalness: 1, roughness: 0.35 })
      const steel = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 1, roughness: 0.18 })
      const marble = new THREE.MeshStandardMaterial({ color: 0x0d0a0a, metalness: 0.2, roughness: 0.25 })

      const trophy = new THREE.Group()
      scene.add(trophy)
      const add = (mesh: import('three').Mesh, parent: import('three').Object3D = trophy) => {
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
      }

      // Socle : marbre noir et anneaux dorés
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.45, 64), marble)).position.y = 0.225
      const ring1 = add(new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.04, 16, 96), gold))
      ring1.rotation.x = Math.PI / 2
      ring1.position.y = 0.45
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.35, 64), marble)).position.y = 0.625
      const ring2 = add(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.03, 16, 96), gold))
      ring2.rotation.x = Math.PI / 2
      ring2.position.y = 0.8
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 64), goldDark)).position.y = 0.86

      // Le dard, pointe plantée dans le socle
      const dart = new THREE.Group()
      dart.position.y = 0.92
      trophy.add(dart)
      const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.9, 32), steel), dart)
      tip.rotation.x = Math.PI
      tip.position.y = 0.45
      const L = 1.25
      const y0 = 0.9
      const profile = [new THREE.Vector2(0, y0), new THREE.Vector2(0.07, y0)]
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const bulge = 0.15 + 0.03 * Math.sin(Math.PI * t)
        profile.push(new THREE.Vector2(i % 2 ? bulge - 0.018 : bulge, y0 + 0.08 + t * (L - 0.16)))
      }
      profile.push(new THREE.Vector2(0.06, y0 + L), new THREE.Vector2(0, y0 + L))
      add(new THREE.Mesh(new THREE.LatheGeometry(profile, 64), gold), dart)
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 24), goldDark), dart).position.y = y0 + L + 0.55
      const fin = new THREE.Shape()
      fin.moveTo(0, 0)
      fin.lineTo(0.55, 0.35)
      fin.lineTo(0.55, 1.15)
      fin.lineTo(0, 1.25)
      fin.lineTo(0, 0)
      const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
      for (let k = 0; k < 4; k++) {
        const m = add(new THREE.Mesh(finGeo, gold), dart)
        m.position.y = y0 + L + 0.4
        m.rotation.y = (k * Math.PI) / 2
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
      const N = mobile ? 160 : 260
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
      scene.add(new THREE.Points(sparkGeo, sparkMat))

      const resize = () => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        // En portrait étroit, on recule pour garder le trophée entier.
        camera.position.z = camera.aspect < 0.75 ? 10 / Math.max(camera.aspect / 0.75, 0.6) : 10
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
        }
      }
      if (still) {
        trophy.rotation.y = 0.6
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
        for (const mat of [gold, goldDark, steel, marble, sparkMat, floor.material]) mat.dispose()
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
  }, [])

  return (
    <div
      ref={host}
      aria-hidden
      className={`transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'} ${className ?? ''}`}
    />
  )
}
