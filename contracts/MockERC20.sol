// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title MockERC20
 * @dev 用于测试的模拟 ERC20 代币合约
 * 支持铸造、转账和授权功能，用于测试多币种竞价场景
 */
contract MockERC20 is ERC20 {
    uint8 private _decimals;

    /**
     * @dev 构造函数
     * @param name 代币名称
     * @param symbol 代币符号
     * @param decimalPlaces 小数位数（默认为18）
     */
    constructor(
        string memory name,
        string memory symbol,
        uint8 decimalPlaces
    ) ERC20(name, symbol) {
        _decimals = decimalPlaces;
    }

    /**
     * @dev 返回代币的小数位数
     */
    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /**
     * @dev 铸造代币给指定地址
     * @param to 接收地址
     * @param amount 铸造数量
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    /**
     * @dev 销毁指定地址的代币
     * @param from 销毁地址
     * @param amount 销毁数量
     */
    function burn(address from, uint256 amount) external {
        _burn(from, amount);
    }
}
