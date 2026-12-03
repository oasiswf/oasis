// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {OasisPool} from "../../src/OasisPool.sol";
import {OasisPoolFactory} from "../../src/OasisPoolFactory.sol";
import {IOasisPool} from "../../src/interfaces/IOasisPool.sol";

abstract contract PoolTestBase is Test {
    OasisPoolFactory internal factory;
    OasisPool internal pool;

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant TARGET = 100 ether;
    uint256 internal constant MIN = 0.1 ether;
    uint256 internal constant MAX = 40 ether;
    uint64 internal constant SETTLEMENT_WINDOW = 30 days;

    uint64 internal start;
    uint64 internal end;

    function setUp() public virtual {
        vm.warp(1_750_000_000);
        start = uint64(block.timestamp + 1 hours);
        end = uint64(block.timestamp + 14 days);

        factory = new OasisPoolFactory(admin);
        pool = OasisPool(_createPool(address(0), MAX));

        vm.deal(alice, 1_000 ether);
        vm.deal(bob, 1_000 ether);
        vm.deal(carol, 1_000 ether);
        vm.deal(stranger, 1_000 ether);
    }

    function _config(address token, uint256 max) internal view returns (IOasisPool.PoolConfig memory) {
        return IOasisPool.PoolConfig({
            assetId: keccak256("rolex-daytona-panda"),
            name: "Rolex Daytona Panda",
            contributionToken: token,
            poolTarget: TARGET,
            minContribution: MIN,
            maxContribution: max,
            startTime: start,
            endTime: end,
            settlementWindow: SETTLEMENT_WINDOW,
            treasury: treasury,
            positionMigration: true
        });
    }

    function _createPool(address token, uint256 max) internal returns (address) {
        vm.prank(admin);
        return factory.createPool(_config(token, max), admin);
    }

    function _open() internal {
        vm.warp(start);
    }

    function _contribute(address who, uint256 amount) internal {
        vm.prank(who);
        pool.contribute{value: amount}();
    }

    /// Fills the pool to its target using three contributors (respects the 40 ether wallet cap).
    function _fill() internal {
        _contribute(alice, 40 ether);
        _contribute(bob, 40 ether);
        _contribute(carol, 20 ether);
    }
}
