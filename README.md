# React vs Qwik: who pays for above-the-fold JS?

Two apps with **identical pages**: a static header, a static hero, a Like button, and a Counter — all above the fold. Both apps SSR their HTML so first paint looks the same. The question is what happens to the JavaScript afterward.

## TL;DR — the claim being tested

> In a standard React app (no RSC, no Next.js, no `React.lazy` on what's above the fold), every above-the-fold component's JS must be downloaded, parsed, and executed during hydration — even for components the user never interacts with.
>
> Qwik defers all of that until the user actually signals an intent to use it (resumability).

This repo proves it. The smoking gun is visible in the SSR'd HTML — see "Signal 0" below.

## Quickstart from a fresh clone

```sh
git clone https://github.com/Robert-Lark/qwik-vs-react-demo.git
cd qwik-vs-react-demo
./setup.sh                      # installs + builds all three sub-projects
cd dashboard && node server.js  # http://localhost:3000
```

`setup.sh` runs `npm install` for `react-app/`, `qwik-app/`, and `dashboard/`, plus `npm run build` for React and `npx qwik build preview` for Qwik. Takes a couple of minutes the first time.

## Easy mode: one command, one URL (after setup)

```sh
cd dashboard
node server.js
```

Then open **http://localhost:3000**.

The dashboard server boots both apps as child processes (React on :5173, Qwik on :5174), embeds them as iframes, captures their console output via `postMessage`, and shows JS-payload sizes and the actual `<button>` HTML each one emitted. `Ctrl-C` shuts everything down.

What you'll see immediately, side-by-side:

- **React console:** four `[module] X loaded` lines. Every component executed during hydration.
- **Qwik console:** empty. Nothing client-side ran.
- **Sample button HTML:** React's is bare `<button>…</button>`. Qwik's includes `on:click="q-XXXX.js#…"` — a serialized handler reference.
- **JS executed on initial load:** ~140 KB (React: 138 KB framework + 1.4 KB app) vs ~9 KB (Qwik: framework runtime, no app code).

Click the **"Click Like"** / **"Click Counter"** buttons in the dashboard to fire the handlers programmatically:
- React handler runs immediately (its JS is already loaded).
- Qwik handler triggers a fresh fetch of the matching segment chunk (visible in the Network tab), then runs.

## Manual mode (if you want to run the apps standalone)

```sh
# Terminal 1 — React (Vite + Express SSR)
cd react-app
npm install
npm run build
npm start              # http://localhost:5173

# Terminal 2 — Qwik (official starter, Vite preview SSR)
cd qwik-app
npm install
npx qwik build preview
npx vite preview --port 5174
                       # http://localhost:5174
```

Use the **production builds** for both — dev mode adds noise that distorts both apps.

## Signal 0 (the smoking gun): inspect the SSR'd HTML

Open both URLs and **View Source** (not "Inspect" — that shows the post-hydration DOM).

**React** — `<button>` is a plain element with no event reference:

```html
<button style="...">♡ Like</button>
```

The handler isn't in the HTML. It exists *only* inside the client JS bundle. The browser must download and execute that bundle to attach the listener — which is why every component, including static ones, has to ship its JS.

**Qwik** — the same `<button>` carries a serialized handler reference:

```html
<button on:click="q-BLQORMzi.js#s_3B45Yz7EiE8[0]" ...>♡ Like</button>
```

That `on:click="q-BLQORMzi.js#..."` literally tells the browser: "if a click happens here, fetch *this specific tiny file* and run *that exported symbol*." Until a click fires, none of that JS is on the wire or in the heap.

## Signal 1: console.log at module scope

Each component file has `console.log("[module] X loaded")` at the top, and each handler logs `[handler] X clicked`.

| Event                       | React                                  | Qwik                              |
| --------------------------- | -------------------------------------- | --------------------------------- |
| Page load (no interaction)  | All four `[module]` logs fire          | **Zero** logs fire on the client  |
| Click LikeButton            | `[handler] Like clicked`               | `[module] LikeButton loaded` then `[handler] Like clicked` |
| Click Counter               | `[handler] Counter clicked`            | `[module] Counter loaded` then `[handler] Counter clicked` |

In React the static components (`Header`, `Hero`) executed module-scope code on load even though they have no handlers and the user never touched them. In Qwik those modules never reach the client at all.

> Note: the Qwik `[module]` logs from the *server* render show up in the terminal running `vite preview`, **not** in the browser console. That's the point — that code ran on the server, then the result was serialized.

## Signal 2: Network panel (Disable cache, JS filter)

- **React**: ~140 KB of JS executed on initial load (~46 KB gzipped) — 138 KB vendor + 1.4 KB app. Nothing more on click.
- **Qwik**: ~9 KB of framework JS executed on initial load (qwikloader 3.1 KB + prefetch service 3.6 KB + qwik-city init 2.2 KB) and **0 bytes** of app code. Each click downloads its own tiny handler segment on demand (~0.65 KB each). Qwik core (~50 KB) is preloaded but stays dormant until the first interaction.

> Qwik may opportunistically *preload* (not execute) some segments via `requestIdleCallback` after the page is fully idle. Preload ≠ execute — the engine still doesn't run that code until an event fires. If you want the cleanest possible demo, throttle the network to "Slow 3G" and click within the first second; you'll see the segment fetched fresh on click.

## Signal 3: Performance panel (CPU 4× slowdown, network Fast 3G)

Record from page load until idle:

- **React**: visible **scripting** band during hydration — the cost you pay for shipping JS the user didn't ask for.
- **Qwik**: scripting band is essentially flat until the click.

## Why standard React cannot avoid this

`hydrateRoot` walks the entire React tree and attaches the reconciler. It needs every component's render function — including the static ones — to verify SSR'd HTML matches and to attach event delegation. The escape hatches all change the stack:

- **React Server Components** (Next.js / Remix / a framework that supports them) — moves component code off the client entirely.
- **`React.lazy` / `Suspense`** — defers *below*-the-fold code, but anything above the fold still has to hydrate before the page is interactive.
- **Islands architecture** (Astro, Eleventy + partial hydration) — different model, not "standard React."

> **Caveat — React 18 selective hydration.** React 18's concurrent renderer makes hydration *interruptible* and event-prioritized: a click on a not-yet-hydrated subtree will jump the queue and hydrate that subtree first. So the page isn't literally frozen until every component executes — selective hydration changes the *scheduling*, not the *bytes*. The total JS executed and the parse cost are unchanged; what shifts is when each chunk runs. This is a real and useful improvement, but it doesn't refute the claim being measured here.

Qwik's model is fundamentally different: the server serializes the application state into the HTML, the client downloads a tiny loader, and component code is fetched per-segment only when its event fires.

## Files of interest

- `react-app/src/components/*.jsx` — module-level `console.log`s, plain React.
- `react-app/src/entry-client.jsx` — vanilla `hydrateRoot`. No lazy. No Suspense. No RSC.
- `qwik-app/src/components/*.tsx` — same components, written with `component$` + `$()`.
- `qwik-app/src/routes/index.tsx` — Qwik route that mounts them.

The components do the same thing. The frameworks differ in what reaches the user.

---

## Reply to "we can defer rendering until interaction"

> "Let's put above or below a fold to the side, we can control when and where something gets rendered. We can import and render based on user interaction and not just 'within viewport'."
>
> ```js
> const btn = document.querySelector("button");
> btn.addEventListener("click", (e) => {
>   e.preventDefault();
>   import("lodash.sortby")
>     .then((module) => module.default)
>     .then((sortInput()) // use the imported dependency
>     .catch((err) => { console.log(err); });
> });
> ```

This is a real, valid technique — and it's worth being precise about what it does and doesn't address, because it's the strongest objection in this whole argument.

### What the dynamic-import pattern does buy you

- Defers a **library** (`lodash.sortby` in this example) until the user clicks.
- Reduces what's downloaded on initial load by the size of that library.
- Works in vanilla React, no framework change required.

That's a real win. We use this pattern for heavy modal contents, charting libraries, image editors, etc. **Nothing in this demo argues against doing this.**

### What it does *not* address

The demo isn't measuring the cost of libraries imported inside handlers. It's measuring the cost of **the components themselves** during hydration. Walk through your example:

1. The `<button>` is in the DOM because *some* component rendered it.
2. `addEventListener("click", ...)` had to be wired up by *some* code that ran on initial load.
3. That code is part of a React component tree, which means `hydrateRoot` walked that subtree and executed every component function in it before your `addEventListener` fires.
4. *Then* — and only then — your dynamic `import("lodash.sortby")` defers that one library.

So you've deferred the lodash dependency. You haven't deferred:

- The component that rendered the button (its render fn ran during hydration).
- The component's parent chain (every ancestor's render fn ran too).
- The static siblings (`Header`, `Hero` in this demo — no handlers, still hydrated).
- The handler closure itself, which was created inside the rendered component.

