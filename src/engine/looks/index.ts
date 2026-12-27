// Look presets: sky + fog + light rig + post chain. One look per shot. Values are tuned by the comparison loop.
import * as THREE from "three";
import { Registry } from "../core/registry";
import type { PostParams } from "../post/pipeline";
import { buildSky, type SkyParams } from "./sky";

export type LookPreset = {
  sky: SkyParams;
  fog: { color: string; density: number };
  lights: {
    hemi: { sky: string; ground: string; intensity: number };
    /** direction the key light comes FROM */
    key: { color: string; intensity: number; from: [number, number, number]; shadow?: boolean };
  };
  post: PostParams;
  /** real point lights at the set's fire bowls: a pool of light on the ground with a falloff ring */
  pools?: { color?: string; intensity: number; distance: number; y?: number };
};
export const looks = new Registry<LookPreset>("look");

/** DAY_COOL as calibrated on reference frame f00490 (overcast-cool variant: soft key, strong sky fill). */
looks.add("DAY_COOL", {
  sky: { top: "#cfdef7", horizon: "#c2d2ec", gradientHeight: 0.35, haze: "#c2d2ec", hazeHeight: 0.02, cloudLight: "#ffffff", cloudDark: "#c0c8d8", cloudCover: 0, cloudScale: 1, cloudSeed: 0 },
  fog: { color: "#c0cae4", density: 0.0045 },
  lights: { hemi: { sky: "#f1eef6", ground: "#9a959e", intensity: 1.42 }, key: { color: "#ffffff", intensity: 0.86, from: [-0.3, 1, 0.8], shadow: true } },
  post: { toneMapping: "none", exposure: 1, bloom: { strength: 0.25, radius: 0.6, threshold: 0.9 }, grade: { saturation: 1, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], gamma: 1, vignette: 0 } },
});

/** NIGHT_EMBER as calibrated on reference frame f01779 (62.5 composite): warm key from the camera side, maroon sky, no tone curve. */
looks.add("NIGHT_EMBER", {"sky": {"top": "#241312", "horizon": "#6a372c", "gradientHeight": 0.5, "haze": "#70392c", "hazeHeight": 0.03, "cloudLight": "#6a372c", "cloudDark": "#2a1614", "cloudCover": 0.2, "cloudScale": 1, "cloudSeed": 3}, "fog": {"color": "#5a2a1e", "density": 0.004}, "lights": {"hemi": {"sky": "#8a5a50", "ground": "#2a1410", "intensity": 1.1}, "key": {"color": "#ffc49a", "intensity": 3.3, "from": [-0.35, 0.6, 0.8], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.6, "radius": 0.85, "threshold": 0.9}, "ao": {"radius": 1.5, "intensity": 1}, "grade": {"saturation": 1.05, "contrast": 1.0, "lift": [0, 0, 0], "gain": [1.05, 0.97, 0.9], "gamma": 1, "vignette": 0}}});

/** DAY_SUN: hard-sun daylight as calibrated on the aerial reference frame f00050 (strong key, very thin haze). */
looks.add("DAY_SUN", {"sky": {"top": "#9a9db4", "horizon": "#a7afc9", "gradientHeight": 0.25, "haze": "#d5dff1", "hazeHeight": 0.035, "cloudLight": "#c4c8d6", "cloudDark": "#8c8fa6", "cloudCover": 0.55, "cloudScale": 1.2, "cloudSeed": 3}, "fog": {"color": "#c5cee0", "density": 8e-05}, "lights": {"hemi": {"sky": "#dfe6ff", "ground": "#9a948c", "intensity": 0.9}, "key": {"color": "#fff4e6", "intensity": 3, "from": [-0.8, 0.75, 0.35], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.15, "radius": 0.6, "threshold": 0.95}, "grade": {"saturation": 1, "contrast": 1, "lift": [0, 0, 0], "gain": [1, 1, 1], "gamma": 1, "vignette": 0}}});

/** Starting values taken from the measured look data (reconstruction/data/lighting/looks.json). NOT yet calibrated
 *  against a reference frame: the two looks that were calibrated both needed large corrections from such values. */
