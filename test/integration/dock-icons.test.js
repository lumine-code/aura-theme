const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
describe("Aura compact dock tab theme hooks", () => {
  afterEach(async () => {
    for (const mode of ["day", "night"]) {
      await lumine.packages.deactivatePackage(`aura-${mode}-ui`);
    }
    await lumine.packages.deactivatePackage("aura-theme");
  });

  function resolveColor(container, value) {
    const probe = document.createElement("span");
    probe.style.backgroundColor = value;
    container.appendChild(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }

  for (const mode of ["day", "night"]) {
    it(`offers inset surfaces and theme icon colors without changing title tabs in ${mode}`, async () => {
      await lumine.packages.activatePackage("aura-theme");
      await lumine.packages.activatePackage(`aura-${mode}-ui`);
      const fixture = document.createElement("div");
      const bar = document.createElement("ul");
      bar.className = "tab-bar icons-only";
      bar.setAttribute("location", "left");
      const inactiveTab = document.createElement("li");
      inactiveTab.className = "tab";
      inactiveTab.innerHTML = '<span class="title icon icon-tools"></span>';
      const activeTab = document.createElement("li");
      activeTab.className = "tab active";
      activeTab.innerHTML = '<span class="title icon icon-tools"></span>';
      bar.append(inactiveTab, activeTab);
      fixture.appendChild(bar);
      attachToDOM(fixture);

      try {
        const style = getComputedStyle(bar);
        assert.equal(style.getPropertyValue("--dock-tab-inset").trim(), "3px");
        assert.equal(style.getPropertyValue("--dock-tab-border-radius").trim(), "6px");
        assert.equal(
          getComputedStyle(activeTab.firstElementChild).color,
          resolveColor(bar, "var(--tab-text-color-active)"),
        );
        assert.equal(
          getComputedStyle(inactiveTab.firstElementChild).color,
          resolveColor(bar, "var(--tab-text-color)"),
        );
        assert.notEqual(
          getComputedStyle(activeTab.firstElementChild).color,
          getComputedStyle(inactiveTab.firstElementChild).color,
        );

        bar.classList.remove("icons-only");
        assert.equal(getComputedStyle(bar).getPropertyValue("--dock-tab-inset").trim(), "");
      } finally {
        fixture.remove();
      }
    });
  }
});
