# 01. 快速开始

## 第一步　选择启动方式

打开 Operit2，点 **开始**。阅读用户协议与隐私政策，同意后继续。

![首次启动时的协议页](/v2content/assets/beginner-tutorial/images/agreement.png)

第一次用，选 **快速开始**。如果手机上已经配好了二代，电脑想接着用，选 **加入已有设备空间**。

![快速开始、从一代导入、加入设备空间、恢复备份](/v2content/assets/beginner-tutorial/images/quick-map.png)

**从 Operit1 导入** 需要一代导出的快照，只迁移一次。要让两台设备以后也同步，见[设备空间](/#/v2/guide/beginner-tutorial/04-space)。

## 第二步　授权和备份

只聊天可以直接点 **继续**。要让 ai 看屏幕再授予屏幕录制权限，要操作其他应用再授予辅助功能权限。

![Mac 上按需授予系统权限](/v2content/assets/beginner-tutorial/images/permission-map.png)

接着选一个应用外的文件夹备份聊天，也可以点 **稍后设置**。附件原件和工作区文件需要单独备份。

## 第三步　配置模型

这里以 DeepSeek 为例。Operit 通过 API 调用模型，供应商用 API Key 确认账号并计费。

![选 DeepSeek，点继续配置](/v2content/assets/beginner-tutorial/images/api-map.png)

1. 在 [DeepSeek 开放平台](https://platform.deepseek.com/api_keys) 创建 Key，确认 API 账户有可用额度。
2. 选 **DeepSeek → 继续配置**，保留默认服务地址，填入 Key。
3. 点 **拉取可用模型**，选一个默认模型，点 **继续**。这里用 DeepSeek V4 Flash。

用其他平台的 Key，就选给你发 Key 的平台。同一个模型可以由多家平台提供，Key 不通用。

已经跳过这一步的，去[设置里补填](/#/v2/guide/beginner-tutorial/03-model)。

## 第四步　开始聊天

回到聊天，点输入框左下角选模型，发一句「1+1？」。

![回复下方显示本次使用的模型](/v2content/assets/beginner-tutorial/images/answer.jpg)

收到回复就配好了。接下来试试让 ai 干点活，比如「用时间工具查一下这台电脑现在几点」。

模型要读电脑的时钟，会先请求调用工具。Operit 在电脑上执行，再把结果发给模型生成回答。具体过程见[工具调用原理](/#/v2/guide/beginner-tutorial/06-packages)。

[目录](/#/v2/guide) · [下一篇　初识界面](/#/v2/guide/beginner-tutorial/02-interface)
