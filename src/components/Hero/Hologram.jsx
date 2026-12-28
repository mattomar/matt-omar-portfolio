import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { scroll } from "./scroll";

const HEIGHT = 1.6; // beam length
const LEAN = 1.6; // tip to the right
const SPREAD = 0.9; // 0 = straight tube, higher = wider at the far end
const SEGMENTS = 128;
const DUST = 180;

// Find the disc's center, radius and face direction from its triangles
export function measureDisc(scene) {
  const copy = scene.clone(true);
  copy.position.set(0, 0, 0);
  copy.updateMatrixWorld(true);

  const points = [];
  const crosses = [];

  copy.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const pos = g.attributes.position;

    for (let i = 0; i + 2 < pos.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        new THREE.Vector3()
          .fromBufferAttribute(pos, i + k)
          .applyMatrix4(o.matrixWorld),
      );
      points.push(a, b, c);
      crosses.push(b.clone().sub(a).cross(c.clone().sub(a)));
    }
  });

  const biggest = crosses.reduce((m, n) =>
    n.lengthSq() > m.lengthSq() ? n : m,
  );
  const normal = new THREE.Vector3();
  crosses.forEach((n) => normal.addScaledVector(n, Math.sign(n.dot(biggest))));
  normal.normalize();

  const center = new THREE.Box3()
    .setFromPoints(points)
    .getCenter(new THREE.Vector3());

  const radius = points.reduce((max, p) => {
    const d = p.clone().sub(center);
    d.addScaledVector(normal, -d.dot(normal));
    return Math.max(max, d.length());
  }, 0);

  return { center, radius, normal };
}

export default function Hologram({ scene, rotation }) {
  const uniforms = useRef({
    uTime: { value: 0 },
    uShow: { value: 0 },
  });
  const dust = useRef();
  const beamMat = useRef();

  const { beam, specks, seeds, at } = useMemo(() => {
    const { center, radius, normal } = measureDisc(scene);
    if (normal.clone().applyEuler(rotation).z < 0) normal.negate();

    const e1 = new THREE.Vector3(1, 0, 0);
    if (Math.abs(normal.x) > 0.9) e1.set(0, 1, 0);
    e1.addScaledVector(normal, -e1.dot(normal)).normalize();
    const e2 = normal.clone().cross(e1);

    const inverse = new THREE.Quaternion().setFromEuler(rotation).invert();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(inverse);
    const rise = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(inverse)
      .lerp(normal, 0.6)
      .addScaledVector(side, LEAN)
      .normalize()
      .multiplyScalar(radius * 2 * HEIGHT);

    const at = (angle, r, h) => {
      const wide = radius * r * (1 + SPREAD * h);
      return center
        .clone()
        .addScaledVector(rise, h)
        .addScaledVector(e1, Math.cos(angle) * wide)
        .addScaledVector(e2, Math.sin(angle) * wide);
    };

    const beam = new THREE.CylinderGeometry(1, 1, 1, SEGMENTS, 1, true);
    const pos = beam.attributes.position;
    const uv = beam.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const p = at(uv.getX(i) * Math.PI * 2, 1, uv.getY(i));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    beam.computeVertexNormals();

    const seeds = Array.from({ length: DUST }, () => [
      Math.random() * Math.PI * 2,
      Math.sqrt(Math.random()),
      Math.random(),
    ]);
    const specks = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(DUST * 3), 3),
    );

    return { beam, specks, seeds, at };
  }, [scene, rotation]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const show = THREE.MathUtils.smoothstep(scroll.value, 0.8, 0.95);

    if (beamMat.current) {
      beamMat.current.uniforms.uTime.value = t;
      beamMat.current.uniforms.uShow.value = show;
    }

    if (!dust.current) return;
    dust.current.material.opacity = 0.6 * show;
    const pos = dust.current.geometry.attributes.position;
    seeds.forEach(([angle, r, h], i) => {
      const p = at(angle, r, (h + t * 0.05) % 1);
      pos.setXYZ(i, p.x, p.y, p.z);
    });
    pos.needsUpdate = true;
  });

  return (
    <>
      <mesh geometry={beam} frustumCulled={false} renderOrder={10}>
        <shaderMaterial
          ref={beamMat}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          uniforms={uniforms.current}
          vertexShader={`
            varying vec2 vUv;
            varying vec3 vNormalV, vView;

            void main() {
              vUv = uv;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vView = -mv.xyz;
              vNormalV = normalMatrix * normal;
              gl_Position = projectionMatrix * mv;
            }
          `}
          fragmentShader={`
            uniform float uTime;
            uniform float uShow;
            varying vec2 vUv;
            varying vec3 vNormalV, vView;

            void main() {
              float edge = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vView))), 2.0);
              float fade = pow(1.0 - vUv.y, 1.3);
              float scan = 0.75 + 0.25 * sin(vUv.y * 260.0 - uTime * 4.0);
              float sweep = exp(-pow((vUv.y - fract(uTime * 0.18)) * 18.0, 2.0));
              float flicker = 0.95 + 0.05 * sin(uTime * 23.0) * sin(uTime * 7.0);
              float base = exp(-vUv.y * 25.0);
              float alpha = (fade * scan * (0.07 + edge * 0.35) + sweep * fade * 0.12 + base * 0.3) * flicker;
              gl_FragColor = vec4(0.4, 0.82, 1.0, alpha * uShow);
            }
          `}
        />
      </mesh>

      <points
        ref={dust}
        geometry={specks}
        frustumCulled={false}
        renderOrder={11}
      >
        <pointsMaterial
          color="#bfeaff"
          size={0.008}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
    </>
  );
}
