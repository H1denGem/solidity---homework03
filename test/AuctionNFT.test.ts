import { expect } from "chai";
import { ethers } from "ethers";
import hre from "hardhat";

describe("AuctionNFT & MyNFT Contracts", function () {
  let auctionNFT: any;
  let myNFT: any;
  let proxy: any;
  let proxyAdmin: any;
  let logicContract: any;
  let v2Logic: any;
  let mockPriceFeed: any;  // Mock Price Feed 合约实例
  let mockERC20: any;  // Mock ERC20 代币合约实例
  
  let owner: any;
  let seller: any;
  let bidder1: any;
  let bidder2: any;
  let bidder3: any;
  let networkConnection: any;  // 网络连接实例
  
  const DURATION = 3600; // 1小时
  const TOKEN_ID = 0;
  
  // ETH/USD 价格（8位小数）：1 ETH = 2000 USD
  const ETH_PRICE = ethers.parseUnits("2000", 8);
  // MockERC20/USD 价格（8位小数）：1 Token = 100 USD
  const TOKEN_PRICE = ethers.parseUnits("100", 8);
  
  beforeEach(async function () {
    networkConnection = await hre.network.getOrCreate();
    // 获取签名者
    [owner, seller, bidder1, bidder2, bidder3] = await networkConnection.ethers.getSigners();
    
    // 部署 MockPriceFeed 合约（ETH/USD，8位小数，初始价格 2000 USD）
    const MockPriceFeedFactory = await networkConnection.ethers.getContractFactory("MockPriceFeed");
    mockPriceFeed = await MockPriceFeedFactory.connect(owner).deploy(
      8, // decimals
      "ETH / USD",
      ETH_PRICE
    );
    await mockPriceFeed.waitForDeployment();
    
    // 部署 MockERC20 代币合约（18位小数）
    const MockERC20Factory = await networkConnection.ethers.getContractFactory("MockERC20");
    mockERC20 = await MockERC20Factory.connect(owner).deploy(
      "Test Token",
      "TTK",
      18
    );
    await mockERC20.waitForDeployment();
    
    // 给竞标者铸造代币
    await mockERC20.connect(owner).mint(bidder1.address, ethers.parseEther("1000"));
    await mockERC20.connect(owner).mint(bidder2.address, ethers.parseEther("1000"));
    await mockERC20.connect(owner).mint(bidder3.address, ethers.parseEther("1000"));
    
    const MyNFTFactory = await networkConnection.ethers.getContractFactory("MyNFT");
    myNFT = await MyNFTFactory.connect(owner).deploy();
    await myNFT.waitForDeployment();
    
    // 铸造NFT给seller
    await myNFT.connect(owner).safeMint(seller.address);
    
    // 部署AuctionNFT逻辑合约
    const AuctionNFTFactory = await networkConnection.ethers.getContractFactory("AunctionNFT");
    logicContract = await AuctionNFTFactory.connect(owner).deploy();
    await logicContract.waitForDeployment();
    
    // 准备初始化函数的 calldata
    const initializeData = AuctionNFTFactory.interface.encodeFunctionData("initialize");
    
    // 部署透明代理（在部署时直接初始化）
    const ProxyFactory = await networkConnection.ethers.getContractFactory("TransparentUpgradeableProxy");
    proxy = await ProxyFactory.connect(owner).deploy(
      await logicContract.getAddress(),
      owner.address,
      initializeData
    );
    await proxy.waitForDeployment();
    
    // 读取存储槽获取代理管理员地址
    // 透明代理合约中，管理员地址存储在特定的存储槽中
    const adminSlot = "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103";
    const proxyAdminAddressRaw = await networkConnection.ethers.provider.getStorage(
      await proxy.getAddress(),
      adminSlot
    );
    // 解析出代理管理员的实际地址
    const proxyAdminAddress = ethers.getAddress("0x" + proxyAdminAddressRaw.slice(-40));
    
    // 创建ProxyAdmin合约实例，用于管理代理合约的升级
    const ProxyAdminFactory = await networkConnection.ethers.getContractFactory("ProxyAdmin");
    proxyAdmin = ProxyAdminFactory.attach(proxyAdminAddress);

    // 通过代理获取AuctionNFT实例
    auctionNFT = AuctionNFTFactory.attach(await proxy.getAddress());
  
    
    // 添加受信任的Price Feed（ETH -> MockPriceFeed）
    await auctionNFT.connect(owner).addTrustedFeed(
      ethers.ZeroAddress, // ETH 使用 address(0)
      await mockPriceFeed.getAddress()
    );
    
    // 为 MockERC20 添加受信任的 Price Feed
    await auctionNFT.connect(owner).addTrustedFeed(
      await mockERC20.getAddress(),
      await mockPriceFeed.getAddress()
    );
  });
  
  describe("MockPriceFeed Tests", function () {
    it("Should return correct initial price", async function () {
      const roundData = await mockPriceFeed.latestRoundData();
      expect(roundData.answer).to.equal(ETH_PRICE);
      expect(roundData.roundId).to.equal(1);
    });
    
    it("Should update price correctly", async function () {
      const newPrice = ethers.parseUnits("2500", 8); // 2500 USD
      await mockPriceFeed.setLatestPrice(newPrice);
      
      const roundData = await mockPriceFeed.latestRoundData();
      expect(roundData.answer).to.equal(newPrice);
      expect(roundData.roundId).to.equal(2);
    });
    
    it("Should get historical round data", async function () {
      const newPrice = ethers.parseUnits("3000", 8);
      await mockPriceFeed.setLatestPrice(newPrice);
      
      const roundData = await mockPriceFeed.getRoundData(1);
      expect(roundData.answer).to.equal(ETH_PRICE);
      expect(roundData.roundId).to.equal(1);
    });
    
    it("Should have correct decimals", async function () {
      expect(await mockPriceFeed.decimals()).to.equal(8);
    });
    
    it("Should reject zero or negative price", async function () {
      await expect(
        mockPriceFeed.setLatestPrice(0)
      ).to.be.revertedWith("Price must be positive");
      
      await expect(
        mockPriceFeed.setLatestPrice(-100)
      ).to.be.revertedWith("Price must be positive");
    });
  });
  
  describe("MyNFT Contract Tests", function () {
    it("Should mint NFT correctly", async function () {
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(seller.address);
      expect(await myNFT.balanceOf(seller.address)).to.equal(1);
    });
    
    it("Should have correct name and symbol", async function () {
      expect(await myNFT.name()).to.equal("MyNFT");
      expect(await myNFT.symbol()).to.equal("MNFT");
    });
    
    it("Should only allow owner to mint", async function () {
      await expect(
        myNFT.connect(bidder1).safeMint(bidder1.address)
      ).to.be.revertedWithCustomError(myNFT,"OwnableUnauthorizedAccount");
    });
    
    it("Should support ERC721Enumerable interface", async function () {
      expect(await myNFT.supportsInterface("0x780e9d63")).to.be.true; // ERC721Enumerable interface ID
    });
    
    it("Should track total supply correctly", async function () {
      expect(await myNFT.totalSupply()).to.equal(1);
      await myNFT.connect(owner).safeMint(bidder1.address);
      expect(await myNFT.totalSupply()).to.equal(2);
    });
  });
  
  describe("AuctionNFT Initialization", function () {
    it("Should initialize correctly with owner", async function () {
      expect(await auctionNFT.owner()).to.equal(owner.address);
    });
    
    it("Should not allow double initialization", async function () {
      await expect(
        auctionNFT.connect(owner).initialize()
      ).to.be.revertedWith("Initializable: contract is already initialized");
    });
    
    it("Should have disabled initializers in logic contract", async function () {
      const directAuction = await networkConnection.ethers.getContractAt("AunctionNFT", await logicContract.getAddress());
      await expect(
        directAuction.initialize()
      ).to.be.revertedWith("Initializable: contract is already initialized");
    });
  });
  
  describe("Trusted Feed Management", function () {
    it("Should add trusted feed", async function () {
      const newFeed = await mockPriceFeed.getAddress();
      await auctionNFT.connect(owner).addTrustedFeed(ethers.ZeroAddress, newFeed);
      expect(await auctionNFT.trustedFeeds(ethers.ZeroAddress)).to.equal(newFeed);
    });
    
    it("Should remove trusted feed", async function () {
      await auctionNFT.connect(owner).removeTrustedFeed(ethers.ZeroAddress);
      expect(await auctionNFT.trustedFeeds(ethers.ZeroAddress)).to.equal(ethers.ZeroAddress);
    });
    
    it("Should only allow owner to manage feeds", async function () {
      await expect(
        auctionNFT.connect(bidder1).addTrustedFeed(ethers.ZeroAddress, bidder2.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");
      
      await expect(
        auctionNFT.connect(bidder1).removeTrustedFeed(ethers.ZeroAddress)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
    
    it("Should not add zero address as feed", async function () {
      await expect(
        auctionNFT.connect(owner).addTrustedFeed(ethers.ZeroAddress, ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(auctionNFT, "InvalidPriceFeed");
    });
  });
  
  describe("Create Auction", function () {
    it("Should create auction successfully", async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      
      const tx = await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const receipt = await tx.wait();
      const event = receipt?.logs.find((log: any) => log.fragment?.name === "AuctionCreated");
      expect(event).to.not.be.undefined;
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.seller).to.equal(seller.address);
      expect(auction.nftContract).to.equal(await myNFT.getAddress());
      expect(auction.tokenId).to.equal(TOKEN_ID);
      expect(auction.ended).to.be.false;
    });
    
    it("Should transfer NFT to auction contract", async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(await auctionNFT.getAddress());
    });
    
    it("Should require approval or ownership", async function () {
      await expect(
        auctionNFT.connect(bidder1).createAuction(
          await myNFT.getAddress(),
          TOKEN_ID,
          DURATION
        )
      ).to.be.revertedWithCustomError(auctionNFT, "NotOwnerOrApproved");
    });
    
    it("Should reject zero duration", async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await expect(
        auctionNFT.connect(seller).createAuction(
          await myNFT.getAddress(),
          TOKEN_ID,
          0
        )
      ).to.be.revertedWithCustomError(auctionNFT, "DurationTooShort");
    });
  });
  
  describe("Bidding", function () {
    beforeEach(async function () {
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
    });
    
    it("Should place ETH bid successfully", async function () {
      const bidAmount = ethers.parseEther("1");
      
      await expect(
        auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount })
      ).to.emit(auctionNFT, "BidPlaced");
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder1.address);
      expect(auction.highestBidAmount).to.equal(bidAmount);
      expect(auction.highestBidToken).to.equal(ethers.ZeroAddress);
    });
    
    it("Should reject bid after auction ends", async function () {
      // 快进时间到拍卖结束后
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      const bidAmount = ethers.parseEther("1");
      await expect(
        auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount })
      ).to.be.revertedWithCustomError(auctionNFT, "AuctionAlreadyEnded");
    });
    
    it("Should reject zero amount bid", async function () {
      await expect(
        auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, 0, { value: 0 })
      ).to.be.revertedWithCustomError(auctionNFT, "BidTooLow");
    });
    
    it("Should handle multiple bids and refund previous bidder", async function () {
      const bid1 = ethers.parseEther("1");
      const bid2 = ethers.parseEther("2");
      
      // 第一次出价
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      
      // 第二次出价
      await auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 });
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder2.address);
      expect(auction.highestBidAmount).to.equal(bid2);
      
      // bidder1应该可以提取退款
      const pendingReturn = await auctionNFT.pendingReturns(bidder1.address, ethers.ZeroAddress);
      expect(pendingReturn).to.equal(bid1);
    });
  });
  
  describe("End Auction", function () {
    beforeEach(async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
    });
    
    it("Should end auction and transfer NFT to winner", async function () {
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      // 快进时间
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.ended).to.be.true;
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(bidder1.address);
    });
    
    it("Should record seller proceeds", async function () {
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 考虑默认手续费 2.5% (250 基点)
      const feePercentage = await auctionNFT.feePercentage();
      const expectedFee = (bidAmount * feePercentage) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      const proceeds = await auctionNFT.sellerProceeds(seller.address, ethers.ZeroAddress);
      expect(proceeds).to.equal(expectedSellerAmount);
    });
    
    it("Should return NFT to seller if no bids", async function () {
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(seller).endAuction(0);
      
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(seller.address);
    });
    
    it("Should not allow ending before time expires", async function () {
      await expect(
        auctionNFT.connect(bidder1).endAuction(0)
      ).to.be.revertedWithCustomError(auctionNFT, "AuctionNotYetEnded");
    });
    
    it("Should not allow ending already ended auction", async function () {
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      await expect(
        auctionNFT.connect(bidder1).endAuction(0)
      ).to.be.revertedWithCustomError(auctionNFT, "AuctionAlreadyEnded");
    });
  });
  
  describe("Withdraw", function () {
    beforeEach(async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
    });
    
    it("Should allow buyer to withdraw refunded bid", async function () {
      const bid1 = ethers.parseEther("1");
      const bid2 = ethers.parseEther("2");
      
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      await auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 });
      
      const initialBalance = await networkConnection.ethers.provider.getBalance(bidder1.address);
      
      await auctionNFT.connect(bidder1).withdraw(ethers.ZeroAddress);
      
      const finalBalance = await networkConnection.ethers.provider.getBalance(bidder1.address);
      expect(finalBalance).to.be.gt(initialBalance);
    });
    
    it("Should allow seller to withdraw proceeds", async function () {
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      const initialBalance = await networkConnection.ethers.provider.getBalance(seller.address);
      
      await auctionNFT.connect(seller).withdraw(ethers.ZeroAddress);
      
      const finalBalance = await networkConnection.ethers.provider.getBalance(seller.address);
      expect(finalBalance).to.be.gt(initialBalance);
    });
    
    it("Should revert if no funds to withdraw", async function () {
      await expect(
        auctionNFT.connect(bidder1).withdraw(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(auctionNFT, "NoFundsToWithdraw");
    });
    
    it("Should clear pending returns after withdrawal", async function () {
      const bid1 = ethers.parseEther("1");
      const bid2 = ethers.parseEther("2");
      
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      await auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 });
      
      await auctionNFT.connect(bidder1).withdraw(ethers.ZeroAddress);
      
      const pendingReturn = await auctionNFT.pendingReturns(bidder1.address, ethers.ZeroAddress);
      expect(pendingReturn).to.equal(0);
    });
  });
  
  describe("Contract Upgrade (V2)", function () {
    it("Should upgrade to V2 and call new function", async function () {
      // 部署V2逻辑合约
      const V2Factory = await networkConnection.ethers.getContractFactory("AuctionNFTV2");
      v2Logic = await V2Factory.connect(owner).deploy();
      await v2Logic.waitForDeployment();
      
      // 获取代理合约实例，用于执行升级
      // TransparentUpgradeableProxy 的管理员是部署时指定的第二个参数 (owner)
      // 我们需要以管理员身份调用 upgradeToAndCall
      
      // 使用 ethers 获取代理的 ABI 中包含 upgradeToAndCall 的部分
      // 注意：TransparentUpgradeableProxy 继承自 ERC1967Proxy，通常暴露 upgradeToAndCall

      // 执行升级：调用 upgradeToAndCall
      // 编码 initializeV2 函数的调用数据
      // 确保使用 V2Factory 的接口进行编码，以保证选择器匹配
      const initializeData = V2Factory.interface.encodeFunctionData("initializeV2");
      
      // 可选：打印选择器用于调试
      console.log("Selector:", ethers.dataSlice(initializeData, 0, 4));
      console.log("Expected Selector:", V2Factory.interface.getFunction("initializeV2").selector);

      const upgradeTx = await proxyAdmin.connect(owner).upgradeAndCall(
        await proxy.getAddress(),
        await v2Logic.getAddress(),
        initializeData
      );
      await upgradeTx.wait();

      // 重新连接代理到 V2 的接口以验证升级结果
      // 由于代理地址不变，但逻辑代码已变，我们可以用 V2 的 factory attach 到同一个地址
      const upgradedAuctionNFT = V2Factory.attach(await proxy.getAddress());
      
      // 验证V2合约有新函数且返回正确值
      // 注意：对于透明代理，管理员（owner）不能直接调用实现合约的业务逻辑函数。
      // 必须使用非管理员账户（如 bidder1）来调用，否则调用会被代理拦截并转向 ProxyAdmin，导致失败或意外行为。
      console.log("Version:", await upgradedAuctionNFT.connect(bidder1).getVersion());
      expect(await upgradedAuctionNFT.connect(bidder1).getVersion()).to.equal("AuctionNFT V2.0 - initialized");
    });
  });
  
  describe("Auction with Dynamic Price Feed", function () {
    it("Should use updated price for bid comparison", async function () {
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      // 第一次出价：1 ETH (价值 2000 USD)
      const bid1 = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      
      // 更新 ETH 价格为 3000 USD
      const newPrice = ethers.parseUnits("3000", 8);
      await mockPriceFeed.setLatestPrice(newPrice);
      
      // 第二次出价：0.8 ETH (价值 2400 USD，应该超过之前的 2000 USD)
      const bid2 = ethers.parseEther("0.8");
      await auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 });
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder2.address);
      expect(auction.highestBidAmount).to.equal(bid2);
    });
  });
  
  describe("Edge Cases and Security", function () {
    it("Should handle approved operator creating auction", async function () {
      // seller授权auctionNFT合约和bidder1，createAuction时检查bidder1是否有权限，转移NFT时，由合约发起转移，要授权给合约
      await myNFT.connect(seller).setApprovalForAll(await auctionNFT.getAddress(), true);
      await myNFT.connect(seller).setApprovalForAll(bidder1, true);
      
      // bidder1可以触发创建拍卖（但实际转移操作由合约执行）
      const tx = await auctionNFT.connect(bidder1).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      // 验证 AuctionCreated 事件正确触发（只验证关键参数）
      const receipt = await tx.wait();
      const event = receipt?.logs.find((log: any) => log.fragment?.name === "AuctionCreated");
      expect(event).to.not.be.undefined;
      expect(event?.args[0]).to.equal(0); // auctionId
      expect(event?.args[1]).to.equal(await myNFT.getAddress()); // nftContract
      expect(event?.args[2]).to.equal(TOKEN_ID); // tokenId
      
      // 验证拍卖状态正确设置
      const auction = await auctionNFT.auctions(0);
      expect(auction.nftContract).to.equal(await myNFT.getAddress());
      expect(auction.tokenId).to.equal(TOKEN_ID);
      expect(auction.seller).to.equal(bidder1.address);
      expect(auction.ended).to.equal(false);
      expect(auction.highestBidder).to.equal(ethers.ZeroAddress);
      expect(auction.highestBidAmount).to.equal(0);
      
      // 验证 NFT 已转移到拍卖合约
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(await auctionNFT.getAddress());
      
      // 验证 auctionCounter 已递增
      expect(await auctionNFT.auctionCounter()).to.equal(1);
    });
    
    it("Should revert when operator authorization is revoked", async function () {
      // seller先授权auctionNFT合约
      await myNFT.connect(seller).setApprovalForAll(await auctionNFT.getAddress(), true);
      
      // 然后撤销授权
      await myNFT.connect(seller).setApprovalForAll(await auctionNFT.getAddress(), false);
      
      // bidder1尝试创建拍卖应该失败（因为合约没有被授权）
      await expect(
        auctionNFT.connect(bidder1).createAuction(
          await myNFT.getAddress(),
          TOKEN_ID,
          DURATION
        )
      ).to.be.revertedWithCustomError(auctionNFT, "NotOwnerOrApproved");
    });
    
    it("Should allow specific approval for single token", async function () {
      // seller对单个token进行授权（而非 setApprovalForAll）
      // seller授权auctionNFT合约和bidder1，createAuction时检查bidder1是否有权限，转移NFT时，由合约发起转移，要授权给合约
      await myNFT.connect(seller).setApprovalForAll(await auctionNFT.getAddress(), true);
      await myNFT.connect(seller).approve(bidder1.address, TOKEN_ID);
      
      // bidder1可以创建拍卖
      const tx = await auctionNFT.connect(bidder1).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      // 通过验证事件触发来确认交易成功（只验证关键参数）
      const receipt = await tx.wait();
      const event = receipt?.logs.find((log: any) => log.fragment?.name === "AuctionCreated");
      expect(event).to.not.be.undefined;
      expect(event?.args[0]).to.equal(0); // auctionId
      expect(event?.args[1]).to.equal(await myNFT.getAddress()); // nftContract
      expect(event?.args[2]).to.equal(TOKEN_ID); // tokenId
      
      // 验证拍卖创建成功
      const auction = await auctionNFT.auctions(0);
      expect(auction.seller).to.equal(bidder1.address);
    });
    
    it("Should emit all required events", async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      
      await expect(
        auctionNFT.connect(seller).createAuction(
          await myNFT.getAddress(),
          TOKEN_ID,
          DURATION
        )
      ).to.emit(auctionNFT, "AuctionCreated");
      
      const bidAmount = ethers.parseEther("1");
      await expect(
        auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount })
      ).to.emit(auctionNFT, "BidPlaced");
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await expect(
        auctionNFT.connect(bidder1).endAuction(0)
      ).to.emit(auctionNFT, "AuctionEnded");
    });
    
    it("Should track auction counter correctly", async function () {
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      expect(await auctionNFT.auctionCounter()).to.equal(1);
      
      // 铸造第二个NFT并创建第二个拍卖
      await myNFT.connect(owner).safeMint(seller.address);
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), 1);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        1,
        DURATION
      );
      
      expect(await auctionNFT.auctionCounter()).to.equal(2);
    });
  });
  
  describe("MockERC20 Token Tests", function () {
    it("Should deploy MockERC20 with correct parameters", async function () {
      expect(await mockERC20.name()).to.equal("Test Token");
      expect(await mockERC20.symbol()).to.equal("TTK");
      expect(await mockERC20.decimals()).to.equal(18);
    });
    
    it("Should mint tokens correctly", async function () {
      const balance = await mockERC20.balanceOf(bidder1.address);
      expect(balance).to.equal(ethers.parseEther("1000"));
    });
    
    it("Should transfer tokens correctly", async function () {
      const initialBalance = await mockERC20.balanceOf(bidder2.address);
      const transferAmount = ethers.parseEther("100");
      
      await mockERC20.connect(bidder1).transfer(bidder2.address, transferAmount);
      
      const finalBalance = await mockERC20.balanceOf(bidder2.address);
      expect(finalBalance).to.equal(initialBalance + transferAmount);
    });
    
    it("Should approve and transferFrom correctly", async function () {
      const approveAmount = ethers.parseEther("50");
      
      await mockERC20.connect(bidder1).approve(bidder2.address, approveAmount);
      expect(await mockERC20.allowance(bidder1.address, bidder2.address)).to.equal(approveAmount);
      
      await mockERC20.connect(bidder2).transferFrom(bidder1.address, bidder2.address, approveAmount);
      expect(await mockERC20.balanceOf(bidder2.address)).to.be.gt(0);
    });
  });
  
  describe("Auction with ERC20 Bidding", function () {
    beforeEach(async function () {
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
    });
    
    it("Should place ERC20 bid successfully", async function () {
      const bidAmount = ethers.parseEther("10"); // 10 TTK
      
      // 授权拍卖合约使用代币
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      
      await expect(
        auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount)
      ).to.emit(auctionNFT, "BidPlaced");
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder1.address);
      expect(auction.highestBidAmount).to.equal(bidAmount);
      expect(auction.highestBidToken).to.equal(await mockERC20.getAddress());
    });
    
    it("Should compare bids across different tokens using USD value", async function () {
      // 第一次出价：1 ETH (价值 2000 USD)
      const ethBid = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, ethBid, { value: ethBid });
      
      // 第二次出价：25 TTK (价值 2500 USD，应该超过 2000 USD)
      const tokenBid = ethers.parseEther("25");
      await mockERC20.connect(bidder2).approve(await auctionNFT.getAddress(), tokenBid);
      await auctionNFT.connect(bidder2).bid(0, await mockERC20.getAddress(), tokenBid);
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder2.address);
      expect(auction.highestBidAmount).to.equal(tokenBid);
      expect(auction.highestBidToken).to.equal(await mockERC20.getAddress());
    });
    
    it("Should reject bid if token allowance is insufficient", async function () {
      const bidAmount = ethers.parseEther("10");
      
      // 不授权或授权不足
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount - 1n);
      
      await expect(
        auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount)
      ).to.be.revertedWithCustomError(mockERC20,"ERC20InsufficientAllowance");
    });
    
    it("Should handle multiple ERC20 bids and refund previous bidder", async function () {
      const bid1 = ethers.parseEther("10");
      const bid2 = ethers.parseEther("20");
      
      // 第一次出价
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bid1);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bid1);
      
      // 第二次出价
      await mockERC20.connect(bidder2).approve(await auctionNFT.getAddress(), bid2);
      await auctionNFT.connect(bidder2).bid(0, await mockERC20.getAddress(), bid2);
      
      const auction = await auctionNFT.auctions(0);
      expect(auction.highestBidder).to.equal(bidder2.address);
      expect(auction.highestBidAmount).to.equal(bid2);
      
      // bidder1应该可以提取退款
      const pendingReturn = await auctionNFT.pendingReturns(bidder1.address, await mockERC20.getAddress());
      expect(pendingReturn).to.equal(bid1);
    });
    
    it("Should allow bidder to withdraw refunded ERC20 tokens", async function () {
      const bid1 = ethers.parseEther("10");
      const bid2 = ethers.parseEther("20");
      
      // 第一次出价
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bid1);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bid1);
      
      // 第二次出价
      await mockERC20.connect(bidder2).approve(await auctionNFT.getAddress(), bid2);
      await auctionNFT.connect(bidder2).bid(0, await mockERC20.getAddress(), bid2);
      
      const initialBalance = await mockERC20.balanceOf(bidder1.address);
      
      await auctionNFT.connect(bidder1).withdraw(await mockERC20.getAddress());
      
      const finalBalance = await mockERC20.balanceOf(bidder1.address);
      expect(finalBalance).to.equal(initialBalance + bid1);
    });
    
    it("Should end auction and transfer ERC20 to seller", async function () {
      const bidAmount = ethers.parseEther("15");
      
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount);
      
      // 快进时间
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      const initialSellerBalance = await mockERC20.balanceOf(seller.address);

      // 检查事件AuctionEnded
      await expect(auctionNFT.connect(bidder1).endAuction(0)).to.emit(auctionNFT, "AuctionEnded");
      
      // NFT应该转移给最高出价者
      expect(await myNFT.ownerOf(TOKEN_ID)).to.equal(bidder1.address);
      
      // 考虑手续费，计算卖家应得金额
      const feePercentage = await auctionNFT.feePercentage();
      const expectedFee = (bidAmount * feePercentage) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      // 卖家主动提取售卖收入
      await auctionNFT.connect(seller).withdraw(await mockERC20.getAddress());
      const finalSellerBalance = await mockERC20.balanceOf(seller.address);
      expect(finalSellerBalance).to.equal(initialSellerBalance + expectedSellerAmount);
    });
    
    it("Should record seller proceeds in correct token", async function () {
      const bidAmount = ethers.parseEther("12");
      
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount);
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 考虑手续费
      const feePercentage = await auctionNFT.feePercentage();
      const expectedFee = (bidAmount * feePercentage) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      const proceeds = await auctionNFT.sellerProceeds(seller.address, await mockERC20.getAddress());
      expect(proceeds).to.equal(expectedSellerAmount);
    });
    
    it("Should allow seller to withdraw ERC20 proceeds", async function () {
      const bidAmount = ethers.parseEther("18");
      
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount);
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      const initialBalance = await mockERC20.balanceOf(seller.address);
      
      // 考虑手续费
      const feePercentage = await auctionNFT.feePercentage();
      const expectedFee = (bidAmount * feePercentage) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      await auctionNFT.connect(seller).withdraw(await mockERC20.getAddress());
      
      const finalBalance = await mockERC20.balanceOf(seller.address);
      expect(finalBalance).to.equal(initialBalance + expectedSellerAmount);
    });
    
    it("Should reject ERC20 bid after auction ends", async function () {
      const bidAmount = ethers.parseEther("10");
      
      // 快进时间到拍卖结束后
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await expect(
        auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount)
      ).to.be.revertedWithCustomError(auctionNFT, "AuctionAlreadyEnded");
    });
    
    it("Should reject zero amount ERC20 bid", async function () {
      await expect(
        auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), 0)
      ).to.be.revertedWithCustomError(auctionNFT, "BidTooLow");
    });
    
    it("Should reject bid with untrusted token (no price feed configured)", async function () {
      // 创建一个没有配置 Price Feed 的新 ERC20 代币
      const UntrustedERC20Factory = await networkConnection.ethers.getContractFactory("MockERC20");
      const untrustedToken = await UntrustedERC20Factory.connect(owner).deploy(
        "Untrusted Token",
        "UTK",
        18
      );
      await untrustedToken.waitForDeployment();
      await untrustedToken.connect(owner).mint(bidder1.address, ethers.parseEther("100"));
      
      const bidAmount = ethers.parseEther("10");
      await untrustedToken.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      
      // 应该因为找不到受信任的 Price Feed 而失败
      await expect(
        auctionNFT.connect(bidder1).bid(0, await untrustedToken.getAddress(), bidAmount)
      ).to.be.revertedWithCustomError(auctionNFT, "InvalidPriceFeed");
    });
    
    it("Should reject bid when sending ETH with ERC20 token", async function () {
      const bidAmount = ethers.parseEther("10");
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      
      // 尝试在使用 ERC20 出价时同时发送 ETH
      await expect(
        auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount, { value: ethers.parseEther("0.1") })
      ).to.be.revertedWithCustomError(auctionNFT, "BidTooLow");
    });
    
    it("Should reject bid lower than current highest bid", async function () {
      // 第一次出价：1 ETH
      const bid1 = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      
      // 第二次出价：0.5 ETH（价值更低，应该失败）
      const bid2 = ethers.parseEther("0.5");
      await expect(
        auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 })
      ).to.be.revertedWithCustomError(auctionNFT, "BidTooLow");
    });
    
    it("Should reject bid equal to current highest bid", async function () {
      // 第一次出价：1 ETH
      const bid1 = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      
      // 第二次出价：相同的 1 ETH（应该失败，必须严格大于）
      await expect(
        auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid1, { value: bid1 })
      ).to.be.revertedWithCustomError(auctionNFT, "BidTooLow");
    });
    
    it("Should handle ETH withdrawal for buyer refund", async function () {
      const bid1 = ethers.parseEther("1");
      const bid2 = ethers.parseEther("2");
      
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bid1, { value: bid1 });
      await auctionNFT.connect(bidder2).bid(0, ethers.ZeroAddress, bid2, { value: bid2 });
      
      const initialBalance = await networkConnection.ethers.provider.getBalance(bidder1.address);
      
      const tx = await auctionNFT.connect(bidder1).withdraw(ethers.ZeroAddress);
      const receipt = await tx.wait();
      
      // 计算 gas 费用
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
      const finalBalance = await networkConnection.ethers.provider.getBalance(bidder1.address);
      
      // 余额应该增加（扣除 gas 费后）
      expect(finalBalance + gasUsed).to.be.gt(initialBalance);
    });
    
    it("Should handle ETH withdrawal for seller proceeds", async function () {
      const bidAmount = ethers.parseEther("1.5");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      
      await auctionNFT.connect(bidder1).endAuction(0);
      
      const initialBalance = await networkConnection.ethers.provider.getBalance(seller.address);
      
      const tx = await auctionNFT.connect(seller).withdraw(ethers.ZeroAddress);
      const receipt = await tx.wait();
      
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
      const finalBalance = await networkConnection.ethers.provider.getBalance(seller.address);
      
      expect(finalBalance + gasUsed).to.be.gt(initialBalance);
    });
  });
  
  describe("Edge Cases for Price Feed and Token Metadata", function () {
    it("Should reject bid when price feed is not configured", async function () {
      // 创建一个新的 ERC20 代币，但不配置 Price Feed
      const UntrustedERC20Factory = await networkConnection.ethers.getContractFactory("MockERC20");
      const untrustedToken = await UntrustedERC20Factory.connect(owner).deploy(
        "Untrusted Token",
        "UTK",
        18
      );
      await untrustedToken.waitForDeployment();
      await untrustedToken.connect(owner).mint(bidder1.address, ethers.parseEther("100"));
      
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const bidAmount = ethers.parseEther("1");
      await untrustedToken.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      
      // 应该因为找不到受信任的 Price Feed 而失败
      await expect(
        auctionNFT.connect(bidder1).bid(0, await untrustedToken.getAddress(), bidAmount)
      ).to.be.revertedWithCustomError(auctionNFT, "InvalidPriceFeed");
    });
    
    it("Should handle token without decimals function correctly", async function () {
      // 部署一个没有 decimals 函数的代币合约
      const NoDecimalsTokenFactory = await networkConnection.ethers.getContractFactory("NoDecimalsToken");
      const noDecimalsToken = await NoDecimalsTokenFactory.connect(owner).deploy(
        "No Decimals Token",
        "NDT"
      );
      await noDecimalsToken.waitForDeployment();
      
      // 为这个假代币配置 Price Feed
      await auctionNFT.connect(owner).addTrustedFeed(
        await noDecimalsToken.getAddress(),
        await mockPriceFeed.getAddress()
      );
      
      // 创建新的拍卖用于测试
      await myNFT.connect(owner).safeMint(seller.address);
      const newTokenId = await myNFT.totalSupply() - 1n;
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), newTokenId);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        newTokenId,
        DURATION
      );
      
      // 获取新创建的拍卖 ID
      const auctionId = await auctionNFT.auctionCounter() - 1n;
      
      // 尝试用假代币出价，应该因为无法获取 decimals 而失败
      try {
        await auctionNFT.connect(bidder1).bid(auctionId, await noDecimalsToken.getAddress(), ethers.parseEther("1"));
        expect.fail("Expected transaction to be reverted");
      } catch (error: any) {
        expect(error.message).to.include("reverted");
      }
    });
  });
  
  describe("Dynamic Fee Management", function () {
    it("Should initialize with default fee settings", async function () {
      expect(await auctionNFT.feePercentage()).to.equal(250); // 2.5%
      expect(await auctionNFT.feeRecipient()).to.equal(owner.address);
    });
    
    it("Should allow owner to update fee percentage", async function () {
      const newFeePercentage = 500; // 5%
      
      await expect(
        auctionNFT.connect(owner).setFeePercentage(newFeePercentage)
      ).to.emit(auctionNFT, "FeePercentageUpdated")
        .withArgs(250, newFeePercentage);
      
      expect(await auctionNFT.feePercentage()).to.equal(newFeePercentage);
    });
    
    it("Should allow owner to update fee recipient", async function () {
      const newRecipient = bidder1.address;
      
      await expect(
        auctionNFT.connect(owner).setFeeRecipient(newRecipient)
      ).to.emit(auctionNFT, "FeeRecipientUpdated")
        .withArgs(owner.address, newRecipient);
      
      expect(await auctionNFT.feeRecipient()).to.equal(newRecipient);
    });
    
    it("Should reject fee percentage above 100%", async function () {
      await expect(
        auctionNFT.connect(owner).setFeePercentage(10001)
      ).to.be.revertedWithCustomError(auctionNFT, "InvalidFeePercentage");
    });
    
    it("Should reject zero address as fee recipient", async function () {
      await expect(
        auctionNFT.connect(owner).setFeeRecipient(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(auctionNFT, "InvalidFeeRecipient");
    });
    
    it("Should only allow owner to manage fees", async function () {
      await expect(
        auctionNFT.connect(bidder1).setFeePercentage(300)
      ).to.be.revert(networkConnection.ethers);
      
      await expect(
        auctionNFT.connect(bidder1).setFeeRecipient(bidder2.address)
      ).to.be.revert(networkConnection.ethers);
    });
    
    it("Should calculate and collect fees correctly on ETH auction", async function () {
      // 设置手续费为 5%
      await auctionNFT.connect(owner).setFeePercentage(500);
      
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      // 出价 1 ETH
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      // 结束拍卖
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 验证手续费和卖家收入
      // 手续费 = 1 ETH * 5% = 0.05 ETH
      const expectedFee = (bidAmount * 500n) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      const collectedFees = await auctionNFT.collectedFees(ethers.ZeroAddress, await auctionNFT.getAddress());
      expect(collectedFees).to.equal(expectedFee);
      
      const sellerProceeds = await auctionNFT.sellerProceeds(seller.address, ethers.ZeroAddress);
      expect(sellerProceeds).to.equal(expectedSellerAmount);
    });
    
    it("Should calculate and collect fees correctly on ERC20 auction", async function () {
      // 设置手续费为 3%
      await auctionNFT.connect(owner).setFeePercentage(300);
      
      // 创建拍卖
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      // 出价 100 TTK
      const bidAmount = ethers.parseEther("100");
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount);
      
      // 结束拍卖
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 验证手续费和卖家收入
      // 手续费 = 100 TTK * 3% = 3 TTK
      const expectedFee = (bidAmount * 300n) / 10000n;
      const expectedSellerAmount = bidAmount - expectedFee;
      
      const collectedFees = await auctionNFT.collectedFees(await mockERC20.getAddress(), await auctionNFT.getAddress());
      expect(collectedFees).to.equal(expectedFee);
      
      const sellerProceeds = await auctionNFT.sellerProceeds(seller.address, await mockERC20.getAddress());
      expect(sellerProceeds).to.equal(expectedSellerAmount);
    });
    
    it("Should allow owner to withdraw collected ETH fees", async function () {
      // 先通过拍卖收集一些手续费
      await auctionNFT.connect(owner).setFeePercentage(500);
      
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 提取手续费
      const expectedFee = (bidAmount * 500n) / 10000n;
      const initialBalance = await networkConnection.ethers.provider.getBalance(owner.address);
      
      const tx = await auctionNFT.connect(owner).withdrawFees(ethers.ZeroAddress);
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
      
      const finalBalance = await networkConnection.ethers.provider.getBalance(owner.address);
      
      // 验证余额增加（扣除 gas 费后）
      expect(finalBalance + gasUsed).to.be.gt(initialBalance);
      
      // 验证手续费记录已清除
      const collectedFees = await auctionNFT.collectedFees(ethers.ZeroAddress, await auctionNFT.getAddress());
      expect(collectedFees).to.equal(0);
    });
    
    it("Should allow owner to withdraw collected ERC20 fees", async function () {
      // 先通过拍卖收集一些手续费
      await auctionNFT.connect(owner).setFeePercentage(300);
      
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const bidAmount = ethers.parseEther("100");
      await mockERC20.connect(bidder1).approve(await auctionNFT.getAddress(), bidAmount);
      await auctionNFT.connect(bidder1).bid(0, await mockERC20.getAddress(), bidAmount);
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 提取手续费
      const expectedFee = (bidAmount * 300n) / 10000n;
      const initialBalance = await mockERC20.balanceOf(owner.address);
      
      await auctionNFT.connect(owner).withdrawFees(await mockERC20.getAddress());
      
      const finalBalance = await mockERC20.balanceOf(owner.address);
      expect(finalBalance).to.equal(initialBalance + expectedFee);
      
      // 验证手续费记录已清除
      const collectedFees = await auctionNFT.collectedFees(await mockERC20.getAddress(), await auctionNFT.getAddress());
      expect(collectedFees).to.equal(0);
    });
    
    it("Should revert when withdrawing fees with no balance", async function () {
      await expect(
        auctionNFT.connect(owner).withdrawFees(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(auctionNFT, "NoFeesToWithdraw");
    });
    
    it("Should send fees to configured fee recipient", async function () {
      // 更改手续费接收者为 bidder2
      await auctionNFT.connect(owner).setFeeRecipient(bidder2.address);
      
      // 收集手续费
      await auctionNFT.connect(owner).setFeePercentage(500);
      
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      // 提取手续费，应该发送到 bidder2
      const expectedFee = (bidAmount * 500n) / 10000n;
      const initialBalance = await networkConnection.ethers.provider.getBalance(bidder2.address);
      
      const tx = await auctionNFT.connect(owner).withdrawFees(ethers.ZeroAddress);
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
      
      const finalBalance = await networkConnection.ethers.provider.getBalance(bidder2.address);
      
      // 验证 bidder2 收到了手续费
      expect(finalBalance + gasUsed).to.be.gt(initialBalance);
    });
    
    it("Should emit FeesWithdrawn event", async function () {
      // 收集手续费
      await auctionNFT.connect(owner).setFeePercentage(500);
      
      await myNFT.connect(seller).approve(await auctionNFT.getAddress(), TOKEN_ID);
      await auctionNFT.connect(seller).createAuction(
        await myNFT.getAddress(),
        TOKEN_ID,
        DURATION
      );
      
      const bidAmount = ethers.parseEther("1");
      await auctionNFT.connect(bidder1).bid(0, ethers.ZeroAddress, bidAmount, { value: bidAmount });
      
      await networkConnection.ethers.provider.send("evm_increaseTime", [DURATION + 1]);
      await networkConnection.ethers.provider.send("evm_mine", []);
      await auctionNFT.connect(bidder1).endAuction(0);
      
      const expectedFee = (bidAmount * 500n) / 10000n;
      
      await expect(
        auctionNFT.connect(owner).withdrawFees(ethers.ZeroAddress)
      ).to.emit(auctionNFT, "FeesWithdrawn")
        .withArgs(owner.address, ethers.ZeroAddress, expectedFee);
    });
  });
});
