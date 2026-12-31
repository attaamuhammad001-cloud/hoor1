import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { playPrizeSelectSound, playZoomTickSound } from '../lib/luckyDrawSounds';

export type LuckyPrizeKey = 'gold' | 'laptop' | 'phone' | 'washer';

export interface LuckyPrizeInfo {
  key: LuckyPrizeKey;
  label: string;
  title: string;
  badge: string;
  valueText: string;
  summary: string;
  specs: string[];
  accentHex: string;
}

export const LUCKY_PRIZES: LuckyPrizeInfo[] = [
  {
    key: 'gold',
    label: 'Gold',
    title: '24K Gold Collection',
    badge: 'Grand Prize',
    valueText: '999.9 Pure Gold',
    summary:
      'Authentic hallmarked 24K fine gold bullion bars paired with a sculpted luxury ring display on emerald velvet.',
    specs: ['999.9 Fine 24K Stamp', 'Sealed Assay Grade', 'Luxury Velvet Display Box', 'Instant Winner Verification'],
    accentHex: '#F0B323',
  },
  {
    key: 'laptop',
    label: 'Laptop',
    title: 'Pro Ultra 16" Laptop',
    badge: 'Mega Tech',
    valueText: 'High-Spec Edition',
    summary:
      'Brushed aluminum unibody workstation with crisp retina-grade screen, backlit keyboard, and precision trackpad.',
    specs: ['16" Brilliant Display', 'CNC Aluminum Chassis', 'Backlit Precision Keyboard', 'All-Day Performance'],
    accentHex: '#38BDF8',
  },
  {
    key: 'phone',
    label: 'Mobile',
    title: 'Flagship 5G Smartphone',
    badge: 'Top Reward',
    valueText: 'Pro Max 5G',
    summary:
      'Titanium-framed flagship smartphone featuring an edge-to-edge OLED screen and triple-lens pro camera array.',
    specs: ['Triple Pro Camera System', 'Titanium Rounded Frame', 'Ultra-Smooth OLED Display', 'Dual SIM 5G Ready'],
    accentHex: '#25D366',
  },
  {
    key: 'washer',
    label: 'Washer',
    title: 'Smart Inverter Washer',
    badge: 'Home Prize',
    valueText: 'Front-Load Pro',
    summary:
      'Modern pearl-white smart inverter front-load washing machine with digital LED panel, chrome dial, and steel drum.',
    specs: ['Stainless Perforated Drum', 'Digital Cycle LED Display', 'Chrome Spin Control Dial', 'Low-Noise Inverter Motor'],
    accentHex: '#60A5FA',
  },
];

// Reusable math helpers outside render loops
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();

function makeRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 12, 28, 0.52)');
  grad.addColorStop(0.55, 'rgba(3, 12, 28, 0.22)');
  grad.addColorStop(1, 'rgba(3, 12, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoldBarStampTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, '#FDE073');
  g.addColorStop(0.5, '#E5A91D');
  g.addColorStop(1, '#F8D45C');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle brushed metal micro-lines
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 256; i += 3) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i + (Math.random() - 0.5) * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#9C6B06';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 208);

  ctx.fillStyle = '#734B02';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('HOOR-2027', 256, 86);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('FINE GOLD 999.9', 256, 144);
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('24K  ·  100 GRAMS', 256, 196);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeLaptopScreenTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 640);
  grad.addColorStop(0, '#041C47');
  grad.addColorStop(0.5, '#0B409C');
  grad.addColorStop(1, '#007A43');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 640);

  // Decorative glowing rings
  ctx.beginPath();
  ctx.arc(820, 160, 220, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240, 179, 35, 0.22)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(180, 520, 260, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(37, 211, 102, 0.20)';
  ctx.fill();

  // Glass card inside screen
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.strokeStyle = 'rgba(253,224,71,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(120, 120, 784, 380, 32);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HOOR-2027  GRAND LUCKY DRAW', 512, 220);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('PRO ULTRA 16"', 512, 320);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText('Swipe · Rotate · Zoom to Inspect in 3D', 512, 398);

  // Bottom dock strip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.roundRect(312, 558, 400, 52, 22);
  ctx.fill();
  const dots = ['#25D366', '#38BDF8', '#F0B323', '#FB7185', '#A78BFA', '#34D399'];
  dots.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(344 + i * 58, 569, 32, 30, 8);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeKeyboardTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 420;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1E242D';
  ctx.fillRect(0, 0, 1024, 420);

  const rows = [14, 14, 13, 12, 9];
  const rowY = [26, 102, 178, 254, 330];
  rows.forEach((count, r) => {
    const gap = 10;
    const totalW = 972;
    const y = rowY[r];
    if (r === 4) {
      const widths = [74, 74, 74, 356, 74, 74, 74, 68, 68];
      let x = 26;
      widths.forEach((w) => {
        ctx.fillStyle = '#11151B';
        ctx.strokeStyle = 'rgba(180,210,255,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w - gap, 62, 10);
        ctx.fill();
        ctx.stroke();
        x += w;
      });
    } else {
      const keyW = totalW / count;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = '#11151B';
        ctx.strokeStyle = 'rgba(180,210,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(26 + i * keyW, y, keyW - gap, 62, 9);
        ctx.fill();
        ctx.stroke();
      }
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makePhoneScreenTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1080;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 1080);
  grad.addColorStop(0, '#042F2E');
  grad.addColorStop(0.45, '#0B409C');
  grad.addColorStop(1, '#064E3B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 1080);

  ctx.fillStyle = 'rgba(240,179,35,0.25)';
  ctx.beginPath();
  ctx.arc(256, 470, 210, 0, Math.PI * 2);
  ctx.fill();

  // Dynamic Island pill
  ctx.fillStyle = '#05070A';
  ctx.beginPath();
  ctx.roundRect(178, 30, 156, 40, 20);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 124px system-ui, sans-serif';
  ctx.fillText('12:00', 256, 250);

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HOOR-2027 PRIZE', 256, 330);

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.strokeStyle = 'rgba(253,224,71,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(54, 430, 404, 210, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('5G PRO MAX', 256, 520);
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.fillText('Grand Lucky Draw Edition', 256, 580);

  // Bottom swipe bar
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.roundRect(166, 1028, 180, 10, 5);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeWasherPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 200;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 1024, 200);

  // Brand label left
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HOOR SMART INVERTER', 36, 78);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('AI ECO WASH · 12 KG', 36, 124);

  // Glowing digital LED display right
  ctx.fillStyle = '#020617';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(690, 32, 290, 136, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#34D399';
  ctx.font = 'bold 74px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('0:45', 835, 114);
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('1400 RPM  ·  40°C', 835, 150);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeDrumHolesTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#B8C4D0';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#475569';
  for (let y = 20; y < 256; y += 28) {
    for (let x = 16; x < 512; x += 28) {
      ctx.beginPath();
      ctx.arc(x + ((y / 28) % 2) * 14, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/** Build 24K Gold Collection composite model (velvet plinth, 3 stacked beveled gold bars, ring + faceted crown jewel) */
function buildGoldModel(maxAniso: number, isSoftwareGl: boolean): THREE.Group {
  const g = new THREE.Group();

  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x054a30,
    roughness: 0.92,
    metalness: 0.04,
  });
  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xffc83b,
    metalness: 0.96,
    roughness: 0.16,
    anisotropy: 0.8,
  });
  const stampTex = makeGoldBarStampTexture(maxAniso);
  const goldTopMat = new THREE.MeshPhysicalMaterial({
    map: stampTex,
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 0.6,
  });

  // Emerald velvet cushion base
  const cushion = new THREE.Mesh(
    new THREE.ExtrudeGeometry(createRoundedRectShape(2.5, 1.85, 0.22), {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 4,
    }),
    velvetMat,
  );
  cushion.rotation.x = -Math.PI / 2;
  cushion.position.y = 0.05;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  g.add(cushion);

  // Brass border frame around cushion
  const frameRing = new THREE.Mesh(
    new THREE.BoxGeometry(2.62, 0.09, 1.97),
    goldTrimMat,
  );
  frameRing.position.y = 0.045;
  frameRing.receiveShadow = true;
  g.add(frameRing);

  // Helper to create trapezoidal beveled bullion bar
  const makeBar = () => {
    const barGroup = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-0.56, -0.26);
    shape.lineTo(0.56, -0.26);
    shape.lineTo(0.56, 0.26);
    shape.lineTo(-0.56, 0.26);
    shape.closePath();

    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.19,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 3,
      }),
      goldTrimMat,
    );
    body.rotation.x = -Math.PI / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    barGroup.add(body);

    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.46), goldTopMat);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 0.252;
    barGroup.add(plate);
    return barGroup;
  };

  // Stacked pyramid of 3 bars
  const bar1 = makeBar();
  bar1.position.set(-0.62, 0.34, 0.16);
  g.add(bar1);

  const bar2 = makeBar();
  bar2.position.set(0.62, 0.34, 0.16);
  g.add(bar2);

  const bar3 = makeBar();
  bar3.position.set(0, 0.61, 0.12);
  bar3.rotation.y = 0.12;
  g.add(bar3);

  // Luxury upright gold ring with faceted diamond crown jewel
  const ringGroup = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.052, 20, 48), goldTrimMat);
  band.castShadow = true;
  ringGroup.add(band);

  const prongs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.12, 6), goldTrimMat);
  prongs.position.set(0, 0.28, 0);
  ringGroup.add(prongs);

  const diamondMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f8ff,
    metalness: 0.05,
    roughness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.92,
    transparent: true,
    opacity: isSoftwareGl ? 0.8 : 1,
    ior: 2.3,
    thickness: 0.8,
    clearcoat: 1,
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), diamondMat);
  gem.position.set(0, 0.36, 0);
  gem.scale.set(1, 0.85, 1);
  ringGroup.add(gem);

  ringGroup.position.set(0.02, 0.56, -0.58);
  ringGroup.rotation.y = 0.25;
  g.add(ringGroup);

  // Stack of shimmering gold coins on right front corner
  const coinGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.045, 32);
  for (let i = 0; i < 4; i++) {
    const coin = new THREE.Mesh(coinGeo, goldTrimMat);
    coin.position.set(-0.92 + (i % 2) * 0.04, 0.34 + i * 0.046, -0.45 + (i % 2) * 0.02);
    coin.castShadow = true;
    g.add(coin);
  }

  return g;
}

