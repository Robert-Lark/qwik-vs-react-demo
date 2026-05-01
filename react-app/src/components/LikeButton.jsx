import { useState } from "react";

console.log("[module] LikeButton loaded");

export function LikeButton() {
  const [liked, setLiked] = useState(false);

  return (
    <button
      onClick={() => {
        console.log("[handler] Like clicked");
        setLiked((v) => !v);
      }}
      style={{
        padding: "0.5rem 1rem",
        marginRight: "0.5rem",
        fontSize: "1rem",
        cursor: "pointer",
      }}
    >
      {liked ? "♥ Liked" : "♡ Like"}
    </button>
  );
}
