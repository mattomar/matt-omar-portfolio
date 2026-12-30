import { useLayoutEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CDModel from "./CDModel";
import TextHero from "./HeroText";
import { scroll } from "./scroll";

gsap.registerPlugin(ScrollTrigger);

export default function CDScene() {
  const section = useRef();
  const text = useRef();

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const FIRST = 0.95; // when "I'M MATT OMAR" appears
      const SWAP = 1.35; // when it becomes "FULL STACK DEVELOPER"

      const tl = gsap.timeline({
        onUpdate: () => {
          const t = tl.time();
          text.current.show(t < FIRST ? -1 : t < SWAP ? 0 : 1);
        },
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: "+=320%", // bigger = slower
          scrub: 1,
          pin: true,
        },
      });

      tl.fromTo(scroll, { value: 0 }, { value: 1, duration: 1, ease: "none" });
      tl.to({}, { duration: 0.6 }); // extra scroll room for the titles
    });
    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={section}
      style={{
        position: "relative",
        height: "100vh",
        background: "#1b1b1b",
        overflow: "hidden",
      }}
    >
      <Canvas
        camera={{ position: [0, 0, 5], fov: 40 }}
        gl={{ antialias: true, toneMappingExposure: 1 }}
      >
        <Environment files="/hdri/studio_small_09_4k.exr" />
        <CDModel />
      </Canvas>

      <TextHero ref={text} />
    </section>
  );
}
