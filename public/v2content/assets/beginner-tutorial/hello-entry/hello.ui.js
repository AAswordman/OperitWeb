function Screen(ctx) {
  return ctx.UI.Column({ padding: 16 }, [
    ctx.UI.Text({ text: "你猜我从哪个入口进来的（）" })
  ]);
}
exports.default = Screen;
