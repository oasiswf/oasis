// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {OasisPool} from "../src/OasisPool.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";
import {PoolTestBase} from "./helpers/PoolTestBase.sol";
import {ReentrantRefunder, ReentrantTreasury} from "./helpers/Mocks.sol";

contract OasisPoolTest is PoolTestBase {
    // ------------------------------------------------------------------
    // Configuration
    // ------------------------------------------------------------------

    function test_InitialState() public view {
        assertEq(pool.name(), "Rolex Daytona Panda");
        assertEq(pool.poolTarget(), TARGET);
        assertEq(pool.minContribution(), MIN);
        assertEq(pool.maxContribution(), MAX);
        assertEq(pool.treasury(), treasury);
        assertEq(pool.contributionToken(), address(0));
        assertEq(pool.settlementDeadline(), end + SETTLEMENT_WINDOW);
        assertEq(uint8(pool.state()), uint8(IOasisPool.State.Active));
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Upcoming));
        assertEq(pool.totalContributed(), 0);
        assertTrue(pool.hasRole(pool.OPERATOR_ROLE(), admin));
        assertTrue(pool.hasRole(pool.PAUSER_ROLE(), admin));
        assertTrue(pool.hasRole(pool.DEFAULT_ADMIN_ROLE(), admin));
        assertFalse(pool.hasRole(pool.DEFAULT_ADMIN_ROLE(), address(factory)));
    }

    function test_RevertWhen_InvalidConfig() public {
        IOasisPool.PoolConfig memory cfg = _config(address(0), MAX);

        cfg.treasury = address(0);
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "treasury"));
        new OasisPool(cfg, admin);

        cfg = _config(address(0), MAX);
        cfg.minContribution = TARGET + 1;
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "minimum"));
        new OasisPool(cfg, admin);

        cfg = _config(address(0), MAX);
        cfg.maxContribution = MIN - 1;
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "maximum"));
        new OasisPool(cfg, admin);

        cfg = _config(address(0), MAX);
        cfg.endTime = cfg.startTime;
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "window"));
        new OasisPool(cfg, admin);

        cfg = _config(address(0), MAX);
        cfg.poolTarget = 0;
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "target"));
        new OasisPool(cfg, admin);

        cfg = _config(address(0), MAX);
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.InvalidConfig.selector, "admin"));
        new OasisPool(cfg, address(0));
    }

    // ------------------------------------------------------------------
    // Contribution rules
    // ------------------------------------------------------------------

    function test_Contribute_AtMinimum() public {
        _open();
        _contribute(alice, MIN);
        assertEq(pool.contributionOf(alice), MIN);
        assertEq(pool.totalContributed(), MIN);
        assertEq(address(pool).balance, MIN);
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Live));
    }

    function test_RevertWhen_BelowMinimum() public {
        _open();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.BelowMinimum.selector, MIN));
        pool.contribute{value: MIN - 1}();
    }

    function test_RevertWhen_ZeroContribution() public {
        _open();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.ZeroContribution.selector);
        pool.contribute{value: 0}();
    }

    function test_RevertWhen_WalletCapExceeded() public {
        _open();
        _contribute(alice, 30 ether);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.WalletCapExceeded.selector, 10 ether));
        pool.contribute{value: 10 ether + 1}();
        // exactly reaching the wallet cap is fine
        _contribute(alice, 10 ether);
        assertEq(pool.contributionOf(alice), MAX);
    }

    function test_ExactCapFillsPool() public {
        _open();
        _fill();
        assertEq(pool.totalContributed(), TARGET);
        assertEq(pool.remainingCapacity(), 0);
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Funded));
    }

    function test_RevertWhen_OverCap() public {
        _open();
        _contribute(alice, 40 ether);
        _contribute(bob, 40 ether);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(IOasisPool.CapExceeded.selector, 20 ether));
        pool.contribute{value: 20 ether + 1}();
    }

    function test_RevertWhen_PoolAlreadyFull() public {
        _open();
        _fill();
        vm.prank(stranger);
        vm.expectRevert(IOasisPool.PoolFullyFunded.selector);
        pool.contribute{value: MIN}();
    }

    function test_FinalFillMayBeBelowMinimum() public {
        _open();
        _contribute(alice, 40 ether);
        _contribute(bob, 40 ether);
        _contribute(carol, 20 ether - 0.05 ether);
        // remaining is 0.05 ether < MIN, but exactly filling the pool is allowed
        _contribute(stranger, 0.05 ether);
        assertEq(pool.totalContributed(), TARGET);
    }

    function test_RevertWhen_BeforeStart() public {
        vm.prank(alice);
        vm.expectRevert(IOasisPool.PoolNotStarted.selector);
        pool.contribute{value: 1 ether}();
    }

    function test_RevertWhen_AfterEnd() public {
        vm.warp(end);
        vm.prank(alice);
        vm.expectRevert(IOasisPool.PoolEnded.selector);
        pool.contribute{value: 1 ether}();
    }

    function test_RevertWhen_Paused() public {
        _open();
        vm.prank(admin);
        pool.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.contribute{value: 1 ether}();

        vm.prank(admin);
        pool.unpause();
        _contribute(alice, 1 ether);
        assertEq(pool.totalContributed(), 1 ether);
    }

    function test_RevertWhen_DirectTransfer() public {
        _open();
        vm.prank(alice);
        (bool ok,) = address(pool).call{value: 1 ether}("");
        assertFalse(ok, "plain transfers must be rejected");
        assertEq(address(pool).balance, 0);
    }

    function test_RevertWhen_TokenEntryOnNativePool() public {
        _open();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.TokenNotAccepted.selector);
        pool.contributeToken(1 ether);
    }

    function test_MultipleContributorsAccounting() public {
        _open();
        _contribute(alice, 10 ether);
        _contribute(bob, 5 ether);
        _contribute(alice, 2.5 ether);
        _contribute(carol, 0.5 ether);

        assertEq(pool.contributionOf(alice), 12.5 ether);
        assertEq(pool.contributionOf(bob), 5 ether);
        assertEq(pool.contributionOf(carol), 0.5 ether);
        assertEq(pool.totalContributed(), 18 ether);
        assertEq(pool.contributorCount(), 3);
        assertEq(address(pool).balance, 18 ether);
        assertEq(pool.remainingCapacity(), TARGET - 18 ether);
        // 12.5 / 18 = 0.69444...
        uint256 aliceTotal = 12.5 ether;
        uint256 poolTotal = 18 ether;
        assertEq(pool.shareOf(alice), (aliceTotal * 1e18) / poolTotal);
    }

    function test_EmitsContribution() public {
        _open();
        vm.expectEmit(true, false, false, true, address(pool));
        emit IOasisPool.Contribution(alice, 1 ether);
        _contribute(alice, 1 ether);
    }

    // ------------------------------------------------------------------
    // Finalization
    // ------------------------------------------------------------------

    function test_Finalize() public {
        _open();
        _fill();
        uint256 before = treasury.balance;

        vm.expectEmit(false, false, false, true, address(pool));
        emit IOasisPool.PoolFinalized(TARGET);
        vm.prank(admin);
        pool.finalize();

        assertEq(treasury.balance - before, TARGET);
        assertEq(address(pool).balance, 0);
        assertEq(uint8(pool.state()), uint8(IOasisPool.State.Finalized));
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Finalized));
        assertEq(pool.finalizedTotal(), TARGET);
        assertEq(pool.shareOf(alice), uint256(0.4e18));
        assertEq(pool.shareOf(carol), uint256(0.2e18));
        assertEq(pool.contributionOf(alice), 40 ether, "positions survive finalization");
    }

    function test_RevertWhen_FinalizeUnderfunded() public {
        _open();
        _contribute(alice, 10 ether);
        vm.prank(admin);
        vm.expectRevert(IOasisPool.NotFullyFunded.selector);
        pool.finalize();
    }

    function test_RevertWhen_FinalizeAfterSettlementDeadline() public {
        _open();
        _fill();
        vm.warp(end + SETTLEMENT_WINDOW);
        vm.prank(admin);
        vm.expectRevert(IOasisPool.SettlementDeadlinePassed.selector);
        pool.finalize();
    }

    function test_FundedPoolPastDeadlineBecomesRefundable() public {
        _open();
        _fill();
        vm.warp(end + SETTLEMENT_WINDOW);
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Expired));
        assertTrue(pool.refundsAvailable());
        uint256 before = alice.balance;
        vm.prank(alice);
        pool.claimRefund();
        assertEq(alice.balance - before, 40 ether);
    }

    function test_RevertWhen_ContributeAfterFinalize() public {
        _open();
        _fill();
        vm.prank(admin);
        pool.finalize();
        vm.prank(stranger);
        vm.expectRevert(IOasisPool.PoolNotActive.selector);
        pool.contribute{value: 1 ether}();
    }

    function test_RevertWhen_RefundAfterFinalize() public {
        _open();
        _fill();
        vm.prank(admin);
        pool.finalize();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.RefundsUnavailable.selector);
        pool.claimRefund();
    }

    function test_RevertWhen_FinalizeTwice() public {
        _open();
        _fill();
        vm.startPrank(admin);
        pool.finalize();
        vm.expectRevert(IOasisPool.PoolNotActive.selector);
        pool.finalize();
        vm.stopPrank();
    }

    function test_RevertWhen_FinalizeWhilePaused() public {
        _open();
        _fill();
        vm.startPrank(admin);
        pool.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.finalize();
        vm.stopPrank();
    }

    // ------------------------------------------------------------------
    // Cancellation & refunds
    // ------------------------------------------------------------------

    function test_CancelAndRefund() public {
        _open();
        _contribute(alice, 3 ether);
        _contribute(bob, 2 ether);

        vm.expectEmit(false, false, false, false, address(pool));
        emit IOasisPool.PoolCancelled();
        vm.prank(admin);
        pool.cancel();
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Cancelled));
        assertTrue(pool.refundsAvailable());

        uint256 before = alice.balance;
        vm.expectEmit(true, false, false, true, address(pool));
        emit IOasisPool.RefundClaimed(alice, 3 ether);
        vm.prank(alice);
        pool.claimRefund();

        assertEq(alice.balance - before, 3 ether);
        assertEq(pool.contributionOf(alice), 0);
        assertEq(pool.totalContributed(), 2 ether);
        assertEq(pool.totalRefunded(), 3 ether);
        assertEq(pool.contributorCount(), 1);
        assertEq(address(pool).balance, 2 ether);
    }

    function test_RevertWhen_DoubleRefund() public {
        _open();
        _contribute(alice, 3 ether);
        vm.prank(admin);
        pool.cancel();
        vm.startPrank(alice);
        pool.claimRefund();
        vm.expectRevert(IOasisPool.NothingToRefund.selector);
        pool.claimRefund();
        vm.stopPrank();
    }

    function test_RevertWhen_RefundWhileLive() public {
        _open();
        _contribute(alice, 3 ether);
        vm.prank(alice);
        vm.expectRevert(IOasisPool.RefundsUnavailable.selector);
        pool.claimRefund();
    }

    function test_RevertWhen_RefundWithoutContribution() public {
        _open();
        vm.prank(admin);
        pool.cancel();
        vm.prank(stranger);
        vm.expectRevert(IOasisPool.NothingToRefund.selector);
        pool.claimRefund();
    }

    function test_RevertWhen_ContributeAfterCancel() public {
        _open();
        vm.prank(admin);
        pool.cancel();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.PoolNotActive.selector);
        pool.contribute{value: 1 ether}();
    }

    function test_ExpiredUnderfundedPoolRefundsWithoutOperator() public {
        _open();
        _contribute(alice, 3 ether);
        vm.warp(end);
        assertEq(uint8(pool.phase()), uint8(IOasisPool.Phase.Expired));
        uint256 before = alice.balance;
        vm.prank(alice);
        pool.claimRefund();
        assertEq(alice.balance - before, 3 ether);
    }

    function test_RefundsStillWorkWhilePaused() public {
        _open();
        _contribute(alice, 3 ether);
        vm.startPrank(admin);
        pool.cancel();
        pool.pause();
        vm.stopPrank();
        vm.prank(alice);
        pool.claimRefund();
        assertEq(pool.contributionOf(alice), 0);
    }

    function test_RevertWhen_CancelAfterFinalize() public {
        _open();
        _fill();
        vm.startPrank(admin);
        pool.finalize();
        vm.expectRevert(IOasisPool.PoolNotActive.selector);
        pool.cancel();
        vm.stopPrank();
    }

    // ------------------------------------------------------------------
    // Access control
    // ------------------------------------------------------------------

    function test_RevertWhen_UnauthorizedAdminCalls() public {
        _open();
        _fill();
        bytes32 operatorRole = pool.OPERATOR_ROLE();
        bytes32 pauserRole = pool.PAUSER_ROLE();

        vm.startPrank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, operatorRole
            )
        );
        pool.finalize();

        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, operatorRole
            )
        );
        pool.cancel();

        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, pauserRole
            )
        );
        pool.pause();

        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, pauserRole
            )
        );
        pool.unpause();

        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, pool.DEFAULT_ADMIN_ROLE()
            )
        );
        pool.grantRole(operatorRole, stranger);
        vm.stopPrank();
    }

    // ------------------------------------------------------------------
    // Reentrancy
    // ------------------------------------------------------------------

    function test_ReentrantRefundIsBlocked() public {
        _open();
        ReentrantRefunder attacker = new ReentrantRefunder(pool);
        vm.deal(address(attacker), 0);
        attacker.contribute{value: 2 ether}();
        _contribute(alice, 5 ether);

        vm.prank(admin);
        pool.cancel();

        attacker.refund();

        assertEq(attacker.reentryAttempts(), 1);
        assertFalse(attacker.reentrySucceeded(), "re-entry must fail");
        assertEq(address(attacker).balance, 2 ether, "refunded exactly once");
        assertEq(address(pool).balance, 5 ether);
        assertEq(pool.totalContributed(), 5 ether);
    }

    function test_ReentrantTreasuryIsBlocked() public {
        ReentrantTreasury hostile = new ReentrantTreasury();
        vm.deal(address(hostile), 1 ether);
        IOasisPool.PoolConfig memory cfg = _config(address(0), 0);
        cfg.treasury = address(hostile);
        vm.prank(admin);
        OasisPool p = OasisPool(factory.createPool(cfg, admin));
        hostile.setPool(p);

        _open();
        vm.prank(alice);
        p.contribute{value: TARGET}();
        vm.prank(admin);
        p.finalize();

        assertFalse(hostile.reentrySucceeded());
        assertEq(p.totalContributed(), TARGET);
        assertEq(address(hostile).balance, 1 ether + TARGET);
    }

    // ------------------------------------------------------------------
    // Fuzz
    // ------------------------------------------------------------------

    function testFuzz_ContributionAmounts(uint256 amount) public {
        _open();
        amount = bound(amount, 0, 200 ether);
        vm.deal(alice, amount);
        vm.prank(alice);

        if (amount == 0) {
            vm.expectRevert(IOasisPool.ZeroContribution.selector);
        } else if (amount > TARGET) {
            vm.expectRevert(abi.encodeWithSelector(IOasisPool.CapExceeded.selector, TARGET));
        } else if (amount < MIN) {
            vm.expectRevert(abi.encodeWithSelector(IOasisPool.BelowMinimum.selector, MIN));
        } else if (amount > MAX) {
            vm.expectRevert(abi.encodeWithSelector(IOasisPool.WalletCapExceeded.selector, MAX));
        }
        pool.contribute{value: amount}();

        assertLe(pool.totalContributed(), TARGET);
        assertEq(address(pool).balance, pool.totalContributed());
    }

    function testFuzz_ManyContributorsNeverExceedTarget(uint96[8] memory amounts) public {
        _open();
        uint256 expected;
        for (uint256 i = 0; i < amounts.length; i++) {
            address who = address(uint160(0x1000 + i));
            uint256 amount = bound(uint256(amounts[i]), MIN, MAX);
            vm.deal(who, amount);
            uint256 remaining = TARGET - pool.totalContributed();
            vm.prank(who);
            if (remaining == 0) {
                vm.expectRevert(IOasisPool.PoolFullyFunded.selector);
                pool.contribute{value: amount}();
            } else if (amount > remaining) {
                vm.expectRevert(abi.encodeWithSelector(IOasisPool.CapExceeded.selector, remaining));
                pool.contribute{value: amount}();
            } else {
                pool.contribute{value: amount}();
                expected += amount;
            }
        }
        assertEq(pool.totalContributed(), expected);
        assertLe(pool.totalContributed(), TARGET);
    }
}
