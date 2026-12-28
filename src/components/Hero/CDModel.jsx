import { useGLTF } from "@react-three/drei";

export default function CDModel() {
  const { scene } = useGLTF("/src/assets/models/compact-disc.glb");

  return <primitive object={scene} scale={1} position={[0, 0, 0]} />;
}
