// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {console2} from "forge-std/Script.sol";
import {OasisPoolFactory} from "../src/OasisPoolFactory.sol";
import {ElysiumGuard} from "./ElysiumGuard.sol";

/// @notice Deploys the OasisPoolFactory.
///
/// Dry run (prints everything, sends nothing):
///   FACTORY_ADMIN=0xSafe forge script script/DeployFactory.s.sol --rpc-url elysium --account oasis-deployer
///
/// Broadcast (explicit operator action):
///   CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND FACTORY_ADMIN=0xSafe \
///   forge script script/DeployFactory.s.sol --rpc-url elysium --account oasis-deployer --broadcast
contract DeployFactory is ElysiumGuard {
    function run() external returns (OasisPoolFactory factory) {
        _guardChain();

        address admin = vm.envAddress("FACTORY_ADMIN");
        require(admin != address(0), "FACTORY_ADMIN required (use the Oasis Safe multisig)");

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        console2.log("== Oasis factory deployment ==");
        console2.log("Deployer:      ", deployer);
        console2.log("Chain ID:      ", block.chainid);
        console2.log("Factory admin: ", admin);
        factory = new OasisPoolFactory(admin);
        vm.stopBroadcast();

        console2.log("Factory:       ", address(factory));
    }
}
