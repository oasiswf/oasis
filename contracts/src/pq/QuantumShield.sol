// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {WotsPlus} from "./WotsPlus.sol";

/// @title QuantumShield (v2 — WOTS+ key books)
/// @notice Lets an account bind its pool position to a post-quantum key book: a Merkle tree of
///         2^height WOTS+ one-time keys derived offline from the holder's recovery kit.
///
///         Threat model: a future attacker who derives an ECDSA private key from an exposed public
///         key (e.g. with a large quantum computer) can sign as the wallet. Once shielded, ECDSA alone
///         can no longer refund or move the position — that requires a WOTS+ signature.
///
///         - Register while ECDSA is still trustworthy (`registerQuantumKey`).
///         - Each shielded action burns one leaf of the current book (bitmap per epoch); a leaf can
///           never be used twice. Signatures bind chain, pool, action, account, destination, epoch
///           and leaf, so they cannot be replayed or redirected.
///         - When a book runs low, `rotateQuantumKeyset` (itself WOTS+-signed) moves to the next book.
///           Books for every epoch derive deterministically from the same recovery kit.
///         - Lost-kit escape hatch: an ECDSA unshield request only completes after `UNSHIELD_DELAY`;
///           any WOTS+ action or an explicit veto cancels it.
///
///         Scope: protects positions held in Oasis pools — not the wallet, other assets, or Elysium.
abstract contract QuantumShield {
    uint64 public constant UNSHIELD_DELAY = 7 days;
    bytes32 public constant QUANTUM_DOMAIN = keccak256("OASIS_QUANTUM_SHIELD_V2");
    uint8 public constant MIN_BOOK_HEIGHT = 4; // 16 keys
    uint8 public constant MAX_BOOK_HEIGHT = 8; // 256 keys (one bitmap word)

    enum QuantumAction {
        Refund,
        Migrate,
        VetoUnshield,
        Rotate
    }

    struct Keyset {
        bytes32 root;
        bytes32 pubSeed;
        uint8 height;
    }

    mapping(address account => Keyset) internal _keysets;
    mapping(address account => uint64 epoch) public quantumEpoch;
    mapping(address account => mapping(uint64 epoch => uint256 bitmap)) public usedLeafBitmap;
    mapping(address account => uint64 timestamp) public unshieldAvailableAt;

    event QuantumKeyRegistered(address indexed account, bytes32 root, uint64 epoch);
    event QuantumKeysetRotated(address indexed account, bytes32 root, uint64 epoch);
    event QuantumLeafUsed(address indexed account, uint64 epoch, uint32 leafIndex);
    event UnshieldRequested(address indexed account, uint64 availableAt);
    event UnshieldCancelled(address indexed account);
    event Unshielded(address indexed account);

    error InvalidQuantumKey();
    error InvalidQuantumSignature();
    error LeafAlreadyUsed(uint32 leafIndex);
    error PositionShielded();
    error PositionNotShielded();
    error UnshieldNotRequested();
    error UnshieldNotReady(uint64 availableAt);

    /// @notice Shield the caller's position with a key book. Only while unshielded; later changes
    ///         happen exclusively through WOTS+-signed rotation.
    function registerQuantumKey(bytes32 root, bytes32 pubSeed, uint8 height) external {
        _checkKeyset(root, pubSeed, height);
        if (isShielded(msg.sender)) revert PositionShielded();
        _keysets[msg.sender] = Keyset(root, pubSeed, height);
        emit QuantumKeyRegistered(msg.sender, root, quantumEpoch[msg.sender]);
    }

    /// @notice Replace the key book (e.g. when it runs low). Signed by a leaf of the current book.
    function rotateQuantumKeyset(
        address account,
        bytes32 newRoot,
        bytes32 newPubSeed,
        uint8 newHeight,
        WotsPlus.Proof calldata proof
    ) external {
        _checkKeyset(newRoot, newPubSeed, newHeight);
        _consumeQuantumSignature(
            QuantumAction.Rotate,
            account,
            address(0),
            keccak256(abi.encode(newRoot, newPubSeed, newHeight)),
            proof
        );
        uint64 epoch = quantumEpoch[account] + 1;
        quantumEpoch[account] = epoch;
        _keysets[account] = Keyset(newRoot, newPubSeed, newHeight);
        emit QuantumKeysetRotated(account, newRoot, epoch);
    }

    /// @notice Lost-kit escape hatch, step 1 (ECDSA). Starts a public timelock.
    function requestUnshield() external {
        if (!isShielded(msg.sender)) revert PositionNotShielded();
        uint64 availableAt = uint64(block.timestamp) + UNSHIELD_DELAY;
        unshieldAvailableAt[msg.sender] = availableAt;
        emit UnshieldRequested(msg.sender, availableAt);
    }

    /// @notice Lost-kit escape hatch, step 2 (ECDSA). Removes the shield after the delay.
    function completeUnshield() external {
        uint64 availableAt = unshieldAvailableAt[msg.sender];
        if (availableAt == 0) revert UnshieldNotRequested();
        if (block.timestamp < availableAt) revert UnshieldNotReady(availableAt);
        delete _keysets[msg.sender];
        delete unshieldAvailableAt[msg.sender];
        quantumEpoch[msg.sender] += 1; // a later registration starts a fresh book
        emit Unshielded(msg.sender);
    }

    /// @notice Cancels a pending unshield with a WOTS+ signature. Callable by anyone (relayer).
    function vetoUnshield(address account, WotsPlus.Proof calldata proof) external {
        if (unshieldAvailableAt[account] == 0) revert UnshieldNotRequested();
        _consumeQuantumSignature(QuantumAction.VetoUnshield, account, address(0), bytes32(0), proof);
    }

    // ── Views ───────────────────────────────────────────────────────────────

    function isShielded(address account) public view returns (bool) {
        return _keysets[account].root != bytes32(0);
    }

    function quantumKeyOf(address account) external view returns (bytes32) {
        return _keysets[account].root;
    }

    /// @notice Everything a client needs to sign: book root, public seed, height, epoch, used leaves.
    function keysetOf(address account)
        external
        view
        returns (bytes32 root, bytes32 pubSeed, uint8 height, uint64 epoch, uint256 usedBitmap)
    {
        Keyset memory k = _keysets[account];
        epoch = quantumEpoch[account];
        return (k.root, k.pubSeed, k.height, epoch, usedLeafBitmap[account][epoch]);
    }

    /// @notice The digest a holder signs for a shielded action.
    /// @param extra Action-specific payload (rotation: keccak256(abi.encode(newRoot, newPubSeed, newHeight))).
    function quantumDigest(
        QuantumAction action,
        address account,
        address to,
        uint64 epoch,
        uint32 leafIndex,
        bytes32 extra
    ) public view returns (bytes32) {
        return keccak256(
            abi.encode(
                QUANTUM_DOMAIN, block.chainid, address(this), action, account, to, epoch, leafIndex, extra
            )
        );
    }

    // ── Internal ────────────────────────────────────────────────────────────

    function _checkKeyset(bytes32 root, bytes32 pubSeed, uint8 height) private pure {
        if (
            root == bytes32(0) || pubSeed == bytes32(0) || height < MIN_BOOK_HEIGHT
                || height > MAX_BOOK_HEIGHT
        ) {
            revert InvalidQuantumKey();
        }
    }

    /// @dev Verifies a WOTS+ signature from the account's current book, burns the leaf and cancels any
    ///      pending unshield. Reverts on unknown account, used leaf or invalid signature.
    function _consumeQuantumSignature(
        QuantumAction action,
        address account,
        address to,
        bytes32 extra,
        WotsPlus.Proof calldata proof
    ) internal {
        Keyset memory k = _keysets[account];
        if (k.root == bytes32(0)) revert PositionNotShielded();

        uint64 epoch = quantumEpoch[account];
        uint32 leaf = proof.leafIndex;
        uint256 bitmap = usedLeafBitmap[account][epoch];
        if (leaf < 256 && (bitmap >> leaf) & 1 == 1) revert LeafAlreadyUsed(leaf);

        bytes32 digest = quantumDigest(action, account, to, epoch, leaf, extra);
        if (WotsPlus.computeRoot(digest, k.pubSeed, k.height, proof) != k.root) {
            revert InvalidQuantumSignature();
        }

        usedLeafBitmap[account][epoch] = bitmap | (uint256(1) << leaf);
        emit QuantumLeafUsed(account, epoch, leaf);

        if (unshieldAvailableAt[account] != 0) {
            delete unshieldAvailableAt[account];
            emit UnshieldCancelled(account);
        }
    }

    /// @dev Moves the shield (book, epoch, used leaves) to a fresh account during a position migration.
    ///      The same recovery kit keeps working for the new holder.
    function _moveShield(address from, address to) internal {
        uint64 epoch = quantumEpoch[from];
        _keysets[to] = _keysets[from];
        quantumEpoch[to] = epoch;
        usedLeafBitmap[to][epoch] = usedLeafBitmap[from][epoch];
        delete _keysets[from];
        delete unshieldAvailableAt[from];
        quantumEpoch[from] = epoch + 1;
    }
}
