// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {OasisPool} from "../src/OasisPool.sol";
import {OasisPoolFactory} from "../src/OasisPoolFactory.sol";
import {IOasisPool} from "../src/interfaces/IOasisPool.sol";
import {PoolTestBase} from "./helpers/PoolTestBase.sol";

contract OasisPoolFactoryTest is PoolTestBase {
    function test_RegistersPools() public view {
        assertEq(factory.poolCount(), 1);
        assertEq(factory.poolAt(0), address(pool));
        assertTrue(factory.isOasisPool(address(pool)));
        address[] memory forAsset = factory.poolsForAsset(keccak256("rolex-daytona-panda"));
        assertEq(forAsset.length, 1);
        assertEq(forAsset[0], address(pool));
    }

    function test_EmitsPoolCreated() public {
        IOasisPool.PoolConfig memory cfg = _config(address(0), 0);
        vm.recordLogs();
        vm.prank(admin);
        address created = factory.createPool(cfg, admin);
        assertTrue(factory.isOasisPool(created));
        assertEq(OasisPool(created).maxContribution(), 0);
        assertEq(vm.getRecordedLogs().length > 0, true);
    }

    function test_RevertWhen_UnauthorizedCreator() public {
        IOasisPool.PoolConfig memory cfg = _config(address(0), MAX);
        bytes32 role = factory.POOL_CREATOR_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role)
        );
        factory.createPool(cfg, stranger);
    }

    function test_RevertWhen_ZeroPoolAdmin() public {
        IOasisPool.PoolConfig memory cfg = _config(address(0), MAX);
        vm.prank(admin);
        vm.expectRevert(OasisPoolFactory.ZeroAddress.selector);
        factory.createPool(cfg, address(0));
    }

    function test_FactoryHoldsNoPoolRoles() public view {
        assertFalse(pool.hasRole(pool.OPERATOR_ROLE(), address(factory)));
        assertFalse(pool.hasRole(pool.PAUSER_ROLE(), address(factory)));
    }
}