In numbers from this demo's actual production build:

| | React | Qwik |
|---|---|---|
| App code shipped + executed on initial load | **1.42 KB** (all 4 components) | **0 B** |

Even if every handler in the React app dynamically imported its dependencies, that 1.42 KB still ships and executes. As you scale up — 40 components instead of 4, providers, theming, context — that number grows linearly. Qwik's stays at 0.

### To be precise about the disagreement

Two different things are being talked about, and the rebuttal is narrow on purpose:

- **Your pattern defers *libraries*** — the dependencies imported inside a handler. That's correct, idiomatic, and the demo doesn't contradict it. Use it.
- **The demo's claim is about deferring *component code itself*** — the render functions, the closures that *create* those handlers, the parents and static siblings hydrated alongside. That's the cost your `import("lodash.sortby")` doesn't address, because by the time the click fires, the React tree containing that button has already been walked by `hydrateRoot`.

These are not the same thing. Conceding the first doesn't concede the second. The headline metric — 1.42 KB / 0 B — is measuring the second, which is what's structurally different about the two frameworks.

### The "manual islands" version of your idea

If you push your pattern all the way through, you end up with: a static SSR'd `<button>`, a vanilla JS `addEventListener` outside the React tree, dynamically importing a React component, then mounting it via `hydrateRoot` on a portal. That works. It's exactly the islands pattern (Astro, Eleventy + partial hydration). It's **not** what people mean by "vanilla React" — you're hand-writing the per-island lifecycle that Qwik does automatically per handler.

