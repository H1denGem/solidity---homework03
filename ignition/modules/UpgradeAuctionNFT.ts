import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * 合约升级模块 - 将 AuctionNFT 从 V1 升级到 V2
 * 
 * 使用场景：
 * 1. 首次部署后，需要升级到新版本
 * 2. 修复 bug 或添加新功能
 * 3. 优化 gas 消耗
 * 
 * 注意：此模块假设已经通过 AuctionNFT.ts 部署了初始系统
 */
const UpgradeAuctionNFTModule = buildModule(
  "UpgradeAuctionNFTModule",
  (m) => {
    // 获取账户（必须与首次部署时使用相同的账户）
    const proxyAdminOwner = m.getAccount(0);

    // ==========================================
    // 1. 读取已部署的代理合约地址
    // ==========================================
    // 注意：在实际使用时，需要从之前的部署输出中获取这些地址
    // 这里使用参数化方式，允许在运行时传入
    
    const existingProxyAddress = m.getParameter("proxyAddress", "0xDE18C01058F6028466458dC7F9BDA28158c247BD");
    const existingProxyAdminAddress = m.getParameter("proxyAdminAddress", "0x88DA64F802B0e27117bCf76dBDF999856512506e");

    // ==========================================
    // 2. 部署新的 V2 逻辑合约
    // ==========================================
    const auctionV2Impl = m.contract("AuctionNFTV2");

    // ==========================================
    // 3. 连接到现有的 ProxyAdmin 合约
    // ==========================================
    const proxyAdmin = m.contractAt("ProxyAdmin", existingProxyAdminAddress);

    // ==========================================
    // 4. 编码 V2 初始化调用数据
    // ==========================================
    // initializeV2 函数没有参数，所以编码为空调用
    const encodedInitCall = m.encodeFunctionCall(
      auctionV2Impl,
      "initializeV2",
      []
    );

    // ==========================================
    // 5. 执行升级（通过 ProxyAdmin）
    // ==========================================
    // 使用 upgradeAndCall 同时升级并初始化 V2
    m.call(proxyAdmin, "upgradeAndCall", [
      existingProxyAddress,  // 代理合约地址
      auctionV2Impl,         // 新的逻辑合约地址
      encodedInitCall        // 初始化调用数据
    ]);

    return { 
      auctionV2Impl,         // 新的 V2 逻辑合约
      proxyAdmin,            // ProxyAdmin 合约
      upgradedProxy: m.contractAt("AunctionNFT", existingProxyAddress) // 升级后的代理合约
    };
  },
);

export default UpgradeAuctionNFTModule;