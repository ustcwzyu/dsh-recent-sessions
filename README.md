# 最近会话 · Recent sessions

在 DeepSeek Harness 左侧「工作区」标题和第一个文件夹之间，按最后更新时间列出各工作区的会话。原有文件夹和会话列表保留在下方，不用打开浮层或切换面板。

**适用版本：DSH 0.4.x（含预发布版本，`engines.dsh` 为 `^0.4.0-rc.1`）。** 已在 0.4.0-rc.1 与 0.4.1-alpha.1 实测；后续 0.4.x 预发布和正式版会由 SemVer 自动匹配。0.3.x 用户请继续使用 v1.0.4。同名插件较多，安装时请核对仓库为 `ustcwzyu/dsh-recent-sessions`。不要与其他使用相同包名、条目 ID 或替换工作区浏览器的插件同时启用。

## 安装 v1.0.5

在「插件 → 添加插件」中粘贴以下地址，安装并启用。无需密钥，也不需要在本地编译插件。

```text
https://github.com/ustcwzyu/dsh-recent-sessions/releases/download/v1.0.5/dsh-recent-sessions-1.0.5.tgz
```

如果使用 `dsh web` 的 `web` 配置，也可以运行：

```sh
dsh plugin --profile web add https://github.com/ustcwzyu/dsh-recent-sessions/releases/download/v1.0.5/dsh-recent-sessions-1.0.5.tgz
```

## 使用

- **点「最近会话」**折叠或展开。点右侧的「5 条」选择 1–20 条。主机配置 `defaultLimit` 是初始条数，默认 5；在侧栏选回默认值即可清除本机覆盖。
- **返回上个会话。** 在主视图先后打开 A 和 B，点击条数旁的返回按钮切回 A，再点一次切回 B。后台消息不会改变返回目标。没有有效目标、查看独立面板或缺少权限时，按钮会隐藏。
- **区分同名目录。** 两个文件夹都叫 `app` 时，行内会补上必要的父目录，例如 `north/app` 和 `south/app`。侧栏很窄时优先显示会话标题，悬停在行上可查看原生详情。
- **选会话时保持顺序。** 鼠标停在列表内或用键盘聚焦会话时，新消息暂时不会把条目挤走。移开鼠标并移出键盘焦点后恢复排序。已归档或失去访问权限的会话会立即隐藏。
- **直接操作原会话。** 点击打开，右键使用原生菜单。置顶、重命名或归档作用于同一个会话。最近列表按 `updatedAt` 排序，不按打开顺序，也不能手动拖动改序。
- 搜索或仅查看归档时不显示分组。空白、归档、侧会话和子代理会话不参与排名；没有符合条件的会话时隐藏分组。

## 兼容性与数据

当前 DSH 没有提供列表顶部的独立插槽。本插件在运行时包装工作区浏览器的渲染函数，复用原生会话行和菜单，停用时撤销包装。它依赖这一版的内部组件结构，不修改 DSH 的应用文件。v1.0.5 把 `engines.dsh` 改为 `^0.4.0-rc.1`，由 DSH 的 SemVer 匹配自动覆盖后续 0.4.x（含预发布）；已在 0.4.0-rc.1 和 0.4.1-alpha.1 实测。如后续宿主结构与假定不符，分组会隐藏，原工作区列表继续显示。

插件读取 DSH 已加载的会话列表和工作目录。返回按钮只在本窗口内存中保留最近观察到的两个主视图会话 ID，刷新后不保留。浏览器本地存储只记录折叠状态和条数偏好，不另存聊天内容或目录，也不向外部服务上传会话数据。安装包与校验值见 [GitHub Release](https://github.com/ustcwzyu/dsh-recent-sessions/releases/tag/v1.0.5)。

## English

For **DeepSeek Harness 0.4.x, including prereleases** (`engines.dsh: ^0.4.0-rc.1`; tested on 0.4.0-rc.1 and 0.4.1-alpha.1). Use v1.0.4 on DSH 0.3.x. Paste the release URL above into **Plugins → Add plugin**, install, and enable. The collapsible list above the original workspace folders shows 1–20 sessions (default 5) by last update. It adds parent names to distinguish matching folders and pauses reordering while you hover or use the keyboard. Right-click for native actions.

**Back** switches between the last two main-view sessions observed in this window. Background messages do not change the target. The plugin keeps those IDs in memory and saves only display preferences locally. It wraps this version’s workspace renderer at runtime. No API key is required.
