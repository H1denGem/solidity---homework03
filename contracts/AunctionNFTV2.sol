// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AunctionNFT.sol";

contract AuctionNFTV2 is AunctionNFT {
    /**
     * @dev 初始化函数（V2版本）
     */
    function initializeV2() external reinitializer(2) {
        // V2版本的初始化逻辑，如果需要可以在此添加
        version = "AuctionNFT V2.0 - initialized";
    }
}