/** Build Pro Ultra 16" Laptop composite model */
function buildLaptopModel(maxAniso: number): THREE.Group {
  const g = new THREE.Group();

  const aluMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f7885,
    metalness: 0.88,
    roughness: 0.24,
    anisotropy: 0.7,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1d232b,
    metalness: 0.55,
    roughness: 0.42,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    metalness: 0.05,
    roughness: 0.92,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x090d14,
    metalness: 0.2,
    roughness: 0.25,
  });
  const keyTex = makeKeyboardTexture(maxAniso);
  const keyMat = new THREE.MeshStandardMaterial({
    map: keyTex,
    roughness: 0.58,
    metalness: 0.15,
  });
  const screenTex = makeLaptopScreenTexture(maxAniso);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.05,
  });

  // 4 rubber feet sitting flush at y=0
  const footGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.04, 20);
  [
    [-1.12, 0.02, -0.72],
    [1.12, 0.02, -0.72],
    [-1.12, 0.02, 0.72],
    [1.12, 0.02, 0.72],
  ].forEach(([x, y, z]) => {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(x, y, z);
    g.add(foot);
  });

  // Unibody aluminum base
  const baseShape = createRoundedRectShape(2.65, 1.82, 0.12);
  const base = new THREE.Mesh(
    new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
    }),
    aluMat,
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Recessed keyboard deck
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.92), keyMat);
  kb.rotation.x = -Math.PI / 2;
  kb.position.set(0, 0.163, -0.18);
  g.add(kb);

  // Trackpad glass rectangle
  const trackpad = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.012, 0.56),
    new THREE.MeshPhysicalMaterial({ color: 0x525b68, metalness: 0.45, roughness: 0.18, clearcoat: 0.8 }),
  );
  trackpad.position.set(0, 0.163, 0.56);
  g.add(trackpad);

  // Hinge barrel
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.92, 24), darkMetalMat);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 0.17, -0.87);
  hinge.castShadow = true;
  g.add(hinge);

  // Lid pivot group tilted open at ~108°
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.17, -0.87);
  lidPivot.rotation.x = -0.31;

  const lidShape = createRoundedRectShape(2.65, 1.72, 0.1);
  const lid = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lidShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 3,
    }),
    aluMat,
  );
  lid.position.set(0, 0.87, -0.055);
  lid.castShadow = true;
  lidPivot.add(lid);

  // Dark glass display bezel
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.63), bezelMat);
  bezel.position.set(0, 0.87, 0.016);
  lidPivot.add(bezel);

  // Glowing display screen
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.48), screenMat);
  screen.position.set(0, 0.88, 0.019);
  lidPivot.add(screen);

  // Webcam notch
  const camDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.01, 16),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0ea5e9, emissiveIntensity: 0.6 }),
  );
  camDot.rotation.x = Math.PI / 2;
  camDot.position.set(0, 1.66, 0.019);
  lidPivot.add(camDot);

  // Rear lid golden emblem badge
  const emblem = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xf0b323, metalness: 0.96, roughness: 0.18 }),
  );
  emblem.rotation.y = Math.PI;
  emblem.position.set(0, 0.88, -0.072);
  lidPivot.add(emblem);

  g.add(lidPivot);
  return g;
}

