// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title NoDecimalsToken
 * @dev 一个没有 decimals 函数的简单合约，用于测试 InvalidTokenMetadata 错误
 * 
 * 注意：这个合约故意不提供 decimals() 函数
 * 当 AuctionNFT 尝试通过 staticcall 调用 decimals() 时：
 * - success 将为 false（因为函数不存在）
 * - data.length 将为 0 或不等于 32
 * - 从而触发 InvalidTokenMetadata 错误
 */
contract NoDecimalsToken {
    string public name;
    string public symbol;
    
    constructor(string memory _name, string memory _symbol) {
        name = _name;
        symbol = _symbol;
    }
    
    // 注意：这个合约故意不提供 decimals() 函数
    // 也没有任何转账功能，仅用于测试 AuctionNFT 的代币元数据验证
}
