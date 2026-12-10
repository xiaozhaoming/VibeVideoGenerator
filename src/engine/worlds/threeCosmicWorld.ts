import * as THREE from 'three';
import { clamp01, createSeededRandom, easeInOutCubic } from '../layout';
import { hexToRgba } from '../sandbox';
import type { ContinuousWorldState } from './worldState';
import type { VisualMotifId } from '../../types/vibe';

/**
 * Singleton offscreen Three.js WebGL engine for `cosmic-3d` worlds.
 * Deterministically renders any timestamp `t` into a WebGL canvas and composites
 * cleanly onto the 2D stage canvas — ensuring live preview, Step 2 stills proofing,
 * and 1080p MP4 WebCodecs export produce identical cinema-grade 3D frames.
 */
class ThreeCosmicEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private isSoftwareGl = false;
  private initFailed = false;
  private width = 0;
  private height = 0;

  private activeMotif: VisualMotifId | null = null;
  private rootGroup: THREE.Group | null = null;
  private starTexture: THREE.CanvasTexture | null = null;

  // Motif-specific cached refs (zero per-frame allocations)
  private galaxyPoints: THREE.Points | null = null;
  private nebulaPoints: THREE.Points | null = null;
  private curveMesh: THREE.Mesh | null = null;
  private curveGlowMesh: THREE.Mesh | null = null;
  private sparkGroup: THREE.Group | null = null;
  private coneGroup: THREE.Group | null = null;
  private waveRings: THREE.Mesh[] = [];
  private orbitalGroup: THREE.Group | null = null;
  private orbitRings: THREE.Mesh[] = [];
  private planetAnchors: Array<{ group: THREE.Group; radius: number; speed: number; phase: number; tilt: number }> = [];
  private starCoreMesh: THREE.Mesh | null = null;
  private neuralGroup: THREE.Group | null = null;
  private neuralPulses: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number; speed: number }> = [];

  private lifeCurve: THREE.CatmullRomCurve3 | null = null;
  private readonly scratchVec = new THREE.Vector3();
  private readonly scratchLook = new THREE.Vector3();

  private ensureInitialized(): boolean {
    if (this.initFailed) return false;
    if (this.renderer && this.scene && this.camera && this.glCanvas) return true;
    if (typeof document === 'undefined') {
      this.initFailed = true;
      return false;
    }

    try {
      // Detect software WebGL (SwiftShader / llvmpipe) per threejs skill
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) {
        this.initFailed = true;
        return false;
      }
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuStr = String(
        gl.getParameter(debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''
      );
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);
      gl.getExtension('WEBGL_lose_context')?.loseContext();

      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !this.isSoftwareGl,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.setPixelRatio(1); // Target canvas already handles exact output resolution

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#04060D');
      scene.fog = new THREE.FogExp2('#04060D', 0.018);

      const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 240);

      // Warm key + cool rim lighting for composite 3D geometry
      const hemi = new THREE.HemisphereLight('#7DD3FC', '#0F172A', 0.85);
      scene.add(hemi);
      const keyLight = new THREE.DirectionalLight('#FFE4B5', 1.8);
      keyLight.position.set(14, 18, 12);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight('#38BDF8', 1.1);
      rimLight.position.set(-16, -8, -14);
      scene.add(rimLight);

      this.glCanvas = canvas;
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.starTexture = this.createSoftBokehTexture();

      return true;
    } catch {
      this.initFailed = true;
      return false;
    }
  }

  private createSoftBokehTexture(): THREE.CanvasTexture {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d')!;
    const grad = gctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.22, 'rgba(255,248,230,0.85)');
    grad.addColorStop(0.55, 'rgba(180,220,255,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private clearActiveScene(): void {
    if (!this.scene || !this.rootGroup) return;
    this.rootGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.scene.remove(this.rootGroup);
    this.rootGroup = null;
    this.galaxyPoints = null;
    this.nebulaPoints = null;
    this.curveMesh = null;
    this.curveGlowMesh = null;
    this.sparkGroup = null;
    this.coneGroup = null;
    this.waveRings = [];
    this.orbitalGroup = null;
    this.orbitRings = [];
    this.planetAnchors = [];
    this.starCoreMesh = null;
    this.neuralGroup = null;
    this.neuralPulses = [];
    this.lifeCurve = null;
  }

  private buildStarfieldAndNebula(group: THREE.Group, accentHex: string, secondaryHex: string): void {
    const rng = createSeededRandom(4207);
    const starCount = 3200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const cWarm = new THREE.Color(accentHex);
    const cCool = new THREE.Color(secondaryHex);
    const cWhite = new THREE.Color('#F8FAFC');
    const cTemp = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const arm = i % 3;
      const isSpiral = i < 2300;
      let x = 0;
      let y = 0;
      let z = 0;
      if (isSpiral) {
        const radius = 3.2 + Math.pow(rng(), 1.45) * 44;
        const spinAngle = radius * 0.24 + (arm * Math.PI * 2) / 3;
        const scatter = (rng() - 0.5) * (1.2 + radius * 0.22);
        x = Math.cos(spinAngle) * radius + scatter;
        z = Math.sin(spinAngle) * radius + (rng() - 0.5) * (1.2 + radius * 0.22);
        y = (rng() - 0.5) * (2.6 + radius * 0.14);
      } else {
        // Deep spherical cosmos backdrop
        const theta = rng() * Math.PI * 2;
        const phi = Math.acos(2 * rng() - 1);
        const r = 24 + rng() * 58;
        x = r * Math.sin(phi) * Math.cos(theta);
        y = r * Math.cos(phi);
        z = r * Math.sin(phi) * Math.sin(theta);
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const mix = rng();
      if (mix < 0.32) cTemp.copy(cWarm).lerp(cWhite, 0.35);
      else if (mix < 0.68) cTemp.copy(cCool).lerp(cWhite, 0.4);
      else cTemp.copy(cWhite);

      const dim = 0.45 + rng() * 0.55;
      colors[i * 3] = cTemp.r * dim;
      colors[i * 3 + 1] = cTemp.g * dim;
      colors[i * 3 + 2] = cTemp.b * dim;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.72,
      map: this.starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.galaxyPoints = new THREE.Points(starGeo, starMat);
    group.add(this.galaxyPoints);

    // Volumetric soft nebula puffs
    const nebCount = 160;
    const nebPos = new Float32Array(nebCount * 3);
    const nebCol = new Float32Array(nebCount * 3);
    for (let i = 0; i < nebCount; i++) {
      const r = 4 + rng() * 32;
      const a = rng() * Math.PI * 2;
      nebPos[i * 3] = Math.cos(a) * r;
      nebPos[i * 3 + 1] = (rng() - 0.5) * 6;
      nebPos[i * 3 + 2] = Math.sin(a) * r;
      cTemp.copy(i % 2 === 0 ? cWarm : cCool);
      nebCol[i * 3] = cTemp.r * 0.5;
      nebCol[i * 3 + 1] = cTemp.g * 0.5;
      nebCol[i * 3 + 2] = cTemp.b * 0.5;
    }
    const nebGeo = new THREE.BufferGeometry();
    nebGeo.setAttribute('position', new THREE.BufferAttribute(nebPos, 3));
    nebGeo.setAttribute('color', new THREE.BufferAttribute(nebCol, 3));
    const nebMat = new THREE.PointsMaterial({
      size: 6.5,
      map: this.starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.nebulaPoints = new THREE.Points(nebGeo, nebMat);
    group.add(this.nebulaPoints);
  }

  private buildLifeLightconeWorld(accentHex: string, secondaryHex: string): void {
    const group = new THREE.Group();
    this.buildStarfieldAndNebula(group, accentHex, secondaryHex);

    // 1. Sinuous 3D Life Trajectory Ribbon rising through the causal cone
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const frac = i / 48;
      const y = (frac - 0.5) * 12;
      const amp = 1.65 * Math.sin(frac * Math.PI * 0.92) + 0.35;
      const x = Math.sin(frac * Math.PI * 3.1) * amp;
      const z = Math.cos(frac * Math.PI * 2.4) * amp * 0.72;
      pts.push(new THREE.Vector3(x, y, z));
    }
    this.lifeCurve = new THREE.CatmullRomCurve3(pts);

    const coreTubeGeo = new THREE.TubeGeometry(this.lifeCurve, 120, 0.055, 8, false);
    const coreTubeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFF6D6'),
      transparent: true,
      opacity: 0.95,
    });
    this.curveMesh = new THREE.Mesh(coreTubeGeo, coreTubeMat);
    group.add(this.curveMesh);

    const glowTubeGeo = new THREE.TubeGeometry(this.lifeCurve, 120, 0.16, 8, false);
    const glowTubeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.curveGlowMesh = new THREE.Mesh(glowTubeGeo, glowTubeMat);
    group.add(this.curveGlowMesh);

    // 2. Hero Soul-Spark Composite Group (Core + Inner Halo + Equatorial Ring)
    const sparkGroup = new THREE.Group();
    const sparkCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
    );
    const sparkHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sparkRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.016, 8, 48),
      new THREE.MeshBasicMaterial({
        color: secondaryHex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sparkRing.rotation.x = Math.PI * 0.45;
    sparkGroup.add(sparkCore, sparkHalo, sparkRing);
    this.sparkGroup = sparkGroup;
    group.add(sparkGroup);

    // 3. Relativistic Future + Past Double Light Cone (Translucent luminous shells + wave rings)
    const coneGroup = new THREE.Group();
    const coneH = 9.5;
    const coneR = 7.4;

    const futureConeGeo = new THREE.ConeGeometry(coneR, coneH, 48, 1, true);
    const futureConeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(secondaryHex),
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const futureCone = new THREE.Mesh(futureConeGeo, futureConeMat);
    futureCone.rotation.x = Math.PI;
    futureCone.position.y = coneH / 2;
    coneGroup.add(futureCone);

    const pastConeGeo = new THREE.ConeGeometry(coneR, coneH, 48, 1, true);
    const pastConeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pastCone = new THREE.Mesh(pastConeGeo, pastConeMat);
    pastCone.position.y = -coneH / 2;
    coneGroup.add(pastCone);

    // Glowing meridian rays along cone edges
    const rayPts: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx = Math.cos(a) * coneR;
      const rz = Math.sin(a) * coneR;
      rayPts.push(0, 0, 0, rx, coneH, rz);
      rayPts.push(0, 0, 0, rx, -coneH, rz);
    }
    const rayGeo = new THREE.BufferGeometry();
    rayGeo.setAttribute('position', new THREE.Float32BufferAttribute(rayPts, 3));
    const rayLines = new THREE.LineSegments(
      rayGeo,
      new THREE.LineBasicMaterial({
        color: secondaryHex,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coneGroup.add(rayLines);

    // Concentric causal spacetime wave rings
    const ringHeights = [-7.2, -4.4, -2.0, 0, 2.0, 4.4, 7.2];
    ringHeights.forEach((ry, idx) => {
      const rad = Math.max(0.9, (Math.abs(ry) / coneH) * coneR);
      const ringGeo = new THREE.TorusGeometry(rad, ry === 0 ? 0.04 : 0.022, 8, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: ry >= 0 ? secondaryHex : accentHex,
        transparent: true,
        opacity: ry === 0 ? 0.65 : 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      ring.userData = { baseOpacity: ry === 0 ? 0.65 : 0.34, idx };
      coneGroup.add(ring);
      this.waveRings.push(ring);
    });

    this.coneGroup = coneGroup;
    group.add(coneGroup);

    this.rootGroup = group;
    this.scene!.add(group);
  }

  private buildOrbitalCosmosWorld(accentHex: string, secondaryHex: string): void {
    const group = new THREE.Group();
    this.buildStarfieldAndNebula(group, accentHex, secondaryHex);

    const orbitalGroup = new THREE.Group();

    // Central Composite Star (Core + Inner Photosphere + Corona Shell)
    const starCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 28, 28),
      new THREE.MeshBasicMaterial({ color: '#FFF7E0' })
    );
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 24, 24),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerCorona = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 24, 24),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    starCore.add(corona, outerCorona);
    this.starCoreMesh = starCore;
    orbitalGroup.add(starCore);

    // Multi-axis glowing Dyson / Civilization rings
    const ringConfigs = [
      { r: 3.4, rx: 0.25, rz: 0.15, col: accentHex },
      { r: 5.2, rx: 1.12, rz: -0.42, col: secondaryHex },
      { r: 7.4, rx: 0.58, rz: 0.68, col: accentHex },
      { r: 10.2, rx: 1.45, rz: 0.18, col: secondaryHex },
    ];
    ringConfigs.forEach((cfg) => {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.r, 0.032, 8, 96),
        new THREE.MeshBasicMaterial({
          color: cfg.col,
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      rMesh.rotation.set(cfg.rx, 0, cfg.rz);
      orbitalGroup.add(rMesh);
      this.orbitRings.push(rMesh);
    });

    // Composite Orbiting Worlds (Planet + Atmosphere Rim + Satellite Ring)
    const planetDefs = [
      { radius: 4.5, size: 0.34, speed: 0.55, phase: 0.4, tilt: 0.18, col: '#FDE68A' },
      { radius: 7.2, size: 0.46, speed: 0.34, phase: 2.3, tilt: -0.22, col: '#7DD3FC' },
      { radius: 10.4, size: 0.54, speed: 0.22, phase: 4.6, tilt: 0.14, col: '#FCA5A5' },
    ];
    planetDefs.forEach((def) => {
      const pGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(def.size, 20, 20),
        new THREE.MeshStandardMaterial({
          color: def.col,
          roughness: 0.35,
          metalness: 0.25,
          emissive: def.col,
          emissiveIntensity: 0.35,
        })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(def.size * 1.65, 0.018, 6, 40),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.rotation.x = Math.PI * 0.42;
      pGroup.add(body, halo);
      orbitalGroup.add(pGroup);
      this.planetAnchors.push({
        group: pGroup,
        radius: def.radius,
        speed: def.speed,
        phase: def.phase,
        tilt: def.tilt,
      });
    });

    // Curved spacetime gravity funnel grid underneath
    const wellPts: number[] = [];
    const wellRings = 8;
    const wellSegs = 40;
    for (let r = 1; r <= wellRings; r++) {
      const rad = 1.6 + r * 1.45;
      const y = -4.2 - 3.6 / (rad * 0.45 + 0.55);
      for (let s = 0; s < wellSegs; s++) {
        const a1 = (s / wellSegs) * Math.PI * 2;
        const a2 = ((s + 1) / wellSegs) * Math.PI * 2;
        wellPts.push(Math.cos(a1) * rad, y, Math.sin(a1) * rad);
        wellPts.push(Math.cos(a2) * rad, y, Math.sin(a2) * rad);
      }
    }
    const wellGeo = new THREE.BufferGeometry();
    wellGeo.setAttribute('position', new THREE.Float32BufferAttribute(wellPts, 3));
    orbitalGroup.add(
      new THREE.LineSegments(
        wellGeo,
        new THREE.LineBasicMaterial({
          color: secondaryHex,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );

    this.orbitalGroup = orbitalGroup;
    group.add(orbitalGroup);
    this.rootGroup = group;
    this.scene!.add(group);
  }

  private buildNeuralConstellationWorld(accentHex: string, secondaryHex: string): void {
    const group = new THREE.Group();
    this.buildStarfieldAndNebula(group, accentHex, secondaryHex);

    const neuralGroup = new THREE.Group();
    const rng = createSeededRandom(7731);
    const nodeCount = 54;
    const nodes: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const r = 1.8 + Math.pow(rng(), 0.72) * 9.5;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      nodes.push(
        new THREE.Vector3(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi) * 0.72,
          r * Math.sin(phi) * Math.sin(theta)
        )
      );
    }

    // Instanced luminous constellation nodes
    const nodeGeo = new THREE.SphereGeometry(0.16, 12, 12);
    const nodeMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const instanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const colA = new THREE.Color(accentHex);
    const colB = new THREE.Color(secondaryHex);
    const colMix = new THREE.Color();
    for (let i = 0; i < nodeCount; i++) {
      dummy.position.copy(nodes[i]);
      const sc = 0.65 + rng() * 1.15;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
      colMix.copy(i % 3 === 0 ? colA : colB).lerp(new THREE.Color('#FFFFFF'), 0.35);
      instanced.setColorAt(i, colMix);
    }
    instanced.computeBoundingSphere();
    neuralGroup.add(instanced);

    // Connect nearest neighbors with smooth glowing fibers & traveling impulses
    const linePts: number[] = [];
    for (let i = 0; i < nodeCount; i++) {
      let links = 0;
      for (let j = i + 1; j < nodeCount && links < 3; j++) {
        const d = nodes[i].distanceTo(nodes[j]);
        if (d < 4.6) {
          links++;
          linePts.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z);
          if (this.neuralPulses.length < 22) {
            const mid = nodes[i].clone().lerp(nodes[j], 0.5);
            mid.y += (rng() - 0.5) * 0.9;
            const curve = new THREE.CatmullRomCurve3([nodes[i], mid, nodes[j]]);
            const pulseMesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.11, 8, 8),
              new THREE.MeshBasicMaterial({
                color: this.neuralPulses.length % 2 === 0 ? accentHex : secondaryHex,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            neuralGroup.add(pulseMesh);
            this.neuralPulses.push({
              mesh: pulseMesh,
              curve,
              offset: rng(),
              speed: 0.18 + rng() * 0.25,
            });
          }
        }
      }
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    neuralGroup.add(
      new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({
          color: secondaryHex,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );

    this.neuralGroup = neuralGroup;
    group.add(neuralGroup);
    this.rootGroup = group;
    this.scene!.add(group);
  }

  private ensureMotif(motif: VisualMotifId, accentHex: string, secondaryHex: string): void {
    if (this.activeMotif === motif && this.rootGroup) return;
    this.clearActiveScene();
    this.activeMotif = motif;
    if (motif === 'orbital-cosmos') {
      this.buildOrbitalCosmosWorld(accentHex, secondaryHex);
    } else if (motif === 'neural-constellation') {
      this.buildNeuralConstellationWorld(accentHex, secondaryHex);
    } else {
      this.buildLifeLightconeWorld(accentHex, secondaryHex);
    }
  }

  public renderTo2D(
    ctx: CanvasRenderingContext2D,
    state: ContinuousWorldState,
    w: number,
    h: number
  ): boolean {
    if (!this.ensureInitialized() || !this.renderer || !this.scene || !this.camera || !this.glCanvas) {
      return false;
    }

    // Cap internal WebGL render size on software GL for instant responsive rendering
    const maxDim = this.isSoftwareGl ? 640 : 1280;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const rw = Math.max(240, Math.round(w * scale));
    const rh = Math.max(160, Math.round(h * scale));

    if (this.width !== rw || this.height !== rh) {
      this.width = rw;
      this.height = rh;
      this.renderer.setSize(rw, rh, false);
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
    }

    this.ensureMotif(state.visualMotif, state.accentHex, state.secondaryHex);

    const t = state.globalTime;
    const stage = state.worldStage;
    const alt = easeInOutCubic(state.cameraAltitude);
    const beat = state.beatPulse;

    // Gentle continuous galactic rotation
    if (this.galaxyPoints) {
      this.galaxyPoints.rotation.y = t * 0.045 + stage * 0.5;
      this.galaxyPoints.rotation.x = 0.28 + alt * 0.18;
    }
    if (this.nebulaPoints) {
      this.nebulaPoints.rotation.y = -t * 0.025;
    }

    if (state.visualMotif === 'life-lightcone' && this.lifeCurve) {
      // Continuous macro-zoom camera: micro curve dot -> full relativistic light cone -> rotating galaxy vista
      const sparkU = clamp01(0.14 + stage * 0.78);
      this.lifeCurve.getPointAt(sparkU, this.scratchVec);

      if (this.sparkGroup) {
        this.sparkGroup.position.copy(this.scratchVec);
        const sPulse = 1 + beat * 0.25 + state.tension * 0.2;
        this.sparkGroup.scale.setScalar(sPulse);
        this.sparkGroup.rotation.y = t * 1.1;
      }

      if (this.coneGroup) {
        const coneReveal = clamp01((stage - 0.16) / 0.42);
        this.coneGroup.scale.setScalar(0.35 + coneReveal * 0.75);
        this.coneGroup.rotation.y = t * 0.12;
        this.waveRings.forEach((ring, i) => {
          const pulse = 0.85 + 0.25 * Math.sin(t * 2.2 - i * 0.7);
          const mat = ring.material as THREE.MeshBasicMaterial;
          mat.opacity = (ring.userData.baseOpacity as number) * (0.35 + coneReveal * 0.65) * pulse;
        });
      }

      const orbitAngle = -0.35 + stage * 1.45 + t * 0.06;
      const dist = 5.4 + alt * 18.5;
      const camY = this.scratchVec.y * (1 - alt * 0.82) + alt * 5.8;
      this.camera.position.set(
        Math.sin(orbitAngle) * dist + this.scratchVec.x * (1 - alt),
        camY,
        Math.cos(orbitAngle) * dist + this.scratchVec.z * (1 - alt)
      );
      this.scratchLook.set(
        this.scratchVec.x * (1 - alt * 0.85),
        this.scratchVec.y * (1 - alt * 0.88),
        this.scratchVec.z * (1 - alt * 0.85)
      );
      this.camera.lookAt(this.scratchLook);
    } else if (state.visualMotif === 'orbital-cosmos' && this.orbitalGroup) {
      if (this.starCoreMesh) {
        this.starCoreMesh.scale.setScalar(1 + beat * 0.09);
      }
      this.orbitRings.forEach((ring, idx) => {
        ring.rotation.y = t * (0.14 + idx * 0.05) * (idx % 2 === 0 ? 1 : -1);
      });
      this.planetAnchors.forEach((p) => {
        const a = p.phase + t * p.speed + stage * 2.2;
        p.group.position.set(
          Math.cos(a) * p.radius,
          Math.sin(a) * p.radius * p.tilt,
          Math.sin(a) * p.radius
        );
        p.group.rotation.y = t * 0.8;
      });
      const angle = 0.4 + stage * 1.6 + t * 0.08;
      const dist = 8.5 + alt * 14.5;
      this.camera.position.set(Math.sin(angle) * dist, 3.2 + alt * 6.5, Math.cos(angle) * dist);
      this.camera.lookAt(0, -0.4, 0);
    } else if (this.neuralGroup) {
      this.neuralGroup.rotation.y = t * 0.09 + stage * 0.9;
      this.neuralGroup.rotation.x = Math.sin(t * 0.15) * 0.16;
      this.neuralPulses.forEach((pulse) => {
        const u = (pulse.offset + t * pulse.speed) % 1;
        pulse.curve.getPointAt(u, pulse.mesh.position);
        const s = 0.8 + beat * 0.45;
        pulse.mesh.scale.setScalar(s);
      });
      const angle = stage * 1.4 + t * 0.07;
      const dist = 7.2 + alt * 12.0;
      this.camera.position.set(Math.sin(angle) * dist, 1.8 + alt * 3.5, Math.cos(angle) * dist);
      this.camera.lookAt(0, 0, 0);
    }

    this.renderer.render(this.scene, this.camera);

    // Composite WebGL frame onto 2D stage canvas + subtle additive optical bloom pass
    ctx.save();
    ctx.drawImage(this.glCanvas, 0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    const unit = Math.min(w, h);
    const bloomX = w * (0.5 + Math.sin(t * 0.35) * 0.04);
    const bloomY = h * (0.44 + Math.cos(t * 0.28) * 0.03);
    const bloom = ctx.createRadialGradient(bloomX, bloomY, unit * 0.02, bloomX, bloomY, unit * 0.56);
    bloom.addColorStop(0, hexToRgba(state.accentHex, 0.16 + beat * 0.08));
    bloom.addColorStop(0.42, hexToRgba(state.secondaryHex, 0.08 + state.tension * 0.05));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    return true;
  }
}

const cosmicEngineSingleton = new ThreeCosmicEngine();

export function renderCosmic3DWorld(
  ctx: CanvasRenderingContext2D,
  state: ContinuousWorldState,
  w: number,
  h: number
): void {
  const ok = cosmicEngineSingleton.renderTo2D(ctx, state, w, h);
  if (ok) return;

  // Graceful Canvas 2D deep-space optical fallback if WebGL is disabled
  const unit = Math.min(w, h);
  ctx.save();
  ctx.fillStyle = '#04060D';
  ctx.fillRect(0, 0, w, h);
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, unit * 0.03, w * 0.5, h * 0.44, unit * 0.7);
  grad.addColorStop(0, hexToRgba(state.accentHex, 0.24));
  grad.addColorStop(0.5, hexToRgba(state.secondaryHex, 0.09));
  grad.addColorStop(1, 'rgba(4,6,13,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rng = createSeededRandom(3104);
  for (let i = 0; i < 220; i++) {
    const a = rng() * Math.PI * 2 + state.globalTime * 0.04;
    const rad = Math.pow(rng(), 0.7) * Math.max(w, h) * 0.55;
    const x = w * 0.5 + Math.cos(a) * rad;
    const y = h * 0.45 + Math.sin(a) * rad * 0.56;
    const r = 0.7 + rng() * 1.8;
    ctx.fillStyle = hexToRgba(i % 3 === 0 ? state.accentHex : '#E2E8F0', 0.25 + rng() * 0.65);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
