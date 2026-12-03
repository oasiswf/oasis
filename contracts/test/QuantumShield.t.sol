// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {console2} from "forge-std/console2.sol";
import {OasisPool} from "../src/OasisPool.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";
import {QuantumShield} from "../src/pq/QuantumShield.sol";
import {WotsPlus} from "../src/pq/WotsPlus.sol";
import {PoolTestBase} from "./helpers/PoolTestBase.sol";
import {WotsSigner} from "./helpers/WotsSigner.sol";

contract QuantumShieldTest is PoolTestBase {
    bytes32 internal constant SEED = keccak256("alice-recovery-kit");
    bytes32 internal constant WRONG_SEED = keccak256("attacker-guess");
    uint8 internal constant H = 4; // 16-key books keep tests fast; production uses 6 (64 keys)

    address internal safeWallet = makeAddr("aliceNewWallet");
    address internal relayer = makeAddr("relayer");

    WotsSigner.Book internal book;

    function setUp() public override {
        super.setUp();
        book = WotsSigner.build(SEED, address(pool), 0, H);
    }

    // ── helpers ─────────────────────────────────────────────────────────────

    function _shieldAlice() internal {
        vm.prank(alice);
        pool.registerQuantumKey(book.root, book.pubSeed, H);
    }

    function _proof(
        WotsSigner.Book memory b,
        QuantumShield.QuantumAction action,
        address account,
        address to,
        uint32 leaf,
        bytes32 extra
    ) internal view returns (WotsPlus.Proof memory) {
        bytes32 digest = pool.quantumDigest(action, account, to, pool.quantumEpoch(account), leaf, extra);
        return WotsSigner.sign(b, leaf, digest);
    }

    function _cancelWithAliceIn() internal {
        _open();
        _contribute(alice, 5 ether);
        _contribute(bob, 1 ether);
        _shieldAlice();
        vm.prank(admin);
        pool.cancel();
    }

    // ── registration ───────────────────────────────────────────────────────

    function test_RegisterQuantumKey() public {
        vm.expectEmit(true, false, false, true, address(pool));
        emit QuantumShield.QuantumKeyRegistered(alice, book.root, 0);
        _shieldAlice();
        (bytes32 root, bytes32 pubSeed, uint8 height, uint64 epoch, uint256 used) = pool.keysetOf(alice);
        assertEq(root, book.root);
        assertEq(pubSeed, book.pubSeed);
        assertEq(height, H);
        assertEq(epoch, 0);
        assertEq(used, 0);
        assertTrue(pool.isShielded(alice));
    }

    function test_RevertWhen_RegisterTwiceWithEcdsa() public {
        _shieldAlice();
        vm.prank(alice);
        vm.expectRevert(QuantumShield.PositionShielded.selector);
        pool.registerQuantumKey(keccak256("attacker-root"), keccak256("seed"), H);
    }

    function test_RevertWhen_InvalidKeyset() public {
        vm.startPrank(alice);
        vm.expectRevert(QuantumShield.InvalidQuantumKey.selector);
        pool.registerQuantumKey(bytes32(0), book.pubSeed, H);
        vm.expectRevert(QuantumShield.InvalidQuantumKey.selector);
        pool.registerQuantumKey(book.root, bytes32(0), H);
        vm.expectRevert(QuantumShield.InvalidQuantumKey.selector);
        pool.registerQuantumKey(book.root, book.pubSeed, 3);
        vm.expectRevert(QuantumShield.InvalidQuantumKey.selector);
        pool.registerQuantumKey(book.root, book.pubSeed, 9);
        vm.stopPrank();
    }

    // ── shielded refunds ───────────────────────────────────────────────────

    function test_EcdsaRefundBlockedOnceShielded() public {
        _cancelWithAliceIn();
        vm.prank(alice); // e.g. an attacker who derived alice's ECDSA key
        vm.expectRevert(QuantumShield.PositionShielded.selector);
        pool.claimRefund();
        vm.prank(bob);
        pool.claimRefund();
    }

    function test_ShieldedRefundViaRelayer() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 3, bytes32(0));
        vm.expectEmit(true, false, false, true, address(pool));
        emit QuantumShield.QuantumLeafUsed(alice, 0, 3);
        vm.prank(relayer);
        pool.claimRefundShielded(alice, safeWallet, p);
        assertEq(safeWallet.balance, 5 ether);
        assertEq(pool.contributionOf(alice), 0);
        (,,,, uint256 used) = pool.keysetOf(alice);
        assertEq(used, 1 << 3);
    }

    function test_RevertWhen_LeafReused() public {
        _open();
        _contribute(alice, 5 ether);
        _shieldAlice();
        vm.prank(alice);
        pool.requestUnshield(); // attacker request
        WotsPlus.Proof memory veto =
            _proof(book, QuantumShield.QuantumAction.VetoUnshield, alice, address(0), 0, bytes32(0));
        pool.vetoUnshield(alice, veto);
        vm.prank(alice);
        pool.requestUnshield(); // attacker tries again
        vm.expectRevert(abi.encodeWithSelector(QuantumShield.LeafAlreadyUsed.selector, uint32(0)));
        pool.vetoUnshield(alice, veto);
    }

    function test_RevertWhen_WrongKit() public {
        _cancelWithAliceIn();
        WotsSigner.Book memory wrong = WotsSigner.build(WRONG_SEED, address(pool), 0, H);
        WotsPlus.Proof memory p =
            _proof(wrong, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    function test_RevertWhen_DestinationTampered() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, relayer, p);
    }

    function test_RevertWhen_ActionMismatch() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Migrate, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    function test_RevertWhen_LeafIndexSwapped() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 2, bytes32(0));
        p.leafIndex = 5; // reuse leaf 2's signature under another index
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    function test_RevertWhen_SignatureWordTampered() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 1, bytes32(0));
        p.signature[40] = bytes32(uint256(p.signature[40]) ^ 1);
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    function test_RevertWhen_MalformedPathOrIndex() public {
        _cancelWithAliceIn();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 1, bytes32(0));
        bytes32[] memory shortPath = new bytes32[](H - 1);
        for (uint256 i = 0; i < shortPath.length; ++i) {
            shortPath[i] = p.merklePath[i];
        }
        p.merklePath = shortPath;
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);

        WotsPlus.Proof memory q =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 1, bytes32(0));
        q.leafIndex = uint32(1) << H; // out of range
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, q);
    }

    function test_RevertWhen_NotShielded() public {
        _open();
        _contribute(alice, 5 ether);
        vm.prank(admin);
        pool.cancel();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.PositionNotShielded.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    // ── rotation ───────────────────────────────────────────────────────────

    function test_RotateToNextBook() public {
        _open();
        _contribute(alice, 5 ether);
        _shieldAlice();
        WotsSigner.Book memory next = WotsSigner.build(SEED, address(pool), 1, H);
        bytes32 extra = keccak256(abi.encode(next.root, next.pubSeed, H));
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Rotate, alice, address(0), 7, extra);
        vm.prank(relayer);
        pool.rotateQuantumKeyset(alice, next.root, next.pubSeed, H, p);
        (bytes32 root,,, uint64 epoch, uint256 used) = pool.keysetOf(alice);
        assertEq(root, next.root);
        assertEq(epoch, 1);
        assertEq(used, 0, "fresh book starts unused");

        // Old book no longer authorises anything; the new book does (same kit, epoch 1).
        vm.prank(admin);
        pool.cancel();
        WotsPlus.Proof memory stale =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, stale);
        WotsPlus.Proof memory fresh =
            _proof(next, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        pool.claimRefundShielded(alice, safeWallet, fresh);
        assertEq(safeWallet.balance, 5 ether);
    }

    function test_RevertWhen_RotationPayloadTampered() public {
        _open();
        _contribute(alice, 5 ether);
        _shieldAlice();
        WotsSigner.Book memory next = WotsSigner.build(SEED, address(pool), 1, H);
        bytes32 extra = keccak256(abi.encode(next.root, next.pubSeed, H));
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Rotate, alice, address(0), 0, extra);
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.rotateQuantumKeyset(alice, keccak256("attacker-root"), next.pubSeed, H, p);
    }

    // ── migration ──────────────────────────────────────────────────────────

    function test_ShieldedMigrationCarriesShield() public {
        _open();
        _contribute(alice, 5 ether);
        _shieldAlice();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Migrate, alice, safeWallet, 0, bytes32(0));
        vm.expectEmit(true, true, false, true, address(pool));
        emit IOasisPool.PositionMigrated(alice, safeWallet, 5 ether, true);
        vm.prank(relayer);
        pool.migratePositionShielded(alice, safeWallet, p);

        assertEq(pool.contributionOf(safeWallet), 5 ether);
        assertFalse(pool.isShielded(alice));
        assertTrue(pool.isShielded(safeWallet));
        (bytes32 root,,, uint64 epoch, uint256 used) = pool.keysetOf(safeWallet);
        assertEq(root, book.root);
        assertEq(epoch, 0);
        assertEq(used, 1, "burned leaf travels with the book");

        // Same kit keeps working for the new holder; leaf 0 stays burned.
        vm.prank(admin);
        pool.cancel();
        WotsPlus.Proof memory reuse =
            _proof(book, QuantumShield.QuantumAction.Refund, safeWallet, safeWallet, 0, bytes32(0));
        vm.expectRevert(abi.encodeWithSelector(QuantumShield.LeafAlreadyUsed.selector, uint32(0)));
        pool.claimRefundShielded(safeWallet, safeWallet, reuse);
        WotsPlus.Proof memory r =
            _proof(book, QuantumShield.QuantumAction.Refund, safeWallet, safeWallet, 1, bytes32(0));
        pool.claimRefundShielded(safeWallet, safeWallet, r);
        assertEq(safeWallet.balance, 5 ether);
    }

    function test_EcdsaMigrationForUnshieldedPositions() public {
        _open();
        _contribute(bob, 2 ether);
        vm.prank(bob);
        pool.migratePosition(safeWallet);
        assertEq(pool.contributionOf(safeWallet), 2 ether);
    }

    function test_RevertWhen_EcdsaMigrationOfShieldedPosition() public {
        _open();
        _contribute(alice, 5 ether);
        _shieldAlice();
        vm.prank(alice);
        vm.expectRevert(QuantumShield.PositionShielded.selector);
        pool.migratePosition(safeWallet);
    }

    function test_RevertWhen_MigrationTargetNotFresh() public {
        _open();
        _contribute(alice, 5 ether);
        _contribute(bob, 1 ether);
        vm.startPrank(alice);
        vm.expectRevert(IOasisPool.InvalidMigrationTarget.selector);
        pool.migratePosition(bob);
        vm.expectRevert(IOasisPool.InvalidMigrationTarget.selector);
        pool.migratePosition(alice);
        vm.expectRevert(IOasisPool.InvalidMigrationTarget.selector);
        pool.migratePosition(address(0));
        vm.stopPrank();
    }

    function test_RevertWhen_MigrationDisabled() public {
        IOasisPool.PoolConfig memory cfg = _config(address(0), MAX);
        cfg.positionMigration = false;
        vm.prank(admin);
        OasisPool locked = OasisPool(factory.createPool(cfg, admin));
        _open();
        vm.prank(alice);
        locked.contribute{value: 1 ether}();
        vm.prank(alice);
        vm.expectRevert(IOasisPool.MigrationDisabled.selector);
        locked.migratePosition(safeWallet);
    }

    // ── unshield & veto ────────────────────────────────────────────────────

    function test_UnshieldAfterDelayStartsFreshEpoch() public {
        _cancelWithAliceIn();
        vm.prank(alice);
        pool.requestUnshield();
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(QuantumShield.UnshieldNotReady.selector, uint64(block.timestamp + 7 days))
        );
        pool.completeUnshield();

        vm.warp(block.timestamp + 7 days);
        vm.prank(alice);
        pool.completeUnshield();
        assertFalse(pool.isShielded(alice));
        assertEq(pool.quantumEpoch(alice), 1);
        vm.prank(alice);
        pool.claimRefund();
        assertEq(pool.contributionOf(alice), 0);
    }

    function test_VetoBlocksAttackerUnshield() public {
        _cancelWithAliceIn();
        vm.prank(alice);
        pool.requestUnshield();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.VetoUnshield, alice, address(0), 9, bytes32(0));
        vm.prank(relayer);
        pool.vetoUnshield(alice, p);
        assertEq(pool.unshieldAvailableAt(alice), 0);
        vm.warp(block.timestamp + 8 days);
        vm.prank(alice);
        vm.expectRevert(QuantumShield.UnshieldNotRequested.selector);
        pool.completeUnshield();
        assertTrue(pool.isShielded(alice));
    }

    function test_ShieldedActionCancelsPendingUnshield() public {
        _cancelWithAliceIn();
        vm.prank(alice);
        pool.requestUnshield();
        WotsPlus.Proof memory p =
            _proof(book, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        pool.claimRefundShielded(alice, safeWallet, p);
        assertEq(pool.unshieldAvailableAt(alice), 0);
    }

    // ── fuzz & gas ─────────────────────────────────────────────────────────

    /// forge-config: default.fuzz.runs = 16
    function testFuzz_RandomKitsNeverVerify(bytes32 seed) public {
        vm.assume(seed != SEED);
        _cancelWithAliceIn();
        WotsSigner.Book memory other = WotsSigner.build(seed, address(pool), 0, H);
        WotsPlus.Proof memory p =
            _proof(other, QuantumShield.QuantumAction.Refund, alice, safeWallet, 0, bytes32(0));
        vm.expectRevert(QuantumShield.InvalidQuantumSignature.selector);
        pool.claimRefundShielded(alice, safeWallet, p);
    }

    /// Production book size (height 6 = 64 keys).
    function test_GasShieldedRefundHeight6() public {
        WotsSigner.Book memory b6 = WotsSigner.build(SEED, address(pool), 0, 6);
        _open();
        _contribute(alice, 5 ether);
        vm.prank(alice);
        pool.registerQuantumKey(b6.root, b6.pubSeed, 6);
        vm.prank(admin);
        pool.cancel();
        WotsPlus.Proof memory p =
            _proof(b6, QuantumShield.QuantumAction.Refund, alice, safeWallet, 37, bytes32(0));
        uint256 before = gasleft();
        pool.claimRefundShielded(alice, safeWallet, p);
        console2.log("shielded refund gas (WOTS+, 64-key book):", before - gasleft());
        assertEq(safeWallet.balance, 5 ether);
    }
}
