# 03. 模型配置与功能模型

## 配置供应商

同一家供应商可以提供多个模型，同一个模型也可以在不同平台调用。**换平台要配供应商，换型号只要选模型。**

![设置 → 模型与 AI](/v2content/assets/beginner-tutorial/images/llm-map.png)

进入 **设置 → 模型与 AI → LLM 供应商**。列表里已经有 DeepSeek，直接点进去。没有对应平台才点「添加」。

![编辑账号和添加模型的入口](/v2content/assets/beginner-tutorial/images/provider-map.png)

填 Key 点右上角的 **编辑**。要在这家供应商下再加一个型号，点左边的 **添加模型**。

![编辑供应商中的服务地址和账号](/v2content/assets/beginner-tutorial/images/editor.jpg)

- **供应商类型** 决定请求格式。使用兼容接口时，注意区分 Chat Completions 和 Responses。
- **API 地址** 决定请求发往哪里。官方预设一般不用改，自定义地址按平台的 API 文档填写。
- **账号** 用于认证和计费。点右边的 **＋** 添加 Key。

![先添加账号，再保存供应商](/v2content/assets/beginner-tutorial/images/adding-map.png)

名称可以留空。填入 Key，先点 **添加**，再点 **保存**。反馈问题时别把 Key 也截进去。

回到聊天，点输入框左下角的模型名，选好模型发一句话测试。提示找不到模型时，核对平台提供的模型 ID。

## 功能模型

聊天已经收到回复了，怎么又提示生成标题失败？

回复消息和生成标题是两次独立的请求。两次可以用同一个模型，也可以分别指定。比如写代码用能力强的模型，起标题用费用低的模型。

![功能模型分配里的聊天模型](/v2content/assets/beginner-tutorial/images/mapping.jpg)

展开 **设置 → 模型与 AI → 功能模型分配**。哪项功能报错，就检查那一项绑定的供应商、模型和可用额度。只换输入框里的聊天模型，其他功能可能仍在用原来的配置。

[上一篇　初识界面](/#/v2/guide/beginner-tutorial/02-interface) · [下一篇　工作区、身份和设备空间](/#/v2/guide/beginner-tutorial/04-space)
