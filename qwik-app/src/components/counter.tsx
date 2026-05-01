import { component$, useSignal, $ } from "@builder.io/qwik";

console.log("[module] Counter loaded");

export const Counter = component$(() => {
  const count = useSignal(0);

  return (
    <button
      onClick$={$(() => {
        console.log("[handler] Counter clicked");
        count.value++;
      })}
      style={{
        padding: "0.5rem 1rem",
        fontSize: "1rem",
        cursor: "pointer",
      }}
    >
      Count: {count.value}
    </button>
  );
});
