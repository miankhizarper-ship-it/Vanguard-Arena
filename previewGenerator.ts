import type {BundleDefinition, GunSkinDefinition, WeaponId} from './types';

const bundlePreviewCache = new Map<string, string>();
const skinPreviewCache = new Map<string, string>();

function rarityGradientColors(rarity: string): [string, string, string] {
  switch (rarity) {
    case 'Legendary':
      return ['#2b1704', '#78350f', '#f59e0b'];
    case 'Epic':
      return ['#1e1038', '#3b0764', '#a855f7'];
    case 'Rare':
      return ['#0c1c36', '#1e3a8a', '#38bdf8'];
    default:
      return ['#111827', '#1f2937', '#64748b'];
  }
}

function drawTacticalGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accent: string,
) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Corner brackets
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  const b = 12;
  ctx.beginPath();
  ctx.moveTo(8, 8 + b);
  ctx.lineTo(8, 8);
  ctx.lineTo(8 + b, 8);
  ctx.moveTo(w - 8 - b, 8);
  ctx.lineTo(w - 8, 8);
  ctx.lineTo(w - 8, 8 + b);
  ctx.moveTo(8, h - 8 - b);
  ctx.lineTo(8, h - 8);
  ctx.lineTo(8 + b, h - 8);
  ctx.moveTo(w - 8 - b, h - 8);
  ctx.lineTo(w - 8, h - 8);
  ctx.lineTo(w - 8, h - 8 - b);
  ctx.stroke();
  ctx.restore();
}

