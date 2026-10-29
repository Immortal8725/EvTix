/* Azantix "Buy tickets" button. Drop the script tag where the button should appear. */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute("data-event");
  if (!slug) return;
  var host;
  try {
    host = new URL(script.src).origin;
  } catch (e) {
    return;
  }
  var label = (script.getAttribute("data-label") || "Buy tickets").slice(0, 40);
  var button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.style.cssText =
    "padding:12px 22px;border:0;border-radius:999px;background:#e7ccff;color:#1c1530;font:600 16px system-ui,sans-serif;cursor:pointer";
  button.addEventListener("click", function () {
    var shade = document.createElement("div");
    shade.setAttribute("role", "dialog");
    shade.setAttribute("aria-label", label);
    shade.style.cssText = "position:fixed;inset:0;z-index:2147483646;background:rgba(20,14,34,.6);display:flex;align-items:center;justify-content:center;padding:16px";
    var box = document.createElement("div");
    box.style.cssText = "position:relative;width:100%;max-width:520px;height:min(760px,92vh);background:#fff;border-radius:20px;overflow:hidden";
    var close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.style.cssText = "position:absolute;top:8px;right:8px;z-index:1;border:0;border-radius:999px;padding:6px 12px;background:#1c1530;color:#fff;font:600 13px system-ui;cursor:pointer";
    var frame = document.createElement("iframe");
    frame.title = label;
    frame.src = host + "/embed/" + encodeURIComponent(slug) + "?parent=" + encodeURIComponent(window.location.origin);
    frame.referrerPolicy = "origin";
    frame.style.cssText = "width:100%;height:100%;border:0";
    function shut() {
      shade.remove();
      button.focus();
    }
    close.addEventListener("click", shut);
    shade.addEventListener("click", function (e) {
      if (e.target === shade) shut();
    });
    document.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", esc);
        shut();
      }
    });
    box.appendChild(close);
    box.appendChild(frame);
    shade.appendChild(box);
    document.body.appendChild(shade);
    close.focus();
  });
  script.parentNode.insertBefore(button, script.nextSibling);
})();
