// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {OasisPool} from "../src/OasisPool.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";
import {PoolTestBase} from "./helpers/PoolTestBase.sol";
import {MockERC20, FeeOnTransferToken} from "./helpers/Mocks.sol";

/// @notice ERC-20 contribution path (future pools). Native HYPE is the default path.
contract OasisPoolTokenTest is PoolTestBase {
    MockERC20 internal token;
    OasisPool internal tokenPool;

    function setUp() public override {
        super.setUp();
        token = new MockERC20();
        tokenPool = OasisPool(_createPool(address(token), MAX));
        token.mint(alice, 1_000 ether);
        token.mint(bob, 1_000 ether);
        vm.prank(alice);
        token.approve(address(tokenPool), type(uint256).max);
        vm.prank(bob);
        token.approve(address(tokenPool), type(uint256).max);
    }

    function test_TokenContribution() public {
        _open();
        vm.prank(alice);
        tokenPool.contributeToken(5 ether);
        assertEq(tokenPool.contributionOf(alice), 5 ether);
        assertEq(token.balanceOf(address(tokenPool)), 5 ether);
    }

    function test_RevertWhen_NativeSentToTokenPool() public {
        _open();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.NativeNotAccepted.selector);
        tokenPool.contribute{value: 1 ether}();
    }

    function test_TokenRefund() public {
        _open();
        vm.prank(alice);
        tokenPool.contributeToken(5 ether);
        vm.prank(admin);
        tokenPool.cancel();
        uint256 before = token.balanceOf(alice);
        vm.prank(alice);
        tokenPool.claimRefund();
        assertEq(token.balanceOf(alice) - before, 5 ether);
    }

    function test_TokenFinalize() public {
        _open();
        vm.prank(alice);
        tokenPool.contributeToken(40 ether);
        vm.prank(bob);
        tokenPool.contributeToken(40 ether);
        token.mint(carol, 20 ether);
        vm.startPrank(carol);
        token.approve(address(tokenPool), 20 ether);
        tokenPool.contributeToken(20 ether);
        vm.stopPrank();
        vm.prank(admin);
        tokenPool.finalize();
        assertEq(token.balanceOf(treasury), TARGET);
    }

    function test_FeeOnTransferRecordsReceivedAmount() public {
        FeeOnTransferToken fee = new FeeOnTransferToken();
        OasisPool feePool = OasisPool(_createPool(address(fee), MAX));
        fee.mint(alice, 100 ether);
        _open();
        vm.startPrank(alice);
        fee.approve(address(feePool), type(uint256).max);
        feePool.contributeToken(10 ether);
        vm.stopPrank();
        assertEq(feePool.contributionOf(alice), 9.9 ether);
        assertEq(fee.balanceOf(address(feePool)), feePool.totalContributed());
    }
}