/** Generates a crisp custom 2D canvas preview card image for a character bundle. */
export function getBundlePreviewDataUrl(bundle: BundleDefinition): string {
  const cached = bundlePreviewCache.get(bundle.id);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const w = 280;
  const h = 180;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [bg0, bg1, glow] = rarityGradientColors(bundle.rarity);
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, bg0);
  bgGrad.addColorStop(1, bg1);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Radial studio spotlight behind operative
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.48, 8, w * 0.5, h * 0.48, 108);
  spot.addColorStop(0, `${bundle.visorEmissive}55`);
  spot.addColorStop(0.55, `${glow}22`);
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  drawTacticalGrid(ctx, w, h, glow);

  // Floor platform ring
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h - 18, 66, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = bundle.visorEmissive;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const cx = w * 0.5;

  // Back gear silhouette behind torso
  ctx.save();
  if (bundle.backGear === 'exo_vents') {
    ctx.fillStyle = bundle.accentColor;
    ctx.beginPath();
    ctx.moveTo(cx - 28, 76);
    ctx.lineTo(cx - 64, 52);
    ctx.lineTo(cx - 52, 86);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 28, 76);
    ctx.lineTo(cx + 64, 52);
    ctx.lineTo(cx + 52, 86);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = bundle.visorColor;
    ctx.fillRect(cx - 55, 62, 16, 4);
    ctx.fillRect(cx + 39, 62, 16, 4);
  } else if (bundle.backGear === 'blades') {
    ctx.strokeStyle = bundle.accentColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 42, 48);
    ctx.lineTo(cx + 34, 108);
    ctx.moveTo(cx + 42, 48);
    ctx.lineTo(cx - 34, 108);
    ctx.stroke();
  } else if (bundle.backGear === 'holo_core') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 88, 36, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = bundle.armorPlateColor;
    ctx.fillRect(cx - 34, 68, 68, 42);
  }
  ctx.restore();

  // Legs
  ctx.fillStyle = bundle.pantsColor;
  ctx.fillRect(cx - 24, 126, 20, 36);
  ctx.fillRect(cx + 4, 126, 20, 36);
  // Boots
  ctx.fillStyle = bundle.bootsColor;
  ctx.fillRect(cx - 25, 152, 22, 14);
  ctx.fillRect(cx + 3, 152, 22, 14);

  // Arms + Gauntlets
  ctx.fillStyle = bundle.torsoColor;
  ctx.fillRect(cx - 46, 72, 18, 46);
  ctx.fillRect(cx + 28, 72, 18, 46);
  ctx.fillStyle = bundle.accentColor;
  ctx.fillRect(cx - 47, 102, 20, 14);
  ctx.fillRect(cx + 27, 102, 20, 14);

  // Shoulder pads
  ctx.fillStyle = bundle.armorPlateColor;
  ctx.beginPath();
  ctx.roundRect(cx - 49, 66, 24, 18, 5);
  ctx.roundRect(cx + 25, 66, 24, 18, 5);
  ctx.fill();
  ctx.strokeStyle = bundle.accentColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Torso
  ctx.fillStyle = bundle.torsoColor;
  ctx.beginPath();
  ctx.roundRect(cx - 28, 68, 56, 62, 7);
  ctx.fill();

  // Chest ballistic plate
  ctx.fillStyle = bundle.armorPlateColor;
  ctx.beginPath();
  ctx.moveTo(cx - 22, 74);
  ctx.lineTo(cx + 22, 74);
  ctx.lineTo(cx + 18, 114);
  ctx.lineTo(cx, 122);
  ctx.lineTo(cx - 18, 114);
  ctx.closePath();
  ctx.fill();

  // Tactical belt + chest trim
  ctx.fillStyle = bundle.accentColor;
  ctx.fillRect(cx - 16, 86, 32, 4);
  ctx.fillRect(cx - 26, 122, 52, 6);

  // Hood / Helmet
  if (bundle.hasHood) {
    ctx.fillStyle = bundle.helmetColor;
    ctx.beginPath();
    ctx.moveTo(cx, 18);
    ctx.lineTo(cx + 28, 44);
    ctx.lineTo(cx + 24, 70);
    ctx.lineTo(cx - 24, 70);
    ctx.lineTo(cx - 28, 44);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = bundle.helmetColor;
  ctx.beginPath();
  ctx.arc(cx, 44, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = bundle.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glowing Visor / Snow Goggles
  ctx.save();
  ctx.shadowColor = bundle.visorEmissive;
  ctx.shadowBlur = 12;
  ctx.fillStyle = bundle.visorColor;
  if (bundle.hasGoggles) {
    ctx.beginPath();
    ctx.roundRect(cx - 17, 37, 15, 10, 4);
    ctx.roundRect(cx + 2, 37, 15, 10, 4);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 17, 38);
    ctx.lineTo(cx + 17, 38);
    ctx.lineTo(cx + 14, 49);
    ctx.lineTo(cx, 52);
    ctx.lineTo(cx - 14, 49);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Rarity pill top-left
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 76, 20, 4);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText(bundle.rarity.toUpperCase(), 19, 25);

  const dataUrl = canvas.toDataURL('image/png');
  bundlePreviewCache.set(bundle.id, dataUrl);
  return dataUrl;
}