/** Build Flagship 5G Smartphone composite model */
function buildPhoneModel(maxAniso: number, isSoftwareGl: boolean): THREE.Group {
  const g = new THREE.Group();

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x454d58,
    metalness: 0.92,
    roughness: 0.22,
    anisotropy: 0.75,
  });
  const backGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d2842,
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.2, metalness: 0.3 });
  const screenTex = makePhoneScreenTexture(maxAniso);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.48,
    roughness: 0.08,
    metalness: 0.05,
  });
  const goldRingMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5c542,
    metalness: 0.95,
    roughness: 0.18,
  });
  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1628,
    metalness: 0.25,
    roughness: 0.04,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.35,
    ior: 1.75,
  });

  // Phone upright stand cradle so bottom-center stays grounded
  const standBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.7, 0.08, 36),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.38 }),
  );
  standBase.position.y = 0.04;
  standBase.receiveShadow = true;
  g.add(standBase);

  const standLip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.18), goldRingMat);
  standLip.position.set(0, 0.1, 0.16);
  g.add(standLip);

  // Tilt phone slightly back on stand
  const phone = new THREE.Group();
  phone.position.set(0, 1.24, 0.02);
  phone.rotation.x = -0.14;

  const bodyShape = createRoundedRectShape(1.06, 2.22, 0.18);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 4,
    }),
    titaniumMat,
  );
  body.position.z = -0.07;
  body.castShadow = true;
  body.receiveShadow = true;
  phone.add(body);

  // Front bezel + OLED screen
  const frontBezel = new THREE.Mesh(
    new THREE.ShapeGeometry(createRoundedRectShape(1.01, 2.16, 0.15)),
    bezelMat,
  );
  frontBezel.position.z = 0.094;
  phone.add(frontBezel);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.04), screenMat);
  screen.position.z = 0.097;
  phone.add(screen);

  // Rear glass panel
  const backPanel = new THREE.Mesh(
    new THREE.ShapeGeometry(createRoundedRectShape(1.0, 2.16, 0.15)),
    backGlassMat,
  );
  backPanel.rotation.y = Math.PI;
  backPanel.position.z = -0.094;
  phone.add(backPanel);

  // Rear camera bump island
  const camIsland = new THREE.Mesh(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.46, 0.46, 0.08), {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    }),
    new THREE.MeshPhysicalMaterial({ color: 0x0a1e33, metalness: 0.6, roughness: 0.18, clearcoat: 0.8 }),
  );
  camIsland.position.set(0.21, 0.72, -0.145);
  phone.add(camIsland);

  // Triple camera lenses with gold rings
  const lensOffsets = [
    [0.11, 0.83],
    [0.11, 0.61],
    [0.31, 0.72],
  ];
  lensOffsets.forEach(([lx, ly]) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.036, 28), goldRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(lx, ly, -0.16);
    phone.add(ring);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 24), lensGlassMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(lx, ly, -0.163);
    phone.add(glass);
  });

  // Flash LED
  const flash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.6 }),
  );
  flash.rotation.x = Math.PI / 2;
  flash.position.set(0.31, 0.86, -0.16);
  phone.add(flash);

  // Side volume & power buttons
  const volUp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.045), titaniumMat);
  volUp.position.set(-0.555, 0.45, 0);
  phone.add(volUp);
  const volDown = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.045), titaniumMat);
  volDown.position.set(-0.555, 0.22, 0);
  phone.add(volDown);
  const power = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.045), titaniumMat);
  power.position.set(0.555, 0.36, 0);
  phone.add(power);

  g.add(phone);
  return g;
}

