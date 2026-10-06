(function () {
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute("data-event");
  if (!slug) return;
  var host = script.getAttribute("data-host");
  if (!host) {
    try {
      host = new URL(script.src).origin;
    } catch (e) {
      host = "";
    }
  }
  var frame = document.createElement("iframe");
  frame.title = "Azantix tickets";
  frame.src = host + "/embed/" + encodeURIComponent(slug) + "?parent=" + encodeURIComponent(window.location.origin);
  frame.style.width = "100%";
  frame.style.minHeight = "720px";
  frame.style.border = "0";
  frame.referrerPolicy = "origin";
  script.parentNode.insertBefore(frame, script.nextSibling);
})();
