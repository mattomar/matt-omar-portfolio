import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import Hologram, { measureDisc } from "./Hologram";
import { scroll } from "./scroll";

const rad = THREE.MathUtils.degToRad;
export const CD_ROTATION = new THREE.Euler(rad(-120), rad(120), rad(-60));
const STOP = 0.92; // where the CD finishes: 0.7 = earlier, 1 = old end spot
const phase = { value: 0 };
const front = { value: 1 }; // 1 while the front faces you

function makeLabel() {
  const c = document.createElement("canvas");
  c.width = c.height = 2048;
  const g = c.getContext("2d");
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;

  // soft grain
  const noise = document.createElement("canvas");
  noise.width = noise.height = 512;
  const ng = noise.getContext("2d");
  const pixels = ng.createImageData(512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const shade = 228 + Math.random() * 27;
    pixels.data.set([shade, shade, shade, 255], i);
  }
  ng.putImageData(pixels, 0, 0);

  const ring = (radius, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(1024, 1024, radius, 0, Math.PI * 2);
    g.stroke();
  };

  // text that follows the circle
  const curved = (text, radius) => {
    const step = (Math.PI * 2) / text.length;
    [...text].forEach((letter, i) => {
      g.save();
      g.translate(1024, 1024);
      g.rotate(i * step);
      g.fillText(letter, 0, -radius);
      g.restore();
    });
  };

  const draw = () => {
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#efe9dc";
    g.fillRect(0, 0, 2048, 2048);

    const foil = g.createLinearGradient(0, 1420, 0, 1530);
    foil.addColorStop(0, "#ff8a70");
    foil.addColorStop(0.45, "#e0341c");
    foil.addColorStop(1, "#8f1608");
    g.fillStyle = foil;
    g.fillRect(0, 1420, 2048, 110);

    g.textAlign = "center";
    g.fillStyle = "#1d1b18";
    g.font = "230px 'Bebas Neue', sans-serif";
    g.fillText("MATT OMAR", 1024, 600);
    g.font = "100px 'Bebas Neue', sans-serif";
    g.fillText("PORTFOLIO  VOL. 1", 1024, 1720);
    g.font = "64px 'Bebas Neue', sans-serif";
    g.fillText("700 MB", 390, 1045);
    g.fillText("80 MIN", 1658, 1045);

    g.font = "40px 'Bebas Neue', sans-serif";
    curved("COMPACT DISC  •  MATT OMAR  •  SIDE A  •  ".repeat(2), 348);
    curved("ALL WORK BY MATT OMAR  •  PLAY LOUD  •  ".repeat(4), 960);

    ring(336, 14, "#b9bcc2"); // hub
    ring(392, 3, "#1d1b18");
    ring(945, 3, "#1d1b18"); // rim
    ring(1012, 24, "#b9bcc2");

    g.globalCompositeOperation = "multiply";
    g.drawImage(noise, 0, 0, 2048, 2048);
    texture.needsUpdate = true;
  };

  draw();
  document.fonts.load("230px 'Bebas Neue'").then(draw);
  return texture;
}

