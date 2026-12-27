const screen = require("./hello.ui.js").default;
const route = "toolpkg:com.example.hello_entry:ui:hello";
const title = { zh: "入口演示", en: "Hello Entry" };

exports.registerToolPkg = function registerToolPkg() {
  ToolPkg.registerUiRoute({
    id: "hello", route, title, runtime: "compose_dsl", screen
  });
  ToolPkg.registerNavigationEntry({
    id: "hello_sidebar", surface: "main_sidebar_plugins",
    route, title, icon: "Extension", order: 150
  });
  ToolPkg.registerNavigationEntry({
    id: "hello_detail", surface: "toolbox", route, title
  });
  return true;
};
