// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";

contract AunctionNFT is Initializable, OwnableUpgradeable {
    using SafeERC20 for IERC20;

    struct Auction {
        uint id;
        address nftContract;
        uint tokenId;
        address seller;
        uint startTime;
        uint endTime;
        bool ended;
        
        // 竞价相关
        address highestBidder;
        uint highestBidAmount; // 原始出价金额
        address highestBidToken; // 出价代币地址 (address(0) for ETH)
        uint highestBidUSD; // 最高出价的美元价值 (用于比价)
    }

    string internal version;

    mapping(uint => Auction) public auctions;
    mapping(address => mapping(address => uint)) public pendingReturns; // [user][token] -> amount
    mapping(address => mapping(address => uint)) public sellerProceeds; // [seller][token] -> amount
    
    // 受信任的 Price Feed 映射: [tokenAddress] -> feedAddress
    // 管理员配置哪些代币可以使用哪些预言机进行定价
    mapping(address => address) public trustedFeeds; 
    
    uint public auctionCounter;
    
    // 手续费相关状态变量
    uint256 public feePercentage; // 手续费百分比（基点，100 = 1%）
    address public feeRecipient; // 手续费接收地址
    mapping(address => mapping(address => uint256)) public collectedFees; // [token][amount] 收集的手续费

    // 自定义 Errors
    error DurationTooShort();
    error NotOwnerOrApproved();
    error AuctionAlreadyEnded();
    error AuctionNotYetEnded();
    error BidTooLow(); // USD价值低于当前最高
    error TransferFailed();
    error WithdrawFailed();
    error NoFundsToWithdraw();
    error InvalidPriceFeed();
    error InvalidTokenMetadata();
    error InvalidFeePercentage(); // 无效的手续费率
    error InvalidFeeRecipient(); // 无效的手续费接收地址
    error NoFeesToWithdraw(); // 没有可提取的手续费

    event AuctionCreated(uint auctionId, address nftContract, uint tokenId, uint startTime, uint endTime);
    event BidPlaced(uint auctionId, address bidder, address token, uint amount, uint usdValue);
    event AuctionEnded(uint auctionId, address winner, address token, uint amount);
    event TrustedFeedAdded(address token, address feed);
    event TrustedFeedRemoved(address token);
    event FeePercentageUpdated(uint256 oldPercentage, uint256 newPercentage);
    event FeeRecipientUpdated(address oldRecipient, address newRecipient);
    event FeesWithdrawn(address recipient, address token, uint256 amount);

    /**
     * @dev 构造函数，禁用初始化器以防止实现合约被直接初始化
     */
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化函数，替代构造函数
     */
    function initialize() external initializer {
        __Ownable_init();
        version = "AuctionNFT V1.0";
        feePercentage = 250; // 默认手续费 2.5% (250 基点)
        feeRecipient = msg.sender; // 默认手续费接收者为部署者
    }

    /**
     * @dev 设置手续费百分比（基点，100 = 1%，最大值 10000 = 100%）
     * @param _feePercentage 新的手续费百分比
     */
    function setFeePercentage(uint256 _feePercentage) external onlyOwner {
        if (_feePercentage > 10000) revert InvalidFeePercentage(); // 不能超过 100%
        uint256 oldPercentage = feePercentage;
        feePercentage = _feePercentage;
        emit FeePercentageUpdated(oldPercentage, _feePercentage);
    }

    /**
     * @dev 设置手续费接收地址
     * @param _feeRecipient 新的手续费接收地址
     */
    function setFeeRecipient(address _feeRecipient) external onlyOwner {
        if (_feeRecipient == address(0)) revert InvalidFeeRecipient();
        address oldRecipient = feeRecipient;
        feeRecipient = _feeRecipient;
        emit FeeRecipientUpdated(oldRecipient, _feeRecipient);
    }

    /**
     * @dev 提取收集的手续费（仅 Owner 可调用）
     * @param _token 代币地址（address(0) 表示 ETH）
     */
    function withdrawFees(address _token) external onlyOwner {
        uint256 amount = collectedFees[_token][address(this)];
        if (amount == 0) revert NoFeesToWithdraw();
        
        // 清除记录
        collectedFees[_token][address(this)] = 0;
        
        bool success;
        if (_token == address(0)) {
            // 提取 ETH
            (success, ) = payable(feeRecipient).call{value: amount}("");
        } else {
            // 提取 ERC20
            success = IERC20(_token).transfer(feeRecipient, amount);
        }
        
        if (!success) revert WithdrawFailed();
        
        emit FeesWithdrawn(feeRecipient, _token, amount);
    }

    /**
     * @dev 添加受信任的 Price Feed 地址
     */
    function addTrustedFeed(address _token, address _feed) external onlyOwner {
        if (_feed == address(0)) revert InvalidPriceFeed();
        trustedFeeds[_token] = _feed;
        emit TrustedFeedAdded(_token, _feed);
    }

    /**
     * @dev 移除受信任的 Price Feed 地址
     */
    function removeTrustedFeed(address _token) external onlyOwner {
        delete trustedFeeds[_token];
        emit TrustedFeedRemoved(_token);
    }

    /**
     * @dev 获取给定代币金额对应的美元价值 (返回值为 18 位小数精度的 USD 金额)
     */
    function getTokenValueInUSD(address token, uint amount) internal view returns (uint) {
        // 从映射中获取受信任的 Price Feed 地址
        address priceFeedAddr = trustedFeeds[token];
        if (priceFeedAddr == address(0)) revert InvalidPriceFeed();

        AggregatorV3Interface priceFeed = AggregatorV3Interface(priceFeedAddr);
        (, int price, , , ) = priceFeed.latestRoundData();

        uint priceUint = uint(int256(price));

        // 获取代币的小数位数
        uint8 tokenDecimals;
        if (token == address(0)) {
            // ETH 默认为 18 位小数
            tokenDecimals = 18;
        } else {
            // 使用 staticcall 安全地获取 decimals，如果失败则 revert
            (bool success, bytes memory data) = token.staticcall(abi.encodeWithSignature("decimals()"));
            if (!success || data.length != 32) {
                revert InvalidTokenMetadata();
            }
            tokenDecimals = abi.decode(data, (uint8));
        }

        // Chainlink Price Feed 通常为 8 位小数
        // 我们希望返回 18 位小数的 USD 值，以便更精确地表示“小数”
        // 计算公式: USD_Value_18 = (amount * price * 10^18) / (10^tokenDecimals * 10^8)
        // 等价于: (amount * (price * 10^10)) / (10^tokenDecimals)
        
        // 为了防止 price * 10^10 溢出，我们可以使用 mulDiv 的特性或者分步计算
        // 由于 price 是 int256 转换来的，通常不会极大，直接乘 10^10 是安全的
        
        uint priceAdjusted = priceUint * 10**10; // 将 8 位小数调整为 18 位小数所需的因子的一部分
        
        // 计算: (amount * priceAdjusted) / (10 ** tokenDecimals)
        return Math.mulDiv(amount, priceAdjusted, 10 ** tokenDecimals);
    }

    function createAuction(
        address _nftContract,
        uint _tokenId,
        uint _duration
    ) external returns (uint) {
        if (_duration == 0) revert DurationTooShort();
        
        IERC721 nft = IERC721(_nftContract);

        // 确保调用者是NFT的所有者或者被授权人
        address owner = nft.ownerOf(_tokenId);
        bool isApproved = nft.getApproved(_tokenId) == msg.sender || nft.isApprovedForAll(owner, msg.sender);
        if (msg.sender != owner && !isApproved) revert NotOwnerOrApproved();
        
        // 将NFT转移到本合约进行托管
        // 注意：from 参数必须是 NFT 的实际所有者，而不是调用者
        nft.transferFrom(owner, address(this), _tokenId);

        uint auctionId = auctionCounter++;
        
        auctions[auctionId] = Auction({
            id: auctionId,
            nftContract: _nftContract,
            tokenId: _tokenId,
            seller: msg.sender,
            startTime: block.timestamp,
            endTime: block.timestamp + _duration,
            ended: false,
            highestBidder: address(0),
            highestBidAmount: 0,
            highestBidToken: address(0),
            highestBidUSD: 0
        });

        emit AuctionCreated(auctionId, _nftContract, _tokenId, block.timestamp, block.timestamp + _duration);
        return auctionId;
    }

    function bid(uint _auctionId, address _token, uint _amount) external payable {
        Auction storage auction = auctions[_auctionId];
        
        if (auction.ended) revert AuctionAlreadyEnded();
        if (block.timestamp >= auction.endTime) revert AuctionAlreadyEnded();
        
        // 确定实际支付的代币和金额
        address actualToken = _token;
        uint actualAmount = _amount;
        
        // 如果传入的是 ETH 标记 (address(0))，则必须使用 msg.value
        if (actualToken == address(0)) {
            actualAmount = msg.value;
        } else {
            // 如果是 ERC20，msg.value 应该为 0，并从用户账户转账
            if (msg.value != 0) revert BidTooLow(); // 防止误发 ETH
            IERC20(actualToken).transferFrom(msg.sender, address(this), actualAmount);
        }

        if (actualAmount == 0) revert BidTooLow();

        // 计算当前出价的美元价值
        uint currentBidUSD = getTokenValueInUSD(actualToken, actualAmount);
        
        // 比较美元价值
        if (currentBidUSD <= auction.highestBidUSD) revert BidTooLow();

        // 如果之前有最高出价者，记录其可退款金额
        if (auction.highestBidder != address(0)) {
            pendingReturns[auction.highestBidder][auction.highestBidToken] += auction.highestBidAmount;
        }

        // 更新最高出价
        auction.highestBidUSD = currentBidUSD;
        auction.highestBidAmount = actualAmount;
        auction.highestBidToken = actualToken;
        auction.highestBidder = msg.sender;

        emit BidPlaced(_auctionId, msg.sender, actualToken, actualAmount, currentBidUSD);
    }

    function endAuction(uint _auctionId) external {
        Auction storage auction = auctions[_auctionId];
        
        if (auction.ended) revert AuctionAlreadyEnded();
        if (block.timestamp < auction.endTime) revert AuctionNotYetEnded();
        
        auction.ended = true;

        IERC721 nft = IERC721(auction.nftContract);

        if (auction.highestBidder != address(0)) {
            // 将NFT转移给最高出价者
            nft.transferFrom(address(this), auction.highestBidder, auction.tokenId);
            
            // 计算手续费
            uint256 feeAmount = (auction.highestBidAmount * feePercentage) / 10000;
            uint256 sellerAmount = auction.highestBidAmount - feeAmount;
            
            // 记录手续费和卖家收入
            if (feeAmount > 0) {
                collectedFees[auction.highestBidToken][address(this)] += feeAmount;
            }
            sellerProceeds[auction.seller][auction.highestBidToken] += sellerAmount;
        } else {
            // 如果没有人出价，将NFT退还给卖家
            nft.transferFrom(address(this), auction.seller, auction.tokenId);
        }

        emit AuctionEnded(_auctionId, auction.highestBidder, auction.highestBidToken, auction.highestBidAmount);
    }

    function withdraw(address _token) external {
        // 提取买家被覆盖的出价
        uint buyerAmount = pendingReturns[msg.sender][_token];
        if (buyerAmount > 0) {
            pendingReturns[msg.sender][_token] = 0;
            bool success;
            if (_token == address(0)) {
                // 提取 ETH
                (success, ) = payable(msg.sender).call{value: buyerAmount}("");
            } else {
                // 提取 ERC20
                success = IERC20(_token).transfer(msg.sender, buyerAmount);
            }
            if (!success) revert WithdrawFailed();
        }

        // 提取卖家收入
        uint sellerAmount = sellerProceeds[msg.sender][_token];
        if (sellerAmount > 0) {
            sellerProceeds[msg.sender][_token] = 0;
            bool success;
            if (_token == address(0)) {
                // 提取 ETH
                (success, ) = payable(msg.sender).call{value: sellerAmount}("");
            } else {
                // 提取 ERC20
                success = IERC20(_token).transfer(msg.sender, sellerAmount);
            }
            if (!success) revert WithdrawFailed();
        }
        
        if (buyerAmount == 0 && sellerAmount == 0) revert NoFundsToWithdraw();
    }

    /**
     * @dev 返回固定字符串，用于演示合约升级
     */
    function getVersion() external view virtual returns (string memory) {
        return version;
    }
    
    // 接收 ETH 的 fallback 函数，允许合约接收 ETH (用于退款池等，虽然主要通过 bid 进入)
    receive() external payable {}
}