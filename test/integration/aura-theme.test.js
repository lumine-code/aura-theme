const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

function assertClose(actual, expected, precision, context = "") {
  // Compare half a unit at the requested precision after rounding one extra digit.
  const delta = Math.round(Math.abs(actual - expected) * 10 ** (precision + 1));
  assert.ok(
    Number.isFinite(actual) && Number.isFinite(expected) && delta <= 5,
    `${context} Expected ${actual} to match ${expected} at ${precision} decimal places`.trim(),
  );
}

function findSharedOneUiPath(uiPaths, legacyBasename) {
  return (
    uiPaths.find((stylePath) => path.basename(stylePath) === "main.css") ??
    uiPaths.find((stylePath) => path.basename(stylePath) === legacyBasename)
  );
}

describe("aura-theme", () => {
  afterEach(async () => {
    await lumine.packages.deactivatePackage("aura-day-ui");
    await lumine.packages.deactivatePackage("aura-day-syntax");
    await lumine.packages.deactivatePackage("aura-night-ui");
    await lumine.packages.deactivatePackage("aura-night-syntax");
    await lumine.packages.deactivatePackage("aura-theme");
  });

  it("registers its light and dark themes as a pack", async () => {
    await lumine.packages.activatePackage("aura-theme");

    const themePack = lumine.themes.getThemePacks().find(({ name }) => name === "Aura");

    assert.deepEqual(themePack.light, ["aura-day-ui", "aura-day-syntax"]);
    assert.deepEqual(themePack.dark, ["aura-night-ui", "aura-night-syntax"]);
  });

  for (const theme of ["aura-day-ui", "aura-night-ui"]) {
    it(`rounds the select-list track background without narrowing its hit area in ${theme}`, async () => {
      const fixture = document.createElement("div");
      fixture.style.cssText = "position:fixed;inset:0";
      fixture.append(lumine.workspace.getElement());
      attachToDOM(fixture);
      await lumine.packages.activatePackage("aura-theme");
      await lumine.packages.activatePackage(theme);
      const host = lumine.workspace.addSelectList({
        items: Array.from({ length: 30 }, (_, index) => `Entry ${index}`),
        renderItem: (item) => ({ primary: item }),
      });
      try {
        await host.show();
        const list = host.getModel().getElement().querySelector("ol.list-group");
        list.style.maxHeight = "120px";
        const track = lumine.scrollbars.getVerticalTrack(list);
        await lumine.views.getNextUpdatePromise();
        const bounds = track.getBoundingClientRect();
        assert.ok(list.scrollHeight > list.clientHeight);
        assert.equal(bounds.height, list.clientHeight);
        for (const y of [bounds.top + 1, bounds.bottom - 1]) {
          assert.equal(track.contains(document.elementFromPoint(bounds.left + 1, y)), true);
        }
        assert.equal(getComputedStyle(track).backgroundColor, "rgba(0, 0, 0, 0)");
        const background = getComputedStyle(track, "::before");
        assert.notEqual(background.content, "none");
        assert.notEqual(background.backgroundColor, "rgba(0, 0, 0, 0)");
        assert.equal(background.borderRadius, "999px");
      } finally {
        await host.destroy();
      }
    });

    it(`covers the modal border under the Actions breadcrumb strip in ${theme}`, async () => {
      attachToDOM(lumine.workspace.getElement());
      await lumine.packages.activatePackage("aura-theme");
      await lumine.packages.activatePackage(theme);
      const host = lumine.workspace.addSelectList(
        { items: ["Project Root"], renderItem: (item) => ({ primary: item }) },
        { crumb: "Open" },
      );
      try {
        await host.show();
        await host.showActions();
        const strip = lumine.workspace.getElement().querySelector(".modal-breadcrumbs");
        const panel = lumine.workspace.getModalPanels().find((panel) => panel.isVisible());
        const surface = getComputedStyle(panel.getElement(), "::before").backgroundColor;
        assert.equal(getComputedStyle(strip).boxShadow, `${surface} 0px 2px 0px 0px`);
      } finally {
        await host.destroy();
      }
    });
  }

  it("joins standard tab edges at every active position without exposing the bar's border", async () => {
    await lumine.packages.activatePackage("aura-theme");

    for (const themeName of ["aura-day-ui", "aura-night-ui"]) {
      await lumine.packages.activatePackage(themeName);
      for (const location of ["center", "left", "right", "bottom"]) {
        const container = document.createElement(location === "center" ? "div" : "lumine-dock");
        const bar = document.createElement("ul");
        bar.className = "list-inline tab-bar inset-panel";
        bar.setAttribute("location", location);
        bar.style.display = "flex";
        container.appendChild(bar);
        document.body.appendChild(container);

        try {
          for (const width of [300, 344]) {
            bar.style.width = `${width}px`;
            for (const occupied of [false, true]) {
              bar.classList.toggle("is-fully-occupied", occupied);
              for (const count of [1, 3]) {
                bar.replaceChildren(
                  ...Array.from({ length: count }, () => {
                    const tab = document.createElement("li");
                    tab.className = "tab";
                    tab.style.flex = "1";
                    tab.innerHTML = '<span class="title">Panel</span>';
                    return tab;
                  }),
                );
                for (let activeIndex = 0; activeIndex < count; activeIndex++) {
                  [...bar.children].forEach((tab, index) => {
                    tab.classList.toggle("active", index === activeIndex);
                  });
                  const context = `${themeName}, ${location}, width=${width}, occupied=${occupied}, active=${activeIndex}/${count}`;
                  const bounds = [...bar.children].map((tab) => tab.getBoundingClientRect());
                  const barBounds = bar.getBoundingClientRect();
                  assertClose(bounds[0].left, barBounds.left, 6, context);
                  for (let index = 1; index < count; index++) {
                    assertClose(bounds[index].left, bounds[index - 1].right, 6, context);
                  }
                  if (location !== "center" || count > 1) {
                    assertClose(bounds.at(-1).right, barBounds.right, 6, context);
                  }
                }
              }
            }
          }
        } finally {
          container.remove();
        }
      }
      await lumine.packages.deactivatePackage(themeName);
    }
  });

  it("keeps tab close buttons centered on a whole pixel throughout their reveal", async () => {
    await lumine.packages.activatePackage("aura-theme");

    for (const themeName of ["aura-day-ui", "aura-night-ui"]) {
      await lumine.packages.activatePackage(themeName);
      const bar = document.createElement("ul");
      bar.className = "tab-bar";
      bar.style.cssText =
        "position:fixed;top:40px;left:20px;width:210px;font-size:12px;pointer-events:none";
      const tab = document.createElement("li");
      tab.className = "tab";
      const close = document.createElement("div");
      close.className = "close-icon";
      close.style.position = "absolute";
      tab.appendChild(close);
      bar.appendChild(tab);
      document.body.appendChild(bar);

      try {
        const hiddenBounds = close.getBoundingClientRect();
        const tabBounds = tab.getBoundingClientRect().toJSON();
        const centerX = hiddenBounds.x + hiddenBounds.width / 2;
        const centerY = hiddenBounds.y + hiddenBounds.height / 2;
        assert.equal(hiddenBounds.width, 0);
        assert.equal(hiddenBounds.height, 0);
        assert.equal(centerY, Math.round(centerY));

        tab.classList.add("is-hovered");
        const animation = close
          .getAnimations()
          .find((animation) => animation.transitionProperty === "transform");
        const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let duration = 0;
        if (reducedMotion) {
          assert.equal(animation, undefined);
          assert.equal(getComputedStyle(close).transitionDuration, "0s");
        } else {
          assert.notEqual(animation, undefined);
          animation.pause();
          duration = animation.effect.getTiming().duration;
          assert.ok(duration > 0);
        }

        for (const progress of [0, 0.125, 0.25, 0.5, 0.75, 1]) {
          if (animation) animation.currentTime = duration * progress;
          const bounds = close.getBoundingClientRect();
          assertClose(bounds.x + bounds.width / 2, centerX, 3);
          assertClose(bounds.y + bounds.height / 2, centerY, 3);
          assert.deepEqual(tab.getBoundingClientRect().toJSON(), tabBounds);
        }

        assertClose(close.getBoundingClientRect().width, close.offsetWidth, 3);
      } finally {
        bar.remove();
        await lumine.packages.deactivatePackage(themeName);
      }
    }
  });

  it("loads One first and keeps only Aura overrides locally", async () => {
    await lumine.packages.activatePackage("aura-theme");

    const uiPaths = lumine.packages.getLoadedPackage("aura-day-ui").getStylesheetPaths();
    const syntaxPaths = lumine.packages.getLoadedPackage("aura-day-syntax").getStylesheetPaths();
    // Anchor on the resolved package roots, never on a bare name substring: on
    // CI the checkout lives under a directory named after this repository, so
    // every path — one-theme's included — contains "aura-theme".
    const onePrefix =
      path.join(lumine.packages.resolvePackagePath("one-theme"), "styles") + path.sep;
    const auraPrefix =
      path.join(lumine.packages.getLoadedPackage("aura-theme").path, "styles") + path.sep;
    // The fallback keeps this repo's CI green until Lumine repins the
    // consolidated one-theme stylesheet.
    const oneUiPath = findSharedOneUiPath(
      uiPaths.filter((stylePath) => stylePath.startsWith(onePrefix)),
      "03-buttons.css",
    );
    const oneUiPalette = uiPaths.find(
      (stylePath) =>
        stylePath.startsWith(onePrefix) &&
        stylePath.includes(`${path.sep}day-ui${path.sep}`) &&
        path.basename(stylePath) === "variables.css",
    );
    const auraUiOverride = uiPaths.find(
      (stylePath) =>
        stylePath.startsWith(auraPrefix) && path.basename(stylePath) === "overrides.css",
    );
    const auraUiPalette = uiPaths.find(
      (stylePath) =>
        stylePath.startsWith(auraPrefix) &&
        stylePath.includes(`${path.sep}day-ui${path.sep}`) &&
        path.basename(stylePath) === "variables.css",
    );

    assert.notEqual(oneUiPath, undefined);
    assert.notEqual(oneUiPalette, undefined);
    assert.notEqual(auraUiOverride, undefined);
    assert.notEqual(auraUiPalette, undefined);
    assert.ok(uiPaths.indexOf(oneUiPath) < uiPaths.indexOf(auraUiOverride));
    assert.ok(uiPaths.indexOf(oneUiPalette) < uiPaths.indexOf(auraUiPalette));
    assert.equal(
      uiPaths.some((stylePath) => path.basename(stylePath) === "config.css"),
      false,
    );
    assert.equal(
      syntaxPaths.some(
        (stylePath) =>
          stylePath.startsWith(onePrefix) && path.basename(stylePath) === "04-base.css",
      ),
      true,
    );

    await lumine.packages.activatePackage("aura-day-ui");
    await lumine.packages.activatePackage("aura-day-syntax");
    assert.notEqual(lumine.themes.stylesheetElementForId(auraUiOverride), null);
    assert.notEqual(lumine.themes.stylesheetElementForId(auraUiPalette), null);

    const rootStyle = getComputedStyle(document.documentElement);
    assert.equal(rootStyle.getPropertyValue("--app-background-color").trim(), "#f2f2f2");
    assert.equal(rootStyle.getPropertyValue("--tool-panel-background-color").trim(), "#f2f2f2");
    assert.equal(rootStyle.getPropertyValue("--base-border-color").trim(), "hsl(228, 12%, 88%)");
    assert.equal(rootStyle.getPropertyValue("--accent-indicator-color").trim(), "#5a8ae9");
    assert.equal(rootStyle.getPropertyValue("--overlay-backdrop-color").trim(), "hsl(0, 0%, 48%)");
    assert.equal(
      rootStyle.getPropertyValue("--syntax-background-color").trim(),
      "hsl(0, 0%, 100%)",
    );
    assert.equal(rootStyle.getPropertyValue("--syntax-selection-color").trim(), "#ebebeb");
    assert.equal(rootStyle.getPropertyValue("--ui-border-radius").trim(), "6px");

    const gitList = document.createElement("div");
    gitList.className = "git-panel-FilePatchListView";
    const gitListItem = document.createElement("div");
    gitListItem.className = "git-panel-FilePatchListView-item is-selected";
    gitList.appendChild(gitListItem);
    document.body.appendChild(gitList);

    assert.equal(getComputedStyle(gitList).paddingTop, "4px");
    assert.equal(getComputedStyle(gitList).paddingBottom, "4px");
    assert.equal(getComputedStyle(gitListItem).borderRadius, "6px");
    gitList.remove();

    const listGroup = document.createElement("ul");
    listGroup.className = "list-group";
    document.body.appendChild(listGroup);

    assert.equal(getComputedStyle(listGroup).paddingTop, "4px");
    assert.equal(getComputedStyle(listGroup).paddingBottom, "4px");
    listGroup.remove();

    const modalListView = document.createElement("div");
    modalListView.className = "select-list";
    const modalList = document.createElement("ol");
    modalList.className = "list-group";
    modalListView.appendChild(modalList);
    const modalPanel = lumine.workspace.addModalPanel({ item: modalListView });
    const modalPanelElement = modalPanel.getElement();
    modalPanelElement.classList.add("modal");
    document.body.appendChild(modalPanelElement);

    try {
      assert.equal(getComputedStyle(modalPanelElement).borderBottomStyle, "none");
      assert.equal(getComputedStyle(modalList).paddingTop, "0px");
      assert.equal(getComputedStyle(modalList).paddingBottom, "0px");

      Array.from({ length: 13 }, (_, index) => {
        const row = document.createElement("li");
        row.textContent = `Result ${index + 1}`;
        modalList.appendChild(row);
        return row;
      });

      assert.ok(modalList.scrollHeight > modalList.clientHeight);
      assert.equal(getComputedStyle(modalList.firstElementChild).marginTop, "2px");
      assert.equal(getComputedStyle(modalList.firstElementChild).marginBottom, "2px");
    } finally {
      modalPanel.destroy();
    }

    const recentCommits = document.createElement("ul");
    recentCommits.className = "git-panel-RecentCommits-list";
    const recentCommit = document.createElement("li");
    recentCommit.className = "git-panel-RecentCommit most-recent is-selected";
    recentCommits.appendChild(recentCommit);
    document.body.appendChild(recentCommits);

    assert.equal(getComputedStyle(recentCommit).borderRadius, "6px");
    recentCommits.remove();

    const settingsView = document.createElement("div");
    settingsView.className = "settings-view";
    const configMenu = document.createElement("div");
    configMenu.className = "config-menu";
    const configNav = document.createElement("ul");
    configNav.className = "nav nav-pills nav-stacked";
    const configItem = document.createElement("li");
    configItem.className = "active";
    const configLink = document.createElement("a");
    configItem.appendChild(configLink);
    configNav.appendChild(configItem);
    configMenu.appendChild(configNav);
    settingsView.appendChild(configMenu);
    document.body.appendChild(settingsView);

    const configLinkStyle = getComputedStyle(configLink);
    const configItemStyle = getComputedStyle(configItem);
    assert.equal(configItemStyle.marginTop, "2px");
    assert.equal(configItemStyle.marginBottom, "2px");
    assert.equal(configLinkStyle.marginLeft, "4px");
    assert.equal(configLinkStyle.marginRight, "4px");
    assert.equal(configLinkStyle.borderRadius, "6px");
    settingsView.remove();

    const dock = document.createElement("lumine-dock");
    const dockTabBar = document.createElement("ul");
    dockTabBar.className = "tab-bar";
    const dockTab = document.createElement("li");
    dockTab.className = "tab active";
    dockTabBar.appendChild(dockTab);
    dock.appendChild(dockTabBar);
    document.body.appendChild(dock);

    let dockTabStyle = getComputedStyle(dockTab);
    assert.equal(dockTabStyle.flexGrow, "1");
    assert.equal(dockTabStyle.flexShrink, "1");
    assert.equal(dockTabStyle.maxWidth, "none");
    assert.equal(dockTabStyle.borderTopLeftRadius, "6px");
    assert.equal(dockTabStyle.borderTopRightRadius, "6px");
    assert.ok(dockTabStyle.boxShadow.includes("1px 0px 0px"));

    dockTabBar.classList.add("is-fully-occupied");
    assert.equal(
      getComputedStyle(dockTabBar).boxShadow,
      "rgb(221, 222, 228) 0px -1px 0px 0px inset",
    );
    dockTabStyle = getComputedStyle(dockTab);
    assert.equal(dockTabStyle.borderTopRightRadius, "0px");
    assert.equal(dockTabStyle.boxShadow, "none");

    const dockLastTab = document.createElement("li");
    dockLastTab.className = "tab";
    dockTabBar.appendChild(dockLastTab);

    const inactiveDockLastTabStyle = getComputedStyle(dockLastTab);
    assert.equal(inactiveDockLastTabStyle.borderTopRightRadius, "6px");
    assert.equal(inactiveDockLastTabStyle.boxShadow, "rgb(221, 222, 228) 0px -1px 0px 0px inset");

    dockTab.classList.remove("active");
    dockLastTab.classList.add("active");
    assert.equal(getComputedStyle(dockLastTab).boxShadow, "none");

    dockTabBar.classList.remove("is-fully-occupied");
    const unfilledDockLastTabStyle = getComputedStyle(dockLastTab);
    assert.equal(unfilledDockLastTabStyle.borderTopRightRadius, "6px");
    assert.ok(unfilledDockLastTabStyle.boxShadow.includes("1px 0px 0px"));
    dock.remove();

    const paneTabBar = document.createElement("ul");
    paneTabBar.className = "tab-bar";
    paneTabBar.setAttribute("location", "center");
    const paneTab = document.createElement("li");
    paneTab.className = "tab active";
    paneTabBar.appendChild(paneTab);
    document.body.appendChild(paneTabBar);

    assert.equal(getComputedStyle(paneTab).maxWidth, "210px");
    assert.equal(getComputedStyle(paneTab).borderTopLeftRadius, "0px");
    assert.equal(getComputedStyle(paneTab).borderTopRightRadius, "6px");

    const paneLastTab = document.createElement("li");
    paneLastTab.className = "tab";
    paneTabBar.appendChild(paneLastTab);
    paneTabBar.classList.add("is-fully-occupied");

    assert.equal(getComputedStyle(paneTab).borderTopLeftRadius, "0px");
    assert.equal(getComputedStyle(paneTab).borderTopRightRadius, "6px");
    assert.equal(getComputedStyle(paneLastTab).borderTopRightRadius, "6px");

    paneTab.classList.remove("active");
    paneLastTab.classList.add("active");
    assert.equal(getComputedStyle(paneTab).borderTopLeftRadius, "6px");
    assert.equal(getComputedStyle(paneLastTab).borderTopLeftRadius, "6px");
    assert.equal(getComputedStyle(paneLastTab).borderTopRightRadius, "0px");

    paneLastTab.remove();
    paneTab.classList.add("active");
    assert.equal(getComputedStyle(paneTab).borderTopRightRadius, "0px");

    const activeTabSignalStyle = getComputedStyle(paneTab, "::before");
    assert.equal(activeTabSignalStyle.top, "7px");
    assert.equal(activeTabSignalStyle.bottom, "7px");
    assert.equal(activeTabSignalStyle.left, "6px");
    assert.equal(activeTabSignalStyle.width, "4px");
    assert.equal(activeTabSignalStyle.borderTopLeftRadius, "999px");
    paneTabBar.remove();

    const statusBar = document.createElement("div");
    statusBar.className = "status-bar";
    const statusBarLeft = document.createElement("div");
    statusBarLeft.className = "status-bar-left";
    // The bar stamps `.status-bar-item` on each element it hosts; `.inline-block`
    // is a layout utility a tile may nest inside itself, and is not a tile.
    const statusBarItem = document.createElement("span");
    statusBarItem.className = "status-bar-item";
    const statusBarItemLink = document.createElement("a");
    statusBarItemLink.className = "inline-block";
    statusBarItem.appendChild(statusBarItemLink);
    statusBarLeft.appendChild(statusBarItem);
    statusBar.appendChild(statusBarLeft);
    const statusBarRight = document.createElement("div");
    statusBarRight.className = "status-bar-right";
    const settingsItem = document.createElement("span");
    settingsItem.className = "status-bar-item settings-icon";
    statusBarRight.appendChild(settingsItem);
    // git-panel and github-panel portal their contents into a host element, so
    // the tile is that host rather than the chip rendered inside it.
    const portalHost = document.createElement("div");
    portalHost.className = "react-lumine-status-bar status-bar-item";
    const portalTile = document.createElement("button");
    portalTile.className = "inline-block";
    portalHost.appendChild(portalTile);
    statusBarRight.appendChild(portalHost);
    statusBar.appendChild(statusBarRight);
    document.body.appendChild(statusBar);

    const statusBarItemStyle = getComputedStyle(statusBarItem);
    assert.equal(getComputedStyle(statusBarLeft).paddingLeft, "4px");
    assert.equal(getComputedStyle(statusBarRight).paddingRight, "4px");
    assert.equal(statusBarItemStyle.height, "26px");
    assert.equal(statusBarItemStyle.marginTop, "3px");
    assert.equal(statusBarItemStyle.marginBottom, "3px");
    assert.equal(statusBarItemStyle.borderRadius, "6px");

    // A tile's own nested blocks lay the tile out; only the tile is inset.
    const statusBarItemLinkStyle = getComputedStyle(statusBarItemLink);
    assert.equal(statusBarItemLinkStyle.marginTop, "0px");
    assert.equal(statusBarItemLinkStyle.marginBottom, "0px");

    const portalHostStyle = getComputedStyle(portalHost);
    assert.equal(portalHostStyle.height, "26px");
    assert.equal(portalHostStyle.marginTop, "3px");
    assert.equal(portalHostStyle.marginBottom, "3px");
    assert.equal(portalHostStyle.borderRadius, "6px");

    // The chip inside the host is layout, not a second tile.
    assert.equal(getComputedStyle(portalTile).borderRadius, "0px");
    statusBar.remove();

    const titleBar = document.createElement("div");
    titleBar.className = "title-bar";
    const controlTiles = document.createElement("div");
    controlTiles.className = "control-tiles";
    controlTiles.style.height = "36px";
    const titleBarItem = document.createElement("button");
    titleBarItem.className = "title-bar-item";
    controlTiles.appendChild(titleBarItem);
    titleBar.appendChild(controlTiles);
    document.body.appendChild(titleBar);

    const titleBarItemStyle = getComputedStyle(titleBarItem);
    assert.equal(titleBarItemStyle.height, "30px");
    assert.equal(titleBarItemStyle.marginTop, "3px");
    assert.equal(titleBarItemStyle.marginBottom, "3px");
    assert.equal(titleBarItemStyle.borderRadius, "6px");

    const appMenu = document.createElement("div");
    appMenu.className = "app-menu";
    const menuLabel = document.createElement("div");
    menuLabel.className = "menu-label";
    appMenu.appendChild(menuLabel);
    titleBar.appendChild(appMenu);

    const menuHighlightStyle = getComputedStyle(menuLabel, "::before");
    assert.equal(menuHighlightStyle.top, "3px");
    assert.equal(menuHighlightStyle.bottom, "3px");
    assert.equal(menuHighlightStyle.borderTopLeftRadius, "6px");
    titleBar.remove();
  });

  it("uses theme-consistent generic navigation and keyboard-visible custom controls", async () => {
    await lumine.packages.activatePackage("aura-theme");
    await lumine.packages.activatePackage("aura-day-ui");

    const fixture = document.createElement("div");
    fixture.className = "theme-aura-day-ui";
    const nav = document.createElement("ul");
    nav.className = "nav nav-pills";
    nav.innerHTML = '<li class="active"><a>Active</a></li>';
    fixture.appendChild(nav);
    document.body.appendChild(fixture);

    try {
      const link = nav.querySelector("a");
      const linkStyle = getComputedStyle(link);
      const colorProbe = document.createElement("span");
      colorProbe.style.color = "var(--text-color-selected)";
      colorProbe.style.backgroundColor = "var(--background-color-selected)";
      fixture.appendChild(colorProbe);

      const colorProbeStyle = getComputedStyle(colorProbe);
      assert.equal(linkStyle.color, colorProbeStyle.color);
      assert.equal(linkStyle.backgroundColor, colorProbeStyle.backgroundColor);
      assert.equal(linkStyle.borderRadius, "6px");

      for (const kind of ["primary", "info", "success", "warning", "error"]) {
        const button = document.createElement("button");
        button.className = `btn btn-${kind}`;
        fixture.appendChild(button);

        assert.equal(getComputedStyle(button).backgroundImage, "none");
      }

      const buttonGroup = document.createElement("div");
      buttonGroup.className = "btn-group";
      const firstSelectedButton = document.createElement("button");
      firstSelectedButton.className = "btn btn-default selected";
      const secondSelectedButton = document.createElement("button");
      secondSelectedButton.className = "btn btn-default selected";
      buttonGroup.append(firstSelectedButton, secondSelectedButton);
      fixture.appendChild(buttonGroup);

      const separatorProbe = document.createElement("span");
      separatorProbe.style.color =
        "color-mix(in srgb, var(--button-border-color) 50%, var(--button-border-color-selected))";
      fixture.appendChild(separatorProbe);

      const selectedButtonStyle = getComputedStyle(secondSelectedButton);
      assert.equal(selectedButtonStyle.borderLeftColor, getComputedStyle(separatorProbe).color);
      assert.notEqual(selectedButtonStyle.borderLeftColor, selectedButtonStyle.backgroundColor);

      const textInput = document.createElement("input");
      fixture.appendChild(textInput);
      textInput.focus();
      for (const [type, className] of [
        ["checkbox", "input-checkbox"],
        ["radio", "input-radio"],
        ["checkbox", "input-toggle"],
        ["range", "input-range"],
      ]) {
        const control = document.createElement("input");
        control.type = type;
        control.className = className;
        fixture.appendChild(control);
        control.focus();

        assert.equal(document.activeElement, control);
        assert.notEqual(getComputedStyle(control).boxShadow, "none");
      }
    } finally {
      fixture.remove();
    }
  });

  it("does not overwrite One's Git status and diff colors", () => {
    const uiProperties = [
      "--text-color-added",
      "--text-color-modified",
      "--text-color-removed",
      "--text-color-renamed",
      "--text-color-conflicted",
    ];
    const syntaxProperties = [
      "--syntax-color-added",
      "--syntax-color-modified",
      "--syntax-color-removed",
      "--syntax-color-renamed",
    ];

    for (const [relativePath, properties] of [
      ["styles/day-ui/variables.css", uiProperties],
      ["styles/night-ui/variables.css", uiProperties],
      ["styles/day-syntax/variables.css", syntaxProperties],
      ["styles/night-syntax/variables.css", syntaxProperties],
    ]) {
      const source = fs.readFileSync(path.join(__dirname, "../..", relativePath), "utf8");
      for (const propertyName of properties) {
        assert.doesNotMatch(source, new RegExp(`${propertyName}\\s*:`));
      }
    }
  });

  it("uses the deeper Aura surfaces in its night pair", async () => {
    await lumine.packages.activatePackage("aura-theme");
    await lumine.packages.activatePackage("aura-night-ui");
    await lumine.packages.activatePackage("aura-night-syntax");

    const rootStyle = getComputedStyle(document.documentElement);
    assert.equal(rootStyle.getPropertyValue("--app-background-color").trim(), "hsl(228, 22%, 6%)");
    assert.equal(rootStyle.getPropertyValue("--base-border-color").trim(), "hsl(228, 22%, 4%)");
    assert.equal(
      rootStyle.getPropertyValue("--syntax-background-color").trim(),
      "hsl(228, 20%, 10%)",
    );
    assert.equal(rootStyle.getPropertyValue("--accent-indicator-color").trim(), "#5a8ae9");
    assert.equal(rootStyle.getPropertyValue("--overlay-backdrop-color").trim(), "hsl(0, 0%, 12%)");
  });

  it("follows accent overrides in selected buttons, progress bars and tooltips", async () => {
    await lumine.packages.activatePackage("aura-theme");
    const root = document.documentElement;
    for (const themeName of ["aura-day-ui", "aura-night-ui"]) {
      await lumine.packages.activatePackage(themeName);
      const fixture = document.createElement("div");
      fixture.innerHTML =
        '<button class="btn selected">Selected</button><progress class="progress" value="1" max="2"></progress><span></span>';
      document.body.appendChild(fixture);
      root.style.setProperty("--accent-indicator-color", "rgb(1, 2, 3)");
      root.style.setProperty("--accent-background-color", "rgb(4, 5, 6)");
      root.style.setProperty("--accent-foreground-color", "rgb(240, 241, 242)");
      try {
        const button = getComputedStyle(fixture.querySelector("button"));
        assert.equal(button.backgroundColor, "rgb(4, 5, 6)");
        assert.equal(button.color, "rgb(240, 241, 242)");
        const probe = fixture.querySelector("span");
        for (const [variable, expected] of [
          ["progress-background-color", "rgb(1, 2, 3)"],
          ["tooltip-background-color", "rgb(4, 5, 6)"],
          ["tooltip-text-color", "rgb(240, 241, 242)"],
        ]) {
          probe.style.color = `var(--${variable})`;
          assert.equal(getComputedStyle(probe).color, expected);
        }
      } finally {
        for (const variable of [
          "accent-indicator-color",
          "accent-background-color",
          "accent-foreground-color",
        ]) {
          root.style.removeProperty(`--${variable}`);
        }
        fixture.remove();
        await lumine.packages.deactivatePackage(themeName);
      }
    }
  });
});