The honest framing is: yes, you can defer execution in vanilla React, but only by manually rebuilding the resumability machinery component-by-component. Qwik does it as a default, not an opt-in.

---

## Objections and responses

A skeptical senior engineer reviewing this demo will reach for these. Here's what to expect.

### "You're cherry-picking the metric — bytes-on-load isn't what users feel."

Partially valid. The demo measures bytes shipped, not INP or LCP. On a fast device, hydrating 1.42 KB of app code takes single-digit milliseconds — imperceptible. **But:**

- The demo includes a "Click → handler latency" panel that captures actual click-to-handler time (see "First-click latency" below). It's the closest thing to INP the dashboard can compute.
- Bytes-and-CPU is the *input*; INP is the *output*. As components scale linearly, React's hydration cost compounds; Qwik's stays flat.
- The point isn't that 1.42 KB is unacceptable. The point is that *no matter how many components you add above the fold*, Qwik's app-code-on-load stays at 0.

### "Four components is a contrived example — real apps have providers, theming, i18n, auth, analytics."

This actually makes React's problem **worse**, not better. Every Provider in the tree is a component that renders during hydration. Every consumer re-renders too. Adding `<ThemeProvider><I18nProvider><AuthProvider><ApolloProvider>` to a vanilla React app inflates the hydration cost monotonically. Qwik also has to serialize that state into HTML, but it doesn't have to *execute* component code to wire it up.

A fair concession: serialized state in Qwik's HTML adds document weight. The demo doesn't measure HTML payload size side by side. If your app has very large state graphs, Qwik's HTML grows. (Practically — gzipped HTML deltas are usually small.)

### "You ignored standard React mitigations besides RSC and Next.js."

Other patterns the demo doesn't use:

- **Preact / `preact/compat`** — drop-in 3 KB runtime instead of React's 140 KB. Cuts framework cost dramatically. Doesn't change the app-code-on-load story (Preact still hydrates the whole tree).
- **Astro islands with React** — yes, this works and is great. It's not "vanilla React"; it's Astro orchestrating the React parts.
- **`qwik-react` interop** — for the curious. Lets you mix React components inside Qwik. Not a counter-argument.
- **The React Compiler (`react/compiler`)** — reduces *re-render* cost, not initial *download / parse / hydrate* cost. Doesn't rescue React on the demo's metric.

The framing the demo defends is "vanilla React without a framework that changes the rendering model." Each of these mitigations either changes that or doesn't address the metric.

### "Qwik has hidden costs the demo doesn't show."

Valid and worth acknowledging:

- **First click on cold cache is slower in Qwik.** The handler segment must be fetched. Qwik core (~50 KB preloaded) must execute. On a fresh tab with no service-worker cache, this is a real network round-trip. The demo's "Reload + click ASAP (cold-ish)" button approximates this; throttle to Slow 3G in DevTools and you'll see Qwik take longer than React.
- **Many small chunks → many requests.** A button-heavy page hits N HTTP requests on first interaction. HTTP/2 amortizes this; cache + preload mitigate it.
- **Serialized state inflates HTML.** Bounded, gzips well, but real.

The honest answer: Qwik trades a **larger, predictable initial cost** (network for the first interaction) for **zero predictable cost** on initial paint. React trades the opposite.

### "What about caching? Returning visitors don't pay for the bundle."

Mostly correct — but cold first visits are exactly when conversion matters (ads, SEO landings, social shares). And cache invalidation hits whenever you ship. The demo is a cold-start argument, and that's the right axis for first-impression UX.

---

## First-click latency (the dashboard panel)

The dashboard now includes a **Click → handler latency** panel under each iframe. It measures wall-clock time from "dashboard sends click cmd via `postMessage`" to "iframe handler logs `[handler] X clicked` (which propagates back via `postMessage`)."

- **Click Like / Click Counter** — measures warm-cache latency (everything's already loaded, both runtimes).
- **Reload + click ASAP (cold-ish)** — reloads the iframe, then clicks as soon as the iframe's `load` event fires. HTTP cache is still warm but app state is fresh. For *true* cold-network testing, throttle to Slow 3G in DevTools and disable cache before clicking.

What you should see (rough order of magnitude on a modern laptop, no throttling):

| Mode | React | Qwik |
|---|---|---|
| Warm-cache click | ~1–3 ms | ~3–10 ms (handler segment may already be preloaded) |
| Cold-ish (post-reload) | ~1–3 ms | ~10–60 ms (segment + Qwik core fetch from local cache) |
| Slow 3G + Disable cache | ~1–3 ms | ~200–800 ms (real network fetch) |

The first two rows are wins for Qwik on the *bytes-on-load* metric; the latency cost is small. The third row is the honest tradeoff: Qwik's first interaction on cold network is slower because that's where it's spending the deferred cost. As long as you're not optimizing for "user clicks within 200 ms of a cold-network page paint," Qwik wins. If you are — the React tradeoff is genuine.
