// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";

/// @notice Shared guard for every Oasis deployment script.
///         - Aborts unless connected to Elysium (99901) or a local Anvil chain (31337).
///         - Broadcasting to Elysium mainnet additionally requires CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND.
///         - Never reads a private key: pass signer flags to forge (`--account`, `--ledger`, ...).
abstract contract ElysiumGuard is Script {
    uint256 internal constant ELYSIUM_CHAIN_ID = 99901;
    uint256 internal constant ANVIL_CHAIN_ID = 31337;

    function _guardChain() internal view {
        uint256 id = block.chainid;
        bool allowLocal = vm.envOr("ALLOW_LOCAL_CHAIN", false);
        if (id != ELYSIUM_CHAIN_ID && !(allowLocal && id == ANVIL_CHAIN_ID)) {
            console2.log("Connected chain id:", id);
            revert("OasisDeploy: wrong chain. Expected Elysium (99901).");
        }

        bool broadcasting = vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)
            || vm.isContext(VmSafe.ForgeContext.ScriptResume);
        bool isLocalAnvil = vm.envOr("LOCAL_ANVIL", false);
        if (id == ELYSIUM_CHAIN_ID && broadcasting && !isLocalAnvil) {
            string memory confirm = vm.envOr("CONFIRM_ELYSIUM_MAINNET", string(""));
            require(
                keccak256(bytes(confirm)) == keccak256("I_UNDERSTAND"),
                "OasisDeploy: set CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND to broadcast to Elysium mainnet."
            );
        }
    }
}
