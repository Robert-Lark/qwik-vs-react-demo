import { Header } from "./components/Header.jsx";
import { Hero } from "./components/Hero.jsx";
import { LikeButton } from "./components/LikeButton.jsx";
import { Counter } from "./components/Counter.jsx";

export function App() {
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
}
