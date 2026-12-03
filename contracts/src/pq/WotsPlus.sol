// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title WotsPlus
/// @notice Winternitz one-time signatures (WOTS+, w = 16) over keccak256, authenticated by a
///         Merkle tree of one-time public keys ("key book").
/// @dev Post-quantum: security rests only on keccak256 preimage / second-preimage resistance.
///
///      Parameters: w = 16 (4-bit digits, chain length 15), 64 message digits + 3 checksum digits
///      = 67 chains. Signature = 67 words (~2.1 KB) + Merkle path (height words).
///
///      Chain step (71 bytes, domain-separated per book, leaf, chain and position):
///        F(x) = keccak256(pubSeed ‖ uint32 leafIndex ‖ uint16 chainIndex ‖ uint8 step ‖ x)
///      Leaf      = keccak256(0x00 ‖ pk[0] ‖ … ‖ pk[66])
///      Interior  = keccak256(0x01 ‖ left ‖ right)
///
///      Signing digit d on chain c reveals F^d(sk[c]); the verifier applies steps d..14 to reach
///      pk[c] = F^15(sk[c]). The checksum digits Σ(15 − d) stop an attacker from advancing chains.
///      Must stay byte-identical to src/lib/pq/wots.ts.
library WotsPlus {
    uint256 internal constant CHAINS = 67;
    uint256 internal constant MAX_STEP = 15;

    struct Proof {
        uint32 leafIndex;
        bytes32[67] signature;
        bytes32[] merklePath;
    }

    /// @notice Recomputes the key-book root implied by `proof` for `digest`.
    /// @return root The reconstructed root, or zero if the proof is malformed for `height`.
    function computeRoot(bytes32 digest, bytes32 pubSeed, uint8 height, Proof calldata proof)
        internal
        pure
        returns (bytes32 root)
    {
        if (proof.merklePath.length != height || uint256(proof.leafIndex) >= (uint256(1) << height)) {
            return bytes32(0);
        }

        uint256 checksum;
        unchecked {
            for (uint256 i = 0; i < 32; ++i) {
                uint256 b = uint8(digest[i]);
                checksum += (MAX_STEP - (b >> 4)) + (MAX_STEP - (b & 0x0f));
            }
        }

        uint32 leafIndex = proof.leafIndex;
        bytes32[67] calldata sig = proof.signature;
        bytes32 node;

        assembly ("memory-safe") {
            // stepBuf: pubSeed(0..31) leafIndex(32..35) chain(36..37) step(38) x(39..70)
            let stepBuf := mload(0x40)
            // leafBuf: 0x00 ‖ pk[0..66]  (1 + 67*32 = 2145 bytes)
            let leafBuf := add(stepBuf, 0x80)
            mstore(0x40, add(leafBuf, 0x8a0))

            mstore(stepBuf, pubSeed)
            mstore(add(stepBuf, 32), shl(224, leafIndex))
            mstore8(leafBuf, 0x00)

            for { let c := 0 } lt(c, 67) { c := add(c, 1) } {
                let d
                switch lt(c, 64)
                case 1 {
                    // even chain → high nibble, odd chain → low nibble of digest byte c/2
                    d := and(shr(mul(4, sub(1, and(c, 1))), byte(shr(1, c), digest)), 0x0f)
                }
                default {
                    // checksum digits, big-endian: c=64 → bits 8..11, 65 → 4..7, 66 → 0..3
                    d := and(shr(mul(4, sub(66, c)), checksum), 0x0f)
                }
                let h := calldataload(add(sig, mul(c, 32)))
                mstore(add(stepBuf, 36), shl(240, c))
                for { let s := d } lt(s, 15) { s := add(s, 1) } {
                    mstore8(add(stepBuf, 38), s)
                    mstore(add(stepBuf, 39), h)
                    h := keccak256(stepBuf, 71)
                }
                mstore(add(leafBuf, add(1, mul(c, 32))), h)
            }
            node := keccak256(leafBuf, 2145)
        }

        bytes32[] calldata path = proof.merklePath;
        for (uint256 level = 0; level < height; ++level) {
            node = ((leafIndex >> level) & 1) == 0
                ? keccak256(abi.encodePacked(bytes1(0x01), node, path[level]))
                : keccak256(abi.encodePacked(bytes1(0x01), path[level], node));
        }
        return node;
    }
}
