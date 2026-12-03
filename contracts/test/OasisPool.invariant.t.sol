// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {OasisPool} from "../src/OasisPool.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";

/// @dev Drives random contribute / refund / cancel / finalize / time-travel sequences.
contract PoolHandler is Test {
    OasisPool public immutable pool;
    address public immutable admin;
    address[] public actors;

    uint256 public ghostContributed;
    uint256 public ghostRefunded;

    constructor(OasisPool pool_, address admin_) {
        pool = pool_;
        admin = admin_;
        for (uint256 i = 0; i < 5; i++) {
            actors.push(address(uint160(0xA11CE + i)));
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function contribute(uint256 actorSeed, uint256 amount) external {
        address actor = actors[actorSeed % actors.length];
        amount = bound(amount, 0, pool.poolTarget());
        vm.deal(actor, amount);
        vm.prank(actor);
        try pool.contribute{value: amount}() {
            ghostContributed += amount;
        } catch {}
    }

    function refund(uint256 actorSeed) external {
        address actor = actors[actorSeed % actors.length];
        uint256 owed = pool.contributionOf(actor);
        vm.prank(actor);
        try pool.claimRefund() {
            ghostRefunded += owed;
        } catch {}
    }

    function cancel(uint256 chance) external {
        if (chance % 20 != 0) return;
        vm.prank(admin);
        try pool.cancel() {} catch {}
    }

    function finalize() external {
        vm.prank(admin);
        try pool.finalize() {} catch {}
    }

    function warp(uint256 secondsForward) external {
        vm.warp(block.timestamp + bound(secondsForward, 0, 3 days));
    }
}

contract OasisPoolInvariantTest is Test {
    OasisPool internal pool;
    PoolHandler internal handler;
    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");

    function setUp() public {
        vm.warp(1_750_000_000);
        pool = new OasisPool(
            IOasisPool.PoolConfig({
                assetId: keccak256("invariant"),
                name: "Invariant Pool",
                contributionToken: address(0),
                poolTarget: 50 ether,
                minContribution: 0.1 ether,
                maxContribution: 0,
                startTime: uint64(block.timestamp),
                endTime: uint64(block.timestamp + 10 days),
                settlementWindow: 5 days,
                treasury: treasury,
                positionMigration: true
            }),
            admin
        );
        handler = new PoolHandler(pool, admin);
        targetContract(address(handler));
    }

    function invariant_TotalNeverExceedsTarget() public view {
        assertLe(pool.totalContributed(), pool.poolTarget());
    }

    function invariant_BalanceBacksContributions() public view {
        if (pool.state() == IOasisPool.State.Finalized) {
            assertEq(address(pool).balance, 0);
            assertEq(treasury.balance, pool.finalizedTotal());
        } else {
            assertEq(address(pool).balance, pool.totalContributed());
        }
    }

    function invariant_SumOfPositionsEqualsTotal() public view {
        uint256 sum;
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            sum += pool.contributionOf(handler.actors(i));
        }
        assertEq(sum, pool.totalContributed());
    }

    function invariant_GhostAccounting() public view {
        assertEq(handler.ghostContributed() - handler.ghostRefunded(), pool.totalContributed());
        assertEq(handler.ghostRefunded(), pool.totalRefunded());
    }
}
