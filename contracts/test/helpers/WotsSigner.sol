// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {WotsPlus} from "../../src/pq/WotsPlus.sol";

/// @dev Test-side WOTS+ key books. Derivation MUST match src/lib/pq/wots.ts:
///      pubSeed      = keccak256(PUBSEED_TAG ‖ seed ‖ pool ‖ uint64 epoch)
///      sk[leaf][c]  = keccak256(SK_TAG ‖ seed ‖ pool ‖ uint64 epoch ‖ uint32 leaf ‖ uint16 c)
library WotsSigner {
    bytes32 internal constant PUBSEED_TAG = keccak256("OASIS_WOTS_PUBSEED_V1");
    bytes32 internal constant SK_TAG = keccak256("OASIS_WOTS_SK_V1");

    struct Book {
        bytes32 seed;
        address pool;
        uint64 epoch;
        uint8 height;
        bytes32 pubSeed;
        bytes32[] leaves;
        bytes32 root;
    }

    function pubSeedOf(bytes32 seed, address pool, uint64 epoch) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(PUBSEED_TAG, seed, pool, epoch));
    }

    function secret(bytes32 seed, address pool, uint64 epoch, uint32 leaf, uint16 c)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encodePacked(SK_TAG, seed, pool, epoch, leaf, c));
    }

    function step(bytes32 pubSeed, uint32 leaf, uint16 c, uint8 s, bytes32 x)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encodePacked(pubSeed, leaf, c, s, x));
    }

    function chain(bytes32 pubSeed, uint32 leaf, uint16 c, bytes32 x, uint256 from, uint256 to)
        internal
        pure
        returns (bytes32)
    {
        for (uint256 s = from; s < to; ++s) {
            x = step(pubSeed, leaf, c, uint8(s), x);
        }
        return x;
    }

    function leafHash(bytes32 seed, address pool, uint64 epoch, bytes32 pubSeed, uint32 leaf)
        internal
        pure
        returns (bytes32)
    {
        bytes memory packed = abi.encodePacked(bytes1(0x00));
        for (uint16 c = 0; c < 67; ++c) {
            packed =
                abi.encodePacked(packed, chain(pubSeed, leaf, c, secret(seed, pool, epoch, leaf, c), 0, 15));
        }
        return keccak256(packed);
    }

    function build(bytes32 seed, address pool, uint64 epoch, uint8 height)
        internal
        pure
        returns (Book memory b)
    {
        b.seed = seed;
        b.pool = pool;
        b.epoch = epoch;
        b.height = height;
        b.pubSeed = pubSeedOf(seed, pool, epoch);
        uint256 n = uint256(1) << height;
        b.leaves = new bytes32[](n);
        for (uint32 i = 0; i < n; ++i) {
            b.leaves[i] = leafHash(seed, pool, epoch, b.pubSeed, i);
        }
        b.root = rootOf(b.leaves);
    }

    function rootOf(bytes32[] memory leaves) internal pure returns (bytes32) {
        bytes32[] memory level = leaves;
        while (level.length > 1) {
            bytes32[] memory next = new bytes32[](level.length / 2);
            for (uint256 i = 0; i < next.length; ++i) {
                next[i] = keccak256(abi.encodePacked(bytes1(0x01), level[2 * i], level[2 * i + 1]));
            }
            level = next;
        }
        return level[0];
    }

    function digits(bytes32 digest) internal pure returns (uint8[67] memory d) {
        uint256 checksum;
        for (uint256 i = 0; i < 32; ++i) {
            uint8 b = uint8(digest[i]);
            d[2 * i] = b >> 4;
            d[2 * i + 1] = b & 0x0f;
            checksum += (15 - (b >> 4)) + (15 - (b & 0x0f));
        }
        d[64] = uint8((checksum >> 8) & 0x0f);
        d[65] = uint8((checksum >> 4) & 0x0f);
        d[66] = uint8(checksum & 0x0f);
    }

    function sign(Book memory b, uint32 leaf, bytes32 digest)
        internal
        pure
        returns (WotsPlus.Proof memory p)
    {
        p.leafIndex = leaf;
        uint8[67] memory d = digits(digest);
        for (uint16 c = 0; c < 67; ++c) {
            p.signature[c] = chain(b.pubSeed, leaf, c, secret(b.seed, b.pool, b.epoch, leaf, c), 0, d[c]);
        }
        p.merklePath = new bytes32[](b.height);
        bytes32[] memory level = b.leaves;
        uint256 index = leaf;
        for (uint256 h = 0; h < b.height; ++h) {
            p.merklePath[h] = level[index ^ 1];
            bytes32[] memory next = new bytes32[](level.length / 2);
            for (uint256 i = 0; i < next.length; ++i) {
                next[i] = keccak256(abi.encodePacked(bytes1(0x01), level[2 * i], level[2 * i + 1]));
            }
            level = next;
            index >>= 1;
        }
    }
}
