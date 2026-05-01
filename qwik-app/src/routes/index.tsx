import { component$ } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";
import { Header } from "../components/header";
import { Hero } from "../components/hero";
import { LikeButton } from "../components/like-button";
import { Counter } from "../components/counter";

export default component$(() => {
  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <Header />
      <Hero />
      <section style={{ padding: "0 1.5rem 2rem" }}>
        <LikeButton />
        <Counter />
      </section>
    </div>
  );
});

export const head: DocumentHead = {
  title: "Qwik — above-the-fold demo",
};