function makeCDMaterial(uniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    color: "#cfd2d6",
    metalness: 1,
    roughness: 0.03,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader =
      "uniform mat4 uToDisc;\nvarying vec3 vPos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvPos = (uToDisc * vec4(position, 1.0)).xyz;",
      );

    shader.fragmentShader =
      `varying vec3 vPos;
       uniform float uPhase, uFront;
       uniform vec3 uCenter, uRight, uUp;
       uniform sampler2D uLabel;
      ` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
           vec2 p = vec2(dot(vPos - uCenter, uRight), dot(vPos - uCenter, uUp));
           float r = length(p); // 1.0 = outer edge
           float data = smoothstep(0.32, 0.33, r);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
           roughnessFactor = mix(0.9, roughnessFactor, data);`,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
           metalnessFactor = mix(0.0, metalnessFactor, data);`,
        )
        .replace(
          "#include <tonemapping_fragment>",
          `#include <tonemapping_fragment>
           if (uFront > 0.5) {
             vec2 uvL = p * 0.5 + 0.5;
             vec3 print = texture2D(uLabel, uvL).rgb;
             // gloss on the red stripe only
             float stripe = step(0.253, uvL.y) * step(uvL.y, 0.307);
             float x = uvL.x + uvL.y - 0.8 - 0.4 * sin(uPhase);
             print += stripe * exp(-x * x * 60.0) * 0.6;
             gl_FragColor.rgb = mix(gl_FragColor.rgb, print, data);
           } else {
             float a = atan(p.y, p.x) - uPhase;
             float s = abs(asin(clamp(sin(a), -1.0, 1.0)));
             float k = (s - 0.05) / 0.55 + (r - 0.7) * 0.2;
             float hue = 0.78 * (1.0 - clamp(k, 0.0, 1.0));
             vec3 rainbow = clamp(abs(fract(hue + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
             float w = smoothstep(-0.1, 0.25, k) * (1.0 - smoothstep(0.7, 1.2, k));
             gl_FragColor.rgb = 1.0 - (1.0 - gl_FragColor.rgb) * (1.0 - rainbow * w * data * 0.55);
           }`,
        );
  };

  return material;
}

export default function CDModel() {
  const { scene } = useGLTF("/models/compact_disc.glb");
  const cdRef = useRef();
  const label = useMemo(makeLabel, []);

  const { center, radius, face, start, end, rest } = useMemo(() => {
    const { center, radius, normal: face } = measureDisc(scene);
    if (face.clone().applyEuler(CD_ROTATION).z < 0) face.negate();
    const start = new THREE.Quaternion().setFromUnitVectors(
      face,
      new THREE.Vector3(0, 0, -1),
    );
    const end = new THREE.Quaternion().setFromEuler(CD_ROTATION);
    const rest = new THREE.Euler().setFromQuaternion(
      start.clone().slerp(end, STOP),
    );
    return { center, radius, face, start, end, rest };
  }, [scene]);

  useLayoutEffect(() => {
    scene.updateWorldMatrix(true, true);
    const rootInverse = scene.matrixWorld.clone().invert();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      start.clone().invert(),
    );
    const right = up.clone().cross(face.clone().negate());
    up.divideScalar(radius);
    right.divideScalar(radius);

    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.material = makeCDMaterial({
        uPhase: phase,
        uFront: front,
        uToDisc: { value: rootInverse.clone().multiply(o.matrixWorld) },
        uCenter: { value: center },
        uRight: { value: right },
        uUp: { value: up },
        uLabel: { value: label },
      });
    });
  }, [scene, center, radius, face, start, label]);

  useFrame(({ clock, camera, viewport }) => {
    const t = clock.elapsedTime;
    const cd = cdRef.current;
    phase.value =
      Math.min(scroll.value, 0.8) * Math.PI * 2 + Math.sin(t * 0.7) * 0.3;

    const k = THREE.MathUtils.smoothstep(scroll.value, 0.15, 0.8) * STOP;
    const { width } = viewport.getCurrentViewport(camera, [0, 0, 2.5]);

    cd.quaternion.slerpQuaternions(start, end, k);
    cd.position.x = THREE.MathUtils.lerp(0, -width * 0.3, k);
    cd.position.y =
      THREE.MathUtils.lerp(0, -0.3, k) + Math.sin(t * 0.6) * 0.025;
    cd.scale.setScalar(THREE.MathUtils.lerp(7, 8.5, k));

    // which side can the camera actually see?
    cd.updateWorldMatrix(true, false);
    const toCamera = camera.position
      .clone()
      .sub(cd.localToWorld(center.clone()));
    const faceNow = face.clone().applyQuaternion(cd.quaternion);
    front.value = faceNow.dot(toCamera) < 0 ? 1 : 0;
  });

  return (
    <group ref={cdRef} position={[0, 0, 2.5]} scale={7}>
      <primitive object={scene} />
      <Hologram scene={scene} rotation={rest} />
    </group>
  );
}

useGLTF.preload("/models/compact_disc.glb");
