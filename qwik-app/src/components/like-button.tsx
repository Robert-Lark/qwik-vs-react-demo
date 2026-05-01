import { component$, useSignal, $ } from "@builder.io/qwik";

console.log("[module] LikeButton loaded");

export const LikeButton = component$(() => {
  const liked = useSignal(false);

  return (
    <button
      onClick$={$(() => {
        console.log("[handler] Like clicked");
        liked.value = !liked.value;
      })}
      style={{
        padding: "0.5rem 1rem",
        marginRight: "0.5rem",
        fontSize: "1rem",
        cursor: "pointer",
      }}
    >
      {liked.value ? "♥ Liked" : "♡ Like"}
    </button>
  );
});