looks.add("RAIN_OVERCAST", {"sky": {"top": "#868fa0", "horizon": "#9aa1b3", "gradientHeight": 0.5, "haze": "#9aa1b3", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#9aa1b3", "cloudCover": 0.0, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#8a93a4", "density": 0.02}, "lights": {"hemi": {"sky": "#aab4c6", "ground": "#70757f", "intensity": 1.6}, "key": {"color": "#dfe6f2", "intensity": 0.6, "from": [0.2, 1, 0.5], "shadow": false}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.1, "radius": 0.5, "threshold": 1.0}, "ao": {"radius": 1.0, "intensity": 0.8}, "grade": {"saturation": 0.85, "contrast": 0.8, "lift": [0, 0, 0], "gain": [1, 1, 1], "gamma": 1, "vignette": 0}}});
looks.add("FIRE_WARM", {"sky": {"top": "#e8a590", "horizon": "#f2c8a8", "gradientHeight": 0.5, "haze": "#f2c8a8", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#f2c8a8", "cloudCover": 0.2, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#c98a78", "density": 0.004}, "lights": {"hemi": {"sky": "#e8a590", "ground": "#5a2a26", "intensity": 0.55}, "key": {"color": "#ffd9b8", "intensity": 1.7, "from": [0.4, 0.77, 0.5], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.45, "radius": 0.7, "threshold": 0.9}, "ao": {"radius": 1.5, "intensity": 1}, "grade": {"saturation": 1.15, "contrast": 1.0, "lift": [0, 0, 0], "gain": [1.12, 1.0, 0.88], "gamma": 1, "vignette": 0}}});
looks.add("PEACH_HIGHKEY", {"sky": {"top": "#f4c2a2", "horizon": "#fdeedd", "gradientHeight": 0.5, "haze": "#fdeedd", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#fbe2c5", "cloudCover": 0.15, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#f8dcc8", "density": 0.003}, "lights": {"hemi": {"sky": "#fff2e6", "ground": "#b89a8c", "intensity": 2.2}, "key": {"color": "#ffe2c4", "intensity": 3.0, "from": [-0.6, 0.5, 0.5], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.4, "radius": 0.9, "threshold": 0.92}, "ao": {"radius": 1.5, "intensity": 1}, "grade": {"saturation": 0.92, "contrast": 1.0, "lift": [0, 0, 0], "gain": [1.04, 1.0, 0.95], "gamma": 1, "vignette": 0}}});
looks.add("DUSK_MAGENTA", {"sky": {"top": "#b784a3", "horizon": "#cd91aa", "gradientHeight": 0.5, "haze": "#cd91aa", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#cd91aa", "cloudCover": 0.15, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#b88aa2", "density": 0.003}, "lights": {"hemi": {"sky": "#b98aa8", "ground": "#3a1c22", "intensity": 0.8}, "key": {"color": "#ffb49a", "intensity": 1.2, "from": [0.6, 0.21, 0.6], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.3, "radius": 0.6, "threshold": 1.0}, "ao": {"radius": 1.5, "intensity": 1}, "grade": {"saturation": 1.1, "contrast": 1.0, "lift": [0, 0, 0], "gain": [1.0, 0.95, 0.98], "gamma": 1, "vignette": 0}}});
looks.add("INTERIOR_NEUTRAL", {"sky": {"top": "#cfd9e6", "horizon": "#e6ecf2", "gradientHeight": 0.5, "haze": "#e6ecf2", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#e6ecf2", "cloudCover": 0.0, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#d8d0c8", "density": 0.0005}, "lights": {"hemi": {"sky": "#cfc6bc", "ground": "#6b5a4c", "intensity": 0.9}, "key": {"color": "#fff0dc", "intensity": 2.5, "from": [-0.8, 0.64, 0.25], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1, "bloom": {"strength": 0.25, "radius": 0.6, "threshold": 1.0}, "ao": {"radius": 1.2, "intensity": 1.2}, "grade": {"saturation": 1.0, "contrast": 1.0, "lift": [0, 0, 0], "gain": [1.05, 1.0, 0.92], "gamma": 1, "vignette": 0}}});
/** DUSK_MAGENTA_CINE: same calibrated light rig as DUSK_MAGENTA, graded for more depth and colour separation:
 *  stronger flame bloom, deeper haze, film-style lift/gain grade, subtle vignette. Used by projects/example-ar. */
looks.add("DUSK_MAGENTA_CINE", {"sky": {"top": "#b784a3", "horizon": "#cd91aa", "gradientHeight": 0.5, "haze": "#cd91aa", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#cd91aa", "cloudCover": 0.15, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#b88aa2", "density": 0.0058}, "lights": {"hemi": {"sky": "#b98aa8", "ground": "#3a1c22", "intensity": 0.8}, "key": {"color": "#ffb49a", "intensity": 1.2, "from": [0.6, 0.21, 0.6], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.04, "bloom": {"strength": 0.55, "radius": 0.78, "threshold": 0.82}, "ao": {"radius": 1.8, "intensity": 1.15}, "grade": {"saturation": 1.14, "contrast": 1.07, "lift": [0.012, 0.006, 0.014], "gain": [1.06, 1.0, 0.94], "gamma": 1.0, "vignette": 0.22}}});

/** INTERIOR_NEUTRAL_CINE: INTERIOR_NEUTRAL light rig with the same grade family, so a cut between exterior and
 *  interior shots keeps one look. Warmer highlights, a touch more haze for room depth, gentle vignette. */
looks.add("INTERIOR_NEUTRAL_CINE", {"sky": {"top": "#cfd9e6", "horizon": "#e6ecf2", "gradientHeight": 0.5, "haze": "#e6ecf2", "hazeHeight": 0.03, "cloudLight": "#ffffff", "cloudDark": "#e6ecf2", "cloudCover": 0.0, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#d8d0c8", "density": 0.0022}, "lights": {"hemi": {"sky": "#cfc6bc", "ground": "#6b5a4c", "intensity": 0.9}, "key": {"color": "#fff0dc", "intensity": 2.5, "from": [-0.8, 0.64, 0.25], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.03, "bloom": {"strength": 0.34, "radius": 0.72, "threshold": 0.9}, "ao": {"radius": 1.5, "intensity": 1.3}, "grade": {"saturation": 1.1, "contrast": 1.05, "lift": [0.01, 0.008, 0.006], "gain": [1.05, 1.01, 0.95], "gamma": 1.0, "vignette": 0.18}}});
/** DAY_HIGHKEY: bright, saturated daylight matching the reference shorts: blue sky with white clouds, high ambient
 *  fill, soft key, almost no haze, no vignette. Flat and cheerful rather than cinematic. */
looks.add("DAY_HIGHKEY", {"sky": {"top": "#5cb8f2", "horizon": "#bfe6fb", "gradientHeight": 0.45, "haze": "#d8f0ff", "hazeHeight": 0.02, "cloudLight": "#ffffff", "cloudDark": "#e8f4ff", "cloudCover": 0.45, "cloudScale": 1.3, "cloudSeed": 4}, "fog": {"color": "#cfe8f7", "density": 0.0009}, "lights": {"hemi": {"sky": "#ffffff", "ground": "#c8d2dc", "intensity": 2.7}, "key": {"color": "#fffdf5", "intensity": 2.0, "from": [-0.5, 1, 0.55], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.12, "bloom": {"strength": 0.16, "radius": 0.6, "threshold": 0.95}, "ao": {"radius": 1.2, "intensity": 0.85}, "grade": {"saturation": 1.22, "contrast": 1.0, "lift": [0.015, 0.015, 0.012], "gain": [1.02, 1.02, 1.0], "gamma": 1.0, "vignette": 0}}});

/** INTERIOR_HIGHKEY: the same flat, bright treatment indoors: strong even fill, gentle contact shadows, no haze,
 *  no vignette, saturated flat colour. */
looks.add("INTERIOR_HIGHKEY", {"sky": {"top": "#ffffff", "horizon": "#f4f7fb", "gradientHeight": 0.5, "haze": "#ffffff", "hazeHeight": 0.02, "cloudLight": "#ffffff", "cloudDark": "#f4f7fb", "cloudCover": 0.0, "cloudScale": 1, "cloudSeed": 2}, "fog": {"color": "#f0f2f5", "density": 0.0004}, "lights": {"hemi": {"sky": "#ffffff", "ground": "#cfd6dd", "intensity": 2.6}, "key": {"color": "#fffdf6", "intensity": 1.9, "from": [-0.7, 0.9, 0.4], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.1, "bloom": {"strength": 0.12, "radius": 0.55, "threshold": 1.0}, "ao": {"radius": 1.1, "intensity": 0.8}, "grade": {"saturation": 1.2, "contrast": 1.0, "lift": [0.018, 0.018, 0.015], "gain": [1.02, 1.02, 1.0], "gamma": 1.0, "vignette": 0}}});



/** NIGHT_HIGHKEY: the same flat, bright, saturated treatment as the reference, kept at night so the story's
 *  lanterns still read as night: deep blue sky, cool even fill, warm lamp glow, no haze, no vignette. */
looks.add("NIGHT_HIGHKEY", {"sky": {"top": "#1b4a86", "horizon": "#5a92cc", "gradientHeight": 0.5, "haze": "#6fa3d8", "hazeHeight": 0.03, "cloudLight": "#7aa6d6", "cloudDark": "#2e558a", "cloudCover": 0.3, "cloudScale": 1.2, "cloudSeed": 4}, "fog": {"color": "#4a7cb4", "density": 0.0011}, "lights": {"hemi": {"sky": "#a8c8ec", "ground": "#7a6a58", "intensity": 2.4}, "key": {"color": "#ffe8c8", "intensity": 1.5, "from": [-0.45, 0.85, 0.5], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.16, "bloom": {"strength": 0.32, "radius": 0.7, "threshold": 0.9}, "ao": {"radius": 1.2, "intensity": 0.9}, "grade": {"saturation": 1.26, "contrast": 1.02, "lift": [0.02, 0.03, 0.06], "gain": [1.0, 1.0, 1.04], "gamma": 1.0, "vignette": 0}}});

/** NIGHT_STARS: the night look of the second reference. Deep navy sky with a star field and a moon, cool blue
 *  ambient so shadows read blue, warm point lights in the fire bowls pooling on the cobbles, saturation kept,
 *  no vignette. Dark, not murky. */
looks.add("NIGHT_STARS", {"sky": {"top": "#0a1636", "horizon": "#1e3d70", "gradientHeight": 0.55, "haze": "#26456f", "hazeHeight": 0.03, "cloudLight": "#2c4d7e", "cloudDark": "#12224a", "cloudCover": 0.12, "cloudScale": 1.1, "cloudSeed": 5, "stars": 1.0, "starBright": 1.0, "moon": {"dir": [-0.35, 0.5, -0.8], "size": 0.022, "color": "#f6f2e2"}}, "fog": {"color": "#16305a", "density": 0.0016}, "lights": {"hemi": {"sky": "#6e9cd8", "ground": "#34364a", "intensity": 1.75}, "key": {"color": "#a8c4ee", "intensity": 0.55, "from": [0.4, 0.85, 0.35], "shadow": true}}, "pools": {"color": "#ffb066", "intensity": 130, "distance": 38, "y": 2.4}, "post": {"toneMapping": "none", "exposure": 1.3, "bloom": {"strength": 0.42, "radius": 0.7, "threshold": 0.86}, "ao": {"radius": 1.2, "intensity": 0.9}, "grade": {"saturation": 1.24, "contrast": 1.03, "lift": [0.008, 0.012, 0.028], "gain": [1.02, 1.0, 1.02], "gamma": 1.0, "vignette": 0}}});

/** INTERIOR_NIGHT: the night rig for interiors. Cool dim ambient, low exposure, a high bloom threshold so the
 *  practical lamps glow without clipping, no vignette. A set adds one warm point light per practical source; the rig
 *  is built to survive two or three of them in one room. */
looks.add("INTERIOR_NIGHT", {"sky": {"top": "#0c1730", "horizon": "#243d64", "gradientHeight": 0.5, "haze": "#2a4468", "hazeHeight": 0.03, "cloudLight": "#2c4d7e", "cloudDark": "#101c33", "cloudCover": 0.1, "cloudScale": 1.1, "cloudSeed": 5, "stars": 0.6, "starBright": 0.7}, "fog": {"color": "#1a2c48", "density": 0.0008}, "lights": {"hemi": {"sky": "#4a6a9c", "ground": "#2a2a34", "intensity": 0.95}, "key": {"color": "#8aa8d0", "intensity": 0.35, "from": [0.4, 0.85, 0.35], "shadow": true}}, "post": {"toneMapping": "none", "exposure": 1.0, "bloom": {"strength": 0.3, "radius": 0.6, "threshold": 1.0}, "ao": {"radius": 1.2, "intensity": 1.0}, "grade": {"saturation": 1.18, "contrast": 1.02, "lift": [0.006, 0.01, 0.022], "gain": [1.02, 1.0, 1.02], "gamma": 1.0, "vignette": 0}}});

/** add sky, fog and lights to a scene. The shadow box is fitted once around `focus` (never per frame). */
export const applyLook = (scene: THREE.Scene, look: LookPreset, focus = new THREE.Vector3(0, 2, 0), shadowExtent = 14) => {
  scene.add(buildSky(look.sky));
  scene.fog = new THREE.FogExp2(look.fog.color, look.fog.density);
  const l = look.lights;
  scene.add(new THREE.HemisphereLight(l.hemi.sky, l.hemi.ground, l.hemi.intensity));
  const key = new THREE.DirectionalLight(l.key.color, l.key.intensity);
  key.position.copy(focus).addScaledVector(new THREE.Vector3(...l.key.from).normalize(), shadowExtent * 3);
  key.target.position.copy(focus);
  if (l.key.shadow !== false) {
    key.castShadow = true;
    key.shadow.mapSize.set(4096, 4096);
    Object.assign(key.shadow.camera, { left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent, near: 1, far: shadowExtent * 6 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = shadowExtent * 0.002;
    key.shadow.radius = 4;
  }
  scene.add(key, key.target);
  return key;
};

/** soft dark blob under a character: the reference shows ground at luma ~9 directly under the feet */
export const contactShadow = (size = 3.2, opacity = 0.75) => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, `rgba(0,0,0,${opacity})`);
  grd.addColorStop(0.55, `rgba(0,0,0,${opacity * 0.45})`);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.renderOrder = 1;
  return m;
};
