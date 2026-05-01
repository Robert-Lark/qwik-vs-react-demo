import { component$, isDev } from "@builder.io/qwik";
import { QwikCityProvider, RouterOutlet } from "@builder.io/qwik-city";
import { RouterHead } from "./components/router-head/router-head";

import "./global.css";

export default component$(() => {
  /**
   * The root of a QwikCity site always start with the <QwikCityProvider> component,
   * immediately followed by the document's <head> and <body>.
   *
   * Don't remove the `<head>` and `<body>` elements.
   */

  return (
    <QwikCityProvider>
      <head>
        <meta charset="utf-8" />
        {!isDev && (
          <link
            rel="manifest"
            href={`${import.meta.env.BASE_URL}manifest.json`}
          />
        )}
        <RouterHead />
        <script
          dangerouslySetInnerHTML={`
            (function () {
              var orig = console.log.bind(console);
              console.log = function () {
                orig.apply(console, arguments);
                try {
                  if (window.parent !== window) {
                    window.parent.postMessage(
                      { source: "qwik", text: Array.prototype.slice.call(arguments).map(String).join(" ") },
                      "*"
                    );
                  }
                } catch (e) {}
              };
              window.addEventListener("message", function (e) {
                if (!e.data || e.data.cmd !== "click") return;
                var label = e.data.label;
                var btns = document.querySelectorAll("button");
                for (var i = 0; i < btns.length; i++) {
                  var t = btns[i].textContent.toLowerCase();
                  if (label === "like" && t.indexOf("like") !== -1) { btns[i].click(); return; }
                  if (label === "counter" && t.indexOf("count") !== -1) { btns[i].click(); return; }
                }
              });
            })();
          `}
        />
      </head>
      <body lang="en">
        <RouterOutlet />
      </body>
    </QwikCityProvider>
  );
});
