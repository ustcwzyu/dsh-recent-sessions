# 最近会话 · Recent sessions

在 DeepSeek Harness 左侧「工作区」标题和第一个文件夹之间，按最后更新时间列出各工作区的会话。原有文件夹和会话列表保留在下方，不用打开浮层或切换面板。

**适用版本：DSH 0.3.0-rc.4。** 同名插件较多，安装时请核对仓库为 `ustcwzyu/dsh-recent-sessions`。不要与其他使用相同包名、条目 ID 或替换工作区浏览器的插件同时启用。

## 安装 v1.0.0

在「插件 → 添加插件」中粘贴以下地址，安装并启用。无需密钥，也不需要在本地编译插件。

```text
https://github.com/ustcwzyu/dsh-recent-sessions/releases/download/v1.0.0/dsh-recent-sessions-1.0.0.tgz
```

如果使用 `dsh web` 的 `web` 配置，也可以运行：

```sh
dsh plugin --profile web add https://github.com/ustcwzyu/dsh-recent-sessions/releases/download/v1.0.0/dsh-recent-sessions-1.0.0.tgz
```

## 使用

- **点「最近会话」**折叠或展开。点右侧的「5 条」选择 1–20 条。主机配置 `defaultLimit` 是初始条数，默认 5；在侧栏选回默认值即可清除本机覆盖。
- **看文件夹区分同名会话。** 行内显示工作目录的末级名称；侧栏很窄时优先显示标题。悬停在会话行可查看原生详情。
- **直接操作原会话。** 点击打开，右键使用原生菜单。置顶、重命名或归档作用于同一个会话。最近列表按 `updatedAt` 排序，不按打开顺序，也不能手动拖动改序。
- 搜索或仅查看归档时不显示分组。空白、归档、侧会话和子代理会话不参与排名；没有符合条件的会话时隐藏分组。

## 兼容性与数据

当前 DSH 没有提供列表顶部的独立插槽。本插件在运行时包装工作区浏览器的渲染函数，复用原生会话行和菜单，停用时撤销包装。它依赖这一版的内部组件结构，不修改 DSH 的应用文件，因此只声明已验证的版本。

插件读取 DSH 已加载的会话列表和工作目录。浏览器本地存储只记录折叠状态和条数偏好，不另存聊天内容或目录，也不向外部服务上传会话数据。安装包与校验值见 [GitHub Release](https://github.com/ustcwzyu/dsh-recent-sessions/releases/tag/v1.0.0)。

## English

For **DeepSeek Harness 0.3.0-rc.4** only. Paste the release URL above into **Plugins → Add plugin**, install, and enable. A collapsible list appears above the original workspace folders. Choose 1–20 sessions (default 5), use the folder labels to tell similar titles apart, and right-click for native actions. The list follows last update time, not visits or pin order. It wraps this version’s workspace renderer at runtime. Only display preferences are stored locally; no API key is required.
