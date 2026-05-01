import { component$ } from "@builder.io/qwik";

console.log("[module] Header loaded");

export const Header = component$(() => {
  return (
    <header style={{ padding: "1rem 1.5rem", borderBottom: "1px solid #ddd" }}>
      <strong>Qwik App</strong> — Above-the-fold demo
    </header>
  );
});
