import { useLayoutEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CDModel from "./CDModel";
import HeroText from "./HeroText";
import { scroll } from "./scroll";

gsap.registerPlugin(ScrollTrigger);

export default function CDScene() {
  const section = useRef();
  const text = useRef();

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: "+=280%", // bigger = slower
          scrub: 1,
          pin: true,
        },
      });

      // CD and beam first, then the text
      tl.fromTo(
        scroll,
        { value: 0 },
        { value: 1, duration: 1, ease: "none" },
      ).fromTo(
        text.current,
        { autoAlpha: 0, x: 40 },
        { autoAlpha: 1, x: 0, duration: 0.3 },
        0.95, // when the text starts
      );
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

      <HeroText ref={text} />
    </section>
  );
}
