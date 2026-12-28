import { forwardRef } from "react";

// CDScene animates this div through the ref
const HeroText = forwardRef(function TextHero(props, ref) {
  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        right: "6vw",
        top: "25%",
        width: "min(34vw, 480px)",
        color: "#efe9dc",
        pointerEvents: "none",
        visibility: "hidden",
      }}
    >
      <h2
        style={{
          font: "clamp(48px, 6vw, 96px) 'Bebas Neue', sans-serif",
          margin: 0,
        }}
      >
        ABOUT ME
      </h2>
      <p style={{ fontSize: 18, lineHeight: 1.6 }}>Your text goes here.</p>
    </div>
  );
});

export default HeroText;