/** Generates a crisp custom 2D canvas preview card image for a weapon skin. */
export function getSkinPreviewDataUrl(
  skin: GunSkinDefinition,
  weaponId: WeaponId = 'm4_vanguard',
): string {
  const cacheKey = `${skin.id}:${weaponId}`;
  const cached = skinPreviewCache.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const w = 280;
  const h = 156;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [bg0, bg1, glow] = rarityGradientColors(skin.rarity);
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, bg0);
  bgGrad.addColorStop(1, bg1);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const spot = ctx.createRadialGradient(w * 0.5, h * 0.55, 8, w * 0.5, h * 0.55, 118);
  spot.addColorStop(0, `${skin.accentColor}44`);
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  drawTacticalGrid(ctx, w, h, glow);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.56);
  ctx.rotate(-0.08);

  // Build gun silhouette path depending on weaponId
  const drawWeaponBody = () => {
    ctx.beginPath();
    if (weaponId === 'vector_x9') {
      // Compact SMG silhouette
      ctx.roundRect(-78, -14, 134, 24, 4);
      ctx.rect(52, -8, 28, 9); // suppressor barrel
      ctx.rect(-104, -10, 30, 14); // folding stock
      ctx.rect(12, 8, 16, 36); // angled mag
      ctx.rect(-36, 8, 14, 26); // grip
    } else if (weaponId === 'awm_apex') {
      // Long bolt-action sniper silhouette
      ctx.roundRect(-108, -10, 180, 18, 3);
      ctx.rect(70, -6, 52, 7); // long barrel
      ctx.rect(118, -9, 10, 13); // muzzle brake
      ctx.rect(-116, -12, 26, 26); // stock cheekpad
      ctx.rect(-4, 6, 24, 18); // sniper mag
      ctx.rect(-46, 6, 14, 24); // grip
    } else {
      // M4-Vanguard Assault Rifle silhouette
      ctx.roundRect(-92, -13, 158, 22, 4);
      ctx.rect(64, -7, 46, 8); // barrel + flash hider
      ctx.rect(-114, -14, 28, 26); // tactical stock
      ctx.rect(10, 7, 18, 34); // curved mag
      ctx.rect(-34, 7, 14, 26); // pistol grip
    }
  };

  // Shadow under weapon
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = skin.primaryColor;
  drawWeaponBody();
  ctx.fill();
  ctx.restore();

  // Clip to body and paint skin pattern!
  ctx.save();
  drawWeaponBody();
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(-110, -20, 110, 26);
  bodyGrad.addColorStop(0, skin.primaryColor);
  bodyGrad.addColorStop(0.55, skin.secondaryColor);
  bodyGrad.addColorStop(1, skin.primaryColor);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-130, -40, 270, 95);

  if (skin.pattern === 'gold_trim') {
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-100, -13, 180, 5);
    ctx.fillRect(-40, 2, 70, 4);
    for (let x = -70; x < 70; x += 22) {
      ctx.fillRect(x, -7, 8, 12);
    }
  } else if (skin.pattern === 'viper') {
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2;
    for (let x = -110; x < 120; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.lineTo(x + 18, 26);
      ctx.stroke();
    }
  } else if (skin.pattern === 'arctic_camo') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-85, -14, 34, 14);
    ctx.fillRect(6, -6, 36, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-40, -10, 28, 12);
    ctx.fillRect(46, -12, 26, 12);
  } else if (skin.pattern === 'neon_grid') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-100, -4);
    ctx.lineTo(-20, -4);
    ctx.lineTo(-8, 4);
    ctx.lineTo(95, 4);
    ctx.stroke();
    ctx.strokeStyle = '#e879f9';
    ctx.beginPath();
    ctx.moveTo(-80, 5);
    ctx.lineTo(18, 5);
    ctx.lineTo(30, -8);
    ctx.lineTo(100, -8);
    ctx.stroke();
  } else if (skin.pattern === 'dragon_flame') {
    const flameGrad = ctx.createLinearGradient(-90, 0, 100, 0);
    flameGrad.addColorStop(0, '#7f1d1d');
    flameGrad.addColorStop(0.45, '#ea580c');
    flameGrad.addColorStop(0.8, '#facc15');
    flameGrad.addColorStop(1, '#fffbeb');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-80, 12);
    ctx.quadraticCurveTo(-30, -18, 12, 2);
    ctx.quadraticCurveTo(55, -22, 110, 0);
    ctx.lineTo(110, 25);
    ctx.lineTo(-80, 25);
    ctx.closePath();
    ctx.fill();
  }

  // Top metallic highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(-110, -13, 220, 4);
  ctx.restore();

  // Weapon outline & scope optic
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 1.6;
  drawWeaponBody();
  ctx.stroke();

  // Top Scope Optic
  ctx.fillStyle = '#0f172a';
  if (weaponId === 'awm_apex') {
    ctx.fillRect(-38, -28, 72, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(30, -27, 4, 10);
  } else if (weaponId === 'vector_x9') {
    ctx.fillRect(-18, -24, 24, 10);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-4, -21, 5, 4);
  } else {
    ctx.fillRect(-26, -26, 44, 11);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(14, -24, 4, 7);
  }
  ctx.restore();

  // Rarity badge
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 76, 19, 4);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText(skin.rarity.toUpperCase(), 19, 23);

  const dataUrl = canvas.toDataURL('image/png');
  skinPreviewCache.set(cacheKey, dataUrl);
  return dataUrl;
}
