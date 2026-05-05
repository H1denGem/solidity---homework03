import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * 拍卖系统完整部署模块
 * 
 * 部署顺序：
 * 1. MockERC20 (测试代币)
 * 2. MyNFT (测试 NFT)
 * 3. MockPriceFeed (价格预言机)
 * 4. AuctionNFT 逻辑合约
 * 5. TransparentUpgradeableProxy (代理合约)
 * 6. ProxyAdmin (管理员合约，自动创建)
 */
const AuctionNFTProxyModule = buildModule(
  "AuctionNFTProxyModule",
  (m) => {
    // 获取账户
    const proxyAdminOwner = m.getAccount(0);
    const seller = m.getAccount(1);
    const bidder1 = m.getAccount(2);
    const bidder2 = m.getAccount(3);

    // ==========================================
    // 1. 部署 MockERC20 测试代币
    // ==========================================
    const mockERC20 = m.contract("MockERC20", [
      "Test Token",
      "TTK",
      18
    ]);

    // 为测试账户铸造代币 (1000 * 10^18)
    m.call(mockERC20, "mint", [seller, 1000000000000000000000n], { id: "MintToSeller" });
    m.call(mockERC20, "mint", [bidder1, 1000000000000000000000n], { id: "MintToBidder1" });
    m.call(mockERC20, "mint", [bidder2, 1000000000000000000000n], { id: "MintToBidder2" });

    // ==========================================
    // 2. 部署 MyNFT 合约
    // ==========================================
    const myNFT = m.contract("MyNFT");

    // 为卖家铸造 NFT
    m.call(myNFT, "safeMint", [seller], { id: "SafeMintToSeller" });

    // ==========================================
    // 3. 部署 MockPriceFeed (ETH/USD)
    // ==========================================
    const mockPriceFeed = m.contract("MockPriceFeed", [
      8, // decimals
      "ETH/USD",
      2000_00000000, // 初始价格: $2000 (8位小数)
    ]);

    // ==========================================
    // 4. 部署 AuctionNFT 逻辑合约
    // ==========================================
    const auctionImpl = m.contract("AunctionNFT");

    // 编码初始化调用
    const encodedFunctionCall = m.encodeFunctionCall(
      auctionImpl,
      "initialize",
      []
    );

    // ==========================================
    // 5. 部署透明升级代理合约
    // ==========================================
    const proxy = m.contract("TransparentUpgradeableProxy", [
      auctionImpl,              // 逻辑合约地址
      proxyAdminOwner,          // ProxyAdmin 所有者
      encodedFunctionCall,      // 初始化数据
    ]);

    // 从事件中读取 ProxyAdmin 地址
    const proxyAdminAddress = m.readEventArgument(
      proxy,
      "AdminChanged",
      "newAdmin"
    );

    const proxyAdmin = m.contractAt("ProxyAdmin", proxyAdminAddress);

    // ==========================================
    // 6. 配置 Price Feed
    // ==========================================
    const auctionViaProxy = m.contractAt("AunctionNFT", proxy, { id: "auctionViaProxy" });

    // 为 ETH 配置 Price Feed
    m.call(auctionViaProxy, "addTrustedFeed", [
      "0x0000000000000000000000000000000000000000", // ETH address(0)
      mockPriceFeed
    ], { id: "addTrustedFeedETH" });

    // 为 MockERC20 配置 Price Feed
    m.call(auctionViaProxy, "addTrustedFeed", [
      mockERC20,
      mockPriceFeed
    ], { id: "addTrustedFeedERC20" });

    return { 
      proxyAdmin, 
      proxy, 
      auction: auctionViaProxy,
      mockERC20,
      myNFT,
      mockPriceFeed
    };
  },
);

/**
 * 主部署模块 - 导出所有部署的合约实例
 */
const AuctionNFTModule = buildModule("AuctionNFTModule", (m) => {
  const { 
    proxyAdmin, 
    proxy, 
    auction,
    mockERC20,
    myNFT,
    mockPriceFeed
  } = m.useModule(AuctionNFTProxyModule);

  return { 
    auction,           // 代理合约（主要交互接口）
    proxy,             // 代理合约实例
    proxyAdmin,        // 管理员合约
    mockERC20,         // 测试代币
    myNFT,             // NFT 合约
    mockPriceFeed      // 价格预言机
  };
});

export default AuctionNFTModule;
