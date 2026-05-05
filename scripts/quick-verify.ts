import hre from "hardhat";
import { ethers } from "ethers";
import * as dotenv from "dotenv";

dotenv.config();

/**
 * 快速验证脚本 - 仅检查合约基本状态
 * 
 * 使用方法：
 * npx hardhat run scripts/quick-verify.ts --network sepolia
 */


async function getAunctionNFTABI() {
  const artifact = await hre.artifacts.readArtifact("AunctionNFT");
  return artifact.abi;
}


async function getProxyAdminABI() {
  const artifact = await hre.artifacts.readArtifact("ProxyAdmin");
  return artifact.abi;
}

// 合约地址（从上次部署输出中获取）
const PROXY_ADDRESS = process.env.AUCTION_PROXY_ADDRESS || "0xDE18C01058F6028466458dC7F9BDA28158c247BD";
const PROXY_ADMIN_ADDRESS = process.env.PROXY_ADMIN_ADDRESS || "0x88DA64F802B0e27117bCf76dBDF999856512506e";
const RPC_URL = process.env.SEPOLIA_RPC_URL || "http://127.0.0.1:8545";
const PRIVATE_KEY = process.env.SEPOLIA_PRIVATE_KEY || "";

async function main() {
  console.log("🔍 快速验证 Sepolia 部署...\n");

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

  const AUCTION_ABI = await getAunctionNFTABI();
  const auction = new ethers.Contract(PROXY_ADDRESS, AUCTION_ABI, wallet);

  const ProxyAdminABI = await getProxyAdminABI();
  const proxyAdmin = new ethers.Contract(PROXY_ADMIN_ADDRESS, ProxyAdminABI, wallet);

  // 验证基本信息
  console.log("📊 合约状态：");
  console.log(`   版本: ${await auction.getVersion()}`);
  console.log(`   手续费率: ${await auction.feePercentage()} 基点 (${Number(await auction.feePercentage()) / 100}%)`);
  console.log(`   手续费接收者: ${await auction.feeRecipient()}`);
  console.log(`   合约所有者: ${await auction.owner()}`);
  console.log(`   ProxyAdmin 所有者: ${await proxyAdmin.owner()}`);

  // 验证 Price Feed
  console.log("\n🔮 Price Feed 配置：");
  const ethFeed = await auction.trustedFeeds("0x0000000000000000000000000000000000000000");
  console.log(`   ETH Feed: ${ethFeed}`);

  console.log("\n✅ 验证完成！合约运行正常。");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ 验证失败:", error);
    process.exit(1);
  });
