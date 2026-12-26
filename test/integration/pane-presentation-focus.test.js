const { it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describeWithDocumentFocus("Aura pane presentation focus markers", () => {
  let presentation, bar;

  beforeEach(async () => {
    lumine.config.set("core.destroyEmptyPanes", false);
    lumine.config.set("theme.accentSource", "theme");
    attachToDOM(lumine.workspace.getElement());
    await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
  });

  afterEach(async () => {
    presentation?.dispose();
    presentation = null;
    bar?.remove();
    for (const mode of ["day", "night"]) await lumine.packages.deactivatePackage(`aura-${mode}-ui`);
    await lumine.packages.deactivatePackage("aura-theme");
  });

  for (const mode of ["day", "night"]) {
    it(`keeps its inset marker on a presented pane in ${mode}`, async () => {
      await lumine.packages.activatePackage(`aura-${mode}-ui`);
      const container = lumine.workspace.getMainWindow().getEditorContainer();
      const pane = container.getActivePane();
      pane.splitRight({ activate: false });
      const input = document.createElement("input");
      input.canCopy = () => false;
      input.getAllowedLocations = () => ["center"];
      pane.activateItem(input, { activatePane: true });
      bar = document.createElement("ul");
      bar.className = "tab-bar";
      bar.setAttribute("location", "center");
      bar.innerHTML = '<li class="tab active"><span class="title">Document</span></li>';
      pane.getElement().insertBefore(bar, pane.getElement().firstChild);
      input.focus();
      const tab = bar.querySelector(".tab.active");
      const before = getComputedStyle(tab, "::before");
      const original = {
        content: before.content,
        background: before.backgroundColor,
        width: before.width,
        left: before.left,
        top: before.top,
        bottom: before.bottom,
        radius: before.borderTopLeftRadius,
      };
      assert.equal(original.content, '""');
      assert.equal(original.width, "4px");

      presentation = container.presentPane(pane);

      const presented = getComputedStyle(tab, "::before");
      assert.equal(presented.content, original.content);
      assert.equal(presented.backgroundColor, original.background);
      assert.equal(presented.width, original.width);
      assert.equal(presented.left, original.left);
      assert.equal(presented.top, original.top);
      assert.equal(presented.bottom, original.bottom);
      assert.equal(presented.borderTopLeftRadius, original.radius);
      assert.equal(document.activeElement, input);
      presentation.dispose();
      assert.equal(getComputedStyle(tab, "::before").content, '""');
      assert.equal(getComputedStyle(tab, "::before").width, "4px");
    });
  }
});
