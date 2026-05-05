// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/**
 * @title MockPriceFeed
 * @dev 用于测试的模拟 Price Feed 合约，实现 AggregatorV3Interface 接口
 * 允许设置任意价格来模拟不同代币的美元价值
 */
contract MockPriceFeed is AggregatorV3Interface {
    uint8 public override decimals;
    string public override description;
    uint256 public override version = 1;

    // 最新的价格数据
    int256 private _latestPrice;
    uint256 private _latestTimestamp;
    
    // 历史价格数据（用于模拟 roundId）
    struct RoundData {
        int256 price;
        uint256 timestamp;
    }
    mapping(uint80 => RoundData) private _roundData;
    uint80 private _currentRoundId;

    /**
     * @dev 构造函数
     * @param _decimals 价格的小数位数（通常为8）
     * @param _description 描述信息
     * @param initialPrice 初始价格
     */
    constructor(
        uint8 _decimals,
        string memory _description,
        int256 initialPrice
    ) {
        decimals = _decimals;
        description = _description;
        _latestPrice = initialPrice;
        _latestTimestamp = block.timestamp;
        _currentRoundId = 1;
        
        // 存储初始轮次数据
        _roundData[_currentRoundId] = RoundData({
            price: initialPrice,
            timestamp: block.timestamp
        });
    }

    /**
     * @dev 设置最新价格（仅用于测试）
     * @param newPrice 新的价格值
     */
    function setLatestPrice(int256 newPrice) external {
        require(newPrice > 0, "Price must be positive");
        _latestPrice = newPrice;
        _latestTimestamp = block.timestamp;
        _currentRoundId++;
        
        // 存储新的轮次数据
        _roundData[_currentRoundId] = RoundData({
            price: newPrice,
            timestamp: block.timestamp
        });
    }

    /**
     * @dev 获取最新轮次数据
     * @return roundId 轮次ID
     * @return answer 价格
     * @return startedAt 开始时间
     * @return updatedAt 更新时间
     * @return answeredInRound 回答的轮次
     */
    function latestRoundData()
        external
        view
        override
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        return (
            _currentRoundId,
            _latestPrice,
            _latestTimestamp,
            _latestTimestamp,
            _currentRoundId
        );
    }

    /**
     * @dev 获取指定轮次的数据
     * @param _roundId 轮次ID
     * @return roundId 轮次ID
     * @return answer 价格
     * @return startedAt 开始时间
     * @return updatedAt 更新时间
     * @return answeredInRound 回答的轮次
     */
    function getRoundData(uint80 _roundId)
        external
        view
        override
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        RoundData storage round = _roundData[_roundId];
        require(round.timestamp != 0, "No data present");
        
        return (
            _roundId,
            round.price,
            round.timestamp,
            round.timestamp,
            _roundId
        );
    }
}
