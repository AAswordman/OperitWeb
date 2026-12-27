# 04. 工作区、身份和设备空间

## 工作区

给对话绑定一个文件夹，ai 就知道去哪里读写项目文件。点聊天右上角的分栏按钮打开工作区。

![工作区主页](/v2content/assets/beginner-tutorial/images/workspace-map.png)

- 从头做项目选 **创建工作区**，接着做选 **选择现有工作区**。
- 文件已经在电脑上，点对话旁的 **… → 项目绑定 → 绑定本地文件夹**。
- 临时生成的文档、图片，可以直接在 **对话产出** 里找。

![未绑定项目的对话列在未关联项目下](/v2content/assets/beginner-tutorial/images/back.jpg)

绑好后，可以先让 ai「列出工作区根目录里的文件」。确认目录正确，再让 ta 改文件。

## 身份

一个身份有自己独立的聊天、配置、工作区和设备空间。比如我为了写教程，新建了一个 demo，原来配好的 Key 也就看不到了（）

![点击设备空间名称管理本机身份](/v2content/assets/beginner-tutorial/images/space-map.png)

进入 **设置 → 设备空间**，点顶部的空间名称。

![新建身份和切换身份](/v2content/assets/beginner-tutorial/images/identity.jpg)

点 **新建身份**，命名后再点 **切换**。切换会结束当前运行实例，先等正在执行的任务完成。

## 设备空间

想让电脑接着用手机上的聊天，两台设备需要加入同一个空间。给两边的身份起同一个名字没有用。

![这里以手机加入 Mac 的空间为例](/v2content/assets/beginner-tutorial/images/connect-map.png)

以手机加入 Mac 的空间为例，两端都进入 **设置 → 设备空间 → 添加设备**。

1. Mac 点 **出示连接码**，手机点 **扫码连接**。同一局域网内也可以选择附近设备，输入配对码。
2. 手机确认要加入的空间。需要管理员批准时，在管理端核对设备并通过申请。
3. 在 Mac 上改一个对话标题，看看手机上是否跟着变了。

改标题时，Operit 会把这次修改记录为事务。设备交换事务后，手机就知道哪条对话改成了什么名字。直接改数据库可能漏掉同步记录。让 ai 管理聊天时，请使用 **Operit 平台编辑器**。

## 在哪台设备上执行

![点聊天页右上角的本机查看执行设备](/v2content/assets/beginner-tutorial/images/demoHome.jpg)

点 **百分比 · 本机 → 节点与路由**，选择在线的执行设备。比如原稿只放在 Mac 的非共享目录里，手机上能看到这条聊天，也得让 Mac 在线才能继续操作那份文件。

[上一篇　模型配置](/#/v2/guide/beginner-tutorial/03-model) · [下一篇　工作区与浏览器设置](/#/v2/guide/beginner-tutorial/05-workspace)
