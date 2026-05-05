# 部署验证脚本使用说明

本目录包含用于验证 Sepolia 测试网部署的拍卖系统合约的脚本。

## 📁 脚本文件

### `quick-verify.ts` - 快速验证脚本
仅检查合约基本状态和关键配置。

## 🚀 使用方法

### 前置准备

1. **确保已安装依赖**
   ```bash
   npm install
   ```

2. **配置环境变量**（可选）
   
   在项目根目录创建 `.env` 文件：
   ```env
   # 合约地址（从部署输出中获取）
   AUCTION_PROXY_ADDRESS=0xDE18C01058F6028466458dC7F9BDA28158c247BD
   PROXY_ADMIN_ADDRESS=0x88DA64F802B0e27117bCf76dBDF999856512506e
   
   # 测试合约地址（用于完整流程测试）
   MOCK_ERC20_ADDRESS=0x...
   MY_NFT_ADDRESS=0x...
   MOCK_PRICE_FEED_ADDRESS=0x...
   ```

3. **确保 hardhat.config.ts 已配置 Sepolia 网络**
   ```typescript
   networks: {
     sepolia: {
       url: process.env.SEPOLIA_RPC_URL || "",
       accounts: [process.env.SEPOLIA_PRIVATE_KEY || ""],
     }
   }
   ```

### 运行快速验证

```bash
npx hardhat run scripts/quick-verify.ts --network sepolia
```

**输出示例：**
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

## 🔧 自定义合约地址

如果不想使用环境变量，可以直接修改脚本中的地址：

```typescript
// 在脚本顶部修改
const PROXY_ADDRESS = "你的代理合约地址";
const PROXY_ADMIN_ADDRESS = "你的ProxyAdmin地址";
```

## 📝 验证内容

### 基本状态检查
- ✅ 合约版本号
- ✅ 手续费率配置
- ✅ 手续费接收者地址
- ✅ 合约所有权
- ✅ ProxyAdmin 所有权

### Price Feed 配置
- ✅ ETH/USD 预言机地址
- ✅ ERC20/USD 预言机地址（如已配置）

## ⚠️ 注意事项

1. **Gas 费用**：运行完整测试会消耗 Sepolia ETH，请确保账户有足够余额。

2. **合约地址**：确保使用的合约地址是最新部署的地址。可以从以下位置获取：
   - 部署命令的输出日志
   - `ignition/deployments/sepolia/deployed_addresses.json`

3. **网络问题**：如果遇到连接超时错误，请检查：
   - RPC URL 是否正确
   - 是否需要配置代理
   - Sepolia 测试网是否正常

## 🐛 故障排除

### 问题 1: "insufficient funds"
**解决方案**：从 Sepolia faucet 获取测试 ETH
- https://sepoliafaucet.com/
- https://faucets.chain.link/sepolia

### 问题 2: "contract not deployed"
**解决方案**：检查合约地址是否正确，或重新部署合约

### 问题 3: "call revert exception"
**解决方案**：可能是合约未正确初始化，检查部署过程是否完整

### 问题 4: 网络连接超时
**解决方案**：配置代理或使用其他 RPC 节点
```env
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY
```

## 📚 相关文档

- [Hardhat Ignition 文档](https://hardhat.org/ignition)
- [OpenZeppelin 代理模式](https://docs.openzeppelin.com/contracts/5.x/api/proxy)
- [Sepolia 测试网信息](https://sepolia.etherscan.io/)

## 🎯 下一步

验证成功后，你可以：
1. 在前端 DApp 中集成合约地址
2. 进行更多功能测试
3. 准备主网部署
