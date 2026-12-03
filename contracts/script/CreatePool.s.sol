// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {console2} from "forge-std/Script.sol";
import {OasisPoolFactory} from "../src/OasisPoolFactory.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";
import {ElysiumGuard} from "./ElysiumGuard.sol";

/// @notice Creates one pool through the factory. Every parameter comes from the environment so
///         nothing financial is hardcoded in the repository.
///
/// Required env:
///   FACTORY_ADDRESS        deployed OasisPoolFactory
///   ASSET_SLUG             e.g. "rolex-daytona-panda" (assetId = keccak256(slug))
///   POOL_NAME              e.g. "Rolex Daytona Panda"
///   POOL_TARGET_WEI        target in wei (18 decimals)
///   MIN_CONTRIBUTION_WEI   minimum single contribution in wei
///   START_TIME / END_TIME  unix seconds
///   TREASURY_ADDRESS       settlement Safe multisig
///   POOL_ADMIN             operator Safe multisig (admin/operator/pauser roles)
/// Optional env:
///   MAX_CONTRIBUTION_WEI   per-wallet cap (0 = none)
///   SETTLEMENT_WINDOW      seconds after END_TIME to finalize (default 30 days)
///   CONTRIBUTION_TOKEN     ERC-20 address (default: native HYPE)
///   POSITION_MIGRATION     true to let holders move positions to another address (default false;
///                          confirm with counsel — this makes positions transferable)
contract CreatePool is ElysiumGuard {
    function run() external returns (address pool) {
        _guardChain();

        OasisPoolFactory factory = OasisPoolFactory(vm.envAddress("FACTORY_ADDRESS"));
        string memory slug = vm.envString("ASSET_SLUG");

        IOasisPool.PoolConfig memory cfg = IOasisPool.PoolConfig({
            assetId: keccak256(bytes(slug)),
            name: vm.envString("POOL_NAME"),
            contributionToken: vm.envOr("CONTRIBUTION_TOKEN", address(0)),
            poolTarget: vm.envUint("POOL_TARGET_WEI"),
            minContribution: vm.envUint("MIN_CONTRIBUTION_WEI"),
            maxContribution: vm.envOr("MAX_CONTRIBUTION_WEI", uint256(0)),
            startTime: uint64(vm.envUint("START_TIME")),
            endTime: uint64(vm.envUint("END_TIME")),
            settlementWindow: uint64(vm.envOr("SETTLEMENT_WINDOW", uint256(30 days))),
            treasury: vm.envAddress("TREASURY_ADDRESS"),
            positionMigration: vm.envOr("POSITION_MIGRATION", false)
        });
        address poolAdmin = vm.envAddress("POOL_ADMIN");

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        console2.log("== Oasis pool creation ==");
        console2.log("Deployer:            ", deployer);
        console2.log("Chain ID:            ", block.chainid);
        console2.log("Factory:             ", address(factory));
        console2.log("Asset slug:          ", slug);
        console2.log("Name:                ", cfg.name);
        console2.log("Contribution token:  ", cfg.contributionToken == address(0) ? "native HYPE" : "ERC-20");
        console2.log("Token address:       ", cfg.contributionToken);
        console2.log("Target (wei):        ", cfg.poolTarget);
        console2.log("Minimum (wei):       ", cfg.minContribution);
        console2.log("Wallet cap (wei):    ", cfg.maxContribution);
        console2.log("Start:               ", cfg.startTime);
        console2.log("End:                 ", cfg.endTime);
        console2.log("Settlement window(s):", cfg.settlementWindow);
        console2.log("Treasury:            ", cfg.treasury);
        console2.log("Pool admin:          ", poolAdmin);
        console2.log("Position migration:  ", cfg.positionMigration);
        pool = factory.createPool(cfg, poolAdmin);
        vm.stopBroadcast();

        console2.log("Pool contract:       ", pool);
        console2.log("Deployment block:    ", block.number);
    }
}
