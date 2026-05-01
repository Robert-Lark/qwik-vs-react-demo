import { useState } from "react";

console.log("[module] Counter loaded");

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <button
      onClick={() => {
        console.log("[handler] Counter clicked");
        setCount((c) => c + 1);
      }}
      style={{
        padding: "0.5rem 1rem",
        fontSize: "1rem",
        cursor: "pointer",
      }}
    >
      Count: {count}
    </button>
  );
}
