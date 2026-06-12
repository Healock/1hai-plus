# 1hai+

<p align="center">
  <strong>一套面向 storepro.1hai.cn 的 Chrome MV3 工作台增强扩展。</strong>
</p>

<p align="center">
  <a href="https://github.com/Healock/1hai-plus/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Healock/1hai-plus?style=for-the-badge&logo=github"></a>
  <a href="https://github.com/Healock/1hai-plus/network/members"><img alt="GitHub forks" src="https://img.shields.io/github/forks/Healock/1hai-plus?style=for-the-badge&logo=github"></a>
  <a href="https://github.com/Healock/1hai-plus/issues"><img alt="GitHub issues" src="https://img.shields.io/github/issues/Healock/1hai-plus?style=for-the-badge&logo=github"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-MV3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111">
</p>

<p align="center">
  <a href="#核心能力">核心能力</a>
  ·
  <a href="#安装">安装</a>
  ·
  <a href="#模块架构">模块架构</a>
  ·
  <a href="#安全边界">安全边界</a>
  ·
  <a href="#开发与验证">开发与验证</a>
</p>

---

## 项目定位

`1hai+` 是一个直接运行在一嗨后台页面上的浏览器扩展，目标是把高频、重复、跨页面的信息处理工作压缩成更快、更清晰的操作流。它不接管账号、不保存密码、不引入外部后端，也不需要构建步骤；加载扩展后，脚本会在 `https://storepro.1hai.cn/*` 页面内按路由挂载对应增强模块。

> 免责声明：本项目不是一嗨官方产品。它会自动读取并操作页面 DOM，使用前应在测试账号或低风险场景中验证行为，自动确认类功能尤其需要人工理解配置含义。

## 核心能力

| 模块 | 能力 | 入口 |
| --- | --- | --- |
| 新订单瀑布流 | 聚合分页表格，生成卡片式订单视图，支持取还车点和代表筛选 | `neworder.js` |
| 车辆移动确认 | 批量处理车辆移动确认，支持门店、工号池、输入速度和失败保护 | `carmove.js` |
| 车辆雷达地图 | 扫描车辆定位，构建可点击的大地图和车辆状态表 | `radar.js` + `hook.js` |
| 特斯拉管理 | 扫描特斯拉车辆，缓存车辆状态和可用远控操作 | `tesla.js` |
| 订单详情增强 | 重组订单详情、凭证、风控、财务和流转日志 | `orderdetail.js` |
| 门店大盘 | 将原生大盘重绘为更紧凑的指标面板和时间分布 | `dashboard.js` |
| 配置中心 | 在后台侧边栏注入 `1hai+` 设置入口 | `main.js` |

## 安装

1. 下载或克隆本仓库：

   ```powershell
   git clone https://github.com/Healock/1hai-plus.git
   ```

2. 打开 Chrome 扩展管理页面：

   ```text
   chrome://extensions/
   ```

3. 开启右上角“开发者模式”。
4. 点击“加载已解压的扩展程序”。
5. 选择本仓库目录。
6. 打开或刷新 `https://storepro.1hai.cn/`。

## 使用方式

- 进入订单列表页后，点击查询会触发瀑布流聚合。
- 进入车辆移动页后，右下角会出现自动确认按钮，可选择处理数量。
- 进入车辆定位页后，启动大地图可以扫描当前表格内车辆定位。
- 进入订单详情页后，页面会自动重组为增强视图。
- 进入 Dashboard 页面后，原生大盘会被增强面板替代。
- 左侧菜单中的 `1hai+` 入口用于配置瀑布流、车辆移动和特斯拉扫描。

## 模块架构

```mermaid
flowchart LR
  manifest["manifest.json"] --> utils["utils.js"]
  utils --> modules["业务模块"]
  modules --> neworder["neworder.js"]
  modules --> carmove["carmove.js"]
  modules --> radar["radar.js"]
  modules --> tesla["tesla.js"]
  modules --> orderdetail["orderdetail.js"]
  modules --> dashboard["dashboard.js"]
  modules --> main["main.js 路由与配置中心"]
  radar --> hook["hook.js 页面级地图/网络嗅探"]
```

加载顺序由 `manifest.json` 控制：`utils.js` 先提供公共工具，业务模块注册到 `window.HaiPlus`，最后由 `main.js` 根据当前 URL 初始化或卸载对应模块。

## 安全边界

这个扩展属于页面自动化工具，核心风险来自“页面结构变化”和“自动点击”。当前分支已经加入几层防护：

- 车辆移动确认在工号、员工选项、原因选项或确定按钮缺失时会停止当前单。
- 工号输入速度限制在 `20-300ms`，避免过快导致下拉匹配失败。
- Radar 的页面级 hook 加了幂等保护，并只在扫描期间解析坐标数据。
- 动态 UI 的主要业务字段通过 `escapeHTML()` 转义，降低页面字段污染扩展 UI 的风险。
- `content.js` 仅作为 legacy 参考文件保留，当前不会被 `manifest.json` 加载。

## 开发与验证

本项目没有构建系统，修改后直接刷新扩展即可验证。提交前建议运行：

```powershell
$files = Get-ChildItem -Filter *.js | Select-Object -ExpandProperty Name
foreach ($f in $files) {
  node --check $f
}

node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); console.log('manifest OK')"
git diff --check
```

推荐手动回归路径：

1. Chrome 扩展页重新加载 `1hai+`。
2. 刷新 `storepro.1hai.cn`。
3. 分别进入订单列表、车辆移动、车辆定位、订单详情和 Dashboard 页面。
4. 检查按钮是否只出现一次，页面切换后是否能正常卸载。
5. 在车辆移动页用少量记录验证自动确认失败保护。

## Star History

<a href="https://star-history.com/#Healock/1hai-plus&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Healock/1hai-plus&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=Healock/1hai-plus&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=Healock/1hai-plus&type=Date" />
  </picture>
</a>

## Roadmap

- 增加最小化测试夹具，模拟关键 DOM 结构做自动回归。
- 将高风险自动化动作拆出统一的 guard/confirm 层。
- 给配置中心增加导入导出能力。
- 为不同业务页补充截图和使用示例。
- 继续压缩全局 CSS 影响范围，降低和原生 Ant Design 样式冲突的概率。

## License

当前仓库尚未声明开源许可证。未经仓库所有者明确授权，请不要将本项目用于再分发或商业用途。
