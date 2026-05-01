console.log("[module] Header loaded");

export function Header() {
  return (
    <header style={{ padding: "1rem 1.5rem", borderBottom: "1px solid #ddd" }}>
      <strong>Standard React App</strong> — Above-the-fold demo
    </header>
  );
}