/** Build Smart Inverter Front-Load Washing Machine composite model with animated stainless drum */
function buildWasherModel(maxAniso: number, isSoftwareGl: boolean): { group: THREE.Group; drum: THREE.Object3D } {
  const g = new THREE.Group();

  const enamelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    metalness: 0.12,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.45,
    roughness: 0.28,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe4ee,
    metalness: 0.96,
    roughness: 0.14,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.92, metalness: 0.04 });

  // 4 rubber leveling feet flush at y=0
  const footGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.08, 18);
  [
    [-0.64, 0.04, -0.56],
    [0.64, 0.04, -0.56],
    [-0.64, 0.04, 0.56],
    [0.64, 0.04, 0.56],
  ].forEach(([x, y, z]) => {
    const f = new THREE.Mesh(footGeo, rubberMat);
    f.position.set(x, y, z);
    g.add(f);
  });

  // Main enameled cabinet
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.62, 2.08, 1.48), enamelMat);
  cabinet.position.set(0, 1.12, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  // Subtle top lip bevel cap
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.07, 1.52), enamelMat);
  topCap.position.set(0, 2.18, 0);
  topCap.castShadow = true;
  g.add(topCap);

  // Front dark control fascia with LED display texture
  const panelTex = makeWasherPanelTexture(maxAniso);
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.32, 0.06),
    new THREE.MeshStandardMaterial({ map: panelTex, emissiveMap: panelTex, emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.2 }),
  );
  fascia.position.set(0, 1.93, 0.74);
  g.add(fascia);

  // Sliding detergent drawer handle left
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.04), enamelMat);
  drawer.position.set(-0.52, 1.93, 0.765);
  g.add(drawer);

  // Chrome rotary cycle knob
  const dialRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.06, 32), chromeMat);
  dialRing.rotation.x = Math.PI / 2;
  dialRing.position.set(0, 1.93, 0.77);
  g.add(dialRing);
  const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.066, 28), darkTrimMat);
  dialFace.rotation.x = Math.PI / 2;
  dialFace.position.set(0, 1.93, 0.775);
  g.add(dialFace);

  // Outer recessed dark door ring
  const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.085, 24, 56), darkTrimMat);
  outerBezel.position.set(0, 1.02, 0.75);
  outerBezel.castShadow = true;
  g.add(outerBezel);

  // Chrome outer ring accent
  const chromeBezel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 18, 56), chromeMat);
  chromeBezel.position.set(0, 1.02, 0.81);
  g.add(chromeBezel);

  // Inner spinning stainless steel wash drum
  const drumGroup = new THREE.Group();
  drumGroup.position.set(0, 1.02, 0.56);
  const drumTex = makeDrumHolesTexture(maxAniso);
  const drumShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.47, 0.47, 0.42, 36, 1, true),
    new THREE.MeshStandardMaterial({
      map: drumTex,
      side: THREE.BackSide,
      metalness: 0.85,
      roughness: 0.28,
    }),
  );
  drumShell.rotation.x = Math.PI / 2;
  drumGroup.add(drumShell);

  const drumBack = new THREE.Mesh(
    new THREE.CircleGeometry(0.47, 32),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.25 }),
  );
  drumBack.position.z = -0.18;
  drumGroup.add(drumBack);

  // 3 internal agitator baffles inside drum
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.34), chromeMat);
    paddle.position.set(Math.cos(angle) * 0.36, Math.sin(angle) * 0.36, 0);
    paddle.rotation.z = angle;
    drumGroup.add(paddle);
  }
  g.add(drumGroup);

  // Door handle accent on right edge
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.08), chromeMat);
  handle.position.set(0.55, 1.02, 0.8);
  g.add(handle);

  // Front tinted optical porthole glass (depthWrite: false so drum shows cleanly)
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.38),
    new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.42,
      transmission: isSoftwareGl ? 0 : 0.55,
      depthWrite: false,
      clearcoat: 1.0,
    }),
  );
  glass.rotation.x = Math.PI / 2;
  glass.position.set(0, 1.02, 0.52);
  glass.renderOrder = 4;
  g.add(glass);

  // Bottom service hatch
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.025), enamelMat);
  hatch.position.set(0.48, 0.3, 0.74);
  g.add(hatch);

  return { group: g, drum: drumGroup };
}

