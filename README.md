# NFT 拍卖市场智能合约系统

基于 Solidity 的去中心化 NFT 拍卖平台，支持多币种竞价、Chainlink 价格预言机集成和合约可升级架构。

## 📋 目录

- [项目概述](#项目概述)
- [核心功能](#核心功能)
- [技术栈](#技术栈)
- [合约架构](#合约架构)
- [快速开始](#快速开始)
- [部署指南](#部署指南)
  - [本地网络部署](#1-本地网络部署推荐先测试)
  - [Sepolia 测试网部署](#2-sepolia-测试网部署)
  - [验证部署](#步骤-4-验证部署推荐)
- [使用示例](#使用示例)
- [合约升级](#合约升级)
- [测试](#测试)
- [安全考虑](#安全考虑)
- [常见问题](#常见问题)
- [验证脚本](#q9-如何验证部署是否成功)

---

## 项目概述

本项目是一个功能完整的 NFT 拍卖市场智能合约系统，旨在通过区块链技术实现去中心化的数字资产拍卖。系统采用透明代理模式（Transparent Proxy Pattern）实现合约可升级性，并集成 Chainlink 价格预言机支持多币种统一价值比较。

### 目标用户
- 区块链开发者
- NFT 收藏者和创作者
- 去中心化应用（DApp）构建者

### 解决的核心问题
1. **安全可靠的 NFT 拍卖机制**：防止重入攻击、确保资产转移安全
2. **多币种出价支持**：同时支持 ETH 和 ERC20 代币，通过美元计价统一比价
3. **合约可升级能力**：采用代理模式实现逻辑合约无缝升级，保留状态数据
4. **公平的价格比较**：利用 Chainlink 预言机将不同代币转换为 USD 价值进行竞拍排序

---

## 核心功能

### 1. NFT 拍卖管理
- ✅ **创建拍卖**：NFT 所有者可以上架任意 ERC721 NFT 进行拍卖
- ✅ **多币种竞价**：支持 ETH 和任意 ERC20 代币出价
- ✅ **自动结算**：拍卖结束后自动将 NFT 转移给最高出价者
- ✅ **拉取式支付**：卖家和竞拍者主动提取收益/退款，避免重入风险

### 2. 价格标准化
- 🔗 **Chainlink 集成**：通过 `AggregatorV3Interface` 获取实时价格
- 💱 **统一比价**：所有出价转换为 USD 价值进行比较
- 🛡️ **白名单机制**：管理员配置受信任的 Price Feed 地址

### 3. 手续费系统
- 💰 **可配置费率**：默认 2.5%（250 基点），管理员可调整（0-100%）
- 🎯 **手续费收集**：按出价代币类型分别记录
- 📤 **管理员提现**：合约所有者可提取累积的手续费

### 4. 合约升级
- 🔄 **透明代理模式**：使用 `TransparentUpgradeableProxy` + `ProxyAdmin`
- 📦 **状态保持**：升级时保留所有拍卖数据和用户余额
- 🔐 **权限控制**：仅 ProxyAdmin 所有者可执行升级操作

### 5. 安全特性
- 🚫 **重入保护**：采用拉取式支付模式（Pull Payment）
- ✅ **授权验证**：严格检查 NFT 所有权和授权状态
- 🧮 **防溢出计算**：使用 OpenZeppelin `Math.mulDiv` 进行安全数学运算
- ⚠️ **自定义错误**：节省 Gas 并提供清晰的错误信息

---

## 技术栈

| 类别 | 技术/库 | 版本 |
|------|---------|------|
| **开发框架** | Hardhat | ^3.4.1 |
| **智能合约** | Solidity | 0.8.24 |
| **标准库** | OpenZeppelin Contracts | ^5.6.1 |
| **升级插件** | OpenZeppelin Upgrades | 内置 |
| **预言机** | Chainlink Contracts | ^1.5.0 |
| **测试框架** | Mocha + Chai | 内置 |
| **以太坊库** | Ethers.js | ^6.14.0 |
| **部署工具** | Hardhat Ignition | 内置 |
| **语言** | TypeScript | 内置 |

---

## 合约架构

### 系统架构图

```
┌─────────────────────────────────────────────┐
│              用户 (前端/钱包)                 │
└──────────────┬──────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────┐
│      TransparentUpgradeableProxy (代理)       │
│         - 接收所有用户调用                     │
│         - 委托执行到逻辑合约                   │
└──────────────┬──────────────────────────────┘
               │ delegatecall
               ▼
┌─────────────────────────────────────────────┐
│        AunctionNFT / AuctionNFTV2 (逻辑)      │
│         - 拍卖业务逻辑                         │
│         - 可升级替换                           │
└──┬──────────────────────────┬────────────────┘
   │                          │
   ▼                          ▼
┌──────────────────┐  ┌──────────────────────┐
│ Chainlink Feeds  │  │  ERC20 / ETH Tokens  │
│  (价格预言机)     │  │  (支付代币)           │
└──────────────────┘  └──────────────────────┘
```

### 核心合约说明

| 合约名称 | 路径 | 说明 |
|----------|------|------|
| `AunctionNFT` | `contracts/AunctionNFT.sol` | 拍卖逻辑合约 V1（主版本） |
| `AuctionNFTV2` | `contracts/AunctionNFTV2.sol` | 拍卖逻辑合约 V2（升级版本） |
| `MyNFT` | `contracts/MyNFT.sol` | 示例 ERC721 NFT 合约 |
| `MockERC20` | `contracts/MockERC20.sol` | 测试用 ERC20 代币 |
| `MockPriceFeed` | `contracts/MockPriceFeed.sol` | 本地测试用价格预言机 |

### 数据结构

```solidity
struct Auction {
    uint id;                    // 拍卖 ID
    address nftContract;        // NFT 合约地址
    uint tokenId;               // NFT Token ID
    address seller;             // 卖家地址
    uint startTime;             // 开始时间
    uint endTime;               // 结束时间
    bool ended;                 // 是否已结束
    
    // 竞价信息
    address highestBidder;      // 最高出价者
    uint highestBidAmount;      // 原始出价金额
    address highestBidToken;    // 出价代币 (address(0) = ETH)
    uint highestBidUSD;         // USD 价值（用于比价）
}
```

---

## 快速开始

### 前置要求

- **Node.js** >= 18.x
- **npm** 或 **yarn**
- **Git**

### 安装依赖

```bash
# 克隆项目
git clone <repository-url>
cd solidity---homework03

# 安装依赖
npm install
```

### 编译合约

```bash
npx hardhat compile
```

### 运行测试

```bash
# 运行所有测试
npx hardhat test

# 运行特定测试文件
npx hardhat test test/AuctionNFT.test.ts

# 生成测试覆盖率报告
npx hardhat coverage
```

---

## 部署指南

### 1. 本地网络部署（推荐先测试）

#### 步骤 1: 启动本地节点

```bash
npx hardhat node
```

保持此终端运行，在**新终端**执行后续命令。

#### 步骤 2: 部署完整系统

```bash
npx hardhat ignition deploy ./ignition/modules/AuctionNFT.ts --network localhost
```

#### 部署输出示例

```
AuctionNFTModule
  ✓ auction (Proxy Contract): 0x5FbDB2315678afecb367f032d93F642f64180aa3
  ✓ proxyAdmin: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
  ✓ mockERC20: 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
  ✓ myNFT: 0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9
  ✓ mockPriceFeed: 0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9

Deployed to: localhost
```

**保存这些地址！** 后续交互需要使用。

---

### 2. Sepolia 测试网部署

#### 步骤 1: 配置环境变量

在项目根目录创建 `.env` 文件：

```env
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_PROJECT_ID
SEPOLIA_PRIVATE_KEY=your_private_key_here_without_0x_prefix
```

> ⚠️ **安全提示**：
> - 永远不要将 `.env` 文件提交到 Git
> - 使用专门的测试网钱包，不要使用主网私钥
> - 从 [Sepolia Faucet](https://sepoliafaucet.com/) 获取测试 ETH

#### 步骤 2: 验证网络配置

确保 `hardhat.config.ts` 中包含 Sepolia 配置：

```typescript
networks: {
  sepolia: {
    type: "http",
    chainType: "l1",
    url: configVariable("SEPOLIA_RPC_URL"),
    accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
    chainId: 11155111,
  },
}
```

#### 步骤 3: 部署到 Sepolia

```bash
npx hardhat ignition deploy ./ignition/modules/AuctionNFT.ts --network sepolia
```

```
AuctionNFTModule(sepolia 已部署在以下地址)
AunctionNFT - 0x22bAB0E48368fbCbd0f75aD61aC35Dd8FEd61967
MockERC20 - 0xa1b2c0BCcd2336c06A6AAf8BAafefE3f02D6C549
MockPriceFeed - 0x9e040a40C002a7f5243A25a002aF767F66401DFc
MyNFT - 0xD0C85CA728fbddc3d838B34CF94c66192E3959E3
TransparentUpgradeableProxy - 0xDE18C01058F6028466458dC7F9BDA28158c247BD
ProxyAdmin - 0x88DA64F802B0e27117bCf76dBDF999856512506e
```

#### 可选：自动验证合约

```
npx hardhat ignition deploy ./ignition/modules/AuctionNFT.ts --network sepolia --verify
```

需要先在 `.env` 中添加 Etherscan API Key：

```
ETHERSCAN_API_KEY=your_etherscan_api_key
```

#### 步骤 4: 验证部署（推荐）

部署完成后，使用验证脚本确认合约状态：

```bash
# 快速验证（检查基本状态）
npx hardhat run scripts/quick-verify.ts --network sepolia
```

**预期输出示例：**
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

> 💡 **提示**：
> - 验证脚本会自动从环境变量读取合约地址
> - 如需自定义地址，请查看 `scripts/README.md` 获取详细说明
> - 完整验证会执行拍卖流程测试，需消耗少量 Gas

---

### 3. 其他网络部署

修改 `hardhat.config.ts` 添加目标网络配置，然后使用相同命令：

```bash
npx hardhat ignition deploy ./ignition/modules/AuctionNFT.ts --network <network-name>
```

---

## 使用示例

### 前置准备

获取已部署的合约地址后，在脚本或控制台中使用：

```typescript
import { ethers } from "hardhat";

// 连接到代理合约（主要交互接口）
const auction = await ethers.getContractAt("AunctionNFT", PROXY_ADDRESS);

// 获取测试合约
const myNFT = await ethers.getContractAt("MyNFT", NFT_ADDRESS);
const mockERC20 = await ethers.getContractAt("MockERC20", ERC20_ADDRESS);

// 获取签名者
const [deployer, seller, bidder1, bidder2] = await ethers.getSigners();
```

---

### 完整拍卖流程

#### 1. 卖家准备 NFT

```typescript
// 卖家铸造 NFT（如果尚未铸造）
await myNFT.connect(seller).safeMint(seller.address);
const tokenId = 0; // 第一个 NFT

// 卖家授权拍卖合约转移 NFT
await myNFT.connect(seller).approve(auction.getAddress(), tokenId);
```

#### 2. 创建拍卖

```typescript
const duration = 3600; // 拍卖持续时间：1 小时（秒）

const tx = await auction.connect(seller).createAuction(
  myNFT.getAddress(),
  tokenId,
  duration
);

await tx.wait();

console.log("拍卖创建成功！拍卖 ID: 0");
```

#### 3. 竞拍者出价

##### 使用 ETH 出价

```typescript
const ethBidAmount = ethers.parseEther("1.5"); // 1.5 ETH

await auction.connect(bidder1).bid(
  0,              // auctionId
  ethers.ZeroAddress, // ETH 使用 address(0)
  ethBidAmount,
  { value: ethBidAmount } // 发送 ETH
);

console.log("ETH 出价成功！");
```

##### 使用 ERC20 出价

```typescript
const erc20BidAmount = ethers.parseUnits("100", 18); // 100 TTK

// 首先授权拍卖合约使用代币
await mockERC20.connect(bidder2).approve(
  auction.getAddress(),
  erc20BidAmount
);

// 然后出价
await auction.connect(bidder2).bid(
  0,                    // auctionId
  mockERC20.getAddress(), // ERC20 代币地址
  erc20BidAmount
  // 不需要 value 字段
);

console.log("ERC20 出价成功！");
```

> 💡 **注意**：系统会自动将不同代币转换为 USD 价值进行比较，出价更高者（USD 价值）成为最高出价者。

#### 4. 等待拍卖结束

```typescript
// 等待足够时间（或在测试中快进时间）
await ethers.provider.send("evm_increaseTime", [duration + 1]);
await ethers.provider.send("evm_mine", []);
```

#### 5. 结束拍卖

任何人都可以调用此函数：

```typescript
await auction.connect(bidder1).endAuction(0);

console.log("拍卖已结束！");
```

#### 6. 提取收益

##### 卖家提取收入

```typescript
// 查看卖家待提取的 ETH 余额
const sellerEthBalance = await auction.sellerProceeds(
  seller.address,
  ethers.ZeroAddress
);

if (sellerEthBalance > 0n) {
  await auction.connect(seller).withdraw(ethers.ZeroAddress);
  console.log("卖家已提取 ETH 收益");
}

// 查看卖家待提取的 ERC20 余额
const sellerErc20Balance = await auction.sellerProceeds(
  seller.address,
  mockERC20.getAddress()
);

if (sellerErc20Balance > 0n) {
  await auction.connect(seller).withdraw(mockERC20.getAddress());
  console.log("卖家已提取 ERC20 收益");
}
```

##### 未中标者提取退款

```typescript
// 之前的最高出价者（被超越后）可以提取退款
const refundAmount = await auction.pendingReturns(
  bidder1.address,
  ethers.ZeroAddress
);

if (refundAmount > 0n) {
  await auction.connect(bidder1).withdraw(ethers.ZeroAddress);
  console.log("竞拍者已提取退款");
}
```

---

### 管理员操作

#### 配置 Price Feed

```typescript
// 为新的 ERC20 代币添加价格预言机
const newToken = "0x...";
const priceFeed = "0x..."; // Chainlink feed 地址

await auction.connect(deployer).addTrustedFeed(newToken, priceFeed);
```

#### 调整手续费率

```typescript
// 设置手续费为 3%（300 基点）
await auction.connect(deployer).setFeePercentage(300);

// 查询当前手续费率
const feePct = await auction.feePercentage();
console.log(`当前手续费: ${Number(feePct) / 100}%`);
```

#### 提取手续费

```typescript
// 查看某代币累积的手续费
const collectedEth = await auction.collectedFees(
  ethers.ZeroAddress,
  await auction.feeRecipient()
);

// 提取手续费
await auction.connect(deployer).withdrawFees(ethers.ZeroAddress);
```

---

## 合约升级

本系统采用**透明代理模式**，支持在不丢失状态的情况下升级逻辑合约。

### 升级流程

#### 方法 1: 使用 Hardhat 脚本（推荐）

##### 步骤 1: 部署 V2 逻辑合约并执行升级

```bash
# 设置环境变量
export PROXY_ADDRESS="0xYourProxyAddress"
export PROXY_ADMIN_ADDRESS="0xYourProxyAdminAddress"

# 执行升级
npx hardhat run scripts/upgrade-auction-nft.ts --network sepolia
```

##### 步骤 2: 验证升级

```typescript
const upgradedContract = await ethers.getContractAt("AuctionNFTV2", PROXY_ADDRESS);
const version = await upgradedContract.version();
console.log(version); // "AuctionNFT V2.0 - initialized"
```

#### 方法 2: 手动升级

```
// 1. 部署新的逻辑合约
const AuctionNFTV2Factory = await ethers.getContractFactory("AuctionNFTV2");
const v2Impl = await AuctionNFTV2Factory.deploy();
await v2Impl.waitForDeployment();

// 2. 编码初始化调用
const initializeV2Data = v2Impl.interface.encodeFunctionData("initializeV2", []);

// 3. 通过 ProxyAdmin 执行升级
const proxyAdmin = await ethers.getContractAt("ProxyAdmin", PROXY_ADMIN_ADDRESS);
const tx = await proxyAdmin.upgradeAndCall(
  PROXY_ADDRESS,
  await v2Impl.getAddress(),
  initializeV2Data
);
await tx.wait();

console.log("升级成功！");
```

### 升级注意事项

⚠️ **升级前检查清单**：
1. ✅ 在本地网络和测试网充分测试新版本
2. ✅ 验证存储布局兼容性（不会破坏现有状态）
3. ✅ 确认当前账户是 ProxyAdmin 所有者
4. ✅ 备份关键状态变量值
5. ✅ 估算 Gas 费用并确保余额充足

🔒 **安全建议**：
- 生产环境使用多签钱包作为 ProxyAdmin 所有者
- 升级前公告通知用户
- 保留旧版本逻辑合约以便紧急回滚

---

## 测试

### 运行测试套件

```bash
# 运行所有测试
npx hardhat test

# 运行特定测试文件
npx hardhat test test/AuctionNFT.test.ts

# 显示详细输出
npx hardhat test --grep "should create auction"
```

### 测试覆盖范围

| 功能模块 | 测试用例数 | 覆盖率 |
|----------|-----------|--------|
| 拍卖创建 | 5+ | ✅ |
| ETH 竞价 | 8+ | ✅ |
| ERC20 竞价 | 10+ | ✅ |
| 拍卖结束 | 6+ | ✅ |
| 资金提取 | 7+ | ✅ |
| Price Feed 配置 | 4+ | ✅ |
| 手续费系统 | 5+ | ✅ |
| 合约升级 | 4+ | ✅ |
| 权限控制 | 6+ | ✅ |

### 生成覆盖率报告

```bash
npx hardhat coverage
```

报告将生成在 `coverage/` 目录下，打开 `coverage/html/index.html` 查看可视化报告。

---

## 安全考虑

### 已实施的安全措施

#### 1. 重入攻击防护
- ✅ 采用**拉取式支付模式**（Pull Payment）
- ✅ 用户主动提取收益/退款，而非合约主动转账
- ✅ 避免在外部调用期间修改状态

#### 2. 访问控制
- ✅ 使用 OpenZeppelin `OwnableUpgradeable` 管理权限
- ✅ 仅 NFT 所有者或被授权者可创建拍卖
- ✅ 仅 ProxyAdmin 所有者可升级合约
- ✅ 仅管理员可配置 Price Feed 和调整手续费

#### 3. 资产转移安全
- ✅ 严格验证 `ownerOf(tokenId)` 和授权状态
- ✅ 使用 `transferFrom` 而非底层 `call` 转移 NFT
- ✅ ERC20 转账使用 `SafeERC20` 库
- ✅ ETH 转账使用 `call` 并检查返回值

#### 4. 数值计算安全
- ✅ 使用 `Math.mulDiv` 防止溢出
- ✅ 整数运算避免浮点数精度问题
- ✅ USD 价值计算保持高精度（18 位小数）

#### 5. 输入验证
- ✅ 拍卖持续时间最小值检查
- ✅ Price Feed 白名单机制
- ✅ 手续费率范围限制（0-100%）
- ✅ 代币 decimals 动态获取，不使用默认值

### 已知限制

⚠️ **使用时需注意**：
1. 拍卖创建前必须确保 NFT 已授权给拍卖合约
2. ERC20 出价前必须先授权拍卖合约使用代币
3. Price Feed 必须由管理员预先配置，否则无法出价
4. 拍卖结束后需手动调用 `endAuction` 和 `withdraw`
5. 升级合约时需确保存储布局兼容

---

## 常见问题

### Q1: 部署时出现 "insufficient funds" 错误？

**原因**：账户余额不足。

**解决方案**：
- 本地网络：无需 ETH，Hardhat 自动提供
- Sepolia：从 [ faucet ](https://sepoliafaucet.com/) 获取测试 ETH
- 主网：确保账户有足够 ETH 支付 Gas

---

### Q2: 创建拍卖时提示 "DurationTooShort"？

**原因**：拍卖持续时间太短。

**解决方案**：设置合理的持续时间（建议至少 5 分钟）：

```typescript
const duration = 300; // 5 分钟（秒）
await auction.createAuction(nftAddress, tokenId, duration);
```

---

### Q3: 出价时提示 "InvalidPriceFeed"？

**原因**：该代币的 Price Feed 未配置。

**解决方案**：管理员需要先配置价格预言机：

```typescript
await auction.addTrustedFeed(tokenAddress, priceFeedAddress);
```

对于 ETH，使用 `address(0)` 作为 tokenAddress。

---

### Q4: ERC20 出价失败？

**常见原因**：
1. 未授权拍卖合约使用代币
2. 代币余额不足

**解决方案**：

```typescript
// 1. 授权
await erc20.approve(auctionAddress, amount);

// 2. 确保有足够余额
const balance = await erc20.balanceOf(userAddress);
console.log(`余额: ${balance}`);
```

---

### Q5: 如何查看当前最高出价？

```typescript
const auction = await auctions.auctions(auctionId);
console.log(`最高出价者: ${auction.highestBidder}`);
console.log(`出价金额: ${auction.highestBidAmount}`);
console.log(`USD 价值: ${auction.highestBidUSD}`);
```

---

### Q6: 升级后状态丢失了？

**原因**：可能使用了 `upgradeTo` 而非 `upgradeAndCall`，或者初始化函数有问题。

**解决方案**：
- 始终使用 `upgradeAndCall` 并传入正确的初始化数据
- 确保新版本的初始化函数使用 `reinitializer(N)` 修饰符
- 测试网先验证升级流程

---

### Q7: Gas 费用过高？

**优化建议**：
1. 在非高峰时段部署/交易
2. 使用 Layer 2 网络（如 Optimism、Arbitrum）
3. 批量操作减少交易次数
4. 调整 Gas 价格参数

---

### Q8: 如何在区块浏览器上验证合约？

```bash
npx hardhat ignition deploy ./ignition/modules/AuctionNFT.ts --network sepolia --verify
```

需要配置 `ETHERSCAN_API_KEY` 环境变量。

---

### Q9: 如何验证部署是否成功？

**方法 1: 使用快速验证脚本**
```bash
npx hardhat run scripts/quick-verify.ts --network sepolia
```
检查合约版本、手续费率、所有权等基本信息。

**方法 2: 手动检查**
在 [Sepolia Etherscan](https://sepolia.etherscan.io/) 输入合约地址，查看：
- 合约代码是否已验证
- 交易历史是否正常
- 合约状态变量是否正确

详细说明请查看 `scripts/README.md`。

---

## 项目结构

```
solidity---homework03/
├── contracts/                  # 智能合约
│   ├── AunctionNFT.sol        # 拍卖逻辑合约 V1
│   ├── AunctionNFTV2.sol      # 拍卖逻辑合约 V2
│   ├── MyNFT.sol              # 示例 NFT 合约
│   ├── MockERC20.sol          # 测试代币
│   ├── MockPriceFeed.sol      # 测试价格预言机
│   └── NoDecimalsToken.sol    # 边界测试合约
├── ignition/                   # 部署模块
│   └── modules/
│       ├── AuctionNFT.ts      # 完整系统部署
│       └── UpgradeAuctionNFT.ts # 升级部署
├── scripts/                    # 辅助脚本
│   ├── quick-verify.ts        # 快速验证脚本（检查合约状态）
│   ├── README.md              # 验证脚本使用说明
│   └── USAGE.md               # 用法说明
├── test/                       # 测试文件
│   ├── AuctionNFT.test.ts     # 主测试套件
│   └── UpgradeAuctionNFT.test.ts # 升级测试
├── coverage/                   # 测试覆盖率报告
├── hardhat.config.ts           # Hardhat 配置
├── package.json                # 项目依赖
├── tsconfig.json               # TypeScript 配置
└── README.md                   # 本文档
```

---

## 贡献指南

欢迎提交 Issue 和 Pull Request！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

---

## 许可证

本项目采用 [MIT License](LICENSE)。

---

## 联系方式

- 项目主页：[GitHub Repository](your-repo-url)
- 问题反馈：[Issues](your-issues-url)

---

## 致谢

- [OpenZeppelin](https://openzeppelin.com/) - 提供安全的智能合约库
- [Chainlink](https://chain.link/) - 去中心化预言机网络
- [Hardhat](https://hardhat.org/) - 以太坊开发环境

---

**免责声明**：本项目仅用于学习和研究目的。在生产环境中使用前，请务必进行专业的安全审计.