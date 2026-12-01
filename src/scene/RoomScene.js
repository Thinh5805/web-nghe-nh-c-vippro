import * as THREE from 'three';
import { SOUNDTRACKS } from '../data/content.js';

const RAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRainAmount;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }

  float dropLayer(vec2 uv, float t, float scale) {
    vec2 aspect = vec2(2.0, 1.0);
    vec2 gv = uv * scale * aspect;
    gv.y += t * 0.28;
    vec2 id = floor(gv);
    gv = fract(gv) - 0.5;

    float n = hash21(id);
    t += n * 6.2831;

    float wiggle = sin(uv.y * 18.0 + sin(uv.y * 9.0)) * (0.35 - abs(n - 0.5)) * 0.45;
    float x = (n - 0.5) * 0.65 + wiggle * 0.35;
    float y = -sin(t + sin(t + sin(t) * 0.5)) * 0.42;

    vec2 dropPos = (gv - vec2(x, y)) / aspect;
    float drop = smoothstep(0.055, 0.015, length(dropPos));

    vec2 trailPos = (gv - vec2(x, t * 0.28)) / aspect;
    trailPos.y = (fract(trailPos.y * 7.0) - 0.5) / 7.0;
    float trail = smoothstep(0.028, 0.008, length(trailPos));
    float fogTrail = smoothstep(-0.05, 0.05, dropPos.y) * smoothstep(0.45, y, gv.y);
    trail *= fogTrail;

    return drop + trail * 0.65;
  }

  void main() {
    float t = uTime * 0.85;
    float drops = 0.0;
    drops += dropLayer(vUv, t, 5.5);
    drops += dropLayer(vUv * 1.37 + 1.7, t * 1.18, 9.0) * 0.75;
    drops *= uRainAmount;

    float edge = smoothstep(0.5, 0.12, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    float mist = (1.0 - edge) * 0.22 * uRainAmount;

    vec3 glassTint = vec3(0.09, 0.16, 0.25);
    vec3 dropHighlight = mix(vec3(0.45, 0.72, 0.98), vec3(1.0, 0.74, 0.42), smoothstep(0.25, 0.85, vUv.x));
    vec3 col = glassTint + dropHighlight * drops * 0.85 + vec3(0.18, 0.26, 0.36) * mist;

    float alpha = clamp(0.16 + drops * 0.48 + mist, 0.08, 0.78);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const CAMERA_STATIONS = {
  overview: {
    label: 'Overview',
    pos: new THREE.Vector3(0.08, 1.54, 2.62),
    target: new THREE.Vector3(-0.12, 1.08, -0.25),
    fov: 42
  },
  tv: {
    label: 'TV & VCR',
    pos: new THREE.Vector3(-0.62, 1.24, 0.96),
    target: new THREE.Vector3(-0.66, 1.12, -0.26),
    fov: 35
  },
  tapes: {
    label: 'VHS Albums',
    pos: new THREE.Vector3(-1.18, 1.22, 1.02),
    target: new THREE.Vector3(-1.34, 0.98, -0.18),
    fov: 35
  },
  audio: {
    label: 'Synth Deck',
    pos: new THREE.Vector3(0.16, 1.16, 1.06),
    target: new THREE.Vector3(0.22, 0.93, -0.20),
    fov: 34
  },
  pc: {
    label: 'Thông tin',
    pos: new THREE.Vector3(1.12, 1.24, 1.02),
    target: new THREE.Vector3(1.18, 1.13, -0.14),
    fov: 34
  },
  window: {
    label: 'Rainy Window',
    pos: new THREE.Vector3(-0.08, 1.48, 1.45),
    target: new THREE.Vector3(-0.12, 1.56, -1.35),
    fov: 40
  },
  frame: {
    label: 'Wall Frame',
    pos: new THREE.Vector3(-1.56, 1.74, 0.42),
    target: new THREE.Vector3(-1.62, 1.74, -0.85),
    fov: 36
  }
};

export class RoomScene {
  constructor({
    container,
    soundEngine,
    albumPlayer,
    crtRenderer,
    basicTerminal,
    onHoverChange,
    onStationChange
  }) {
    this.container = container;
    this.sound = soundEngine;
    this.albumPlayer = albumPlayer;
    this.crt = crtRenderer;
    this.basic = basicTerminal;
    this.onHoverChange = onHoverChange;
    this.onStationChange = onStationChange;

    this.active = true;
    this.stationKey = 'overview';
    this.lampOn = true;
    this.windowOpen = false;
    this.pullChainAnim = 0;
    this.slotTapeAnim = 1;

    this.pointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.touchLookOffset = new THREE.Vector2(0, 0);
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
    this._pointerDownPos = null;
    this._wasDragged = false;
    this.raycaster = new THREE.Raycaster();
    this.interactables = [];
    this.hoveredObj = null;
    this.tapeMeshes = new Map();
    this.steamParticles = [];

    this._initThree();
    this._buildEnvironment();
    this._buildRainyWindowAndCity();
    this._buildDeskAndProps();
    this._buildTvAndVcr();
    this._buildVhsStackContainer();
    this._buildStereoSynthDeck();
    this._buildRetroBasicPc();
    this._buildBankerLamp();
    this._bindEvents();

    this.clock = new THREE.Clock();
    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);
  }

  _initThree() {
    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 560;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b12');
    this.scene.fog = new THREE.FogExp2('#070b12', 0.11);

    const st = CAMERA_STATIONS.overview;
    this.camera = new THREE.PerspectiveCamera(st.fov, w / h, 0.1, 30);
    this.camera.position.copy(st.pos);
    this.currentLookAt = st.target.clone();
    this.camera.lookAt(this.currentLookAt);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isTouchDevice,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.isTouchDevice ? 1.75 : 2)
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this.hemiLight = new THREE.HemisphereLight('#2a436e', '#120e0c', 0.58);
    this.scene.add(this.hemiLight);

    this.windowLight = new THREE.DirectionalLight('#5588cc', 0.85);
    this.windowLight.position.set(-0.2, 2.4, -2.2);
    this.windowLight.target.position.set(0, 0.8, 0.5);
    this.scene.add(this.windowLight);
    this.scene.add(this.windowLight.target);
  }

  _registerInteractable(mesh, meta) {
    mesh.userData.interactable = meta;
    this.interactables.push(mesh);
    return mesh;
  }

  _unregisterAlbumInteractables() {
    this.interactables = this.interactables.filter(
      (m) => m.userData.interactable?.type !== 'vhs-album'
    );
  }

  // =========================================================================
  // ROOM ARCHITECTURE, PARALLAX SKYLINE & GLSL RAIN WINDOW
  // =========================================================================

  _buildEnvironment() {
    const wallTex = this._makeWallpaperTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.04
    });

    const backZ = -0.92;
    const leftPiece = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.12), wallMat);
    leftPiece.position.set(-2.1, 1.5, backZ);
    leftPiece.receiveShadow = true;
    this.scene.add(leftPiece);

    const rightPiece = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.2, 0.12), wallMat);
    rightPiece.position.set(2.0, 1.5, backZ);
    rightPiece.receiveShadow = true;
    this.scene.add(rightPiece);

    const bottomPiece = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.12), wallMat);
    bottomPiece.position.set(-0.1, 0.5, backZ);
    bottomPiece.receiveShadow = true;
    this.scene.add(bottomPiece);

    const topPiece = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.82, 0.12), wallMat);
    topPiece.position.set(-0.1, 2.75, backZ);
    this.scene.add(topPiece);

    const sideWallL = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.2), wallMat);
    sideWallL.rotation.y = Math.PI / 2;
    sideWallL.position.set(-2.65, 1.5, 0.9);
    this.scene.add(sideWallL);

    const sideWallR = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.2), wallMat);
    sideWallR.rotation.y = -Math.PI / 2;
    sideWallR.position.set(2.45, 1.5, 0.9);
    this.scene.add(sideWallR);

    const floorMat = new THREE.MeshStandardMaterial({ color: '#18120e', roughness: 0.8 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Wall-mounted Photo Frame linked dynamically to ảnh/ folder
    this.wallPhotos = [];
    this.wallPhotoIndex = 0;

    this.wallFrameGroup = new THREE.Group();
    this.wallFrameGroup.position.set(-1.62, 1.74, backZ + 0.072);
    this.scene.add(this.wallFrameGroup);

    // Outer dark walnut wooden frame
    this.wallOuterFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.78, 0.036),
      new THREE.MeshStandardMaterial({ color: '#241811', roughness: 0.52, metalness: 0.08 })
    );
    this.wallOuterFrame.castShadow = true;
    this.wallFrameGroup.add(this.wallOuterFrame);

    // Warm cream museum passe-partout mat board
    this.wallMatBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.71),
      new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.85 })
    );
    this.wallMatBoard.position.z = 0.019;
    this.wallFrameGroup.add(this.wallMatBoard);

    // Inner photo mesh (textured dynamically from ảnh/)
    this.wallPhotoMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.02,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.24
    });
    this.wallPhotoMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.63), this.wallPhotoMat);
    this.wallPhotoMesh.position.z = 0.021;
    this.wallFrameGroup.add(this.wallPhotoMesh);

    // Small brass gallery picture sconce above frame + soft warm spotlight
    const sconceBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.30, 12),
      new THREE.MeshStandardMaterial({ color: '#c89d46', metalness: 0.82, roughness: 0.28 })
    );
    sconceBar.rotation.z = Math.PI / 2;
    sconceBar.position.set(0, 0.45, 0.09);
    this.wallFrameGroup.add(sconceBar);

    const frameLight = new THREE.PointLight('#ffdfad', 0.85, 1.5, 1.6);
    frameLight.position.set(-1.62, 2.12, backZ + 0.36);
    this.scene.add(frameLight);

    [this.wallOuterFrame, this.wallMatBoard, this.wallPhotoMesh].forEach((m) =>
      this._registerInteractable(m, {
        type: 'wall-frame',
        label: () =>
          this.stationKey === 'frame' && this.wallPhotos.length > 1
            ? `Đổi ảnh tiếp theo (${this.wallPhotoIndex + 1}/${this.wallPhotos.length})`
            : this.stationKey === 'frame'
              ? 'Nhấp lần nữa để quay lại Toàn cảnh'
              : 'Xem cận cảnh khung ảnh treo tường'
      })
    );

    this.loadWallPhotos();
  }

  async loadWallPhotos() {
    try {
      const res = await fetch('./api/photos.json');
      const data = await res.json();
      this.wallPhotos = data.photos || [];
      if (this.wallPhotos.length > 0) {
        this.setWallPhoto(0);
      }
    } catch (err) {
      console.warn('Could not load wall photos:', err);
    }
  }

  setWallPhoto(index) {
    if (!this.wallPhotos.length) return;
    this.wallPhotoIndex = ((index % this.wallPhotos.length) + this.wallPhotos.length) % this.wallPhotos.length;
    const item = this.wallPhotos[this.wallPhotoIndex];

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const aspect = (img.naturalWidth || 3) / (img.naturalHeight || 4);
      // Fit neatly within max bounding box while preserving exact photo proportions!
      let photoW, photoH;
      if (aspect >= 1) {
        photoW = 0.62;
        photoH = photoW / aspect;
      } else {
        photoH = 0.66;
        photoW = photoH * aspect;
      }

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;

      this.wallPhotoMat.map = tex;
      this.wallPhotoMat.emissiveMap = tex;
      this.wallPhotoMat.needsUpdate = true;

      this.wallPhotoMesh.geometry.dispose();
      this.wallPhotoMesh.geometry = new THREE.PlaneGeometry(photoW, photoH);

      this.wallMatBoard.geometry.dispose();
      this.wallMatBoard.geometry = new THREE.PlaneGeometry(photoW + 0.08, photoH + 0.08);

      this.wallOuterFrame.geometry.dispose();
      this.wallOuterFrame.geometry = new THREE.BoxGeometry(photoW + 0.14, photoH + 0.14, 0.036);
    };
    img.src = item.url;
  }

  _makeWallpaperTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let x = 0; x < 256; x += 16) {
      ctx.fillRect(x, 0, 2, 256);
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    return tex;
  }

  _buildRainyWindowAndCity() {
    const farTex = this._makeSkylineLayerTexture('far');
    this.cityFar = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 2.8),
      new THREE.MeshBasicMaterial({ map: farTex })
    );
    this.cityFar.position.set(-0.1, 1.75, -2.95);
    this.scene.add(this.cityFar);

    const midTex = this._makeSkylineLayerTexture('mid');
    this.cityMid = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 2.3),
      new THREE.MeshBasicMaterial({ map: midTex, transparent: true })
    );
    this.cityMid.position.set(-0.1, 1.56, -2.15);
    this.scene.add(this.cityMid);

    const nearTex = this._makeSkylineLayerTexture('near');
    this.cityNear = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 2.0),
      new THREE.MeshBasicMaterial({ map: nearTex, transparent: true })
    );
    this.cityNear.position.set(-0.08, 1.52, -1.52);
    this.scene.add(this.cityNear);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#261e19', roughness: 0.72 });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.24), frameMat);
    sill.position.set(-0.1, 1.02, -0.86);
    sill.receiveShadow = true;
    this.scene.add(sill);

    const outerTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.14), frameMat);
    outerTop.position.set(-0.1, 2.36, -0.9);
    this.scene.add(outerTop);

    [-1.06, 0.86, -0.1].forEach((x, idx) => {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(idx === 2 ? 0.05 : 0.08, 1.36, 0.13),
        frameMat
      );
      post.position.set(x, 1.69, -0.9);
      this.scene.add(post);
    });

    this.sashGroup = new THREE.Group();
    const sashBar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.045, 0.08), frameMat);
    sashBar.position.set(-0.1, 1.68, -0.88);
    this.sashGroup.add(sashBar);

    this.rainUniforms = {
      uTime: { value: 0 },
      uRainAmount: { value: 1.0 }
    };
    const rainMat = new THREE.ShaderMaterial({
      uniforms: this.rainUniforms,
      vertexShader: RAIN_VERTEX_SHADER,
      fragmentShader: RAIN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false
    });

    const upperGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.66), rainMat);
    upperGlass.position.set(-0.1, 2.02, -0.91);
    this.scene.add(upperGlass);

    this.lowerGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.66), rainMat);
    this.lowerGlass.position.set(-0.1, 1.36, -0.89);
    this.sashGroup.add(this.lowerGlass);
    this.scene.add(this.sashGroup);

    this._registerInteractable(this.lowerGlass, {
      type: 'window',
      label: () =>
        this.windowOpen
          ? 'Đóng cửa sổ (Giảm tiếng mưa ngoài phố)'
          : 'Hé mở cửa sổ (Nghe rõ tiếng mưa đêm Berlin)'
    });
  }

  _makeSkylineLayerTexture(layer) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d');

    if (layer === 'far') {
      const g = ctx.createLinearGradient(0, 0, 0, 320);
      g.addColorStop(0, '#070d19');
      g.addColorStop(0.55, '#11223b');
      g.addColorStop(1, '#1d3552');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 320);

      ctx.fillStyle = '#0d1829';
      ctx.fillRect(348, 62, 5, 190);
      ctx.beginPath();
      ctx.arc(350.5, 108, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(349.5, 32, 2, 32);
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.arc(350.5, 32, 3, 0, Math.PI * 2);
      ctx.fill();

      const heights = [95, 120, 82, 135, 110, 78, 128, 92, 105];
      heights.forEach((h, i) => {
        ctx.fillStyle = '#0c1626';
        ctx.fillRect(i * 58, 320 - h, 54, h);
      });
    } else if (layer === 'mid') {
      ctx.clearRect(0, 0, 512, 320);
      const blocks = [
        { x: 18, w: 118, h: 195 },
        { x: 148, w: 136, h: 168 },
        { x: 300, w: 96, h: 145 },
        { x: 406, w: 98, h: 188 }
      ];
      blocks.forEach((b) => {
        ctx.fillStyle = '#0d131d';
        ctx.fillRect(b.x, 320 - b.h, b.w, b.h);
        for (let wy = 320 - b.h + 18; wy < 295; wy += 26) {
          for (let wx = b.x + 12; wx < b.x + b.w - 16; wx += 22) {
            const lit = Math.sin(wx * 12.7 + wy * 3.1) > 0.22;
            if (lit) {
              ctx.fillStyle =
                (wx + wy) % 3 === 0 ? 'rgba(255, 196, 112, 0.85)' : 'rgba(140, 205, 255, 0.45)';
              ctx.fillRect(wx, wy, 11, 15);
            }
          }
        }
      });
    } else {
      ctx.clearRect(0, 0, 512, 320);
      ctx.strokeStyle = 'rgba(16, 22, 30, 0.92)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(92, 320);
      ctx.lineTo(92, 38);
      ctx.stroke();

      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(28, 38, 52, 0.78)';
      [78, 108, 146].forEach((y, i) => {
        ctx.beginPath();
        ctx.moveTo(0, y + i * 8);
        ctx.quadraticCurveTo(240, y + 26, 512, y - 6);
        ctx.stroke();
      });

      const halo = ctx.createRadialGradient(418, 212, 4, 418, 212, 76);
      halo.addColorStop(0, 'rgba(255, 204, 120, 0.92)');
      halo.addColorStop(0.35, 'rgba(255, 156, 68, 0.34)');
      halo.addColorStop(1, 'rgba(255, 140, 50, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(330, 130, 175, 175);
    }

    return new THREE.CanvasTexture(c);
  }

  // =========================================================================
  // DESK, PROPS, COFFEE STEAM & JOURNALIST NOTEBOOK
  // =========================================================================

  _buildDeskAndProps() {
    const woodTex = this._makeWoodTexture();
    const deskMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.56,
      metalness: 0.08
    });

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.48), deskMat);
    deskTop.position.set(0, 0.78, -0.14);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    this.scene.add(deskTop);

    const legMat = new THREE.MeshStandardMaterial({ color: '#1b130e', roughness: 0.75 });
    [-1.75, 1.75].forEach((lx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.36), legMat);
      side.position.set(lx, 0.38, -0.14);
      this.scene.add(side);
    });

    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.15, 0.82, 0.32);
    const mugMat = new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.35 });
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.11, 20), mugMat);
    mugBody.position.y = 0.055;
    mugBody.castShadow = true;
    mugGroup.add(mugBody);

    const coffeeTop = new THREE.Mesh(
      new THREE.CircleGeometry(0.046, 18),
      new THREE.MeshStandardMaterial({ color: '#1f1209', roughness: 0.15 })
    );
    coffeeTop.rotation.x = -Math.PI / 2;
    coffeeTop.position.y = 0.102;
    mugGroup.add(coffeeTop);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16, Math.PI), mugMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.05, 0.055, 0);
    mugGroup.add(handle);
    this.scene.add(mugGroup);

    const steamMat = new THREE.MeshBasicMaterial({
      color: '#dce8f5',
      transparent: true,
      opacity: 0.14,
      depthWrite: false
    });
    for (let i = 0; i < 5; i++) {
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.018 + i * 0.004, 8, 8), steamMat.clone());
      wisp.position.set(-0.15, 0.95 + i * 0.04, 0.32);
      wisp.userData.phase = i * 1.25;
      this.scene.add(wisp);
      this.steamParticles.push(wisp);
    }

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.012, 0.36),
      new THREE.MeshStandardMaterial({ color: '#ebd98a', roughness: 0.85 })
    );
    pad.position.set(0.58, 0.826, 0.28);
    pad.rotation.y = -0.18;
    pad.receiveShadow = true;
    this.scene.add(pad);

    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.19, 8),
      new THREE.MeshStandardMaterial({ color: '#c59b40', metalness: 0.7, roughness: 0.3 })
    );
    pen.rotation.z = Math.PI / 2;
    pen.rotation.y = 0.35;
    pen.position.set(0.60, 0.836, 0.24);
    this.scene.add(pen);
  }

  _makeWoodTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#362318';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      const shade = Math.sin(y * 0.09) * 10 + (Math.random() - 0.5) * 8;
      ctx.fillStyle = `rgb(${54 + shade}, ${35 + shade * 0.6}, ${24 + shade * 0.4})`;
      ctx.fillRect(0, y, 512, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }

  // =========================================================================
  // 1990s CRT TELEVISION + HI-FI VCR ALBUM DECK
  // =========================================================================

  _buildTvAndVcr() {
    const group = new THREE.Group();
    group.position.set(-0.66, 0.82, -0.24);
    group.rotation.y = 0.14;

    const darkPlastic = new THREE.MeshStandardMaterial({
      color: '#1e2229',
      roughness: 0.55,
      metalness: 0.18
    });
    const brushedSlate = new THREE.MeshStandardMaterial({
      color: '#282d36',
      roughness: 0.42,
      metalness: 0.38
    });

    const vcrBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.46), brushedSlate);
    vcrBody.position.set(0, 0.065, 0);
    vcrBody.castShadow = true;
    vcrBody.receiveShadow = true;
    group.add(vcrBody);

    this.vcrFlap = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.042, 0.015),
      new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.4, metalness: 0.3 })
    );
    this.vcrFlap.position.set(-0.12, 0.082, 0.232);
    group.add(this.vcrFlap);

    this.slotTapeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.032, 0.17),
      new THREE.MeshStandardMaterial({ color: '#1f262e', roughness: 0.5 })
    );
    this.slotTapeMesh.position.set(-0.12, 0.08, 0.18);
    group.add(this.slotTapeMesh);

    this.vfdCanvas = document.createElement('canvas');
    this.vfdCanvas.width = 256;
    this.vfdCanvas.height = 64;
    this.vfdTexture = new THREE.CanvasTexture(this.vfdCanvas);
    const vfdMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.044),
      new THREE.MeshBasicMaterial({ map: this.vfdTexture })
    );
    vfdMesh.position.set(0.18, 0.084, 0.232);
    group.add(vfdMesh);

    // VCR Front Transport Buttons: Power, Up, Down, Play/Pause, Eject
    const vcrBtns = [
      { id: 'power', label: '⏻ Bật / Tắt TV', x: -0.24, color: '#991b1b' },
      { id: 'up', label: '▲ Mũi tên Lên chọn bài', x: -0.15, color: '#3b4250' },
      { id: 'play', label: '▷/⏸ Bật nghe nhạc / Tạm dừng', x: -0.06, color: '#166534' },
      { id: 'down', label: '▼ Mũi tên Xuống chọn bài', x: 0.03, color: '#3b4250' },
      { id: 'eject', label: '⏏ Đổi đĩa nhạc khác', x: 0.12, color: '#4a5568' }
    ];
    vcrBtns.forEach((b) => {
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.022, 0.024),
        new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.45 })
      );
      btn.position.set(b.x, 0.028, 0.234);
      group.add(btn);
      this._registerInteractable(btn, {
        type: 'vcr-btn',
        action: b.id,
        label: () => b.label
      });
    });

    // CRT TV sitting atop VCR
    const tvY = 0.13;
    const tvShell = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.55, 0.48), darkPlastic);
    tvShell.position.set(0, tvY + 0.275, -0.01);
    tvShell.castShadow = true;
    tvShell.receiveShadow = true;
    group.add(tvShell);

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.44, 0.03),
      new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.65 })
    );
    bezel.position.set(-0.03, tvY + 0.29, 0.225);
    group.add(bezel);

    this.crtTexture = new THREE.CanvasTexture(this.crt.canvas);
    this.crtTexture.colorSpace = THREE.SRGBColorSpace;
    this.crtScreenMat = new THREE.MeshBasicMaterial({ map: this.crtTexture });

    this.crtScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.39), this.crtScreenMat);
    this.crtScreenMesh.position.set(-0.03, tvY + 0.29, 0.242);
    group.add(this.crtScreenMesh);

    this._registerInteractable(this.crtScreenMesh, {
      type: 'crt-screen',
      label: () => {
        if (!this.crt.powered) return '⏻ Nhấp để Bật TV nghe nhạc';
        return 'TV Nghe Nhạc (Nhấp chọn bài, tìm kiếm hoặc dùng phím ▲ / ▼)';
      }
    });

    this.channelKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.025, 18),
      new THREE.MeshStandardMaterial({ color: '#3b414d', roughness: 0.35, metalness: 0.4 })
    );
    this.channelKnob.rotation.x = Math.PI / 2;
    this.channelKnob.position.set(0.275, tvY + 0.36, 0.238);
    group.add(this.channelKnob);

    this._registerInteractable(this.channelKnob, {
      type: 'tv-select-knob',
      label: () => 'Núm xoay chọn bài hát tiếp theo (▼)'
    });

    const powerBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.024, 0.022),
      new THREE.MeshStandardMaterial({ color: '#2f3540', roughness: 0.5 })
    );
    powerBtn.position.set(0.275, tvY + 0.16, 0.238);
    group.add(powerBtn);
    this._registerInteractable(powerBtn, {
      type: 'tv-power',
      label: () => (this.crt.powered ? 'Tắt TV CRT' : 'Bật TV CRT')
    });

    this.tvPowerLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#4cff79' })
    );
    this.tvPowerLed.position.set(0.275, tvY + 0.20, 0.242);
    group.add(this.tvPowerLed);

    this.scene.add(group);

    this.crtBounceLight = new THREE.PointLight('#6bb8ff', 1.5, 2.9, 1.5);
    this.crtBounceLight.position.set(-0.62, 1.22, 0.24);
    this.scene.add(this.crtBounceLight);
  }

  // =========================================================================
  // DYNAMIC PHYSICAL 3D VHS ALBUM CASSETTES BESIDE TV
  // =========================================================================

  _buildVhsStackContainer() {
    this.vhsStackGroup = new THREE.Group();
    this.vhsStackGroup.position.set(-1.32, 0.82, -0.14);
    this.vhsStackGroup.rotation.y = 0.32;

    // Dark walnut VHS organizer tray on desk
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.022, 0.30),
      new THREE.MeshStandardMaterial({ color: '#1b120d', roughness: 0.72 })
    );
    tray.position.set(0, 0.011, 0);
    tray.receiveShadow = true;
    this.vhsStackGroup.add(tray);

    this.scene.add(this.vhsStackGroup);
  }

  setAlbums(albums = []) {
    // Clear previous album meshes
    this._unregisterAlbumInteractables();
    this.tapeMeshes.forEach((entry) => {
      this.vhsStackGroup.remove(entry.mesh);
    });
    this.tapeMeshes.clear();

    albums.forEach((album, idx) => {
      const spineTex = this._makeVhsSpineTexture(album);
      const topTex = this._makeVhsCoverTopTexture(album);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: album.shellColor || '#1f262e',
        roughness: 0.48,
        metalness: 0.14
      });
      const spineMat = new THREE.MeshStandardMaterial({
        map: spineTex,
        roughness: 0.42
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.38
      });

      // Box faces: +x, -x, +y (top cover sleeve), -y, +z (front spine), -z
      const materials = [bodyMat, bodyMat, topMat, bodyMat, spineMat, bodyMat];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.056, 0.22), materials);

      const baseY = 0.05 + idx * 0.06;
      const jitterX = ((idx % 2) - 0.5) * 0.014;
      const jitterRot = (idx % 2 === 0 ? 1 : -1) * 0.04;

      mesh.position.set(jitterX, baseY, 0);
      mesh.rotation.y = jitterRot;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.baseX = jitterX;
      mesh.userData.baseY = baseY;
      mesh.userData.baseZ = 0;
      mesh.userData.hoverSlide = 0;

      this.vhsStackGroup.add(mesh);
      this.tapeMeshes.set(album.id, { mesh, album, spineTex, topTex });

      this._registerInteractable(mesh, {
        type: 'vhs-album',
        albumId: album.id,
        label: () =>
          `📼 Đưa băng vào TV: Album ${album.title} — ${album.artist} (${album.trackCount} bài)`
      });
    });
  }

  refreshAlbumCovers() {
    this.tapeMeshes.forEach((entry) => {
      this._drawCoverTopCanvas(entry.topTex.image, entry.album);
      entry.topTex.needsUpdate = true;
      this._drawSpineCanvas(entry.spineTex.image, entry.album);
      entry.spineTex.needsUpdate = true;
    });
  }

  _makeVhsSpineTexture(album) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    this._drawSpineCanvas(c, album);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _drawSpineCanvas(c, album) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = album.labelBg || '#f1f5f9';
    ctx.fillRect(0, 0, 512, 96);

    ctx.fillStyle = album.labelStripe || '#0284c7';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillRect(0, 78, 512, 18);

    if (album.coverImg) {
      ctx.drawImage(album.coverImg, 8, 8, 80, 66);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px "JetBrains Mono", monospace';
      ctx.fillText(album.code.replace('VHS-', ''), 26, 52);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(`${album.title} — ${album.artist}`.slice(0, 22), 110, 44);

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText(`${album.code} · ${album.trackCount} BÀI · HI-FI STEREO`, 110, 70);
  }

  _makeVhsCoverTopTexture(album) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    this._drawCoverTopCanvas(c, album);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _drawCoverTopCanvas(c, album) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, 512, 320);

    // VHS Sleeve Label Card on Top
    ctx.fillStyle = album.labelBg || '#f1f5f9';
    ctx.fillRect(22, 22, 468, 276);

    ctx.fillStyle = album.labelStripe || '#0284c7';
    ctx.fillRect(22, 22, 16, 276);

    if (album.coverImg) {
      ctx.drawImage(album.coverImg, 54, 40, 220, 220);
    } else {
      ctx.fillStyle = album.labelStripe || '#0284c7';
      ctx.fillRect(54, 40, 220, 220);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(album.title.slice(0, 12), 292, 98);

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(album.artist.slice(0, 14), 292, 136);

    ctx.fillStyle = album.labelStripe || '#0284c7';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText(`${album.trackCount} TRACKS`, 292, 186);
    ctx.fillStyle = '#64748b';
    ctx.font = '17px "JetBrains Mono", monospace';
    ctx.fillText('VHS HI-FI AUDIO', 292, 218);
  }

  // =========================================================================
  // HI-FI STEREO SYNTHESIZER & CASSETTE DECK
  // =========================================================================

  _buildStereoSynthDeck() {
    const deckGroup = new THREE.Group();
    deckGroup.position.set(0.24, 0.82, -0.22);
    deckGroup.rotation.y = -0.04;

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.38, metalness: 0.55 })
    );
    chassis.position.y = 0.07;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    deckGroup.add(chassis);

    this.deckCanvas = document.createElement('canvas');
    this.deckCanvas.width = 384;
    this.deckCanvas.height = 112;
    this.deckTexture = new THREE.CanvasTexture(this.deckCanvas);

    const deckDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(0.31, 0.082),
      new THREE.MeshBasicMaterial({ map: this.deckTexture })
    );
    deckDisplay.position.set(0.09, 0.088, 0.182);
    deckGroup.add(deckDisplay);

    this._registerInteractable(deckDisplay, {
      type: 'audio-btn',
      action: 'toggle',
      label: () => 'Dàn âm thanh Hi-Fi (Nhấp Phát / Dừng nhạc)'
    });

    const well = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.078),
      new THREE.MeshStandardMaterial({ color: '#0d1117', roughness: 0.25 })
    );
    well.position.set(-0.17, 0.088, 0.181);
    deckGroup.add(well);

    const reelGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12);
    const reelMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 });
    this.reelL = new THREE.Mesh(reelGeo, reelMat);
    this.reelL.rotation.x = Math.PI / 2;
    this.reelL.position.set(-0.205, 0.088, 0.183);
    this.reelR = new THREE.Mesh(reelGeo, reelMat);
    this.reelR.rotation.x = Math.PI / 2;
    this.reelR.position.set(-0.135, 0.088, 0.183);
    deckGroup.add(this.reelL, this.reelR);

    const audioBtns = [
      { action: 'prev', label: 'Chuyển bài / Bản nhạc trước (◁◁)', x: -0.22, color: '#39414f' },
      { action: 'toggle', label: 'Phát / Tạm dừng nhạc (▷/⏸)', x: -0.14, color: '#d97757' },
      { action: 'next', label: 'Chuyển bài / Bản nhạc tiếp (▷▷)', x: -0.06, color: '#39414f' },
      { action: 'rain', label: 'Bật / Tắt tiếng mưa rơi ngoài cửa sổ', x: 0.04, color: '#2b6cb0' }
    ];
    audioBtns.forEach((b) => {
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.022, 0.024),
        new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.4 })
      );
      btn.position.set(b.x, 0.026, 0.185);
      deckGroup.add(btn);
      this._registerInteractable(btn, {
        type: 'audio-btn',
        action: b.action,
        label: () => b.label
      });
    });

    this.scene.add(deckGroup);
  }

  // =========================================================================
  // CORNER RETRO PERSONAL COMPUTER (FELIX-BASIC VERSION 1.10)
  // =========================================================================

  _buildRetroBasicPc() {
    const pcGroup = new THREE.Group();
    pcGroup.position.set(1.18, 0.82, -0.14);
    pcGroup.rotation.y = -0.34;

    const beigeMat = new THREE.MeshStandardMaterial({
      color: '#cfc6b4',
      roughness: 0.62,
      metalness: 0.06
    });
    const darkBeige = new THREE.MeshStandardMaterial({
      color: '#9c9280',
      roughness: 0.68
    });

    const cpuBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.44), beigeMat);
    cpuBox.position.y = 0.06;
    cpuBox.castShadow = true;
    cpuBox.receiveShadow = true;
    pcGroup.add(cpuBox);

    const floppySlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.018, 0.015),
      new THREE.MeshStandardMaterial({ color: '#1c1c1c' })
    );
    floppySlot.position.set(0.12, 0.072, 0.222);
    pcGroup.add(floppySlot);

    const monBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.39, 0.40), beigeMat);
    monBox.position.set(0, 0.32, -0.02);
    monBox.castShadow = true;
    pcGroup.add(monBox);

    this.basicTexture = new THREE.CanvasTexture(this.basic.canvas);
    this.basicTexture.colorSpace = THREE.SRGBColorSpace;
    const pcScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.29),
      new THREE.MeshBasicMaterial({ map: this.basicTexture })
    );
    pcScreen.position.set(0, 0.325, 0.182);
    pcGroup.add(pcScreen);

    this._registerInteractable(pcScreen, {
      type: 'credits-pc',
      label: () =>
        this.stationKey === 'pc'
          ? 'Mở Instagram: thinhh.25 ↗'
          : 'Xem màn hình thông tin: buithinh · Instagram thinhh.25'
    });

    const kbBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.032, 0.18), darkBeige);
    kbBase.position.set(0, 0.018, 0.36);
    kbBase.rotation.x = 0.09;
    kbBase.castShadow = true;
    pcGroup.add(kbBase);

    this.scene.add(pcGroup);

    this.pcGlowLight = new THREE.PointLight('#39ff7a', 0.55, 1.6, 1.8);
    this.pcGlowLight.position.set(1.08, 1.14, 0.16);
    this.scene.add(this.pcGlowLight);
  }

  // =========================================================================
  // CLASSIC EMERALD & BRASS BANKER'S DESK LAMP
  // =========================================================================

  _buildBankerLamp() {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(0.68, 0.82, -0.34);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c89d46',
      roughness: 0.26,
      metalness: 0.84
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.03, 20), brassMat);
    base.position.y = 0.015;
    lampGroup.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.42, 12), brassMat);
    stem.position.y = 0.22;
    lampGroup.add(stem);

    this.lampShadeMat = new THREE.MeshStandardMaterial({
      color: '#1b6e44',
      emissive: '#279e5b',
      emissiveIntensity: 0.65,
      roughness: 0.22
    });
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.13, 0.24, 16, 1, false, 0, Math.PI),
      this.lampShadeMat
    );
    shade.rotation.z = Math.PI / 2;
    shade.rotation.y = Math.PI / 2;
    shade.position.set(0, 0.43, 0.03);
    lampGroup.add(shade);

    this.pullChain = new THREE.Group();
    this.pullChain.position.set(0.045, 0.38, 0.06);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.11, 6), brassMat);
    cord.position.y = -0.055;
    const acorn = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), brassMat);
    acorn.position.y = -0.11;
    this.pullChain.add(cord, acorn);
    lampGroup.add(this.pullChain);

    [shade, acorn, base].forEach((m) =>
      this._registerInteractable(m, {
        type: 'lamp',
        label: () => (this.lampOn ? 'Giật dây đồng (Tắt đèn bàn)' : 'Giật dây đồng (Bật đèn bàn)')
      })
    );

    this.scene.add(lampGroup);

    this.lampSpot = new THREE.SpotLight('#ffbe6b', 2.4, 3.2, Math.PI / 2.6, 0.65, 1.4);
    this.lampSpot.position.set(0.68, 1.22, -0.30);
    this.lampSpot.target.position.set(0.25, 0.78, 0.05);
    this.lampSpot.castShadow = true;
    this.lampSpot.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.lampSpot);
    this.scene.add(this.lampSpot.target);
  }

  // =========================================================================
  // INTERACTION, RAYCASTING, CRT HOVER & WHEEL SCROLL
  // =========================================================================

  setStation(key) {
    if (!CAMERA_STATIONS[key]) return;
    this.stationKey = key;
    this.touchLookOffset.set(0, 0);
    this.basic.focused = key === 'pc';
    this.sound?.playUiClick();
    this.onStationChange?.(key);
  }

  toggleLamp() {
    this.lampOn = !this.lampOn;
    this.pullChainAnim = 1.0;
    this.sound?.playLampSwitch();
  }

  toggleWindow() {
    this.windowOpen = !this.windowOpen;
    this.sound?.playUiClick();
    this.sound?.setWindowOpen(this.windowOpen);
  }

  notifyTapeInserted() {
    this.slotTapeAnim = 0.0;
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    this._onPointerDown = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
      this._lastDragPos = { x: e.clientX, y: e.clientY };
      this._tvSwipeAccum = 0;
      this._wasDragged = false;

      if (e.pointerType === 'touch') {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.interactables, false);
        const hit = hits.find((h) => h.object.visible);
        this._dragStartedOnTv = hit?.object === this.crtScreenMesh;
      } else {
        this._dragStartedOnTv = false;
      }
    };

    this._onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this._pointerDownPos) {
        const totalDist = Math.hypot(
          e.clientX - this._pointerDownPos.x,
          e.clientY - this._pointerDownPos.y
        );
        if (totalDist > 9) {
          this._wasDragged = true;
        }
        if (e.pointerType === 'touch' && this._lastDragPos) {
          if (this._dragStartedOnTv) {
            // Vertical finger swipe on 3D TV screen scrolls through songs!
            this._tvSwipeAccum += e.clientY - this._lastDragPos.y;
            if (Math.abs(this._tvSwipeAccum) >= 24) {
              const step = this._tvSwipeAccum < 0 ? 1 : -1;
              this.crt.moveCursor(step);
              this._tvSwipeAccum = 0;
            }
          } else if (this.stationKey === 'overview') {
            // 1-finger touch drag pans horizontally across the desk in overview mode!
            const dx = (e.clientX - this._lastDragPos.x) / Math.max(1, rect.width);
            const dy = (e.clientY - this._lastDragPos.y) / Math.max(1, rect.height);
            this.touchLookOffset.x = Math.max(-0.85, Math.min(0.85, this.touchLookOffset.x - dx * 1.45));
            this.touchLookOffset.y = Math.max(-0.35, Math.min(0.35, this.touchLookOffset.y + dy * 0.75));
          }
        }
        this._lastDragPos = { x: e.clientX, y: e.clientY };
      }

      if (e.pointerType === 'touch') {
        this.onHoverChange?.(null);
      }
    };

    this._onPointerUp = () => {
      this._pointerDownPos = null;
      this._lastDragPos = null;
    };

    this._onWheel = (e) => {
      if (!this.active) return;
      if (this.hoveredObj === this.crtScreenMesh && this.crt.handleScreenWheel(e.deltaY)) {
        e.preventDefault();
      }
    };

    this._onClick = (e) => {
      if (!this.active) return;
      if (this._wasDragged) {
        this._wasDragged = false;
        return;
      }
      this.sound?.ensureContext();

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactables, false);
      const hit = hits.find((h) => h.object.visible);
      if (!hit) return;

      const meta = hit.object.userData.interactable;
      if (!meta) return;

      if (meta.type === 'lamp') {
        this.toggleLamp();
      } else if (meta.type === 'window') {
        this.toggleWindow();
      } else if (meta.type === 'wall-frame') {
        if (this.stationKey !== 'frame') {
          this.setStation('frame');
        } else if (this.wallPhotos.length > 1) {
          this.sound?.playUiClick();
          this.setWallPhoto(this.wallPhotoIndex + 1);
        } else {
          this.setStation('overview');
        }
      } else if (meta.type === 'vhs-album') {
        this.notifyTapeInserted();
        this.setStation('tv');
        this.albumPlayer?.selectAlbum(meta.albumId, { autoStart: true, startTrackIndex: 0 });
      } else if (meta.type === 'vcr-btn') {
        if (meta.action === 'power') this.crt.togglePower();
        else if (meta.action === 'up') this.crt.moveCursor(-1);
        else if (meta.action === 'down') this.crt.moveCursor(1);
        else if (meta.action === 'play') {
          if (!this.crt.powered) this.crt.togglePower();
          this.albumPlayer?.togglePlay();
        } else if (meta.action === 'eject') this.albumPlayer?.ejectAlbum();
      } else if (meta.type === 'tv-select-knob') {
        this.channelKnob.rotation.z -= Math.PI / 6;
        this.crt.moveCursor(1);
      } else if (meta.type === 'tv-power') {
        this.crt.togglePower();
      } else if (meta.type === 'crt-screen') {
        if (this.stationKey !== 'tv') {
          this.setStation('tv');
        }
        if (hit.uv) {
          this.crt.handleScreenClick(hit.uv.x, hit.uv.y);
        }
      } else if (meta.type === 'audio-btn') {
        if (this.albumPlayer?.currentAlbum) {
          if (meta.action === 'toggle') this.albumPlayer.togglePlay();
          else if (meta.action === 'next') this.albumPlayer.nextTrack();
          else if (meta.action === 'prev') this.albumPlayer.prevTrack();
          else if (meta.action === 'rain') this.sound.toggleRain();
        } else {
          if (meta.action === 'toggle') this.sound.toggleMusic();
          else if (meta.action === 'next') this.sound.nextTrack();
          else if (meta.action === 'prev') this.sound.prevTrack();
          else if (meta.action === 'rain') this.sound.toggleRain();
        }
      } else if (meta.type === 'basic-pc' || meta.type === 'credits-pc') {
        if (this.stationKey !== 'pc') {
          this.setStation('pc');
        } else {
          window.open('https://www.instagram.com/thinhh.25/', '_blank', 'noopener,noreferrer');
        }
      }
    };

    this._onResize = () => this.resize();

    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
    dom.addEventListener('click', this._onClick);
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    if (!this.container) return;
    const w = Math.max(300, this.container.clientWidth);
    const h = Math.max(260, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setActive(isActive) {
    this.active = isActive;
    if (isActive) {
      this.clock.getDelta();
      this.resize();
    }
  }

  // =========================================================================
  // LIVE CANVAS TEXTURES FOR VCR VFD & STEREO DECK
  // =========================================================================

  _updateVfdAndDeckCanvases() {
    const aState = this.albumPlayer?.getState();
    const curAlbum = aState?.currentAlbum;
    const curTrack = aState?.currentTrack;

    // 1. VCR VFD Readout
    const vctx = this.vfdCanvas.getContext('2d');
    vctx.fillStyle = '#07130f';
    vctx.fillRect(0, 0, 256, 64);
    vctx.fillStyle = '#48ffad';
    vctx.font = 'bold 22px "JetBrains Mono", monospace';

    if (curAlbum) {
      const m = String(Math.floor((aState.currentTime || 0) / 60)).padStart(2, '0');
      const s = String(Math.floor((aState.currentTime || 0) % 60)).padStart(2, '0');
      vctx.fillText(`${aState.playing ? 'PLAY' : 'PAUS'} ${m}:${s}`, 12, 27);
      vctx.font = '15px "JetBrains Mono", monospace';
      vctx.fillStyle = '#7bdcb5';
      vctx.fillText(`${curAlbum.title.toUpperCase()} · #${curTrack?.number || '01'}`, 12, 51);
    } else {
      vctx.fillText(this.crt.powered ? 'READY' : 'TV OFF', 12, 28);
      vctx.font = '15px "JetBrains Mono", monospace';
      vctx.fillStyle = '#7bdcb5';
      vctx.fillText('MUSIC PLAYER', 12, 51);
    }
    this.vfdTexture.needsUpdate = true;

    // 2. Stereo Deck VFD + 12-Bar VU Analyzer (reacts to BOTH Album songs & Synth!)
    const dctx = this.deckCanvas.getContext('2d');
    dctx.fillStyle = '#090d12';
    dctx.fillRect(0, 0, 384, 112);

    const sState = this.sound.getState();
    if (curAlbum && curTrack) {
      dctx.fillStyle = aState.playing ? '#4ade80' : '#94a3b8';
      dctx.font = 'bold 19px "Inter", "Segoe UI", sans-serif';
      dctx.fillText(
        `${aState.playing ? '▶' : '⏸'} ${curTrack.number}. ${curTrack.title}`.slice(0, 24),
        14,
        29
      );
      dctx.fillStyle = '#7dd3fc';
      dctx.font = '14px "JetBrains Mono", monospace';
      dctx.fillText(`${curAlbum.title.toUpperCase()} · ${curAlbum.artist.toUpperCase()}`.slice(0, 30), 14, 52);
    } else {
      const trk = SOUNDTRACKS[sState.trackIndex];
      dctx.fillStyle = sState.musicPlaying ? '#ffb076' : '#718096';
      dctx.font = 'bold 20px "JetBrains Mono", monospace';
      dctx.fillText(`${sState.musicPlaying ? '▶' : '⏸'} ${trk.number} ${trk.title.toUpperCase()}`, 14, 30);
      dctx.fillStyle = '#7dd3fc';
      dctx.font = '14px "JetBrains Mono", monospace';
      dctx.fillText(`${trk.keySignature} · ${trk.bpm}BPM · RAIN:${sState.rainEnabled ? 'ON' : 'OFF'}`, 14, 52);
    }

    const bars = this.sound.getVisualizerBars(12);
    bars.forEach((val, idx) => {
      const bx = 14 + idx * 30;
      const bh = Math.round(val * 40);
      dctx.fillStyle = '#1e293b';
      dctx.fillRect(bx, 64, 22, 38);
      dctx.fillStyle = idx > 9 ? '#f87171' : idx > 6 ? '#fbbf24' : '#34d399';
      dctx.fillRect(bx, 102 - bh, 22, bh);
    });
    this.deckTexture.needsUpdate = true;

    if ((sState.musicPlaying || aState?.playing) && !sState.muted) {
      this.reelL.rotation.z -= 0.05;
      this.reelR.rotation.z -= 0.05;
    }
  }

  // =========================================================================
  // MAIN RENDER & ANIMATION LOOP
  // =========================================================================

  _animate() {
    this.rafId = requestAnimationFrame(this._animate);
    if (!this.active) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.crt.update(dt, elapsed);
    this.crtTexture.needsUpdate = true;

    this.basic.update(dt, elapsed);
    this.basicTexture.needsUpdate = true;

    this._updateVfdAndDeckCanvases();

    const g = this.crt.glowColor;
    this.crtBounceLight.color.setRGB(g.r, g.g, g.b);
    this.crtBounceLight.intensity = this.crt.powered ? 1.6 + Math.sin(elapsed * 19) * 0.03 : 0.02;
    this.tvPowerLed.material.color.set(this.crt.powered ? '#4cff79' : '#d93838');

    const targetLamp = this.lampOn ? 2.45 : 0.0;
    this.lampSpot.intensity += (targetLamp - this.lampSpot.intensity) * Math.min(1, dt * 10);
    this.lampShadeMat.emissiveIntensity = this.lampOn ? 0.68 : 0.02;
    if (this.pullChainAnim > 0) {
      this.pullChainAnim = Math.max(0, this.pullChainAnim - dt * 5);
      this.pullChain.position.y = 0.38 - Math.sin(this.pullChainAnim * Math.PI) * 0.032;
    }

    this.pcGlowLight.color.set(this.basic.getPhosphorHex());

    this.rainUniforms.uTime.value = elapsed;
    const targetSashY = this.windowOpen ? 0.24 : 0.0;
    this.sashGroup.position.y += (targetSashY - this.sashGroup.position.y) * Math.min(1, dt * 6);

    // Hide whichever VHS Album cassette is currently slotted inside the VCR!
    const activeAlbumId = this.albumPlayer?.currentAlbum?.id || null;
    this.tapeMeshes.forEach(({ mesh }, id) => {
      mesh.visible = id !== activeAlbumId;
      const isHovered = this.hoveredObj === mesh;
      const targetSlide = isHovered ? 0.065 : 0.0;
      mesh.userData.hoverSlide += (targetSlide - mesh.userData.hoverSlide) * Math.min(1, dt * 12);
      mesh.position.z = mesh.userData.baseZ + mesh.userData.hoverSlide;
    });

    if (this.slotTapeAnim < 1) {
      this.slotTapeAnim = Math.min(1, this.slotTapeAnim + dt * 2.2);
    }
    this.slotTapeMesh.visible = !!activeAlbumId;
    if (activeAlbumId) {
      this.slotTapeMesh.position.z = 0.30 - this.slotTapeAnim * 0.14;
      this.vcrFlap.rotation.x = this.slotTapeAnim < 0.75 ? -0.95 : -0.18;
    } else {
      this.vcrFlap.rotation.x += (0 - this.vcrFlap.rotation.x) * Math.min(1, dt * 8);
    }

    this.steamParticles.forEach((wisp) => {
      const p = (elapsed * 0.38 + wisp.userData.phase) % 1;
      wisp.position.y = 0.94 + p * 0.22;
      wisp.position.x = -0.15 + Math.sin(elapsed * 1.6 + wisp.userData.phase) * 0.018;
      wisp.material.opacity = Math.sin(p * Math.PI) * 0.13;
    });

    this.smoothPointer.lerp(this.pointer, Math.min(1, dt * 4.5));
    const st = CAMERA_STATIONS[this.stationKey] || CAMERA_STATIONS.overview;

    // Portrait / narrow mobile screen adaptation: pull camera back along view ray so horizontal width fits!
    const aspect = this.camera.aspect || 1.6;
    const isNarrow = aspect < 1.15;
    const pullFactor = isNarrow
      ? Math.min(
          this.stationKey === 'overview' ? 1.55 : 1.72,
          (this.stationKey === 'overview' ? 1.05 : 1.16) / Math.max(0.46, aspect)
        )
      : 1.0;

    const viewOffset = st.pos.clone().sub(st.target).multiplyScalar(pullFactor);
    const adaptedBasePos = st.target.clone().add(viewOffset);

    const swayX =
      Math.sin(elapsed * 0.42) * 0.012 +
      (this.isTouchDevice
        ? 0
        : this.smoothPointer.x * (this.stationKey === 'overview' ? 0.12 : 0.022));
    const swayY =
      Math.cos(elapsed * 0.35) * 0.009 +
      (this.isTouchDevice
        ? 0
        : this.smoothPointer.y * (this.stationKey === 'overview' ? 0.07 : 0.018));

    const panX = this.stationKey === 'overview' ? this.touchLookOffset.x : 0;
    const panY = this.stationKey === 'overview' ? this.touchLookOffset.y : 0;

    const desiredPos = new THREE.Vector3(
      adaptedBasePos.x + swayX + panX * 0.55,
      adaptedBasePos.y + swayY + panY * 0.35,
      adaptedBasePos.z
    );
    const desiredTarget = new THREE.Vector3(
      st.target.x + panX,
      st.target.y + panY * 0.6,
      st.target.z
    );

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 4.6));
    this.currentLookAt.lerp(desiredTarget, Math.min(1, dt * 5.0));
    this.camera.lookAt(this.currentLookAt);

    const targetFov = isNarrow ? Math.min(54, st.fov * 1.12) : st.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4.5);
      this.camera.updateProjectionMatrix();
    }

    const camShiftX = this.camera.position.x;
    this.cityNear.position.x = -0.08 - camShiftX * 0.09;
    this.cityMid.position.x = -0.10 - camShiftX * 0.045;
    this.cityFar.position.x = -0.10 - camShiftX * 0.015;

    // Pointer Hover Raycast + UV forwarding to CRT TV screen!
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    const topHitEntry = hits.find((h) => h.object.visible) || null;
    const topHit = topHitEntry?.object || null;

    if (topHit === this.crtScreenMesh && topHitEntry?.uv) {
      this.crt.handleScreenHover(topHitEntry.uv.x, topHitEntry.uv.y);
    } else {
      this.crt.handleScreenHover(null, null);
    }

    if (topHit !== this.hoveredObj) {
      this.hoveredObj = topHit;
      this.renderer.domElement.style.cursor = topHit ? 'pointer' : 'grab';
    }
    if (!this.isTouchDevice && topHit) {
      const labelFn = topHit.userData.interactable?.label;
      this.onHoverChange?.(typeof labelFn === 'function' ? labelFn() : labelFn);
    } else {
      this.onHoverChange?.(null);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
