// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {OasisPool} from "./OasisPool.sol";
import {IOasisPool} from "./interfaces/IOasisPool.sol";

/// @title OasisPoolFactory
/// @notice Deploys and registers Oasis pools. Each pool is an independent, non-upgradeable contract.
contract OasisPoolFactory is AccessControl {
    bytes32 public constant POOL_CREATOR_ROLE = keccak256("POOL_CREATOR_ROLE");

    address[] private _pools;
    mapping(address pool => bool) public isOasisPool;
    mapping(bytes32 assetId => address[] pools) private _poolsByAsset;

    event PoolCreated(
        address indexed pool,
        bytes32 indexed assetId,
        string name,
        address contributionToken,
        uint256 poolTarget,
        uint256 minContribution,
        uint256 maxContribution,
        uint64 startTime,
        uint64 endTime,
        address treasury,
        address poolAdmin
    );

    error ZeroAddress();

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(POOL_CREATOR_ROLE, admin);
    }

    /// @notice Deploys a new pool. `poolAdmin` receives admin, operator and pauser roles on the pool
    ///         and should be the Oasis operations multisig.
    function createPool(IOasisPool.PoolConfig calldata cfg, address poolAdmin)
        external
        onlyRole(POOL_CREATOR_ROLE)
        returns (address pool)
    {
        if (poolAdmin == address(0)) revert ZeroAddress();
        pool = address(new OasisPool(cfg, poolAdmin));

        _pools.push(pool);
        isOasisPool[pool] = true;
        _poolsByAsset[cfg.assetId].push(pool);

        emit PoolCreated(
            pool,
            cfg.assetId,
            cfg.name,
            cfg.contributionToken,
            cfg.poolTarget,
            cfg.minContribution,
            cfg.maxContribution,
            cfg.startTime,
            cfg.endTime,
            cfg.treasury,
            poolAdmin
        );
    }

    function poolCount() external view returns (uint256) {
        return _pools.length;
    }

    function poolAt(uint256 index) external view returns (address) {
        return _pools[index];
    }

    function allPools() external view returns (address[] memory) {
        return _pools;
    }

    function poolsForAsset(bytes32 assetId) external view returns (address[] memory) {
        return _poolsByAsset[assetId];
    }
}
