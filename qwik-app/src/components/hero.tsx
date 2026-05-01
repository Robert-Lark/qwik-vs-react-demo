import { component$ } from "@builder.io/qwik";

console.log("[module] Hero loaded");

export const Hero = component$(() => {
  return (
    <section style={{ padding: "2rem 1.5rem" }}>
      <h1 style={{ fontSize: "2rem", margin: 0 }}>Hello from a static hero</h1>
      <p style={{ color: "#555", marginTop: "0.5rem" }}>
        This component has zero interactivity. In Qwik its JS is never
        downloaded or executed on the client.
      </p>
    </section>
  );
});