export function LuckyDraw3DStage({
  activePrize,
  onSelectPrize,
}: {
  activePrize: LuckyPrizeKey;
  onSelectPrize: (prize: LuckyPrizeKey) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activePrizeRef = useRef<LuckyPrizeKey>(activePrize);
  const autoRotateRef = useRef<boolean>(true);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const transitionActiveRef = useRef<boolean>(false);

  const [autoRotate, setAutoRotate] = useState(true);
  const [hudExpanded, setHudExpanded] = useState(true);

  const info = LUCKY_PRIZES.find((p) => p.key === activePrize) || LUCKY_PRIZES[0];

  useEffect(() => {
    activePrizeRef.current = activePrize;
    // Smoothly glide camera back to hero framing on model switch
    _targetPos.set(3.2, 2.25, 4.6);
    _targetLook.set(0, 1.05, 0);
    transitionActiveRef.current = true;
  }, [activePrize]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x061b3f);
    scene.fog = new THREE.FogExp2(0x061b3f, 0.055);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(3.2, 2.25, 4.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio environment reflection via RoomEnvironment (crucial for gold, titanium & chrome)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Balanced 3-point warm/cool studio rig
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x102a1d, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.3);
    keyLight.position.set(4.5, 7, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 1.1);
    rimLight.position.set(-4.5, 3.5, -4);
    scene.add(rimLight);

    const fillGold = new THREE.PointLight(0xf0b323, 0.95, 12, 2);
    fillGold.position.set(-2.4, 2.6, 3.2);
    scene.add(fillGold);

    // Luxury circular turntable pedestal
    const stageGroup = new THREE.Group();
    const plinthBody = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.48, 0.34, 64),
      new THREE.MeshStandardMaterial({ color: 0x0b254f, metalness: 0.55, roughness: 0.35 }),
    );
    plinthBody.position.y = -0.17;
    plinthBody.receiveShadow = true;
    stageGroup.add(plinthBody);

    const plinthTopRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.24, 0.045, 20, 72),
      new THREE.MeshPhysicalMaterial({ color: 0xf5c542, metalness: 0.96, roughness: 0.16 }),
    );
    plinthTopRing.rotation.x = Math.PI / 2;
    plinthTopRing.position.y = 0.0;
    stageGroup.add(plinthTopRing);

    const plinthFloor = new THREE.Mesh(
      new THREE.CircleGeometry(2.23, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0f3266,
        metalness: 0.3,
        roughness: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    plinthFloor.rotation.x = -Math.PI / 2;
    plinthFloor.position.y = 0.004;
    plinthFloor.receiveShadow = true;
    stageGroup.add(plinthFloor);

    // Contact shadow grounding plane
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 3.6),
      new THREE.MeshBasicMaterial({
        map: makeRadialShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.012;
    stageGroup.add(contactShadow);

    // Reflective studio ground beyond pedestal
    const studioGround = new THREE.Mesh(
      new THREE.CircleGeometry(26, 48),
      new THREE.MeshStandardMaterial({ color: 0x051531, metalness: 0.25, roughness: 0.75 }),
    );
    studioGround.rotation.x = -Math.PI / 2;
    studioGround.position.y = -0.35;
    stageGroup.add(studioGround);
    scene.add(stageGroup);

    // Instanced ambient shimmering gold sparkles floating gently around the prize
    const sparkleCount = 42;
    const sparkleGeo = new THREE.OctahedronGeometry(0.032, 0);
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      metalness: 0.9,
      roughness: 0.15,
    });
    const sparkles = new THREE.InstancedMesh(sparkleGeo, sparkleMat, sparkleCount);
    const sparkleSeeds = Array.from({ length: sparkleCount }, (_, i) => ({
      angle: (i / sparkleCount) * Math.PI * 2 + Math.random() * 0.4,
      radius: 1.85 + Math.random() * 1.45,
      yBase: 0.4 + Math.random() * 2.5,
      speed: 0.2 + Math.random() * 0.45,
      scale: 0.65 + Math.random() * 0.85,
    }));
    sparkleSeeds.forEach((sd, i) => {
      _dummyObj.position.set(Math.cos(sd.angle) * sd.radius, sd.yBase, Math.sin(sd.angle) * sd.radius);
      _dummyObj.scale.setScalar(sd.scale);
      _dummyObj.updateMatrix();
      sparkles.setMatrixAt(i, _dummyObj.matrix);
    });
    sparkles.computeBoundingSphere();
    scene.add(sparkles);

    // Build all 4 composite prize models once
    const goldGroup = buildGoldModel(maxAniso, isSoftwareGl);
    const laptopGroup = buildLaptopModel(maxAniso);
    const phoneGroup = buildPhoneModel(maxAniso, isSoftwareGl);
    const { group: washerGroup, drum: washerDrum } = buildWasherModel(maxAniso, isSoftwareGl);

    const prizeModels: Record<LuckyPrizeKey, THREE.Group> = {
      gold: goldGroup,
      laptop: laptopGroup,
      phone: phoneGroup,
      washer: washerGroup,
    };

    Object.entries(prizeModels).forEach(([k, grp]) => {
      grp.visible = k === activePrizeRef.current;
      scene.add(grp);
    });

    // Interactive OrbitControls (drag/swipe left-right-up-down, pinch/wheel zoom in & out!)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.05, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.minDistance = 2.05;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.4;
    controls.addEventListener('start', () => {
      transitionActiveRef.current = false;
    });
    controlsRef.current = controls;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += delta;

      const cur = activePrizeRef.current;
      (Object.keys(prizeModels) as LuckyPrizeKey[]).forEach((k) => {
        const grp = prizeModels[k];
        grp.visible = k === cur;
        if (k === cur) {
          // Subtle floating breathe only when gold or phone (washer & laptop stay flush grounded)
          const targetY = k === 'gold' || k === 'phone' ? Math.sin(elapsed * 2.0) * 0.03 + 0.03 : 0.015;
          grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 6, delta);
        }
      });

      // Gently spin the washing machine's internal stainless steel drum!
      if (cur === 'washer') {
        washerDrum.rotation.z -= delta * 1.35;
      }

      // Gently orbit floating gold sparkles
      for (let i = 0; i < sparkleCount; i++) {
        const sd = sparkleSeeds[i];
        const a = sd.angle + elapsed * sd.speed * 0.35;
        const yy = sd.yBase + Math.sin(elapsed * sd.speed * 2 + i) * 0.14;
        _dummyObj.position.set(Math.cos(a) * sd.radius, yy, Math.sin(a) * sd.radius);
        _dummyObj.rotation.y = elapsed * sd.speed;
        _dummyObj.scale.setScalar(sd.scale);
        _dummyObj.updateMatrix();
        sparkles.setMatrixAt(i, _dummyObj.matrix);
      }
      sparkles.instanceMatrix.needsUpdate = true;

      if (transitionActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 6, delta);
        if (camera.position.distanceTo(_targetPos) < 0.04) {
          transitionActiveRef.current = false;
        }
      }

      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    playZoomTickSound();
    transitionActiveRef.current = false;
    const dir = cam.position.clone().sub(ctrl.target);
    const nextDist = Math.max(ctrl.minDistance, Math.min(ctrl.maxDistance, dir.length() * factor));
    dir.normalize().multiplyScalar(nextDist);
    _targetPos.copy(ctrl.target).add(dir);
    _targetLook.copy(ctrl.target);
    transitionActiveRef.current = true;
  };

  const resetCamera = () => {
    playZoomTickSound();
    _targetPos.set(3.2, 2.25, 4.6);
    _targetLook.set(0, 1.05, 0);
    transitionActiveRef.current = true;
  };

  return (
    <div className="relative overflow-hidden rounded-[2rem] border-2 border-amber-300/65 bg-[#061B3F] shadow-[0_24px_60px_-20px_rgba(6,27,63,0.75)]">
      {/* Minimal Top-Left Spec Badge (unobstructed center viewport) */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 max-w-[70%] rounded-2xl border border-white/20 bg-[#061B3F]/85 px-3.5 py-2 text-white shadow-lg">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
          {info.badge} · 3D Studio
        </p>
        <h3 className="truncate text-sm font-extrabold sm:text-base">{info.title}</h3>
      </div>

      {/* Top-Right Subtle Gesture Hint */}
      <div className="pointer-events-none absolute right-3.5 top-3.5 z-10 hidden rounded-full border border-white/15 bg-[#061B3F]/80 px-3 py-1.5 text-[11px] font-semibold text-sky-100 sm:block">
        Drag to rotate · Pinch / scroll to zoom
      </div>

      {/* Dedicated Isolated WebGL Mount Container (Zero backdrop-filter over canvas!) */}
      <div
        ref={mountRef}
        className="h-[340px] w-full cursor-grab touch-none active:cursor-grabbing sm:h-[430px]"
        aria-label={`Interactive 3D view of ${info.title}`}
      />

      {/* Unified Collapsible Bottom Control Dock (Zero side-flank occlusion) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex flex-col items-center px-2.5">
        <button
          type="button"
          data-no-morph="true"
          onClick={() => {
            playZoomTickSound();
            setHudExpanded((v) => !v);
          }}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0B254F]/92 px-3 py-1 text-[10.5px] font-extrabold text-amber-200 shadow-md transition hover:bg-[#0B409C]"
        >
          {hudExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{hudExpanded ? 'Hide 3D Controls' : 'Show 3D Controls'}</span>
        </button>

        {hudExpanded && (
          <div className="pointer-events-auto flex w-full max-w-[660px] flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-white/20 bg-[#082047]/92 p-1.5 shadow-2xl">
            {/* Prize Switcher */}
            <div className="flex flex-1 items-center gap-1 overflow-x-auto">
              {LUCKY_PRIZES.map((p) => {
                const active = p.key === activePrize;
                return (
                  <button
                    key={p.key}
                    type="button"
                    data-no-morph="true"
                    onClick={() => {
                      playPrizeSelectSound();
                      onSelectPrize(p.key);
                    }}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-xl px-3 text-xs font-extrabold transition ${
                      active
                        ? 'bg-gradient-to-r from-[#FFE374] to-[#F0B323] text-[#0A1F44] shadow-sm'
                        : 'bg-white/10 text-sky-100 hover:bg-white/20'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Camera Zoom & Orbit Controls */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => zoomBy(0.8)}
                aria-label="Zoom in"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/24"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-no-morph="true"
                onClick={() => zoomBy(1.25)}
                aria-label="Zoom out"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/24"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-no-morph="true"
                onClick={resetCamera}
                aria-label="Reset 3D view"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/24"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playZoomTickSound();
                  setAutoRotate((v) => !v);
                }}
                aria-label={autoRotate ? 'Pause auto rotate' : 'Resume auto rotate'}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/85 text-white transition hover:bg-emerald-500"
              >
                {autoRotate ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
