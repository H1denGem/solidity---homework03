# 📜 部署验证脚本使用指南

## 🎯 概述

本项目提供了两个脚本来验证部署在 Sepolia 测试网上的拍卖系统合约：

1. **quick-verify.ts** - 快速验证（推荐首次使用）

## 🚀 快速开始

### 步骤 1: 配置环境变量

复制 `.env.example` 为 `.env` 并填写实际值：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入：
- `AUCTION_PROXY_ADDRESS`: 代理合约地址（从部署输出获取）
- `PROXY_ADMIN_ADDRESS`: ProxyAdmin 地址（从部署输出获取）

### 步骤 2: 运行快速验证

```bash
npx hardhat run scripts/quick-verify.ts --network sepolia
```

**预期输出：**
```
🔍 快速验证 Sepolia 部署...

账户: 0xYourAddress
余额: 0.5 ETH

📊 合约状态：
   版本: AuctionNFT V1.0
   手续费率: 250 基点 (2.5%)
   手续费接收者: 0xOwnerAddress
   合约所有者: 0xOwnerAddress
   ProxyAdmin 所有者: 0xOwnerAddress

🔮 Price Feed 配置：
   ETH Feed: 0xPriceFeedAddress

✅ 验证完成！合约运行正常。
```

## 🔧 常见问题

### Q1: 如何获取合约地址？

从部署命令的输出中获取，或查看：
```
ignition/deployments/sepolia/deployed_addresses.json
```

### Q2: 遇到 "insufficient funds" 错误？

从 Sepolia Faucet 获取测试 ETH：
- https://sepoliafaucet.com/
- https://faucets.chain.link/sepolia

### Q3: 网络连接超时？

1. 检查 RPC URL 是否正确
2. 尝试更换 RPC 提供商（Infura, Alchemy, QuickNode）
3. 如果使用代理，确保已正确配置

### Q4: 如何在不设置环境变量的情况下运行？

直接修改脚本顶部的地址常量：

```typescript
const PROXY_ADDRESS = "你的实际地址";
const PROXY_ADMIN_ADDRESS = "你的实际地址";
```

## 📝 脚本结构说明

### quick-verify.ts
```typescript
1. 连接到合约
2. 读取基本状态
3. 验证配置
4. 输出结果
```

## ⚠️ 注意事项

1. **Gas 费用**：完整验证会消耗少量 Sepolia ETH
2. **时间限制**：完整测试中的"结束拍卖"步骤已跳过，需要等待拍卖到期
3. **安全性**：永远不要将 `.env` 文件提交到 Git
4. **网络选择**：确保使用 `--network sepolia` 参数

## 🎓 学习要点

通过这些脚本，你可以学习：
- 如何使用 Hardhat 与已部署的合约交互
- 如何读取合约状态和配置
- 如何执行合约函数调用
- 如何处理交易和事件
- 如何编写自动化验证脚本

## 📚 相关资源

- [Hardhat 文档](https://hardhat.org/docs)
- [Ethers.js 文档](https://docs.ethers.org/v6/)
- [Sepolia 区块浏览器](https://sepolia.etherscan.io/)
- [OpenZeppelin 代理模式](https://docs.openzeppelin.com/contracts/5.x/api/proxy)

## 🆘 获取帮助

如果遇到问题：
1. 检查控制台错误信息
2. 确认合约地址正确
3. 验证网络连接
4. 查看 `ignition/deployments` 目录中的部署记录
5. 在 Sepolia Etherscan 上验证合约是否存在

---

**祝你验证顺利！🎉**
