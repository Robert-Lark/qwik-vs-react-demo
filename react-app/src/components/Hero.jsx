console.log("[module] Hero loaded");

export function Hero() {
  return (
    <section style={{ padding: "2rem 1.5rem" }}>
      <h1 style={{ fontSize: "2rem", margin: 0 }}>Hello from a static hero</h1>
      <p style={{ color: "#555", marginTop: "0.5rem" }}>
        This component has zero interactivity. It still gets shipped, parsed,
        and hydrated by React.
      </p>
    </section>
  );
}
